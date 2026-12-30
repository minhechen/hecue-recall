import { restoreConfig } from './restore-hook.mjs';
import { validateSelection } from './restore.mjs';
import { readSync } from 'node:fs';

// Keep labels, even labels containing shell syntax, out of generated commands.
export function restoreCommand(source, project, remoteOnly = false, filters = {}) {
  if (typeof project !== 'string' || !project.trim() || project.length > 128 || !project.isWellFormed() ||
      /[\x00-\x1f]/.test(project)) throw new Error('Invalid project');
  if (!filters || typeof filters !== 'object' || Array.isArray(filters) ||
      (filters.remoteOnly !== undefined && filters.remoteOnly !== remoteOnly)) {
    throw new Error('Conflicting restore scope');
  }
  const { localOnly, device, sessionId } = validateSelection({ ...filters, remoteOnly });
  const args = ['hecue-recall', 'restore', source, '--project64=' + Buffer.from(project).toString('base64url')];
  if (remoteOnly) args.push('--remote-only');
  if (localOnly) args.push('--local-only');
  if (device) args.push('--device64=' + Buffer.from(device).toString('base64url'));
  if (sessionId) args.push('--session=' + sessionId);
  return restoreConfig(source,args.join(' '));
}

const maxBytes = 1024 * 1024;

// A Windows GUI executable can inherit a synchronous pipe from a shell.
// Consume it before creating a libuv socket for stdin. Run only in the
// short-lived hook process, never on the dashboard's event loop.
export function readHookFd(fd) {
  const data = Buffer.allocUnsafe(maxBytes + 1);
  let size = 0;
  while (size <= maxBytes) {
    const length = readSync(fd,data,size,data.length-size,null);
    if (length === 0) return JSON.parse(data.toString('utf8',0,size));
    size += length;
  }
  throw new Error('Too much input');
}

export async function readHook(stream = process.stdin) {
  let size = 0;
  const data = [];
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Too much input');
    data.push(chunk);
  }
  return JSON.parse(Buffer.concat(data).toString('utf8'));
}
