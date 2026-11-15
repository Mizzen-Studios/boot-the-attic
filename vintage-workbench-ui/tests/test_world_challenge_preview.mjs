// Independent read-only challenge preview tests. DOM doubles establish bounded
// data/rendering contracts, not real-browser visual or native execution results.
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeWorldChallengePreview,createWorldChallengePreview} from '../src/world-challenge-preview.mjs';
import {createWorldChallenge,serializeWorldChallenge} from '../src/world-challenge.mjs';

const SVG_NS='http://www.w3.org/2000/svg';
function input(){
  const tiles=Array(192).fill(1);tiles[0]=0;tiles[1]=2;tiles[16]=3;
  return {title:'All route outcomes',world:{tiles,start:0},pixels:Array.from({length:64},(_,i)=>i%4),route:['up','down','right','right','left','down']};
}
const capsule=()=>createWorldChallenge(input());
class Element{
  constructor(doc,tag,namespaceURI=null){this.doc=doc;this.tagName=tag.toUpperCase();this.namespaceURI=namespaceURI;this.children=[];this.parentNode=null;this.attrs={};this.listeners={};this._text='';this.className='';this.hidden=false;this.dataset={};}
  append(...nodes){for(const node of nodes){assert.ok(node instanceof Element,'Render uses DOM nodes, not markup strings');this.children.push(node);node.parentNode=this;}}
  appendChild(node){this.append(node);return node;}
  replaceChildren(...nodes){for(const child of this.children)child.parentNode=null;this.children=[];this._text='';this.append(...nodes);}
  set textContent(value){this._text=String(value);for(const child of this.children)child.parentNode=null;this.children=[];}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
  setAttribute(key,value){this.attrs[key]=String(value);}
  getAttribute(key){return this.attrs[key]??null;}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  focus(){this.doc.focusCalls++;}
  set innerHTML(_){throw Error('Preview must never interpret HTML');}
  insertAdjacentHTML(){throw Error('Preview must never interpret HTML');}
  getContext(){throw Error('SVG preview must not start a canvas/native renderer');}
}
function document(){
  return {created:[],focusCalls:0,createElement(tag){const node=new Element(this,tag);this.created.push(node);return node;},createElementNS(namespace,tag){assert.equal(namespace,SVG_NS);const node=new Element(this,tag,namespace);this.created.push(node);return node;}};
}
const nodes=root=>{const out=[];const visit=n=>{out.push(n);n.children.forEach(visit);};visit(root);return out;};
const render=value=>{const doc=document(),root=createWorldChallengePreview({document:doc,capsule:value});return {doc,root,all:nodes(root)};};
const frozenGraph=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value),'Every derived data object/array must be frozen');for(const child of Object.values(value))frozenGraph(child);}};

test('derived preview is deterministic, deeply immutable and leaves caller data unchanged',()=>{
  const source=input(),before=structuredClone(source),a=describeWorldChallengePreview(source),b=describeWorldChallengePreview(source);
  assert.deepEqual(a,b);assert.notEqual(a,b);frozenGraph(a);assert.deepEqual(source,before);
  const snapshot=JSON.stringify(a);source.world.tiles[1]=0;source.pixels[0]=3;source.route[0]='right';source.title='Changed outside';
  assert.equal(JSON.stringify(a),snapshot,'Caller mutation must not alter captured preview');
});
test('rendering leaves immutable capsule data unchanged and never starts an action',()=>{
  const value=capsule(),before=serializeWorldChallenge(value),{doc,root,all}=render(value);
  assert.equal(serializeWorldChallenge(value),before);assert.equal(root.tagName,'SECTION');assert.equal(root.parentNode,null);
  assert.equal(doc.focusCalls,0);assert.ok(all.every(n=>Object.keys(n.listeners).length===0),'No preview playback, restore, download or input actions');
  assert.ok(!all.some(n=>['BUTTON','INPUT','TEXTAREA','SELECT','IFRAME','SCRIPT','OBJECT','EMBED','AUDIO','VIDEO','CANVAS','A'].includes(n.tagName)));
  for(const n of all)for(const key of Object.keys(n.attrs))assert.ok(!/^on|^(?:src|href|xlink:href|contenteditable)$/i.test(key),'No active or navigable attribute: '+key);
});
test('hostile printable titles remain inert data rather than markup or attribute values',()=>{
  const title='<img src=x onerror=alert(1)>',value=createWorldChallenge({...input(),title}),{all}=render(value);
  assert.ok(!all.some(n=>n.tagName==='IMG'||n.tagName==='SCRIPT'));
  for(const n of all)for(const [key,val]of Object.entries(n.attrs)){assert.ok(!/^on/i.test(key));assert.ok(!val.includes(title),'Untrusted title must not become an attribute');}
  assert.equal({}.polluted,undefined);
});

