// Independent bounded question-selection tests. The model chooses a question,
// never a verified answer. Native feedback and DOM safety belong to their own
// integration tests; no educational effectiveness is implied here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCellTransfer} from '../src/cell-transfer.mjs';
import {createWorld} from '../src/world-foundry-core.mjs';

const indices=()=>Array.from({length:192},(_,index)=>index);
const input=(overrides={})=>({world:createWorld(),route:['right','right','right','right'],seenCells:[37],previousCell:37,previousObservedValue:0,...overrides});
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
// Independent, minimal rule oracle. No call to the production playtest engine.
function finalTiles(world,route){
  const tiles=world.tiles.slice();let position=world.start,remaining=tiles.filter(value=>value===2).length,won=false;
  for(const direction of route){
    if(won)continue;const x=position%16,y=Math.floor(position/16),dx=direction==='left'?-1:direction==='right'?1:0,dy=direction==='up'?-1:direction==='down'?1:0;
    const nx=x+dx,ny=y+dy;if(nx<0||nx>=16||ny<0||ny>=12)continue;
    const next=ny*16+nx;if(tiles[next]===1||tiles[next]===3&&remaining>0)continue;
    position=next;if(tiles[next]===2){tiles[next]=0;remaining--;}else if(tiles[next]===3)won=true;
  }
  return tiles;
}
function referenceChoice(raw){
  const end=finalTiles(raw.world,raw.route),seen=new Set(raw.seenCells);
  for(const kind of [2,3,1,0])for(let index=0;index<192;index++)if(raw.world.tiles[index]===kind&&!seen.has(index)&&end[index]!==raw.previousObservedValue)return {cellIndex:index,step:raw.route.length};
  return null;
}

test('default collected-signal question selects uncollected signal 147 at the final attempt',()=>{
  const raw=input(),pick=chooseCellTransfer(raw);assert.deepEqual(pick,{cellIndex:147,step:4});assert.ok(Object.isFrozen(pick));assert.deepEqual(Reflect.ownKeys(pick),['cellIndex','step']);
  assert.equal(finalTiles(raw.world,raw.route)[pick.cellIndex],2);assert.equal(raw.previousObservedValue,0);
  assert.equal(Object.hasOwn(pick,'observedValue'),false);assert.equal(Object.hasOwn(pick,'expectedValue'),false);assert.equal(Object.hasOwn(pick,'score'),false);
});

test('after observed value 2, equal uncollected signals are excluded and exit 174 is selected, not signal 157',()=>{
  const raw=input({seenCells:[37,147],previousCell:147,previousObservedValue:2});assert.deepEqual(chooseCellTransfer(raw),{cellIndex:174,step:4});
});

test('selection preference uses starting tile kind but contrast uses final model byte',()=>{
  const raw=input({seenCells:[147],previousCell:147,previousObservedValue:2});assert.equal(raw.world.tiles[37],2);assert.equal(finalTiles(raw.world,raw.route)[37],0);
  assert.deepEqual(chooseCellTransfer(raw),{cellIndex:37,step:4});
});

test('only a question is returned and a caller cannot mutate it or later change it through input aliases',()=>{
  const raw=input(),before=structuredClone(raw),pick=chooseCellTransfer(raw);assert.deepEqual(raw,before);assert.throws(()=>{pick.cellIndex=0;},TypeError);
  raw.world.tiles.fill(0);raw.route.fill('left');raw.seenCells.push(147);raw.previousObservedValue=2;assert.deepEqual(pick,{cellIndex:147,step:4});
});

test('deeply frozen valid inputs are accepted without mutation',()=>{
  const raw=freeze(input()),before=structuredClone(raw);assert.deepEqual(chooseCellTransfer(raw),{cellIndex:147,step:4});assert.deepEqual(raw,before);
});

test('repeated calls and order of seen cells do not affect deterministic ranking',()=>{
  const raw=input({seenCells:[37,147,174,0],previousCell:37});const expected=chooseCellTransfer(raw);
  for(const seenCells of [raw.seenCells,[...raw.seenCells].reverse(),[147,0,37,174]])for(let i=0;i<4;i++)assert.deepEqual(chooseCellTransfer({...raw,seenCells}),expected);
});

