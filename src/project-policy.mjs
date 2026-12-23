import { homedir } from 'node:os';
import { detectProject } from './project-detection.mjs';

const key = 'projectPolicyV1';

export function projectLabel(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 128 || /[\x00-\x1f]/.test(value)) {
    throw new Error('Provide a valid project label.');
  }
  return value.trim();
}

// An absent setting keeps pre-upgrade per-tool rules intact. An explicit
// choice, including Auto, takes precedence without resetting any cursors.
export function savedPolicy(store) {
  return JSON.parse(store.setting(key) ?? 'null');
}

export function savePolicy(store, input) {
  const { mode } = input;
  if (mode !== 'custom' && (mode !== 'auto' || Object.hasOwn(input, 'project'))) {
    throw new Error('Invalid project policy.');
  }
  const next = mode === 'auto' ? { mode } : { mode, project:projectLabel(input.project) };
  store.set(key, JSON.stringify(next));
  return next;
}

// A one-off import override never silently changes another tool's settings.
export function overrideFor(input) {
  return Object.hasOwn(input, 'project') ? projectLabel(input.project) : null;
}

// Resolve once per native conversation, not once per turn. A transcript
// export can contain several sessions in different repositories. Keep the
// entire import within a single store.add transaction even in that case.
export function projectOptions({ source, path, home = homedir(), rows, hints, project }) {
  if (project) return { source, project, basis:'custom' };
  const bySession = new Map(), projects = new Map(), cached = new Map();
  for (const { session } of rows) {
    if (bySession.has(session)) continue;
    const hint = hints?.get(session);
    const key = JSON.stringify([hint?.cwd, hint?.remote]);
    if (!cached.has(key)) cached.set(key, detectProject({ home, source, path, ...hint }));
    const match = cached.get(key);
    bySession.set(session, match.project);
    projects.set(match.project, match);
  }
  const values = [...projects.values()];
  const first = values[0] ?? { project:'Personal', basis:'fallback' };
  if (values.length <= 1) return { source, ...first };
  return { source, ...first, bySession, projects:values };
}