const invalid=[
  ['missing value',()=>null],['wrong root',()=>[]],
  ['proof field',v=>{v.proof={status:'matched'};return v;}],
  ['map too short',v=>{v.world.tiles.pop();return v;}],
  ['map too long',v=>{v.world.tiles.push(0);return v;}],
  ['out of bounds start',v=>{v.world.start=192;return v;}],
  ['fractional tile',v=>{v.world.tiles[2]=0.5;return v;}],
  ['unreachable signal',v=>{v.world.tiles[1]=0;v.world.tiles[191]=2;return v;}],
  ['invisible player',v=>{v.pixels.fill(0);return v;}],
  ['out of bounds pixel',v=>{v.pixels[0]=4;return v;}],
  ['too many pixels',v=>{v.pixels.push(1);return v;}],
  ['no route',v=>{v.route=[];return v;}],
  ['too long route',v=>{v.route=Array(257).fill('up');return v;}],
  ['hostile direction',v=>{v.route=['<script>'];return v;}],
  ['post-win direction',v=>{v.route.push('up');return v;}],
  ['control title',v=>{v.title='Title\u202e';return v;}],
];
for(const [label,change] of invalid)test('preview rejects '+label+' before creating DOM',()=>{
  const value=change(structuredClone(capsule())),doc=document();
  assert.throws(()=>describeWorldChallengePreview(value));
  assert.throws(()=>createWorldChallengePreview({document:doc,capsule:value}));
  assert.equal(doc.created.length,0,'Validation must precede rendering');
});
test('preview rejects accessors and sparse arrays without executing hostile getters',()=>{
  for(const field of ['world','pixels','route']){
    const value=structuredClone(capsule());let reads=0;Object.defineProperty(value,field,{enumerable:true,get(){reads++;throw Error('Getter executed');}});
    assert.throws(()=>describeWorldChallengePreview(value));assert.equal(reads,0,field);
  }
  for(const field of ['tiles','pixels','route']){
    const value=structuredClone(capsule()),array=field==='tiles'?value.world.tiles:value[field];delete array[0];assert.throws(()=>describeWorldChallengePreview(value));
  }
});
test('preview renders bounded map and player SVGs using SVG namespace only',()=>{
  const {all}=render(capsule()),svgs=all.filter(n=>n.tagName==='SVG');assert.equal(svgs.length,2);
  assert.deepEqual(svgs.map(n=>n.attrs.viewBox),['0 0 160 120','0 0 80 80']);
  for(const svg of svgs){
    assert.equal(svg.namespaceURI,SVG_NS);assert.equal(svg.attrs.role,'img');assert.ok(svg.attrs['aria-label']||svg.attrs['aria-labelledby'],'SVG needs an accessible name');
    assert.notEqual(svg.attrs.tabindex,'0','Read-only artwork does not enter the tab order');
    const [, ,width,height]=svg.attrs.viewBox.split(/\s+/).map(Number);
    for(const n of nodes(svg)){
      assert.equal(n.namespaceURI,SVG_NS,'All descendants of an SVG need the correct namespace');
      for(const key of ['x','y','x1','x2','y1','y2','cx','cy','width','height','r'])if(n.attrs[key]!==undefined){
        const value=Number(n.attrs[key]);assert.ok(Number.isFinite(value)&&value>=0,key+' must be finite and nonnegative');
        assert.ok(value<=((key[0]==='x'||key==='cx'||key==='width')?width:height),key+' exceeds the viewBox');
      }
      if(n.attrs.points)for(const point of n.attrs.points.trim().split(/\s+/)){const [x,y]=point.split(',').map(Number);assert.ok(Number.isFinite(x)&&x>=0&&x<=width);assert.ok(Number.isFinite(y)&&y>=0&&y<=height);}
    }
  }
});
test('visible preview copy identifies editor simulation and denies imported native proof',()=>{
  const {root}=render(capsule());assert.match(root.textContent,/editor simulation/i);assert.match(root.textContent,/native (?:proof|verification)|verify route on NES/i);
  assert.doesNotMatch(root.textContent,/native (?:proof|verification) (?:passed|matched|successful)|verified (?:route|cartridge)/i);
});

