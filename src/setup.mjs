import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { jsonRecord, parseCodexLines, parseTranscript } from './capture.mjs';
import { eventFor, importableMessages, redact } from './store.mjs';
import { overrideFor, projectOptions, savedPolicy } from './project-policy.mjs';

const roots = {
  codex: ['.codex', 'sessions'],
  claude: ['.claude', 'projects'],
  cursor: ['.cursor', 'projects'],
};
const MiB = 1024 * 1024;
const threadId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const previewLifetime = 5 * 60 * 1000;
const unsafe = /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\\/]/;
const cursorUuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.(jsonl|md)$/i;

function stale(message) {
  throw Object.assign(new Error(message), { code: 'STALE' });
}

function directory(path) {
  try { return lstatSync(path).isDirectory(); } catch { return false; }
}

function identity(stat) {
  return [stat.dev, stat.ino, stat.nlink, stat.size, stat.mtimeNs, stat.ctimeNs].join(':');
}

// Use the CLI's single-file identity when possible. Cursor exports often have
// no native ID, and unrelated folders can both have a generic "chat.md".
function fallbackId(root, file) {
  const name = basename(file.path);
  if (file.source !== 'cursor' || cursorUuid.test(name)) return name;
  const key = relative(root, file.path).split(sep).join('/');
  return 'setup-' + createHash('sha256').update(key).digest('hex');
}

function candidate(path, source, watch) {
  const info = lstatSync(path, { bigint: true });
  if (!info.isFile() || info.nlink !== 1n || (!watch && !info.size)) return;
  if (info.size > (source === 'codex' ? 256 : 16) * MiB) throw new RangeError('Transcript too large');
  return {
    path, source, key: identity(info), size: Number(info.size), time: Number(info.mtimeMs),
    created: Number(info.birthtimeMs), fileId: [info.dev, info.ino].join(':'),
  };
}

// Only monitor paths selected by a recent discovery pass. readTranscript
// independently verifies the whole path and open file before reading.
export function refreshTranscript(file) {
  const current = candidate(file.path, file.source, true);
  if (current) return { ...file, ...current };
}

// Bound discovery work independently for each tool. Only inspect metadata
// here. Even the first line of a transcript may contain private context.
export function discoverTranscripts(home, source, { watch = false, all = false } = {}) {
  if (!Object.hasOwn(roots, source)) throw new Error('Unknown tool');
  const [tool, folder] = roots[source];
  const base = directory(home) ? realpathSync(home) : null;
  const detected = !!base && directory(join(base, tool));
  const root = detected && join(base, tool, folder);
  if (!root || !directory(root)) return { detected, files: [], error: 'unavailable' };
  const found = [];
  let budget = 5000, error = null;
  function visit(folder, depth, transcripts) {
    let entries;
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch { error = 'read'; return; }
    // Prefer the newest dated Codex directories when the scan hits its cap.
    entries.sort((a, b) => a.name < b.name ? 1 : a.name > b.name ? -1 : 0);
    for (const entry of entries) {
      if (--budget < 0) { error = 'limit'; return; }
      const { name } = entry;
      if (name.startsWith('.') || unsafe.test(name) || /^(subagents|node_modules)$/i.test(name)) continue;
      const path = join(folder, name);
      if (entry.isDirectory()) {
        if (depth >= 4 || (source === 'claude' && depth >= 1)) continue;
        const inside = transcripts || name === 'agent-transcripts';
        if (source === 'cursor' && depth && !inside) continue;
        if (directory(path)) visit(path, depth + 1, inside);
        continue;
      }
      if (!entry.isFile() || (source === 'claude' && name.startsWith('agent-'))) continue;
      if (source === 'cursor' ? !transcripts || !/\.(jsonl|md)$/.test(name) : !name.endsWith('.jsonl')) continue;
      if (watch && !name.endsWith('.jsonl')) continue;
      try {
        const file = candidate(path, source, watch);
        if (file) found.push(file);
      } catch (err) { error = err instanceof RangeError ? 'limit' : 'read'; }
    }
  }
  visit(root, 0, false);
  found.sort((a, b) => b.time - a.time);
  const files = (watch || all ? found : found.slice(0, 12)).map(file => ({ ...file, fallback: fallbackId(root, file) }));
  return { detected, files, error };
}

