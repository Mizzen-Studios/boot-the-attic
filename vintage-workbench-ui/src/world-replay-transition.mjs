/**
 * @typedef {0 | 1 | 2 | 3} CellValue
 * Cell contents: 0 floor, 1 wall, 2 signal, 3 exit.
 */

/**
 * @typedef {'left' | 'right' | 'up' | 'down'} Direction
 */

/**
 * @typedef {Readonly<{
 *   step: number,
 *   direction: Direction | null,
 *   frame: number,
 *   expectedValue: CellValue,
 *   observedValue: CellValue,
 *   position: number,
 *   remaining: number,
 *   won: 0 | 1
 * }>} WorldCellCheckpoint
 */

/**
 * @typedef {Readonly<{
 *   before: WorldCellCheckpoint,
 *   after: WorldCellCheckpoint
 * }>} ObservedTransition
 */

/**
 * Finds the first pair of adjacent checkpoints whose observedValue differs.
 * Only observedValue is compared; expectedValue is ignored.
 *
 * @param {readonly WorldCellCheckpoint[]} checkpoints Ordered checkpoints.
 * @returns {ObservedTransition | null} The original adjacent checkpoints, or null if the observed value never changes.
 */
export function findFirstObservedTransition(checkpoints) {
  for (let i = 1; i < checkpoints.length; i += 1) {
    const before = checkpoints[i - 1];
    const after = checkpoints[i];
    if (before.observedValue !== after.observedValue) {
      return { before, after };
    }
  }
  return null;
}
