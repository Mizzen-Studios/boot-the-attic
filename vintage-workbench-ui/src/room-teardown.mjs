import { TEARDOWN_SPECS, createTeardownBuilder } from './room-teardown-load.mjs';
import { MACHINE_MODULES } from './room-teardown-entry.mjs';
import { prepareAllBoardMeshes } from './room-board-mesh-core.mjs';

// The complete catalog: every machine's spec and builders. The room scene does not
// import this module; it loads one machine at a time through room-teardown-load.mjs.
// This entry point is for the flat catalog and any caller that needs every machine.
export { BOARD_PHOTOS, BOARD_REFERENCES } from './room-board-photos.mjs';
export { buildTeardownTools } from './room-teardown-tools.mjs';

// All modules load in parallel before this module finishes evaluating, so
// buildTeardownBoard stays synchronous for every machine.
const [, ...loaded]=await Promise.all([
  prepareAllBoardMeshes(),
  ...Object.values(MACHINE_MODULES).map(load=>Promise.all(load())),
]);
const modules=Object.assign({},...loaded.flat());

/** Chip explanations for the photographed board revisions. */
export const TEARDOWNS = Object.fromEntries(Object.entries(TEARDOWN_SPECS).map(([id,spec])=>[id,spec(modules)]));

export const buildTeardownBoard = createTeardownBuilder(TEARDOWNS,modules);
