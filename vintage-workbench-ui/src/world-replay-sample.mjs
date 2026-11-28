// Offline sample for "Try the sample": pure data, no imports. Tiles: 0 floor, 1 wall, 2 signal, 3 exit.
export const SAMPLE_REPLAY = Object.freeze({
 start: 17,
 route: Object.freeze(['down', 'right', 'right']),
 attempt: 3,
 alternate: 'up',
 cell: 19,
});

/** Fresh copies on every call, so a run can never alter the fixture or anything the user owns. */
export function createSampleReplayInput() {
 const tiles = Array.from({length: 192}, () => 1);
 for (const i of [17, 20, 33, 34]) tiles[i] = 0;
 tiles[18] = 3;
 tiles[19] = 2;
 tiles[35] = 2;
 return {
  world: {tiles, start: SAMPLE_REPLAY.start},
  pixels: Array.from({length: 64}, (_, i) => (i % 9 === 0 || i % 8 === 0 ? 3 : 0)),
  route: [...SAMPLE_REPLAY.route],
  attempt: SAMPLE_REPLAY.attempt,
  alternate: SAMPLE_REPLAY.alternate,
  cell: SAMPLE_REPLAY.cell,
 };
}
