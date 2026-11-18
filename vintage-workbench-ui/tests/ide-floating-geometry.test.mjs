import test from 'node:test';
import assert from 'node:assert/strict';
import {fitWindow,readLayout} from '../src/ide-floating-windows.mjs';
test('every viewport keeps the entire window reachable without changing preferred geometry',()=>{
 const preferred={x:900,y:700,width:600,height:500};
 for(const width of [0,120,400,1100])for(const height of [0,100,300,700]){
  const area={x:56,y:44,width,height},r=fitWindow(preferred,area);
  assert(r.x>=area.x&&r.y>=area.y);assert(r.x+r.width<=area.x+width);assert(r.y+r.height<=area.y+height);
 }
 assert.deepEqual(preferred,{x:900,y:700,width:600,height:500});
});
test('layout decoding rejects malformed, foreign, non-finite and oversized data',()=>{
 for(const raw of [null,'no','null','[]','{}',JSON.stringify({version:2,panes:{}}),' '.repeat(20000)])assert.deepEqual(readLayout(raw,['kiroPanel']),{});
 const good={floating:true,x:80,y:60,width:400,height:300};
 assert.deepEqual(readLayout(JSON.stringify({version:1,panes:{kiroPanel:good,unknown:good}}),['kiroPanel']),{kiroPanel:good});
 for(const value of [-1,null,'300',10001])for(const key of ['x','y','width','height'])
  assert.deepEqual(readLayout(JSON.stringify({version:1,panes:{kiroPanel:{...good,[key]:value}}}),['kiroPanel']),{});
 assert.deepEqual(readLayout('{"version":1,"panes":{"kiroPanel":{"floating":true,"x":1e400,"y":0,"width":400,"height":300}}}',['kiroPanel']),{});
});

import {resizeWindow,rankWindows,MAX_FLOATING_WINDOWS} from '../src/ide-window-geometry.mjs';
test('right and bottom resize clamp size without shifting the fitted anchor',()=>{
 const area={x:56,y:44,width:900,height:600},original={x:400,y:300,width:460,height:300};
 assert.deepEqual(resizeWindow(original,area,500,500),{x:400,y:300,width:556,height:344});
 assert.deepEqual(resizeWindow(original,area,-500,-500),{x:400,y:300,width:280,height:200});
 assert.deepEqual(original,{x:400,y:300,width:460,height:300});
});
test('anchored resize stays finite and reachable in empty or narrow viewports',()=>{
 const original={x:900,y:700,width:600,height:500};
 for(const width of [0,1,120,400,1100])for(const height of [0,1,100,300,700])for(const delta of [-1000,1000]){
  const area={x:56,y:44,width,height},anchor=fitWindow(original,area),next=resizeWindow(original,area,delta,delta);
  assert.equal(next.x,anchor.x);assert.equal(next.y,anchor.y);assert(Object.values(next).every(Number.isFinite));
  assert(next.width>=0&&next.height>=0);assert(next.x+next.width<=area.x+width);assert(next.y+next.height<=area.y+height);
 }
});
test('MRU ranks preserve all visible relative order and drop hidden panes without mutating input',()=>{
 const order=['closed','C','A','B'],visible=['A','B','C'];
 assert.deepEqual(rankWindows(order,visible),[{id:'C',zIndex:7},{id:'A',zIndex:8},{id:'B',zIndex:9}]);
 assert.deepEqual(rankWindows(order,['A','C']),[{id:'C',zIndex:7},{id:'A',zIndex:8}]);
 assert.deepEqual(order,['closed','C','A','B']);assert.deepEqual(visible,['A','B','C']);
});
test('visible ranks deduplicate identities and never exceed the reserved layer band',()=>{
 const ids=Array.from({length:MAX_FLOATING_WINDOWS},(_,i)=>String(i)),ranks=rankWindows([],ids);
 assert.deepEqual(ranks.map(x=>x.zIndex),[7,8,9,10,11,12,13]);
 assert.deepEqual(rankWindows(['A','A'],['A','A']),[{id:'A',zIndex:7}]);
 assert.throws(()=>rankWindows([],ids.concat('extra')),RangeError);
});
