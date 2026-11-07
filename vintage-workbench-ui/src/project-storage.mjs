import {parseProject, serializeProject, projectContentIdentity} from './project-state.js';

export const PROJECT_STORAGE_KEY = 'second-life.project-disks.v1';
const slot = project => JSON.stringify([project.machineId, project.name]);
const conflict = () => new Error('This saved project changed in another tab, or its name already belongs to a different saved project. Your edits are still open. Export a backup, save under a new name, or load the latest copy from Project disks before editing it.');

// Keep the existing JSON document format. Merely browsing the disk box must not
// advance an editor's expected baseline: only loading or saving a copy can.
// Web Locks serialize cooperating tabs around the whole localStorage update,
// including saves of different projects in the same array. Older browsers
// without Web Locks still detect stale content, but cannot provide atomic CAS.
export function createProjectStorage({storage, locks = globalThis.navigator?.locks, now = () => new Date().toISOString()} = {}) {
  const baselines = new Map();
  function read() {
    const raw = storage.getItem(PROJECT_STORAGE_KEY);
    if (!raw) return [];
    const records = JSON.parse(raw);
    if (!Array.isArray(records) || records.length > 40) throw new Error('The local disk box is invalid. Export or recover existing browser data before replacing it.');
    const projects = records.map(record => parseProject(serializeProject(record)));
    const keys = projects.map(slot);
    if (new Set(keys).size !== keys.length) throw new Error('The local disk box contains duplicate project names. Recover the existing browser data before replacing it.');
    return projects;
  }
  function rememberLoaded(project) {
    const copy = parseProject(serializeProject(project));
    baselines.set(slot(copy), projectContentIdentity(copy));
  }
  async function save(snapshot) {
    // Capture both the requested content and its baseline before waiting for a
    // lock. A later load/edit must not grant an older pending save new authority.
    const project = parseProject(serializeProject({...snapshot, savedAt:now()}));
    const key = slot(project), desired = projectContentIdentity(project), expected = baselines.get(key);
    const commit = () => {
      const projects = read(), index = projects.findIndex(item => slot(item) === key);
      const current = index < 0 ? undefined : projectContentIdentity(projects[index]);
      if (current !== desired && current !== expected) throw conflict();
      if (current === desired) { baselines.set(key, desired); return projects[index]; }
      if (index < 0 && projects.length >= 40) throw new Error('Disk box is full. Export your projects before using another browser profile.');
      if (index < 0) projects.push(project); else projects[index] = project;
      const encoded = JSON.stringify(projects);
      storage.setItem(PROJECT_STORAGE_KEY, encoded);
      if (storage.getItem(PROJECT_STORAGE_KEY) !== encoded) throw new Error('Project save could not be verified. Your edits are still open.');
      baselines.set(key, desired);
      return project;
    };
    return typeof locks?.request === 'function'
      ? locks.request(PROJECT_STORAGE_KEY, {mode:'exclusive'}, commit)
      : commit();
  }
  return Object.freeze({read, rememberLoaded, save});
}
