// Independent test oracle. No production repair, playtest, path or proof imports.
export const WIDTH = 16, HEIGHT = 12, SIZE = WIDTH * HEIGHT;
export const copyWorld = world => ({ tiles: [...world.tiles], start: world.start });

export function neighbours(position) {
  const x = position % WIDTH, y = Math.floor(position / WIDTH), next = [];
  if (x > 0) next.push(['left', position - 1]);
  if (x < WIDTH - 1) next.push(['right', position + 1]);
  if (y > 0) next.push(['up', position - WIDTH]);
  if (y < HEIGHT - 1) next.push(['down', position + WIDTH]);
  return next;
}

// A locked exit is NOT traversable before collecting every distinct signal.
// State-space BFS intentionally searches (position, mask), not just position.
export function findWinningRoute(world) {
  const signals = world.tiles.flatMap((tile, index) => tile === 2 ? [index] : []);
  if (signals.length > 16) throw new Error('Test oracle supports at most 16 signals.');
  const bits = new Map(signals.map((index, bit) => [index, 1 << bit]));
  const all = (1 << signals.length) - 1;
  const initial = world.start, queue = [initial], previous = new Map([[initial, null]]);
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head], position = key % SIZE, mask = Math.floor(key / SIZE);
    if (world.tiles[position] === 3 && mask === all) {
      const route = [];
      for (let cursor = key; previous.get(cursor) !== null;) {
        const [parent, direction] = previous.get(cursor);
        route.push(direction); cursor = parent;
      }
      return route.reverse();
    }
    for (const [direction, target] of neighbours(position)) {
      const tile = world.tiles[target];
      if (tile === 1 || (tile === 3 && mask !== all)) continue;
      const nextMask = mask | (bits.get(target) || 0), next = nextMask * SIZE + target;
      if (previous.has(next)) continue;
      previous.set(next, [key, direction]); queue.push(next);
    }
  }
  return null;
}

// Enumerates every possible wall removal rather than consulting generated hints.
export function enumerateRepairs(challenge) {
  return challenge.world.tiles.flatMap((tile, index) => {
    if (tile !== 1) return [];
    const world = copyWorld(challenge.world); world.tiles[index] = 0;
    return [{ index, world, route: findWinningRoute(world) }];
  });
}

// A separately implemented transition model produces every expected RAM state.
// This oracle neither calls the production playtest nor trusts receipt fields.
export function independentCheckpoints(world, route) {
  const tiles = [...world.tiles];
  let position = world.start, remaining = tiles.filter(tile => tile === 2).length, won = 0;
  const snapshot = () => ({ position, remaining, won, tiles: [...tiles] });
  const checkpoints = [snapshot()];
  for (const direction of route) {
    if (!['up', 'down', 'left', 'right'].includes(direction)) throw new Error('Unknown test direction.');
    const target = neighbours(position).find(([name]) => name === direction)?.[1];
    if (!won && target !== undefined && tiles[target] !== 1 && !(tiles[target] === 3 && remaining)) {
      position = target;
      if (tiles[target] === 2) { tiles[target] = 0; remaining--; }
      else if (tiles[target] === 3) won = 1;
    }
    checkpoints.push(snapshot());
  }
  return checkpoints;
}

export function connectedComponents(world) {
  const pending = new Set(world.tiles.flatMap((tile, index) => tile !== 1 ? [index] : []));
  const components = [];
  while (pending.size) {
    const start = pending.values().next().value, queue = [start]; pending.delete(start);
    for (let head = 0; head < queue.length; head++) {
      for (const [, next] of neighbours(queue[head])) if (pending.delete(next)) queue.push(next);
    }
    components.push(queue);
  }
  return components;
}