test('previous observed byte may come from an earlier checkpoint without being treated as a final model answer',()=>{
  // Cell 37 is still signal at attempt 1 and floor at attempt 4. The helper only
  // compares the supplied previous byte with candidates at the new final step.
  const raw=input({previousObservedValue:2});assert.deepEqual(chooseCellTransfer(raw),{cellIndex:174,step:4});
});

test('all seen cells yields null without returning a previously revealed cell',()=>{
  assert.equal(chooseCellTransfer(input({seenCells:indices()})),null);
});

test('no contrasting untraced cell yields null even while an equal-valued cell is untraced',()=>{
  // Explicit original-proposal contract: null means contrast exhaustion, not
  // necessarily that every cell was already traced.
  const raw=input({seenCells:indices().filter(index=>index!==0),previousCell:1,previousObservedValue:1});assert.equal(raw.world.tiles[0],1);assert.equal(chooseCellTransfer(raw),null);
});

test('either endpoint cell is eligible when it is the only untraced contrasting cell',()=>{
  for(const cellIndex of [0,191])assert.deepEqual(chooseCellTransfer(input({seenCells:indices().filter(index=>index!==cellIndex)})),{cellIndex,step:4});
});

test('route bounds 1 and 256 use final attempt count even when moves are blocked',()=>{
  for(const length of [1,256]){
    const raw=input({route:Array(length).fill('left'),seenCells:[33],previousCell:33,previousObservedValue:0});assert.deepEqual(chooseCellTransfer(raw),{cellIndex:37,step:length});
  }
});

test('independent model oracle agrees across bounded routes, previous bytes and exclusion patterns',()=>{
  const worlds=[createWorld(),(()=>{const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;tiles[0]=1;return {tiles,start:17};})()];
  const routes=[['left'],['up'],['right','right'],['right','right','right','down'],['up','left','down','right'],Array(256).fill('right'),Array.from({length:31},(_,i)=>['up','down','left','right'][i%4])];
  for(const world of worlds)for(const route of routes)for(const previousObservedValue of [0,1,2,3])for(const seenCells of [[world.start],[world.start,18,19],indices().filter(i=>i%7!==0||i===world.start)]){
    const unique=[...new Set(seenCells)],raw=input({world,route,seenCells:unique,previousCell:world.start,previousObservedValue}),pick=chooseCellTransfer(raw);
    assert.deepEqual(pick,referenceChoice(raw));if(pick){assert.equal(unique.includes(pick.cellIndex),false);assert.equal(pick.step,route.length);assert.notEqual(finalTiles(world,route)[pick.cellIndex],previousObservedValue);}
  }
});

test('non-record inputs are rejected without coercion',()=>{
  for(const raw of [null,undefined,0,'input',[],new Date(),()=>{}])assert.throws(()=>chooseCellTransfer(raw));
});

for(const [name,mutate]of [
  ['outer extra field',r=>{r.answer=0;}],['outer symbol',r=>{r[Symbol('x')]=0;}],['hidden outer extra',r=>Object.defineProperty(r,'extra',{value:0})],
  ['missing field',r=>delete r.previousCell],['nonenumerable field',r=>Object.defineProperty(r,'route',{enumerable:false})],
  ['null prototype',r=>Object.setPrototypeOf(r,null)],['custom prototype',r=>Object.setPrototypeOf(r,{})],
  ['world extra field',r=>{r.world.answer=0;}],['world symbol',r=>{r.world[Symbol('x')]=0;}],
  ['world null prototype',r=>Object.setPrototypeOf(r.world,null)],['missing start',r=>delete r.world.start],
  ['world missing',r=>{r.world=null;}],['world array',r=>{r.world=[];}],
])test('rejects '+name,()=>{const raw=input();mutate(raw);assert.throws(()=>chooseCellTransfer(raw));});

