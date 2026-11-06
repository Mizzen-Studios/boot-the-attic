'use strict';
// Real geometry and texture-byte tests. Does not run WebGL or a browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
let assertions=0;const check=(value,message)=>{assertions++;assert.ok(value,message);};
(async()=>{
 const root=path.resolve(__dirname,'..');
 const THREE=await import('data:text/javascript;base64,'+fs.readFileSync(path.join(root,'src/vendor/three.module.js')).toString('base64'));
 const document={createElement(){const canvas={width:0,height:0};canvas.getContext=()=>({createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},putImageData(image){canvas.pixels=image.data;}});return canvas;}};
 const context=vm.createContext({THREE,document,console});vm.runInContext(fs.readFileSync(path.join(root,'src/loft-assets.js'),'utf8').replace(/^import .*;\n/gm,'').replace(/export function /g,'function '),context);
 function build(reduced,animated=false) {
  const root=new THREE.Group(),materials=new Set(),textures=new Set();
  const mat=(color,extra={})=>{const m=new THREE.MeshStandardMaterial({color,...extra});materials.add(m);return m;};
  const mesh=(geo,material,x,y,z,parent=root)=>{const object=new THREE.Mesh(geo,material);object.position.set(x,y,z);object.castShadow=object.receiveShadow=true;parent.add(object);return object;};
  const box=(w,h,d,x,y,z,material,parent=root)=>mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
  const roundBox=(w,h,d,x,y,z,material,parent=root,r=.025)=>mesh(context.roundedBoxGeometry(w,h,d,r),material,x,y,z,parent);
  const cylinder=(r,h,x,y,z,material,parent=root,r2=r)=>mesh(new THREE.CylinderGeometry(r,r2,h,32),material,x,y,z,parent);
  const segment=(from,to,r,material,parent=root)=>{const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a),mid=a.clone().add(b).multiplyScalar(.5),o=cylinder(r,delta.length(),mid.x,mid.y,mid.z,material,parent);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return o;};
  const loftMaterials=context.createLoftMaterials(materials,textures),args={root,materials,textures,mat,mesh,box,roundBox,cylinder,segment,loftMaterials,wood:loftMaterials.oak,edgeWood:loftMaterials.darkOak,reduced,animated};
  const wall=context.buildLoftWall(args),window=context.buildLoftWindow(args),lamp=context.buildLoftLamp(args);root.updateMatrixWorld(true);
  return {root,wall,window,lamp,materials,textures};
 }
 const desktop=build(false),phone=build(true),again=build(false);
 for(const [name,d] of [['desktop',desktop],['phone',phone]]) {
  check(d.wall.userData.design.boardCount===22,name+' wall uses individually modeled painted boards');
  check(d.wall.userData.design.seamWidth===.006,name+' seams are hairline, not deep black slats');
  const paint=[...d.textures].find(t=>t.name==='fine-olive-paint');
  check(paint.image.width===128&&paint.image.height===512,name+' wall reuses one small vertical paint map');
  const reds=[];for(let i=0;i<paint.image.pixels.length;i+=4)reds.push(paint.image.pixels[i]);
  check(Math.max(...reds)-Math.min(...reds)<36,name+' matte paint is low contrast without giant grain knots');
  const leftReturn=new THREE.Raycaster(new THREE.Vector3(-5.22,2.2,-1.60),new THREE.Vector3(0,0,-1),0,.15).intersectObject(d.wall,true);check(leftReturn.length>0,name+' painted board remains intact just outside left aperture edge');
  check(d.window.rotation.x===0&&d.window.rotation.y===0&&d.window.rotation.z===0,name+' casement is plumb and aligned with the wall');
  check(d.window.userData.design.sillBottom>.99,name+' window sill stays above desk top');
  check(d.wall.userData.design.opening.right===-2.98,'Wall contains an explicit casement opening, not a continuous background slab');
  for(const x of [-.65,0,.65])for(const y of [-1.4,-.8,0,.9,1.4]){
    const origin=d.window.localToWorld(new THREE.Vector3(x,y,.24)),direction=new THREE.Vector3(0,0,-1).applyQuaternion(d.window.getWorldQuaternion(new THREE.Quaternion()));
    const ray=new THREE.Raycaster(origin,direction,0,.88);check(ray.intersectObject(d.wall,true).length===0,`${name} painted boards cannot intrude into exterior sightline ${x},${y}`);
  }
  check(d.window.userData.design.layers===6&&d.window.userData.design.buildingCount===10,name+' window has layered near/far roof and building geometry');
  check(d.window.userData.design.exteriorGround&&!!d.window.getObjectByName('exterior-wet-ground')&&!!d.window.getObjectByName('exterior-receding-lane'),name+' exterior has separate rain-dark slate and a receding lane');
  check(d.window.userData.design.branchSegments>=25,name+' bare tree has irregular tapered forks');
  check(d.window.userData.design.rainSheets===1&&!d.window.userData.design.animated,name+' rain uses one static alpha sheet');
  const rain=[...d.textures].find(t=>t.name==='individual-rain-beads');
  check(rain.image.width===(name==='phone'?256:512),name+' rain texture uses bounded device tier');
  let covered=0;for(let i=3;i<rain.image.pixels.length;i+=4)if(rain.image.pixels[i])covered++;
  check(covered/rain.image.width/rain.image.height<.09,name+' glazing stays clear between individual beads');
  const shade=d.lamp.group.getObjectByName('hollow-lamp-shade');
  check(!!shade&&shade.children.filter(o=>o.geometry?.type==='LatheGeometry').length===2,name+' shade has separate open metal and inner enamel surfaces');
  check(!shade.children.some(o=>o.geometry?.type==='CylinderGeometry'&&o.geometry.parameters.radiusTop>.2),name+' shade opening is not blocked by a glowing disk');
  check(shade.children.some(o=>o.geometry?.type==='TorusGeometry'),name+' shade has a real rolled rim');
  check(d.lamp.group.userData.design.springs===2&&d.lamp.group.userData.design.pivots===3,name+' lamp has spring-supported articulated arms and pivots');
  const inverseShade=shade.matrixWorld.clone().invert();
  for(const arm of d.lamp.group.userData.design.armSegments)for(let i=0;i<=40;i++){
    const point=new THREE.Vector3(...arm.from).lerp(new THREE.Vector3(...arm.to),i/40).applyMatrix4(inverseShade);
    check(point.y<-.19||point.y>.36||Math.hypot(point.x,point.z)>.425,name+' paired arm clears the entire hollow shade envelope');
  }
  const endpoint=new THREE.Vector3(...d.lamp.group.userData.design.yoke.at(-1)),cap=shade.localToWorld(new THREE.Vector3(0,.342,0));
  check(endpoint.distanceTo(cap)<1e-8,name+' articulated yoke connects exactly to shade top cap');
  check(!!d.lamp.switchGroup?.userData.keepUnbatched,name+' physical light switch stays independently operable after room batching');
  d.lamp.setPowered(false);check(d.lamp.light.intensity===0&&shade.children.find(o=>o.geometry?.type==='SphereGeometry').material.emissiveIntensity===0,name+' switch removes both lamp light and luminous bulb');
  d.lamp.setPowered(true);check(d.lamp.light.intensity===6.5&&d.lamp.switchGroup.getObjectByName('lamp-switch-rocker').rotation.x<0,name+' switch restores lamp power and physical rocker');
  check(d.lamp.light.isPointLight&&!d.lamp.light.castShadow,name+' lamp uses existing simple non-shadow local light');
  let triangles=0;d.root.traverse(o=>{if(o.isMesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  check(triangles<17000,name+' all three decorations fit a modest static geometry budget');
  const stats=context.batchStaticLoft(d.root);
  console.log(name+' static decoration batches: '+stats.drawCalls);check(stats.drawCalls<30,name+' decoration geometry collapses into few material batches');
  let rainBatch,skyBatch;d.root.traverse(o=>{if(o.material?.map?.name==='individual-rain-beads')rainBatch=o;if(o.material?.map?.name==='rainy-blue-evening')skyBatch=o;});
  check(!!rainBatch&&!rainBatch.castShadow&&!rainBatch.receiveShadow&&!rainBatch.material.depthWrite,name+' batching preserves non-shadow rain and depth-write policy');
  check(!!skyBatch&&!skyBatch.castShadow&&!skyBatch.receiveShadow,name+' sky cannot cast a solid window-shaped shadow');
 }
 for(const name of ['fine-olive-paint','rainy-blue-evening','individual-rain-beads']) {
  const a=[...desktop.textures].find(t=>t.name===name),b=[...again.textures].find(t=>t.name===name);
  check(Buffer.from(a.image.pixels).equals(Buffer.from(b.image.pixels)),name+' is deterministic and uses no remote assets');
 }
 const moving=build(false,true),weather=moving.window,branches=weather.getObjectByName('window-wind-branches'),far=weather.getObjectByName('window-distant-roofs'),near=weather.getObjectByName('window-near-houses');
 const rain=[...moving.textures].find(t=>t.name==='individual-rain-beads'),version=rain.version,objects=[];moving.root.traverse(o=>{if(o.isMesh)objects.push(o.geometry);});
 context.batchStaticLoft(moving.root);check(branches.children.length>0&&far.children.length>0&&near.children.length>0,'Animated depth layers survive outer static batching');
 weather.userData.updateWeather(.1,true,.8,.5);
 check(near.position.x>far.position.x&&branches.position.x>near.position.x,'Look offset uses increasing motion with nearer physical depth');
 check(rain.offset.y>0&&branches.rotation.z!==0,'Rain UV scrolling and gentle branch sway are active');
 const geometry=[];moving.root.traverse(o=>{if(o.isMesh)geometry.push(o.geometry);});
 for(let i=0;i<100;i++)weather.userData.updateWeather(.016,true,1,-1);
 const after=[];moving.root.traverse(o=>{if(o.isMesh)after.push(o.geometry);});check(geometry.every((g,i)=>g===after[i])&&version===rain.version,'Animation allocates no replacement geometry or texture uploads');
 weather.userData.updateWeather(.016,false,1,1);check(rain.offset.y===0&&branches.rotation.z===0&&near.position.lengthSq()===0,'Pause or reduced motion returns every weather layer to a still pose');
 const spirit=context.softSpiritGeometry();spirit.computeBoundingBox();check(spirit.type==='LatheGeometry'&&spirit.boundingBox.min.y>.06&&spirit.boundingBox.max.y<.36,'Original rounded spirit fits inside the jar without a candle wick or tall cone');
 const lower=[];for(let i=0;i<spirit.attributes.position.count;i++){const y=spirit.attributes.position.getY(i);if(y<.12)lower.push(y);}check(Math.max(...lower)-Math.min(...lower)>.025,'Spirit has a softly scalloped hem rather than a straight cylinder');spirit.dispose();
 console.log(`Loft details: ${assertions} assertions passed. Real geometry/texture bytes; no browser/GPU visual claim.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
