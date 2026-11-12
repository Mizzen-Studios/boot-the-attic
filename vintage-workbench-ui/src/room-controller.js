import { createProject, ProjectStore, parseProject, serializeProject, workspaceFiles } from './project-state.js';

const MACHINES = Object.freeze(['dos', 'c64', 'atari', 'gameboy', 'nes', 'atari2600', 'spectrum']);
const validMachine = id => {
  if (!MACHINES.includes(id)) throw new Error(`Unknown machine: ${id}`);
  return id;
};
const validatedClone = value => typeof value === 'string'
  ? parseProject(value) : parseProject(serializeProject(value));

// Pure coordinator. Persistence saves SOURCE PROJECTS, never emulator snapshots.
// An adapter resolves on durable success; false/{cancelled:true} means cancelled.
export class RoomController {
  #entries = new Map();
  #current;
  #persistence;
  #listeners = new Set();
  #pending = null;
  #intent = 0;
  #saving = null;
  #saveId = 0;

  constructor({ defaults = {}, persistence, initialMachine = 'dos', onChange } = {}) {
    this.#current = validMachine(initialMachine);
    this.#persistence = persistence;
    for (const id of MACHINES) {
      const value = defaults[id];
      const project = value && typeof value === 'object'
        ? validatedClone(value) : createProject(id, value ?? '');
      if (project.machineId !== id) throw new Error(`Default project must belong to ${id}`);
      this.#entries.set(id, { store: new ProjectStore(project), baseline: project, revision: 0 });
    }
    if (onChange) this.subscribe(onChange);
  }

