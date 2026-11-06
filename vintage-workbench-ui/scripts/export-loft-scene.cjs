'use strict';
// Exports the actual Three geometry for OFFLINE Blender composition diagnostics.
// Does not run a browser, HTML screen overlays, WebGL or emulator workers.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
(async()=>{
 const viewportWidth=Number(process.argv[4])||1680,viewportHeight=Number(process.argv[5])||960;
 const root=path.resolve(__dirname,'..'),destination=path.resolve(process.argv[2]||path.join(root,'artifacts/restoration-loft/offline'));
 fs.mkdirSync(destination,{recursive:true});
 const THREE=await import('data:text/javascript;base64,'+fs.readFileSync(path.join(root,'src/vendor/three.module.js')).toString('base64'));
 const c64=await import('data:text/javascript;base64,'+fs.readFileSync(path.join(root,'src/emulators/c64-format.mjs')).toString('base64'));
 const spectrum=await import('data:text/javascript;base64,'+fs.readFileSync(path.join(root,'src/emulators/spectrum-format.mjs')).toString('base64'));
 const atari=await import('data:text/javascript;base64,'+fs.readFileSync(path.join(root,'src/emulators/atari800-media.mjs')).toString('base64'));
 let scene,camera,callback;
 const document={createElement(){const canvas=createCanvas(8,8);canvas.style={};canvas.setAttribute=canvas.addEventListener=canvas.removeEventListener=canvas.remove=()=>{};canvas.getBoundingClientRect=()=>({left:0,top:0,width:viewportWidth,height:viewportHeight});return canvas;}};
 class Renderer {constructor(){this.domElement=document.createElement('canvas');this.shadowMap={};this.info={memory:{},render:{}};}setPixelRatio(){}setSize(){}render(s,c){scene=s;camera=c;s.updateMatrixWorld(true);c.updateMatrixWorld(true);}dispose(){}}
 const context=vm.createContext({THREE:{...THREE,WebGLRenderer:Renderer},ATARI800_MACHINE_KEYS:atari.ATARI800_MACHINE_KEYS,C64_KEYS:c64.C64_KEYS,SPECTRUM_KEYS:spectrum.SPECTRUM_KEYS,C64_WIDTH:c64.C64_WIDTH,C64_HEIGHT:c64.C64_HEIGHT,document,window:{devicePixelRatio:1,matchMedia:()=>({matches:true})},ResizeObserver:class{observe(){}disconnect(){}},requestAnimationFrame(fn){callback=fn;return 1;},cancelAnimationFrame(){},console});
 for(const file of ['loft-assets.js','room-pointer-controls.js','room-scene.js'])vm.runInContext(fs.readFileSync(path.join(root,'src',file),'utf8').replace(/^import .*;\n/gm,'').replace(/export function /g,'function '),context,{filename:file});
 const api=context.createRoomScene({clientWidth:viewportWidth,clientHeight:viewportHeight,appendChild(){}});
 api.setMachine(process.argv[3]||'c64');
 // Optional static awake-state study. Reduced motion remains on in this exporter.
 if(['awake','awake-dark'].includes(process.argv[6])){api.triggerDecoration('mug');api.triggerDecoration('ghost');}
 if(process.argv[6]==='awake-dark')api.triggerDecoration('lamp');
 if((process.argv[3]||'c64')==='c64')api.setFrame(await loadImage(path.join(root,'artifacts/browser-c64/initial.png')));
 callback(16);
 const materials=new Map(),textures=new Map(),meshes=[],lights=[];
 scene.traverse(o=>{
  if(o.isLight){lights.push({type:o.type,color:o.color.toArray(),intensity:o.intensity,position:o.getWorldPosition(new THREE.Vector3()).toArray()});return;}
  if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;
  const m=o.material;if(!materials.has(m)){let texture=null;if(m.map){if(!textures.has(m.map)){const name='texture-'+textures.size+'.png';fs.writeFileSync(path.join(destination,name),m.map.image.toBuffer('image/png'));textures.set(m.map,name);}texture=textures.get(m.map);}
   materials.set(m,{id:materials.size,color:m.color.toArray(),roughness:m.roughness??1,metalness:m.metalness??0,emission:m.emissive?.toArray()||[0,0,0],emissionStrength:m.emissiveIntensity||0,unlit:m.isMeshBasicMaterial,opacity:m.opacity,texture,bump:!!m.bumpMap});}
  const g=o.geometry;
  meshes.push({name:o.name||o.parent?.name||'loft-part',material:materials.get(m).id,matrix:o.matrixWorld.toArray(),positions:Array.from(g.attributes.position.array),normals:Array.from(g.attributes.normal.array),uv:Array.from(g.attributes.uv?.array||[]),indices:g.index?Array.from(g.index.array):null});
 });
 const json={viewport:{width:viewportWidth,height:viewportHeight},notice:'OFFLINE GEOMETRY DIAGNOSTIC, not browser/WebGL/UI acceptance',camera:{matrix:camera.matrixWorld.toArray(),fov:camera.fov,aspect:camera.aspect},materials:[...materials.values()],meshes,lights,stats:api.stats};
 fs.writeFileSync(path.join(destination,'scene.json'),JSON.stringify(json));
 console.log(JSON.stringify({destination,meshes:meshes.length,triangles:meshes.reduce((n,m)=>n+(m.indices?m.indices.length:m.positions.length/3)/3,0),materials:materials.size,stats:api.stats}));api.dispose();
})().catch(e=>{console.error(e);process.exitCode=1;});
