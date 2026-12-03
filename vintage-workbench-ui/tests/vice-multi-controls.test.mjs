import test from 'node:test';
import assert from 'node:assert/strict';
import {bindViceDebug,parseProbeBreakpoint,parseProbeBreakpoints,viceProbeIdentity,MAX_PROBE_BREAKPOINTS} from '../src/live-c64-vice-debug.mjs';

const CAPS=Object.freeze({breakpointList:true,maxBreakpoints:32,nativePauseReason:true});
const flush=()=>new Promise(resolve=>setImmediate(resolve));

/** Minimal DOM element: only what the pane touches. */
function fakeElement(id,attributes={}) {
  const attrs=new Map(Object.entries(attributes));
  const listeners={};
  return {
    id,textContent:'',disabled:false,hidden:false,value:'',title:'',attrs,
    addEventListener(type,fn){(listeners[type]??=[]).push(fn);},
    setAttribute(name,value){attrs.set(name,String(value));},
    getAttribute(name){return attrs.has(name)?attrs.get(name):null;},
    removeAttribute(name){attrs.delete(name);},
    click(){for(const fn of listeners.click??[])fn();},
    press(key){
      const event={key,isComposing:false,prevented:false,preventDefault(){this.prevented=true;}};
      for(const fn of listeners.keydown??[])fn(event);
      return event;
    },
  };
}

/**
 * Fake runtime. `list:true` is a full r4 runtime. The list methods record a copy of what they were given and change the
 * status the way the real adapter does (breakpoint is the single address or null).
 */
function fakeRuntime({list=false,caps=list?CAPS:undefined,withMethod=list,withList=list,failWith=null,state='paused'}={}) {
  const calls=[];
  const runtime={calls,status:{state,viceProbeSupported:true,viceProbeBusy:false,
    viceProbe:{frame:'complete',breakpoint:null,observation:null}}};
  if(caps)runtime.status.viceProbeCapabilities=caps;
  const arm=addresses=>{
    runtime.status.viceProbe={...runtime.status.viceProbe,breakpoint:addresses.length===1?addresses[0]:null};
    if(withList)runtime.status.viceProbe.breakpoints=Object.freeze([...addresses]);
  };
  runtime.arm=arm;
  if(withList)arm([]);
  runtime.viceProbeSetBreakpoint=async pc=>{calls.push(['viceProbeSetBreakpoint',pc]);arm([pc]);return pc;};
  runtime.viceProbeClearBreakpoint=async()=>{calls.push(['viceProbeClearBreakpoint']);arm([]);return null;};
  runtime.viceProbeStep=async()=>{calls.push(['viceProbeStep']);};
  runtime.viceProbeResume=async()=>{calls.push(['viceProbeResume']);};
  if(withMethod)runtime.viceProbeSetBreakpoints=async addresses=>{
    calls.push(['viceProbeSetBreakpoints',[...addresses]]);
    if(failWith)throw new Error(failWith);
    arm(addresses);
    return addresses;
  };
  return runtime;
}

function harness(runtime,inputAttributes={}) {
  const elements=new Map();
  const element=id=>{
    if(!elements.has(id))elements.set(id,fakeElement(id,id==='c64ViceBreakpoint'?inputAttributes:{}));
    return elements.get(id);
  };
  const paused=[];
  let current=runtime;
  const view=bindViceDebug({element,isSelected:()=>true,available:()=>true,launching:()=>false,
    getRuntime:()=>current,pause:value=>paused.push(value),start(){}});
  view.render();
  const get=name=>element('c64Vice'+name);
  return {view,get,input:get('Breakpoint'),paused,swap(next){current=next;view.render();}};
}

const hexes=count=>Array.from({length:count},(_,index)=>(0x1000+index*3).toString(16));

test('parseProbeBreakpoints accepts hex lists, keeps order, allows $ and mixed separators',()=>{
  assert.deepEqual(parseProbeBreakpoints('1000'),[0x1000]);
  assert.deepEqual(parseProbeBreakpoints(' $c000 , 0 ,ff  FFFF\n$0a'),[0xc000,0,0xff,0xffff,0x0a]);
  assert.deepEqual(parseProbeBreakpoints('2000,1000'),[0x2000,0x1000]);
  assert.equal(parseProbeBreakpoints(hexes(32).join(',')).length,32);
  assert.equal(MAX_PROBE_BREAKPOINTS,32);
});

