import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { parseTranscript } from './capture.mjs';
import { discoverTranscripts, readCodexTranscript, readTranscript, refreshTranscript } from './setup.mjs';
import { overrideFor, projectOptions, savedPolicy } from './project-policy.mjs';
import { importableMessages, sources } from './store.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const now = () => new Date().toISOString();
const setting = source => 'autoCapture.' + source;

function tool(source) {
  if (!sources.includes(source)) throw new Error('Expected source codex, claude or cursor');
  return source;
}

function discover(home, source) {
  try { return discoverTranscripts(home, source, { watch: true }); }
  catch { return { files: [], error: 'unavailable' }; }
}

// The initial snapshot is metadata only. A file's old bytes are parsed only
// after it grows, to recover native session IDs, line numbers and Codex pairs.
function baseline(file) {
  return { fileId: file.fileId, size: file.size, key: file.key };
}

function appended(file, previous, hints) {
  if (file.source === 'codex') {
    const { rows, hash, prefixHash, boundary, existing } = readCodexTranscript(file, { watch:true, previous, hints });
    if (previous?.hash ? previous.hash !== prefixHash : !boundary) {
      return { cursor:baseline(file), rows:[] };
    }
    return {
      cursor: { ...baseline(file), hash, count:rows.length },
      rows: rows.slice(previous?.count ?? existing),
    };
  }
  const { text, bytes, hash: digest } = readTranscript(file);
  const parse = value => parseTranscript(file.source, value, file.fallback, { watch: true, hints });
  const offset = previous?.size ?? 0;
  if (previous?.hash && hash(bytes.subarray(0, offset)) !== previous.hash) {
    // A rewrite is ambiguous. Start watching at the new end of the file.
    return { cursor: baseline(file), rows: [] };
  }
  let skip = previous?.count;
  if (skip === undefined && offset) {
    // If opt-in cut through a record, treat that entire record as preexisting.
    const boundary = bytes.indexOf(10, offset - 1);
    if (boundary < 0) return { cursor: baseline(file), rows: [] };
    skip = parse(bytes.toString('utf8', 0, boundary)).length;
  }
  const rows = parse(text);
  return {
    cursor: { ...baseline(file), hash: digest, count: rows.length },
    rows: rows.slice(skip ?? 0),
  };
}

