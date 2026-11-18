import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReplayProgress} from '../src/replay-progress.mjs';

test('progress parser accepts bounded stages and returns only the typed progress fields',()=>{
 for(const stage of ['compile','replay','complete'])for(const step of [0,2]){
  const input={stage,step,total:2,untrusted:'not forwarded'};
  assert.deepEqual(parseReplayProgress(input,2,'Invalid.'),{stage,step,total:2});
 }
});
test('malformed worker progress fails before reaching the consumer',()=>{
 for(const value of [null,undefined,1,'compile',[],{},
  {stage:'unknown',step:0,total:2},{stage:'compile',step:'0',total:2},
  {stage:'compile',step:-1,total:2},{stage:'compile',step:3,total:2},
  {stage:'compile',step:0.5,total:2},{stage:'compile',step:NaN,total:2},
  {stage:'compile',step:Infinity,total:2},{stage:'compile',step:0,total:'2'},
  {stage:'compile',step:0,total:1}])assert.throws(()=>parseReplayProgress(value,2,'Invalid native replay progress.'),/^Error: Invalid native replay progress\.$/);
});