test('parseProbeBreakpoints rejects bad input as a whole',()=>{
  const bad=['','   ','zz','1000,zz','12345','0x10','$$10','1000,,2000',',1000','1000,','1000 2000 -1','1000,$1000','0010 $10','1000;2000'];
  for(const text of bad)assert.throws(()=>parseProbeBreakpoints(text),RangeError,JSON.stringify(text));
  assert.throws(()=>parseProbeBreakpoints(hexes(33).join(',')),/at most 32/);
  assert.throws(()=>parseProbeBreakpoints('1000,2000,3000',2),/at most 2/);
  assert.match(String((()=>{try{parseProbeBreakpoints('1000,$1000');}catch(error){return error.message;}})()),/\$1000.*more than once/);
});

test('parseProbeBreakpoint (r3) is unchanged',()=>{
  assert.equal(parseProbeBreakpoint(' $c000 '),0xc000);
  assert.throws(()=>parseProbeBreakpoint('1000,2000'),RangeError);
  assert.throws(()=>parseProbeBreakpoint(''),RangeError);
});

test('list runtime: Arm calls viceProbeSetBreakpoints once with the parsed array, never the single call',async()=>{
  const runtime=fakeRuntime({list:true});
  const ui=harness(runtime);
  ui.input.value='$2000, 1000 c000';
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoints',[0x2000,0x1000,0xc000]]]);
  assert.deepEqual(runtime.status.viceProbe.breakpoints,[0x2000,0x1000,0xc000]);
  assert.equal(ui.input.value,'$2000, $1000, $C000');
  assert.match(ui.get('State').textContent,/Breakpoints \$2000, \$1000, \$C000\./);
  assert.match(ui.get('Note').textContent,/Breakpoints .* set\./);
});

test('list runtime: one address still goes through the list call as a one-item list',async()=>{
  const runtime=fakeRuntime({list:true});
  const ui=harness(runtime);
  ui.input.value='c000';
  ui.input.press('Enter');
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoints',[0xc000]]]);
  assert.match(ui.get('State').textContent,/Breakpoint \$C000\./);
});

test('list runtime: 32 addresses go in one atomic call, 33 are rejected locally',async()=>{
  const runtime=fakeRuntime({list:true});
  const ui=harness(runtime);
  ui.input.value=hexes(32).join(',');
  ui.get('Arm').click();
  await flush();
  assert.equal(runtime.calls.length,1);
  assert.equal(runtime.calls[0][1].length,32);
  assert.equal(runtime.status.viceProbe.breakpoints.length,32);
  assert.match(ui.get('State').textContent,/Breakpoints .* and 28 more\./);
  const before=[...runtime.status.viceProbe.breakpoints];
  ui.input.value=hexes(33).join(',');
  ui.get('Arm').click();
  await flush();
  assert.equal(runtime.calls.length,1);
  assert.deepEqual(runtime.status.viceProbe.breakpoints,before);
  assert.match(ui.get('Note').textContent,/at most 32/);
});

test('list runtime: invalid input is rejected without a call, without changing the list or the typed text',async()=>{
  const runtime=fakeRuntime({list:true});
  runtime.arm([0x1000,0x2000]);
  const ui=harness(runtime);
  for(const text of['1000,zz','','1000,1000','12345','a,,b']) {
    ui.input.value=text;
    ui.get('Arm').click();
    await flush();
    assert.equal(ui.input.value,text);
    assert.notEqual(ui.get('Note').textContent,'');
  }
  assert.deepEqual(runtime.calls,[]);
  assert.deepEqual(runtime.status.viceProbe.breakpoints,[0x1000,0x2000]);
  assert.equal(runtime.status.viceProbe.breakpoint,null);
});