for(const field of ['world.tiles','route','seenCells'])test('rejects nonordinary, sparse, accessor and extra-key arrays at '+field,()=>{
  const locate=raw=>field==='world.tiles'?[raw.world,'tiles']:[raw,field];
  for(const mutate of [
    value=>{delete value[0];},value=>{value.extra=1;},value=>{value[Symbol('x')]=1;},value=>Object.defineProperty(value,'0',{enumerable:false}),
    value=>Object.setPrototypeOf(value,Object.create(Array.prototype)),value=>Object.setPrototypeOf(value,null),
  ]){const raw=input(),[owner,key]=locate(raw);mutate(owner[key]);assert.throws(()=>chooseCellTransfer(raw));}
  for(const replacement of [null,undefined,{},'array',new Uint8Array(192)]){const raw=input(),[owner,key]=locate(raw);owner[key]=replacement;assert.throws(()=>chooseCellTransfer(raw));}
  const raw=input(),[owner,key]=locate(raw);let reads=0;Object.defineProperty(owner[key],'0',{enumerable:true,get(){reads++;throw Error('array getter executed');}});assert.throws(()=>chooseCellTransfer(raw));assert.equal(reads,0);
});

test('bounds are checked before reading any oversize array entries',()=>{
  for(const [field,length]of [['tiles',193],['route',257],['seenCells',193]]){
    const raw=input(),values=Array(length).fill(0);let reads=0;Object.defineProperty(values,'0',{enumerable:true,get(){reads++;throw Error('oversize getter executed');}});
    if(field==='tiles')raw.world.tiles=values;else raw[field]=values;assert.throws(()=>chooseCellTransfer(raw));assert.equal(reads,0);
  }
});

test('all accessed ordinary-record getters are rejected without invocation',()=>{
  for(const [where,key]of [['input','world'],['input','route'],['input','seenCells'],['input','previousCell'],['input','previousObservedValue'],['world','tiles'],['world','start']]){
    const raw=input(),owner=where==='input'?raw:raw.world;let reads=0;Object.defineProperty(owner,key,{enumerable:true,get(){reads++;throw Error('record getter executed');}});
    assert.throws(()=>chooseCellTransfer(raw));assert.equal(reads,0,where+'.'+key);
  }
});

for(const [name,mutate]of [
  ['short map',r=>r.world.tiles.pop()],['empty map',r=>{r.world.tiles=[];}],['empty route',r=>{r.route=[];}],
  ['empty seen cells',r=>{r.seenCells=[];}],['duplicate seen cell',r=>r.seenCells.push(37)],
  ['previous cell absent',r=>{r.previousCell=38;}],['start on signal',r=>{r.world.start=37;}],['start on wall',r=>{r.world.start=0;}],['start on exit',r=>{r.world.start=174;}],
  ['no exit',r=>{r.world.tiles[174]=0;}],['multiple exits',r=>{r.world.tiles[173]=3;}],
  ['no signals',r=>{r.world.tiles=r.world.tiles.map(v=>v===2?0:v);}],
  ['17 signals',r=>{let count=r.world.tiles.filter(v=>v===2).length;for(let i=0;i<192&&count<17;i++)if(i!==r.world.start&&r.world.tiles[i]===0){r.world.tiles[i]=2;count++;}}],
  ['unreachable signal',r=>{for(const i of [146,148,131,163])r.world.tiles[i]=1;}],
  ['unreachable exit',r=>{for(const i of [173,175,158,190])r.world.tiles[i]=1;}],
])test('rejects invalid semantic input: '+name,()=>{const raw=input();mutate(raw);assert.throws(()=>chooseCellTransfer(raw));});

for(const field of ['start','tile','previousCell','seenCell'])test('rejects malformed cell/index numeric data for '+field,()=>{
  const values=field==='tile'?[-1,-0,4,0.5,'0',NaN,Infinity,null,undefined]:[-1,-0,192,1.5,'37',NaN,Infinity,null,undefined];
  for(const value of values){const raw=input();if(field==='start')raw.world.start=value;else if(field==='tile')raw.world.tiles[17]=value;else if(field==='seenCell')raw.seenCells=[37,value];else raw.previousCell=value;assert.throws(()=>chooseCellTransfer(raw),undefined,`${field} ${String(value)}`);}
});

test('rejects malformed previous observed bytes',()=>{
  for(const value of [-1,-0,4,0.5,'0',NaN,Infinity,null,undefined])assert.throws(()=>chooseCellTransfer(input({previousObservedValue:value})));
});

test('rejects malformed route entries without normalization or coercion',()=>{
  for(const direction of ['Up','RIGHT','left ',' right','right\n','',0,null,undefined,{},new String('right')])assert.throws(()=>chooseCellTransfer(input({route:[direction]})));
});
