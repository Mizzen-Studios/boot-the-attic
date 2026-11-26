'use strict';
// Geometry clash check through the real DOS teardown: shared Tandon signal ribbon vs. the individual parts
// of each upright servo board, using the actual fitted FDC connector.
const assert=require('node:assert/strict');
const path=require('path');
const {pathToFileURL}=require('url');

async function main(){
 const src=p=>pathToFileURL(path.join(__dirname,'..','src',p)).href;
 const THREE=await import(src('vendor/three.module.js'));
 const {buildTeardownBoard}=await import(src('room-teardown.mjs'));
 const mesh=(geo,material,x,y,z,parent)=>{const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);if(parent)parent.add(m);return m;};
 const box=(w,h,d,x,y,z,material,parent)=>mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
 const cylinder=(r,h,x,y,z,material,parent)=>mesh(new THREE.CylinderGeometry(r,r,h,12),material,x,y,z,parent);
 const mat=(color,opts={})=>new THREE.MeshStandardMaterial({color,...opts});
 const host=new THREE.Group(),original=new THREE.Group();host.add(original);
 const {board,views}=buildTeardownBoard({id:'dos',original,mesh,box,roundBox:box,cylinder,mat,materials:new Set(),batch(){}});
 board.updateWorldMatrix(true,true);

 const ribbons=[],sockets=[];
 board.traverse(o=>{
  if(o.name==='ibm-tandon-signal-ribbon')ribbons.push(o);
  if(o.name==='ibm-tandon-ribbon-socket')sockets.push(o);
 });
 assert.strictEqual(ribbons.length,2,'two ribbon spans expected');
 assert.strictEqual(sockets.length,2,'one J1 socket per drive expected');

 // Seated ends are preserved: ribbon centre line meets each drive jack.
 const centre=(mesh_,i)=>{
  const p=mesh_.geometry.getAttribute('position');
  const lo=new THREE.Vector3().fromBufferAttribute(p,2*i),hi=new THREE.Vector3().fromBufferAttribute(p,2*i+1);
  return lo.add(hi.sub(lo).multiplyScalar(.5/.96)).applyMatrix4(mesh_.matrixWorld); // strip spans -.5..+.46 of width
 };
 const jack=s=>board.localToWorld(board.worldToLocal(s.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,0,-.008)));
 const [jackA,jackB]=sockets.map(jack);
 const near=(u,v,msg)=>assert.ok(u.distanceTo(v)<1e-4,msg+' '+u.toArray()+' vs '+v.toArray());
 near(centre(ribbons[0],24),jackB,'span 1 end at drive B');
 near(centre(ribbons[1],0),jackB,'span 2 start at drive B');
 near(centre(ribbons[1],24),jackA,'span 2 end at drive A');

 // Individual solid servo parts (no group bounding boxes, hit-test proxies excluded).
 const clashes=[];
 for(const side of ['a','b']){
  const view=views.get('ibm-tandon-servo-'+side);
  assert.ok(view,'servo view '+side);
  const solids=[];
  view.group.traverse(o=>{
   if(!o.isMesh||o.material.visible===false)return;
   solids.push({name:o.name||o.uuid,box:new THREE.Box3().setFromObject(o)});
  });
  assert.ok(solids.length>20,'servo parts present');
  for(const [ri,r] of ribbons.entries()){
   const pos=r.geometry.getAttribute('position'),idx=r.geometry.index.array;
   const v=i=>new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(r.matrixWorld);
   const n=8,pt=new THREE.Vector3();
   for(let k=0;k<idx.length;k+=3){
    const a=v(idx[k]),b=v(idx[k+1]),c=v(idx[k+2]);
    for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
     pt.copy(a).multiplyScalar(1-(i+j)/n).addScaledVector(b,i/n).addScaledVector(c,j/n);
     for(const s of solids)if(s.box.containsPoint(pt))clashes.push('ribbon '+ri+' in servo '+side+' '+s.name+' at '+pt.toArray().map(x=>x.toFixed(4)));
    }
   }
  }
 }
 assert.deepStrictEqual([...new Set(clashes)].slice(0,10),[],'ribbon passes through servo board parts');
 console.log('ibm tandon clash checks passed');
}
main().catch(e=>{console.error(e);process.exit(1);});
