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
