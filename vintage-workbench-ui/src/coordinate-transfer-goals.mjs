// Safe goals preserve the checkerboard phase and keep both boxes in view.
export const TRANSFER_GOALS = Object.freeze([
  Object.freeze({ id: 'south-east', oamX: 112, oamY: 104, screenX: 104, screenY: 88 }),
  Object.freeze({ id: 'south-west', oamX:  48, oamY: 104, screenX:  40, screenY: 88 }),
  Object.freeze({ id: 'north-east', oamX: 112, oamY:  40, screenX: 104, screenY: 24 }),
]);