test('list runtime: a refusal from the runtime leaves the list and the typed text alone and shows the reason',async()=>{
  const runtime=fakeRuntime({list:true,failWith:'invalid-argument'});
  runtime.arm([0x1000,0x2000]);
  const ui=harness(runtime);
  ui.input.value='3000,4000';
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoints',[0x3000,0x4000]]]);
  assert.deepEqual(runtime.status.viceProbe.breakpoints,[0x1000,0x2000]);
  assert.equal(ui.input.value,'3000,4000');
  assert.equal(ui.get('Note').textContent,'invalid-argument');
  assert.equal(ui.get('Arm').disabled,false);
});

test('list runtime: Clear arms the empty list in one call and does not use the single clear',async()=>{
  const runtime=fakeRuntime({list:true});
  runtime.arm([0x1000,0x2000,0x3000]);
  const ui=harness(runtime);
  assert.equal(ui.get('Clear').disabled,false);
  ui.input.value='1000,2000,3000';
  ui.get('Clear').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoints',[]]]);
  assert.deepEqual(runtime.status.viceProbe.breakpoints,[]);
  assert.equal(ui.input.value,'');
  assert.equal(ui.get('Note').textContent,'Breakpoints cleared.');
  assert.match(ui.get('State').textContent,/No breakpoint set\./);
  assert.equal(ui.get('Clear').disabled,true);
});

test('list runtime: a failed Clear keeps the list',async()=>{
  const runtime=fakeRuntime({list:true,failWith:'batch failed'});
  runtime.arm([0x1000,0x2000]);
  const ui=harness(runtime);
  ui.input.value='1000,2000';
  ui.get('Clear').click();
  await flush();
  assert.deepEqual(runtime.status.viceProbe.breakpoints,[0x1000,0x2000]);
  assert.equal(ui.input.value,'1000,2000');
  assert.equal(ui.get('Note').textContent,'batch failed');
});

test('list runtime: controls follow the pause state and Step/Resume stay unchanged',async()=>{
  const runtime=fakeRuntime({list:true});
  const ui=harness(runtime);
  assert.equal(ui.input.disabled,false);
  assert.equal(ui.get('Step').disabled,true);
  runtime.status.state='running';
  ui.view.render();
  assert.equal(ui.input.disabled,true);
  assert.equal(ui.get('Arm').disabled,true);
  ui.input.value='1000';
  ui.get('Arm').click();
  ui.input.disabled=false;
  ui.input.press('Enter');
  await flush();
  assert.deepEqual(runtime.calls,[]);
  runtime.status.state='paused';
  runtime.status.viceProbe={...runtime.status.viceProbe,frame:'partial',observation:{observation:'pre-opcode-stop',frame:'partial',
    reachedBy:'run',reason:'breakpoint',nextOpcodePc:0x1000,registers:{a:1,x:2,y:3,sp:0xfd,p:0x24},clock:5n,frameEndSignalled:false,source:null}};
  ui.view.render();
  assert.equal(ui.get('Step').disabled,false);
  ui.get('Step').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeStep']]);
});

test('list runtime: accessible attributes are applied, and restored when the runtime has no list',()=>{
  const original={'aria-label':'Breakpoint address','maxlength':'4'};
  const list=fakeRuntime({list:true});
  const ui=harness(list,original);
  assert.match(ui.input.getAttribute('aria-label'),/up to 32/);
  assert.equal(ui.input.getAttribute('maxlength'),null);
  assert.ok(ui.input.getAttribute('placeholder'));
  assert.match(ui.get('Clear').getAttribute('title'),/all breakpoints/);
  ui.swap(fakeRuntime());
  assert.equal(ui.input.getAttribute('aria-label'),'Breakpoint address');
  assert.equal(ui.input.getAttribute('maxlength'),'4');
  assert.equal(ui.input.getAttribute('placeholder'),null);
  assert.equal(ui.input.getAttribute('title'),null);
  assert.equal(ui.get('Clear').getAttribute('title'),null);
});

