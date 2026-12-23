import { closeSync, constants, fstatSync, lstatSync, openSync, opendirSync, readSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, posix, relative, sep, win32 } from 'node:path';

// Project labels travel with the archive. Accept a narrow set of names and
// reject token-like components even when someone used one as a directory name.
const secret = /gh[pousr]_|github_pat_|glpat-|(?:^|[^a-z\d])sk-[\w-]{12}|xox[baprs]-|npm_|(?:AKIA|ASIA)[A-Z\d]{16}|[a-z\d]{32}|(?:password|token|secret|api[-_]?key)[-_ ]+[\w-]{6}/i;
const valid = name => name.length <= 128 && !secret.test(name) && /[\p{L}\p{N}]/u.test(name);
const pathLike = s => typeof s === 'string' && s.length <= 4096 && !/[\p{Cc}\p{Cf}]/u.test(s) &&
  !s.split(/[\\/]/).includes('..') && !/^[\\/]{2}/.test(s);

const github = new Set(['github.com', 'www.github.com', 'ssh.github.com']);
const publicHosts = new Set([...github, 'gitlab.com', 'bitbucket.org', 'codeberg.org', 'gitee.com', 'gitcode.com']);

function trustedHome(home) {
  if (pathLike(home) && isAbsolute(home) && relative(parse(home).root, home) && lstatSync(home).isDirectory()) {
    return realpathSync(home);
  }
}

