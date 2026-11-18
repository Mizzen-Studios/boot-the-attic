/**
 * Bounded snapshots shared by drawing editors. Callers decide whether an edit
 * is meaningful; this class owns history branching and snapshot copies only.
 * The clone callback must return an independent copy of mutable values.
 * @template T
 */
export class SnapshotHistory {
  /** @type {T[]} */
  #entries;
  #index = 0;
  /** @type {(value: T) => T} */
  #clone;
  /** @type {number} */
  #limit;

  /**
   * @param {T} initial
   * @param {(value: T) => T} clone
   * @param {number} [limit=100] Maximum retained snapshots, including current.
   */
  constructor(initial, clone, limit = 100) {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('History limit must be a positive safe integer.');
    this.#clone = clone;
    this.#limit = limit;
    this.#entries = [clone(initial)];
  }

  get canUndo() { return this.#index > 0; }
  get canRedo() { return this.#index < this.#entries.length - 1; }

  /** @param {T} value */
  record(value) {
    // Copy before changing the branch so failed capture leaves history intact.
    const captured = this.#clone(value);
    this.#entries.splice(this.#index + 1);
    this.#entries.push(captured);
    if (this.#entries.length > this.#limit) this.#entries.shift();
    this.#index = this.#entries.length - 1;
  }

  /** @param {-1 | 1} direction @returns {T | null} */
  move(direction) {
    if (direction !== -1 && direction !== 1) throw new RangeError('History direction must be -1 or 1.');
    const next = this.#index + direction;
    if (next < 0 || next >= this.#entries.length) return null;
    // Returning a copy prevents editing a restored drawing from altering redo.
    const restored = this.#clone(this.#entries[next]);
    this.#index = next;
    return restored;
  }
}