test('derived trace distinguishes edges, locked exit, signal collection, walls, moves and victory',()=>{
  const m=describeWorldChallengePreview(capsule());
  assert.deepEqual(m.counts,{attempts:6,moves:3,blocked:3});
  assert.deepEqual(m.start,{index:0,row:1,column:1});assert.equal(m.total,1);
  assert.deepEqual(m.steps.map(s=>s.event),['edge','locked','collected','wall','moved','won']);
  assert.deepEqual(m.steps.map(s=>s.position.index),[0,0,1,1,0,16]);
  assert.deepEqual(m.steps.map(s=>s.remaining),[1,1,0,0,0,0]);
  assert.deepEqual(m.steps.map(s=>s.blocked),[true,true,false,true,false,false]);
  assert.deepEqual(m.steps.map(s=>s.attempt),[1,2,3,4,5,6]);
  assert.deepEqual(m.steps.map(s=>s.direction),input().route);
  assert.deepEqual(m.path,[0,1,0,16]);
  assert.deepEqual(m.segments,[{attempt:3,direction:'right',from:0,to:1},{attempt:5,direction:'left',from:1,to:0},{attempt:6,direction:'down',from:0,to:16}]);
  assert.deepEqual(m.final,{position:{index:16,row:2,column:1},remaining:0,won:true});
  const {all}=render(capsule()),path=all.find(n=>n.attrs.class==='wc-route');
  assert.equal(path.attrs.points,'5,5 15,5 5,5 5,15');
  assert.equal(all.filter(n=>n.attrs.class==='wc-arrow').length,3,'Blocked attempts must not be drawn as successful moves');
  const attempts=all.find(n=>n.tagName==='OL').children;
  assert.equal(attempts.length,6);assert.ok(all.some(n=>n.tagName==='P'&&/^Start: row 1, column 1/.test(n.textContent))); 
  for(const [i,event] of ['map edge','exit, which stays locked','Collected a signal','a wall','Moved to','Entered the exit'].entries()){
    assert.match(attempts[i].textContent,new RegExp('Attempt '+(i+1)+':'));assert.ok(attempts[i].textContent.includes(event),event+' needs a text explanation');
  }
});
test('256 repeated blocked attempts remain complete, bounded and do not invent a route line',()=>{
  const value=createWorldChallenge({...input(),route:Array(256).fill('up')}),m=describeWorldChallengePreview(value),{all,root}=render(value);
  assert.deepEqual(m.counts,{attempts:256,moves:0,blocked:256});assert.deepEqual(m.path,[0]);assert.deepEqual(m.segments,[]);
  assert.equal(m.steps.length,256);assert.ok(m.steps.every(s=>s.event==='edge'&&s.position.index===0&&s.remaining===1));
  assert.deepEqual(m.final,{position:{index:0,row:1,column:1},remaining:1,won:false});
  assert.ok(!all.some(n=>n.attrs.class==='wc-route'||n.attrs.class==='wc-arrow'));
  const list=all.find(n=>n.tagName==='OL');assert.equal(list.children.length,256);
  for(let i=1;i<=256;i++)assert.match(list.children[i-1].textContent,new RegExp('^Attempt '+i+': up\\. Blocked by the map edge; stayed at row 1, column 1\\.'));
  assert.match(root.textContent,/256 attempts: 0 moves, 256 blocked/);assert.match(root.textContent,/Exit reached: no/);
  assert.ok(all.length<1600,'A bounded capsule must produce bounded DOM');
});
test('a full 256-attempt overlapping route preserves every attempt and collects each signal once',()=>{
  const route=[...Array.from({length:127},()=>['right','left']).flat(),'up','down'];
  const value=createWorldChallenge({...input(),route}),m=describeWorldChallengePreview(value),{all,root}=render(value);
  assert.equal(route.length,256);assert.deepEqual(m.counts,{attempts:256,moves:255,blocked:1});
  assert.equal(m.steps.length,256);assert.equal(m.segments.length,255);assert.equal(m.path.length,256);
  assert.equal(m.steps.filter(s=>s.event==='collected').length,1);assert.equal(m.steps[254].event,'edge');assert.equal(m.steps[255].event,'won');
  assert.ok(m.steps.every((s,i)=>s.attempt===i+1&&s.direction===route[i]));assert.equal(m.final.remaining,0);assert.equal(m.final.won,true);
  const attempts=all.find(n=>n.tagName==='OL');assert.equal(attempts.children.length,256);
  assert.match(attempts.children[255].textContent,/Attempt 256: down.*Entered the exit at row 2, column 1.*Exit reached/);
  assert.match(root.textContent,/resolves overlapping route lines/);
  assert.equal(all.filter(n=>n.attrs.class==='wc-arrow').length,255);assert.ok(all.length<2000);
});
test('map and player provide complete text alternatives and non-color-only symbols',()=>{
  const value=capsule(),m=describeWorldChallengePreview(value),{all,root}=render(value);
  assert.equal(m.mapRows.length,12);assert.ok(m.mapRows.every(r=>r.length===16));
  assert.equal(m.mapRows[0],'S*##############');assert.equal(m.mapRows[1],'E###############');
  assert.equal(m.pixelRows.length,8);assert.ok(m.pixelRows.every(r=>r.length===8));assert.deepEqual(m.pixelRows.flat(),value.pixels);
  const map=all.find(n=>n.attrs.class==='wc-map'),player=all.find(n=>n.attrs.class==='wc-player');
  const mapNodes=nodes(map),playerNodes=nodes(player);
  assert.equal(mapNodes.filter(n=>n.attrs.class==='wc-wall-mark'&&n.tagName==='PATH').length,189);
  assert.equal(mapNodes.filter(n=>n.attrs.class==='wc-signal'&&n.tagName==='POLYGON').length,1);
  assert.ok(mapNodes.some(n=>n.tagName==='TEXT'&&n.textContent==='S'));assert.ok(mapNodes.some(n=>n.tagName==='TEXT'&&n.textContent==='E'));
  assert.equal(mapNodes.filter(n=>n.tagName==='CIRCLE'&&n.attrs.class==='wc-ring').length,2);
  assert.equal(playerNodes.filter(n=>n.tagName==='RECT').length,64);assert.equal(playerNodes.filter(n=>n.tagName==='TEXT').length,48);
  assert.deepEqual([...new Set(playerNodes.filter(n=>n.tagName==='TEXT').map(n=>n.textContent))].sort(),['1','2','3']);
  assert.match(root.textContent,/Dashed 0 is transparent/);
  const pre=all.filter(n=>n.tagName==='PRE');assert.equal(pre.length,2);
  assert.equal(pre[0].textContent.split('\n').length,12);assert.match(pre[0].textContent,/Row 12: ################/);
  assert.equal(pre[1].textContent.split('\n').length,8);assert.match(pre[1].textContent,/Row 8: 0 1 2 3 0 1 2 3/);
  assert.match(map.attrs['aria-label'],/16 columns by 12 rows.*Start at row 1, column 1.*6 attempts.*row 2, column 1/);
  assert.match(player.attrs['aria-label'],/8 by 8 pixels.*48 of 64 pixels are drawn/);
});
test('bottom-right edge route keeps positions, arrows and finish within the map bounds',()=>{
  const value=input();value.world.tiles.fill(1);value.world.tiles[191]=0;value.world.tiles[190]=2;value.world.tiles[175]=3;value.world.start=191;
  value.route=['down','right','up','left','right','up'];const m=describeWorldChallengePreview(value),{all}=render(value);
  assert.deepEqual(m.steps.map(s=>s.event),['edge','edge','locked','collected','moved','won']);assert.deepEqual(m.path,[191,190,191,175]);
  assert.deepEqual(m.start,{index:191,row:12,column:16});assert.deepEqual(m.final.position,{index:175,row:11,column:16});
  const map=all.find(n=>n.attrs.class==='wc-map');
  for(const n of nodes(map))if(n.attrs.points)for(const p of n.attrs.points.split(' ')){const [x,y]=p.split(',').map(Number);assert.ok(x>=0&&x<=160&&y>=0&&y<=120);}
  assert.equal(all.find(n=>n.attrs.class==='wc-route').attrs.points,'155,115 145,115 155,115 155,105');
});