// SSH aliases are local names. Accept a single literal binding to a known
// public forge, never an arbitrary value taken from private SSH settings.
function literalHost(text, alias) {
  let found = false, active = false, uncertain = true, host;
  for (const line of text.split('\n')) {
    const directive = line.trim().match(/^(host|hostname|match|include)(?:\s*=\s*|\s+)(.*)$/i);
    if (!directive) continue;
    const key = directive[1].toLowerCase();
    const value = directive[2].split(/\s#/, 1)[0].trim().toLowerCase();
    if (key === 'host') {
      const names = value.split(/\s+/).map(name => name.replace(/^"([\w.-]+)"$/, '$1'));
      uncertain = names.some(name => !/^[\w.-]+$/.test(name));
      active = names.includes(alias);
      if (active && (found || uncertain)) return;
      if (active) found = true;
    } else if (key === 'match') {
      active = false;
      uncertain = true;
    } else if (key === 'include') {
      if (active || uncertain) return;
    } else {
      if (uncertain) return;
      if (!active) continue;
      const name = value.replace(/^"([\w.-]+)"$/, '$1');
      if (host || !publicHosts.has(name)) return;
      host = name;
    }
  }
  return host;
}

function sshHost(home, alias) {
  try {
    const base = trustedHome(home);
    if (!base) return;
    const dir = join(base, '.ssh');
    if (!lstatSync(dir).isDirectory()) return;
    const text = readConfig(dir);
    if (text && !text.includes('\0')) return literalHost(text, alias);
  } catch { /* Keep the original host when no trustworthy mapping exists. */ }
}

function repository(value, home) {
  if (typeof value !== 'string' || value.length > 4096) return;
  const remote = value.trim().split(/[?#]/, 1)[0].replace(/\/$/, '');
  if (/[\s\\\p{Cc}\p{Cf}]/u.test(remote)) return;
  // Extract the hostname and path only. Never use a complete URL or a
  // credential-bearing authority as a label. Reject local and file: remotes.
  const match = remote.match(/^(?:git\+)?(?:https?|git|ssh):\/\/(?:[^@/]+@)?([\w.-]+)(?::\d{1,5})?\/(.+)$/i)
    ?? remote.match(/^(?:[\w.+-]+@)?([\w.-]+):(.+)$/);
  if (!match) return;
  let host = match[1].toLowerCase();
  if (!valid(host) || !host.split('.').every(part => /^[a-z\d][\w-]*$/.test(part))) return;
  const parts = match[2].replace(/\.git$/i, '').split('/');
  if (parts.length < 2 || !parts.every(part => /^[\w.-]+$/.test(part) && valid(part))) return;
  if (parts.length > 2 && /^(?:users|home|private|root|var|tmp)$/i.test(parts[0])) return;
  const ssh = !remote.includes('://') || /^(?:git\+)?ssh:\/\//i.test(remote);
  if (ssh && !publicHosts.has(host)) host = sshHost(home, host) ?? host;
  if (host.includes('_')) return;
  if (!host.includes('.') && !remote.includes('://') && !remote.includes('@')) return;
  if (github.has(host) && parts.length !== 2) return;
  const project = github.has(host) ? parts.join('/').toLowerCase() : [host, ...parts].join('/');
  if (valid(project)) return project;
}

// Parse only a literal origin URL. Ignore includes, URL rewrites, continuations
// and other remotes. Do not invoke Git or interpret any commands from config.
function origin(text, home) {
  let active = false, continuation = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const skip = continuation;
    continuation = line.endsWith('\\');
    if (skip || continuation) continue;
    if (line.startsWith('[')) {
      active = /^\[\s*remote\s+"origin"\s*\]\s*(?:[#;].*)?$/i.test(line);
    } else if (active && /^url\s*=/i.test(line)) {
      const value = line.slice(line.indexOf('=') + 1).trim();
      return repository(value.startsWith('"') ? value.match(/^"([^"]+)"\s*(?:[#;].*)?$/)?.[1]
        : value.split(/[\s#;]/, 1)[0], home);
    }
  }
}

function readConfig(directory) {
  const path = join(directory, 'config');
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 65536) return;
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const same = () => {
      const f = fstatSync(fd);
      return f.isFile() && f.nlink === 1 && f.dev === stat.dev && f.ino === stat.ino &&
        f.size === stat.size && f.ctimeMs === stat.ctimeMs;
    };
    if (!same() || relative(path, realpathSync(path))) return;
    const bytes = Buffer.alloc(stat.size);
    if (readSync(fd, bytes) === bytes.length && same()) return bytes.toString('utf8');
  } finally {
    closeSync(fd);
  }
}

function localOrigin(home, folder) {
  const rel = relative(home, folder);
  if (!rel || isAbsolute(rel) || rel.split(sep).includes('..')) return;
  const parts = rel.split(sep);
  if (parts.length > 24) return;
  let dir = home;
  for (const part of parts) {
    dir = join(dir, part);
    if (!lstatSync(dir).isDirectory()) return;
  }
  // The nearest .git is a boundary even if it belongs to a worktree, has
  // no origin or is unreadable. Never inherit a different parent repository.
  for (; dir !== home; dir = dirname(dir)) {
    const git = join(dir, '.git');
    const stat = lstatSync(git, { throwIfNoEntry:false });
    if (stat) return stat.isDirectory() ? origin(readConfig(git) ?? '', home) : undefined;
  }
}

// Claude and Cursor flatten paths such as work/my-app and work-my/app into
// the same string. Follow only matching directory prefixes with a fixed work
// budget. Ambiguous or incomplete searches cannot establish a project.
function workspace(home, alias, source, path) {
  if (!['claude', 'cursor'].includes(source) || !pathLike(path) || !isAbsolute(path)) return;
  const rel = relative(join(home, '.' + source, 'projects'), path).split(sep);
  if (rel.length < 2 || rel.includes('..') || (source === 'cursor' && rel[1] !== 'agent-transcripts')) return;
  function encode(s) {
    const name = s.replace(/^[\\/]/, '').replace(/[^\p{L}\p{N}]/gu, '-');
    return process.platform === 'win32' ? name.toLowerCase().replace(/^([a-z])--/, '$1-') : name;
  }
  let target = encode(rel[0].replace(/^-/, ''));
  if (target.startsWith(encode(alias) + '-')) target = encode(home) + target.slice(encode(alias).length);
  const stack = [home];
  let entries = 1024, dirs = 16, match;
  while (stack.length) {
    const dir = stack.pop();
    const prefix = encode(dir) + '-';
    if (!target.startsWith(prefix)) continue;
    if (!dirs-- || !lstatSync(dir).isDirectory()) return;
    const handle = opendirSync(dir);
    try {
      for (let entry; (entry = handle.readSync());) {
        if (!entries--) return;
        if (!entry.isDirectory()) continue;
        const name = prefix + encode(entry.name);
        if (name === target) {
          if (match) return;
          match = join(dir, entry.name);
        } else if (target.startsWith(name + '-')) stack.push(join(dir, entry.name));
      }
    } finally {
      handle.closeSync();
    }
  }
  return match;
}

function folderName(folder, home) {
  if (!pathLike(folder)) return;
  const style = /^[a-z]:[\\/]/i.test(folder) ? win32 : posix;
  if (!style.isAbsolute(folder) || (style === posix && folder.includes('\\'))) return;
  if (pathLike(home) && style.isAbsolute(home) && !style.relative(home, folder)) return;
  const path = style.normalize(folder).replaceAll('\\', '/').replace(/\/$/, '');
  if (/^(?:[a-z]:)?\/(?:users|home|documents and settings)(?:\/[^/]+)?$|^\/(?:(?:private\/)?var\/)?root$/i.test(path)) return;
  if (/\/\.(?:cursor|claude)\/projects\//i.test(path)) return;
  const name = posix.basename(path).trim();
  if (valid(name) && /^[\p{L}\p{M}\p{N} ._()+-]+$/u.test(name) && !name.startsWith('.')) return name;
}

// Discovery resolves home before walking it. A recorded cwd can still use
// the original spelling (e.g. /var and /private/var on macOS).
function rebase(home, base, path) {
  if (home === base || !pathLike(path) || !isAbsolute(path)) return path;
  const rel = relative(home, path);
  return isAbsolute(rel) || rel.split(sep).includes('..') ? path : join(base, rel);
}

export function detectProject({ home, source, path, cwd, remote }) {
  let project = repository(remote, home);
  let folder = cwd;
  if (!project) {
    try {
      const base = trustedHome(home);
      if (base) {
        folder = folder ? rebase(home, base, folder) : workspace(base, home, source, rebase(home, base, path));
        if (pathLike(folder) && isAbsolute(folder)) {
          if (!relative(home, folder) || !relative(base, folder)) folder = undefined;
          else project = localOrigin(base, folder);
        }
      }
    } catch { /* Missing, moved and inaccessible workspaces can still supply a safe basename. */ }
  }
  if (project) return { project, basis:'repository' };
  project = folderName(folder, home);
  return project ? { project, basis:'folder' } : { project:'Personal', basis:'fallback' };
}
