// Test-only functional phases. These are not product build latency promises.
export const NATIVE_STAGES = Object.freeze([
  'prepare-source', 'compile-blank', 'compile-drawing', 'baseline-frames',
  'palette-1', 'palette-2', 'palette-3', 'verify-controls-and-reimport', 'cleanup',
]);
export const DRAWING_NAMES = Object.freeze([
  'asymmetric spark', 'edges and transparent holes', 'deterministic scattered pixels',
]);
export const STAGE_TIMEOUT_MS = 30000;
