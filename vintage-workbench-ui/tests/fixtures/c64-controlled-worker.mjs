// Node Worker bridge for production dispatch with a benign VICE module stub.
// No firmware instructions, native CPU or WASM are executed.
import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {createC64ViceCore,ViceProbeRejectedError} from '../../src/emulators/c64-vice-core.mjs';
let frame=0,flush=0,writable=false;const files=new Map(),strings=new Map();
const heap=new Uint8Array(1024*1024);
const module={HEAPU8:heap,HEAP16:new Int16Array(heap.buffer),
 FS:{mkdir(){},writeFile(path,bytes){files.set(path,new Uint8Array(bytes));},readFile(path){return files.get(path).slice();}},
 _malloc:()=>700000,_free(){},lengthBytesUTF8:s=>s.length,stringToUTF8:(s,p)=>strings.set(p,s),
 UTF8ToString:()=> 'Controlled VICE frame failure',_sl_error:()=>0,_sl_init:()=>1,_sl_load:()=>1,
 _sl_protect_disks(){writable=false;return 1;},
 _sl_disk_writable(_drive,value){writable=!!value;return 1;},_sl_disk_attach:()=>1,
 _sl_frame(){frame++;if(frame<=150){if(writable)throw Error('startup must be read-only');return 1;}
  if(workerData.mode==='retry')files.get('/content/WORKBENCH.d64')[100]=73;
  if(workerData.mode==='fatal'){files.get('/content/WORKBENCH.d64')[100]=91;return 0;}return 1;},
 _sl_disk_flush(){flush++;if(workerData.mode==='retry'&&flush===1)return 0;return 1;},
 _sl_width:()=>384,_sl_height:()=>272,_sl_fps:()=>50,_sl_pixels:()=>0,
 _sl_port(){},_sl_release(){},_sl_key(){},_sl_joystick(){},_sl_reset(){},
 _sl_audio_count:()=>0,_sl_audio:()=>0,_sl_sample_rate:()=>44100
};
globalThis.createC64ViceCore=(program,options)=>createC64ViceCore(program,{...options,readAsset:async()=>new Uint8Array([0]),moduleFactory:async()=>module});
globalThis.ViceProbeRejectedError=ViceProbeRejectedError;
globalThis.createC64Core=()=>{throw Error('Only VICE is exercised by this fixture');};
globalThis.self={postMessage:(message,transfers)=>parentPort.postMessage(message,transfers)};
const source=(await readFile(new URL('../../src/emulators/browser-c64-worker.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
parentPort.on('message',data=>self.onmessage({data}));
