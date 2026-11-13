import { validateWorld } from './world-foundry-core.mjs';

export function createWorldPlaytest(world) {
  // Validate and capture the initial world. validateWorld throws on invalid input.
  const validated = validateWorld(world);

  // Capture the original tiles and start immutably.
  const originalTiles = Object.freeze(validated.tiles.slice());
  const originalStart = validated.start;

  // Count total signals from the original map.
  const totalSignals = originalTiles.reduce((n, t) => n + (t === 2 ? 1 : 0), 0);

  // Mutable engine state.
  let currentTiles = originalTiles.slice();
  let position = originalStart;
  let remaining = totalSignals;
  let moves = 0;
  let won = false;

  // Build a deeply frozen snapshot of the current state.
  function buildSnapshot(event) {
    return Object.freeze({
      tiles: Object.freeze(currentTiles.slice()),
      start: originalStart,
      position,
      remaining,
      total: totalSignals,
      moves,
      won,
      event
    });
  }

  function move(direction) {
    // Reject non-string or unrecognised direction before any state mutation.
    if (typeof direction !== 'string' ||
        (direction !== 'up' && direction !== 'down' &&
         direction !== 'left' && direction !== 'right')) {
      throw new TypeError('Direction must be one of: up, down, left, right.');
    }

    // After victory, any valid direction is frozen.
    if (won) {
      return buildSnapshot('finished');
    }

    const x = position % 16;
    const y = Math.floor(position / 16);

    let nx = x;
    let ny = y;

    if (direction === 'up')    ny -= 1;
    if (direction === 'down')  ny += 1;
    if (direction === 'left')  nx -= 1;
    if (direction === 'right') nx += 1;

    // Boundary check — rows must not wrap.
    if (nx < 0 || nx > 15 || ny < 0 || ny > 11) {
      return buildSnapshot('edge');
    }

    const next = ny * 16 + nx;
    const tile = currentTiles[next];

    if (tile === 1) {
      return buildSnapshot('wall');
    }

    if (tile === 3) {
      // Exit is locked until all signals are collected.
      if (remaining > 0) {
        return buildSnapshot('locked');
      }
      // All signals collected — enter the exit.
      moves += 1;
      position = next;
      won = true;
      return buildSnapshot('won');
    }

    // Floor or signal — move is valid.
    moves += 1;
    position = next;

    if (tile === 2) {
      // Collect the signal — replace with floor.
      currentTiles[next] = 0;
      remaining -= 1;
      return buildSnapshot('collected');
    }

    // Plain floor step.
    return buildSnapshot('moved');
  }

  function reset() {
    currentTiles = originalTiles.slice();
    position = originalStart;
    remaining = totalSignals;
    moves = 0;
    won = false;
    return buildSnapshot('ready');
  }

  function snapshot() {
    return buildSnapshot(won ? 'won' : moves === 0 ? 'ready' : 'moved');
  }

  // Return initial ready snapshot indirectly via reset logic to keep DRY,
  // but expose only the three required methods.
  // We set state to initial above already, so just return the object.
  return { move, reset, snapshot };
}