test('r3 runtime (no capability): single address uses viceProbeSetBreakpoint and a list is rejected',async()=>{
  const runtime=fakeRuntime();
  const ui=harness(runtime,{'aria-label':'Breakpoint address','maxlength':'4'});
  assert.equal(ui.input.getAttribute('aria-label'),'Breakpoint address');
  assert.equal(ui.input.getAttribute('maxlength'),'4');
  ui.input.value='1000,2000';
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[]);
  assert.match(ui.get('Note').textContent,/hex address/);
  ui.input.value='$c000';
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoint',0xc000]]);
  assert.equal(ui.input.value,'$c000');
  assert.match(ui.get('State').textContent,/Breakpoint \$C000\./);
  assert.equal(ui.get('Note').textContent,'Breakpoint $C000 set.');
});

test('r3 runtime: Clear uses viceProbeClearBreakpoint',async()=>{
  const runtime=fakeRuntime();
  runtime.arm([0x1234]);
  const ui=harness(runtime);
  assert.equal(ui.get('Clear').disabled,false);
  ui.get('Clear').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeClearBreakpoint']]);
  assert.equal(ui.get('Note').textContent,'Breakpoint cleared.');
});

test('fallback to r3 unless capability, method and a consistent list are all present',async()=>{
  const variants={
    'flags without method':fakeRuntime({list:true,withMethod:false}),
    'method without flags':fakeRuntime({list:true,caps:null}),
    'maxBreakpoints 16':fakeRuntime({list:true,caps:{...CAPS,maxBreakpoints:16}}),
    'breakpointList false':fakeRuntime({list:true,caps:{...CAPS,breakpointList:false}}),
    'nativePauseReason missing':fakeRuntime({list:true,caps:{breakpointList:true,maxBreakpoints:32}}),
    'flags and method without breakpoints field':fakeRuntime({list:true,withList:false}),
  };
  for(const [name,runtime] of Object.entries(variants)) {
    const ui=harness(runtime);
    ui.input.value='1000,2000';
    ui.get('Arm').click();
    await flush();
    assert.deepEqual(runtime.calls,[],name);
    ui.input.value='1000';
    ui.get('Arm').click();
    await flush();
    assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoint',0x1000]],name);
    assert.equal(ui.input.getAttribute('maxlength'),null,name);
    assert.equal(ui.input.getAttribute('placeholder'),null,name);
  }
});

test('a malformed reported list is ignored and the pane falls back to r3',async()=>{
  const bad=[[0x1000,0x1000],[0x10000],[1.5],'1000',Array.from({length:33},(_,index)=>index)];
  for(const breakpoints of bad) {
    const runtime=fakeRuntime({list:true});
    runtime.status.viceProbe={...runtime.status.viceProbe,breakpoints};
    const ui=harness(runtime);
    ui.input.value='2000';
    ui.get('Arm').click();
    await flush();
    assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoint',0x2000]],JSON.stringify(breakpoints));
  }
  // The single breakpoint field must agree with a one-item list.
  const runtime=fakeRuntime({list:true});
  runtime.status.viceProbe={...runtime.status.viceProbe,breakpoint:0x2000,breakpoints:Object.freeze([0x3000])};
  const ui=harness(runtime);
  ui.input.value='4000';
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[['viceProbeSetBreakpoint',0x4000]]);
});

test('a runtime that stops advertising the list before the click gets no list call',async()=>{
  const runtime=fakeRuntime({list:true});
  const ui=harness(runtime);
  ui.input.value='1000,2000';
  delete runtime.status.viceProbeCapabilities;
  ui.get('Arm').click();
  await flush();
  assert.deepEqual(runtime.calls,[]);
  assert.match(ui.get('Note').textContent,/hex address/);
});

test('viceProbeIdentity carries the list when present and is unchanged for r3',()=>{
  const list=fakeRuntime({list:true});
  list.arm([0x1000,0x2000]);
  assert.deepEqual(viceProbeIdentity(list.status),{frame:'complete',breakpoint:null,breakpoints:[0x1000,0x2000]});
  assert.doesNotThrow(()=>JSON.stringify(viceProbeIdentity(list.status)));
  assert.deepEqual(viceProbeIdentity(fakeRuntime().status),{frame:'complete',breakpoint:null});
});
