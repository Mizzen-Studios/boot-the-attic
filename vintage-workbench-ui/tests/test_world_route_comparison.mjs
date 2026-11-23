import test from 'node:test';
import assert from 'node:assert/strict';
import {compareWorldRoutes} from '../src/world-route-comparison.mjs';

test('comparison captures the route and copies media before asynchronous boot',async()=>{
 const media=new Uint8Array([4,5]);
 const route=['right','right','down'];
 const seen=[],disposed=[];
 const promise=compareWorldRoutes({media,route,attempt:2,alternate:'left',cell:1,adapter:{
   async boot(cartridge){
     const lane={media:[...cartridge],moves:[]};seen.push(lane);
     await Promise.resolve();
     cartridge[0]=0;
     return {move:direction=>lane.moves.push(direction),read:()=>({tile:2,position:0,remaining:2}),dispose:()=>disposed.push(lane)};
   },
 }});
 media[1]=8;route[0]='up';
 const result=await promise;
 assert.deepEqual(seen,[{media:[4,5],moves:['right','right']},{media:[4,5],moves:['right','left']}]);
 assert.deepEqual(disposed,seen);
 assert.deepEqual(result.baseline.reading,result.alternate.reading);
});

test('invalid emulator reading rejects instead of returning partial results',async()=>{
 let boots=0, disposals=0;
 await assert.rejects(compareWorldRoutes({media:new Uint8Array([9]),route:['right'],attempt:1,alternate:'left',cell:0,adapter:{
   async boot(){
     const lane=++boots;
     return {move(){},read:()=>({tile:lane===1?0:4,position:0,remaining:0}),dispose(){disposals++;}};
   },
 }}),/valid map reading/);
 assert.equal(boots,2);
 assert.equal(disposals,2);
});
