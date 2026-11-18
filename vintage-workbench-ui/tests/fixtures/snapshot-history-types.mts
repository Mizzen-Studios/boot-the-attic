import {SnapshotHistory} from '../../src/snapshot-history.mjs';
const pixels=new SnapshotHistory<number[]>([0,1],value=>value.slice());
pixels.record([2,3]);const previous=pixels.move(-1);if(previous!==null)previous[0]=3;
const map=new SnapshotHistory({tiles:[0,1],start:0},value=>({tiles:value.tiles.slice(),start:value.start}));
map.record({tiles:[1,0],start:1});const canUndo:boolean=map.canUndo;
void canUndo;
