// Full synchronous mesh fixture API. The interactive room uses the per-board
// entry instead, so a first teardown never needs the other machines' assets.
import {prepareAllBoardMeshes} from './room-board-mesh-core.mjs';
export {buildBoardMesh} from './room-board-mesh-core.mjs';
await prepareAllBoardMeshes();