// Never open a caller-supplied path. Recheck ancestors, the open descriptor
// and the discovery snapshot before each bounded read, including import.
function withSnapshot(file, read) {
  const same = stat => stat.isFile() && identity(stat) === file.key;
  let fd;
  try {
    if (relative(file.path, realpathSync(file.path))) throw new Error();
    fd = openSync(file.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    if (!same(fstatSync(fd, { bigint: true }))) throw new Error();
    const result = read(fd);
    if (!same(fstatSync(fd, { bigint: true }))) throw new Error();
    return result;
  } catch (error) {
    if (error.code === 'RECORD_LIMIT') throw error;
    stale('Transcript changed or unavailable. Refresh and preview again.');
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function readTranscript(file) {
  return withSnapshot(file, fd => {
    const bytes = Buffer.alloc(file.size);
    for (let pos = 0; pos < file.size;) {
      const n = readSync(fd, bytes, pos, file.size - pos, pos);
      if (!n) throw new Error();
      pos += n;
    }
    return { hash: createHash('sha256').update(bytes).digest('hex'), text: bytes.toString('utf8'), bytes };
  });
}

// A long Codex chat can include tens of MiB of tool output and images.
// Split on raw LF bytes so UTF-8 and line-based IDs survive chunk boundaries.
// Keep only the current record and the adapter's visible messages in memory.
export function readCodexTranscript(file, { watch = false, previous, hints } = {}) {
  return withSnapshot(file, fd => {
    const digest = createHash('sha256');
    const offset = previous?.size ?? 0;
    let prefixHash, boundary = !offset;
    function* records() {
      let line = 0, start = 0, parts = [];
      for (let pos = 0; pos < file.size;) {
        const chunk = Buffer.allocUnsafe(Math.min(MiB, file.size - pos));
        const n = readSync(fd, chunk, 0, chunk.length, pos);
        if (!n) throw new Error();
        const bytes = chunk.subarray(0, n);
        if (previous?.hash && pos < offset && pos + n >= offset) {
          prefixHash = digest.copy().update(bytes.subarray(0, offset - pos)).digest('hex');
        }
        digest.update(bytes);
        for (let i = 0; i < n;) {
          const lf = bytes.indexOf(10, i);
          const end = lf < 0 ? n : lf;
          if (pos + end - start > 32 * MiB) {
            throw Object.assign(new RangeError('Codex record too large'), { code:'RECORD_LIMIT' });
          }
          const part = bytes.subarray(i, end);
          if (lf < 0 && pos + n < file.size) {
            parts.push(part);
            break;
          }
          const record = parts.length ? Buffer.concat([...parts, part]) : part;
          parts = [];
          line++;
          if (lf >= 0 && pos + lf + 1 >= offset) boundary = true;
          if (record.length) {
            const text = record.toString('utf8');
            const row = jsonRecord(line === 1 ? text.replace(/^\uFEFF/, '') : text);
            if (row) yield [line, row, start < offset];
          }
          i = end + 1;
          start = pos + i;
        }
        pos += n;
      }
    }
    const result = parseCodexLines(records(), file.fallback, watch, hints);
    return { ...result, hash:digest.digest('hex'), prefixHash, boundary };
  });
}

function reviewedTranscript(file, hints) {
  if (file.source === 'codex') return readCodexTranscript(file, { hints });
  const { hash, text } = readTranscript(file);
  return { hash, rows:parseTranscript(file.source, text, file.fallback, { hints }) };
}

export function createSetup(store, { home = homedir() } = {}) {
  const files = new Map();

  function describe(file, id) {
    return { id, name: redact(basename(file.path)), modifiedAt: new Date(file.time).toISOString(), size: file.size };
  }

  function register(file) {
    const id = randomUUID();
    files.set(id, file);
    return describe(file, id);
  }

  // A child may be one of many recent rollouts hiding the original chat.
  // Match only a unique, independently discovered file. Never open a path
  // from the transcript or preview another file without explicit selection.
  function parentOf(child, parentId) {
    if (!parentId || !threadId.test(parentId)) return null;
    const suffix = '-' + parentId.toLowerCase() + '.jsonl';
    const matches = discoverTranscripts(home, 'codex', { all:true }).files.filter(file => {
      const name = basename(file.path);
      return name.startsWith('rollout-') && name.toLowerCase().endsWith(suffix);
    });
    if (matches.length !== 1 || matches[0].path === child.path) return null;
    const parent = matches[0];
    for (const [id, file] of files) {
      if (file.path === parent.path && file.fileId === parent.fileId) return describe(parent, id);
    }
    return register(parent);
  }

  function discover() {
    files.clear();
    const sources = Object.keys(roots).map(source => {
      const { detected, files: recent } = discoverTranscripts(home, source);
      return { source, detected, files: recent.map(register) };
    });
    return { sources };
  }

  function preview(input) {
    const file = files.get(input.id);
    if (!file) throw new Error('Select a detected transcript.');
    file.review = null;
    const override = overrideFor(input);
    const project = override ?? savedPolicy(store)?.project;
    const hints = project ? undefined : new Map();
    // The selected chat may have grown since discovery. A new preview may
    // follow that same file, but import still requires the exact reviewed bytes.
    let current;
    try { current = refreshTranscript(file); } catch { /* Checked again by withSnapshot. */ }
    if (current?.fileId === file.fileId && current.size > file.size) Object.assign(file, current);
    const { hash, rows:parsed, skipped, parentId } = reviewedTranscript(file, hints);
    if (!parsed.length && skipped) {
      return { messages:0, sessions:0, sample:'', reason:'subagent', parent:parentOf(file, parentId) };
    }
    const device = store.setting('device');
    const options = projectOptions({ home, source:file.source, path:file.path, rows:parsed, hints, project });
    const rows = importableMessages(parsed, { ...options, device });
    const first = rows.find(row => row.role === 'user') ?? rows[0];
    const sample = first ? eventFor(first, options).text
      .replace(/\s+/g, ' ').slice(0, 180).replace(/[\uD800-\uDBFF]$/, '') : '';
    const previewId = randomUUID();
    // Freeze the displayed labels. A Git config edit between Preview and
    // Import cannot silently redirect messages into another project.
    file.review = { previewId, override, project, options, hash, device, expires: Date.now() + previewLifetime };
    return { previewId, messages: rows.length, sessions: new Set(rows.map(r => r.session)).size, sample,
      project:options.project, basis:options.basis, ...(options.projects && { projects:options.projects }),
      ...(parsed.length > rows.length && { oversized:parsed.length - rows.length }) };
  }

  function importFile(input) {
    const { id, previewId } = input;
    const file = files.get(id);
    const review = file?.review;
    if (!review || review.previewId !== previewId) stale('Preview this transcript first.');
    file.review = null;
    const override = overrideFor(input);
    if (review.override !== override || review.project !== (override ?? savedPolicy(store)?.project) ||
        Date.now() >= review.expires) stale('Preview this project again.');
    const { hash, rows:parsed } = reviewedTranscript(file);
    if (hash !== review.hash || store.setting('device') !== review.device) stale('Transcript changed. Preview again.');
    const { options } = review;
    const rows = importableMessages(parsed, { ...options, device:review.device });
    if (!rows.length) return { imported: 0, sessionId: null };
    const now = new Date().toISOString();
    const imported = store.add(rows, options);
    const latest = rows.reduce((a, b) => (a.at ?? now) > (b.at ?? now) ? a : b);
    const { sessionId, project } = eventFor(latest, options);
    return { imported, sessionId: store.sessions({ id: sessionId, project }).total ? sessionId : null };
  }

  return { discover, preview, importFile };
}

// Only launch the local setup page. Always print the URL in the CLI too,
// since a successfully spawned opener can still fail on a headless machine.
export async function openBrowser(url) {
  if (typeof url !== 'string' || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/?(?:#[\w=-]+)?$/.test(url)) return false;
  const [command, ...args] = process.platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open'];
  return new Promise(resolve => {
    const env = { ...process.env };
    for (const name of Object.keys(env)) if (/^HECUE_/i.test(name)) delete env[name];
    const child = spawn(command, [...args, url], { env, detached: true, stdio: 'ignore', windowsHide: true });
    child.once('error', () => resolve(false));
    child.once('spawn', () => { child.unref(); resolve(true); });
  });
}
