import {SnapshotHistory} from '../../src/snapshot-history.mjs';
const pixels=new SnapshotHistory<number[]>([0],value=>value.slice());
pixels.record(['invalid']);
pixels.move(0);
new SnapshotHistory<number[]>([0],value=>value[0]);