// State stays in this local archive. Never expose filenames, filesystem
// signatures, message contents or exception details through the status API.
export function createAutoCapture(store, { home = homedir(), live = true } = {}) {
  const active = new Map();
  const load = key => JSON.parse(store.setting(key) || 'null');
  const save = (key, value) => store.set(key, JSON.stringify(value));
  let closed = false;

  function destination(rule, policy) {
    if (!policy && !rule.usePolicy && rule.project) return { project:rule.project, legacy:true };
    return { project:policy?.project ?? null };
  }

  function status(policy = savedPolicy(store)) {
    const rules = [];
    for (const source of sources) {
      const key = setting(source);
      const rule = load(key);
      if (!rule) continue;
      const stats = load(key + '.stats');
      const local = active.get(source);
      rules.push({
        source, ...destination(rule, policy), enabledAt: rule.enabledAt,
        lastScan: local?.id === rule.id && local.lastScan > stats?.lastScan ? local.lastScan : stats?.lastScan ?? null,
        lastCapture: stats?.lastCapture ?? null,
        captured: stats?.captured ?? 0, error: stats?.error ?? null,
        ...(stats?.oversized && { oversized:stats.oversized }),
      });
    }
    return { rules };
  }

  function enable(input) {
    const { source } = input;
    const key = setting(tool(source));
    const override = overrideFor(input);
    const current = load(key);
    if (current && (!override || current.project === override)) return status();
    // Older releases require a fixed label. Leave a valid fallback if the
    // user opens their archive in an older desktop build.
    const rule = { id: randomUUID(), project: override ?? savedPolicy(store)?.project ?? 'Personal',
      usePolicy: !override, enabledAt: now() };
    const { files, error } = discover(home, source);
    const cursors = Object.fromEntries(files.map(file => [hash(file.path), baseline(file)]));
    // Publish the new preference last. A scanner can never restore a rule
    // disabled in another window by writing its own progress.
    save(key + '.cursors', { id: rule.id, cursors });
    save(key + '.stats', { lastScan: now(), lastCapture: null, captured: 0, error });
    save(key, rule);
    active.delete(source);
    return status();
  }

  function disable({ source }) {
    const key = setting(tool(source));
    save(key, null);
    save(key + '.cursors', null);
    save(key + '.stats', null);
    active.delete(source);
    return status();
  }

  function check(source, full) {
    const key = setting(source);
    const rule = load(key);
    if (!rule) return active.delete(source);
    const policy = savedPolicy(store);
    const { project } = destination(rule, policy);
    let state = active.get(source);
    let files = [], error, changed = false;
    const stats = load(key + '.stats');
    if (!stats) return;
    if (full || state?.id !== rule.id || Date.now() >= state.next) {
      const result = discover(home, source);
      files = result.files;
      error = result.error;
      const stored = load(key + '.cursors');
      // A label change in another process can interrupt a scan. Without
      // a matching baseline, defer to the instance changing the preference.
      if (stored?.id !== rule.id) return;
      const { cursors } = stored;
      // Resume at a deferred file even when a very large, frequently updated
      // chat keeps moving to the front of the discovery list.
      const deferred = state?.id === rule.id ? state.deferred : null;
      state = {
        id: rule.id, cursors, hot: files.slice(0, 12),
        next: Date.now() + (files.length <= 12 ? 4000 : 15000),
      };
      if (deferred) {
        const start = files.findIndex(file => file.path === deferred);
        if (start > 0) files = files.slice(start).concat(files.slice(0, start));
      }
      active.set(source, state);
      if (!error || Object.keys(cursors).length + files.length > 5000) {
        const present = new Set(files.map(file => hash(file.path)));
        for (const id of Object.keys(cursors)) {
          if (!present.has(id)) {
            delete cursors[id];
            changed = true;
          }
        }
      }
    } else {
      error = stats.error;
      for (const file of state.hot) {
        try {
          const current = refreshTranscript(file);
          if (current && current.key !== state.cursors[hash(file.path)]?.key) files.push(current);
        } catch { state.next = 0; }
      }
      if (!files.length) return;
    }

    // Bound catch-up work independently for each enabled tool. Defer the
    // rest to a later pass, keeping their old cursors intact.
    const { cursors } = state;
    let bytes = 0, reads = 0, captured = 0, remaining = 1000;
    const since = Date.parse(rule.enabledAt);
    for (const file of files) {
      const id = hash(file.path);
      const previous = cursors[id];
      if (previous?.blocked === file.key) { error = 'limit'; continue; }
      if (previous?.key === file.key && !previous.pending) continue;
      const old = !previous && (file.time < since || (file.created > 0 && file.created < since));
      if (old || !file.size || (previous && (file.fileId !== previous.fileId || file.size < previous.size))) {
        cursors[id] = baseline(file);
        changed = true;
        continue;
      }
      // Permit a single Codex log larger than the usual per-pass budget.
      if (!remaining || reads >= 32 || (reads && bytes + file.size > 32 * 1024 * 1024)) {
        state.deferred = file.path;
        state.next = 0;
        break;
      }
      reads++;
      bytes += file.size;
      try {
        const hints = project ? undefined : new Map();
        const { rows, cursor } = appended(file, previous, hints);
        if (load(key)?.id !== rule.id || destination(rule, savedPolicy(store)).project !== project) return;
        if (rows.length > remaining) {
          cursor.count -= rows.length - remaining;
          cursor.pending = true;
          rows.length = remaining;
          state.next = 0;
        }
        remaining -= rows.length;
        if (rows.length) {
          const options = projectOptions({ home, source, path:file.path, rows, hints, project });
          const accepted = importableMessages(rows, { ...options, device:store.setting('device') });
          if (accepted.length) captured += store.add(accepted, options);
          // Advance past all parsed turns, including events too large to sync.
          stats.oversized = (stats.oversized ?? 0) + rows.length - accepted.length;
        }
        cursors[id] = cursor;
        changed = true;
      } catch (err) {
        if (err.code === 'RECORD_LIMIT') {
          // Do not repeatedly read a known unsupported file on idle polls.
          cursors[id] = { ...(previous ?? baseline(file)), blocked:file.key };
          error = 'limit';
          changed = true;
        } else error = 'read';
      }
    }
    // Do not advance the archive revision or trigger device sync on idle ticks.
    state.lastScan = now();
    if (!changed && stats.error === error) return;
    if (load(key)?.id !== rule.id) return;
    stats.lastScan = state.lastScan;
    if (captured) stats.lastCapture = stats.lastScan;
    stats.captured += captured;
    stats.error = error;
    if (changed) save(key + '.cursors', { id: rule.id, cursors });
    save(key + '.stats', stats);
  }

  function scan() {
    if (!closed) for (const source of sources) check(source, true);
    return status();
  }

  // Only recheck recent candidates between bounded directory scans. Keep
  // this loop out of CLI-only processes and never hold the event loop open.
  const timer = live && setInterval(() => {
    for (const source of sources) {
      try { check(source, false); } catch { active.delete(source); }
    }
  }, 1500).unref();

  function close() {
    closed = true;
    clearInterval(timer);
    active.clear();
  }
  return { status, enable, disable, scan, close };
}
