import test from 'node:test';
import assert from 'node:assert/strict';
import {SnapshotHistory} from '../src/snapshot-history.mjs';
const copy = value => ({tiles:value.tiles.slice(),start:value.start});

test('history owns initial, recorded and restored snapshots',()=>{
  const initial={tiles:[0,1],start:0}, next={tiles:[2,3],start:1};
  const history=new SnapshotHistory(initial,copy);initial.tiles[0]=99;
  history.record(next);next.tiles[0]=99;
  const undone=history.move(-1);assert.deepEqual(undone,{tiles:[0,1],start:0});
  undone.tiles[0]=88;
  const redone=history.move(1);assert.deepEqual(redone,{tiles:[2,3],start:1});redone.start=99;
  assert.deepEqual(history.move(-1),{tiles:[0,1],start:0});
  assert.deepEqual(history.move(1),{tiles:[2,3],start:1});
});
test('editing after undo discards only the abandoned redo branch',()=>{
  const h=new SnapshotHistory([0],v=>v.slice());h.record([1]);h.record([2]);
  assert.deepEqual(h.move(-1),[1]);h.record([3]);assert.equal(h.canRedo,false);assert.equal(h.move(1),null);
  assert.deepEqual(h.move(-1),[1]);assert.deepEqual(h.move(-1),[0]);assert.equal(h.move(-1),null);
  assert.equal(h.canUndo,false);assert.equal(h.canRedo,true);assert.deepEqual(h.move(1),[1]);assert.deepEqual(h.move(1),[3]);
});
test('default capacity retains exactly the newest100 snapshots across repeated edits',()=>{
  const h=new SnapshotHistory(0,v=>v);for(let i=1;i<=150;i++)h.record(i);
  const recovered=[];while(h.canUndo)recovered.push(h.move(-1));
  assert.equal(recovered.length,99);assert.equal(recovered[0],149);assert.equal(recovered.at(-1),51);assert.equal(h.move(-1),null);
  for(let i=52;i<=150;i++)assert.equal(h.move(1),i);assert.equal(h.move(1),null);
});
test('capacity applies after branching and supports a single retained snapshot',()=>{
  const h=new SnapshotHistory(0,v=>v,3);h.record(1);h.record(2);h.move(-1);h.record(3);h.record(4);
  assert.equal(h.move(-1),3);assert.equal(h.move(-1),1);assert.equal(h.move(-1),null);
  const single=new SnapshotHistory([0],v=>v.slice(),1);single.record([1]);assert.equal(single.canUndo,false);assert.equal(single.canRedo,false);
});
test('failed snapshot copies leave the cursor and existing redo branch untouched',()=>{
  let fail=false;const h=new SnapshotHistory([0],v=>{if(fail)throw Error('copy failed');return v.slice();});h.record([1]);h.record([2]);
  h.move(-1);fail=true;assert.throws(()=>h.record([3]),/copy failed/);assert.equal(h.canRedo,true);
  assert.throws(()=>h.move(-1),/copy failed/);assert.equal(h.canUndo,true);fail=false;
  assert.deepEqual(h.move(1),[2]);assert.deepEqual(h.move(-1),[1]);assert.deepEqual(h.move(-1),[0]);
});
test('invalid history configuration and directions do not silently move state',()=>{
  for(const limit of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>new SnapshotHistory(0,v=>v,limit),RangeError);
  const h=new SnapshotHistory(0,v=>v);h.record(1);assert.throws(()=>h.move(0),RangeError);assert.equal(h.move(-1),0);
});