  get current() { return this.#current; }
  get currentMachine() { return this.#current; }
  get project() { return this.#entries.get(this.#current).store.snapshot; }
  get dirty() { return this.#entries.get(this.#current).store.dirty; }
  get saving() { return this.#saving !== null; }
  get pendingSwitch() { return this.#pending ? { ...this.#pending } : null; }
  get state() {
    return { current: this.current, currentMachine: this.current, project: this.project,
      dirty: this.dirty, saving: this.saving, pendingSwitch: this.pendingSwitch };
  }
  dirtyFor(id) { return this.#entries.get(validMachine(id)).store.dirty; }
  projectFor(id) { return this.#entries.get(validMachine(id)).store.snapshot; }
  subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Listener must be a function');
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  #emit(type) {
    // A view error must not turn a completed persistence operation into a failure.
    for (const listener of this.#listeners) {
      try { listener(this.state, type); } catch { /* View owns its errors. */ }
    }
  }
  edit(patch) {
    const entry = this.#entries.get(this.#current);
    entry.store.edit(patch);
    entry.revision++;
    this.#emit('edit');
    return this.project;
  }
  editFile(id, source, mainPath='main.asm') {
    const files=workspaceFiles(this.project,mainPath);
    if(!files.some(file=>file.id===id))throw new Error('The source file no longer exists.');
    if(this.project.version===1)return this.edit({source});
    return this.edit({files:files.map(file=>file.id===id?{...file,source}:file)});
  }
  activateFile(id) {
    if(this.project.version===1){if(id!=='main')throw new Error('Unknown source file.');return this.project;}
    const entry=this.#entries.get(this.#current);entry.store.edit({activeFileId:id});
    this.#emit('file-activate');return this.project;
  }
  updateWorkspace(files, {entryFileId=this.project.entryFileId||'main',activeFileId=this.project.activeFileId||'main'}={}) {
    return this.edit({files,entryFileId,activeFileId});
  }
  // Establish a fetched default without a fictitious save or overwriting edits.
  initializeSource(source) {
    const entry = this.#entries.get(this.#current);
    // A workspace may have an intentionally empty entry or a dependency open.
    // Automatic examples only initialize untouched legacy single-file defaults.
    if (entry.store.snapshot.version !== 1 || entry.store.dirty || entry.store.snapshot.source !== '' || this.#pending || this.#saving) return false;
    const project = validatedClone({...entry.store.snapshot, source});
    entry.store.replace(project);
    entry.baseline = entry.store.snapshot;
    entry.revision++;
    this.#emit('initialize');
    return true;
  }
  #switch(target) {
    this.#current = target;
    this.#pending = null;
    this.#emit('switch');
    return { status: 'switched', switched: true, current: target, requiresConfirmation: false };
  }
  requestSwitch(target) {
    validMachine(target);
    this.#intent++;
    this.#pending = null;
    if (target === this.#current) {
      this.#emit('cancel');
      return { status: 'unchanged', switched: false, requiresConfirmation: false };
    }
    if (!this.dirty) return this.#switch(target);
    this.#pending = { from: this.#current, target, id: this.#intent };
    this.#emit('confirmation');
    return { status: 'confirmation-required', switched: false, requiresConfirmation: true,
      ...this.pendingSwitch };
  }
  async resolveSwitch(action) {
    if (!['cancel', 'discard', 'save'].includes(action)) throw new Error('Unknown switch action');
    const pending = this.#pending;
    if (!pending) return { status: 'no-pending-switch', switched: false };
    if (action === 'cancel') {
      this.#intent++;
      this.#pending = null;
      this.#emit('cancel');
      return { status: 'cancelled', switched: false };
    }
    if (action === 'discard') {
      const entry = this.#entries.get(this.#current);
      entry.store.replace(entry.baseline);
      entry.revision++;
      this.#intent++;
      return this.#switch(pending.target);
    }
    const result = await this.save();
    if (result.status !== 'saved') return { ...result, switched: false };
    if (this.#pending?.id !== pending.id || this.#intent !== pending.id ||
        this.#current !== pending.from || this.dirty) {
      return { status: 'superseded', switched: false };
    }
    return this.#switch(pending.target);
  }
  async save() {
    if (this.#saving) return { status: 'busy', switched: false };
    if (!this.#persistence || typeof this.#persistence.save !== 'function') {
      return { status: 'failed', error: new Error('No project persistence adapter configured') };
    }
    const machine = this.#current;
    const entry = this.#entries.get(machine);
    const snapshot = entry.store.snapshot;
    const revision = entry.revision;
    const intent = this.#intent;
    const id = ++this.#saveId;
    this.#saving = id;
    this.#emit('save-start');
    try {
      const result = await this.#persistence.save(snapshot);
      if (result === false || result?.cancelled === true || result?.status === 'cancelled') {
        return { status: 'cancelled', project: snapshot };
      }
      if (entry.revision !== revision || this.#intent !== intent || this.#current !== machine) {
        return { status: 'superseded', project: snapshot };
      }
      if (!entry.store.markSaved(snapshot)) return { status: 'superseded', project: snapshot };
      entry.baseline = entry.store.snapshot;
      return { status: 'saved', project: entry.store.snapshot };
    } catch (error) {
      return { status: error?.name === 'AbortError' ? 'cancelled' : 'failed', error };
    } finally {
      if (this.#saving === id) this.#saving = null;
      this.#emit('save-end');
    }
  }
  // A load never silently destroys edits in either the departing or destination
  // project. Call with discard:true only after an explicit user decision.
  load(value, { discard = false } = {}) {
    const project = validatedClone(value); // Validate before touching any state.
    const entry = this.#entries.get(project.machineId);
    if (!discard && (this.dirty || entry.store.dirty)) {
      return { status: 'confirmation-required', requiresConfirmation: true, loaded: false };
    }
    if (discard && this.#current !== project.machineId && this.dirty) {
      const departing = this.#entries.get(this.#current);
      departing.store.replace(departing.baseline);
      departing.revision++;
    }
    this.#intent++;
    this.#pending = null;
    entry.store.replace(project);
    entry.baseline = entry.store.snapshot;
    entry.revision++;
    this.#current = project.machineId;
    this.#emit('load');
    return { status: 'loaded', loaded: true, requiresConfirmation: false, project: this.project };
  }
}

export const createRoomController = options => new RoomController(options);
export default createRoomController;
