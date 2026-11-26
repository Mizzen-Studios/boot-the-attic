'use strict';
// Return one screen ray whose nearest opaque mesh actually belongs to target.
module.exports=function solidTarget(THREE,root,camera,target,width,height){
 const ray=new THREE.Raycaster(),targetBox=new THREE.Box3().setFromObject(target);
 const {min,max}=targetBox;
 function visible(o){for(;o;o=o.parent)if(!o.visible)return false;return true;}
 const values=[.5,.32,.68,.15,.85];
 for(const y of values)for(const x of values)for(const z of [.5,.8,.2]){
  const world=new THREE.Vector3(min.x+(max.x-min.x)*x,min.y+(max.y-min.y)*y,min.z+(max.z-min.z)*z);
  const p=world.clone().project(camera),px=(p.x+1)*width/2,py=(1-p.y)*height/2;
  if(px<8||px>width-8||py<8||py>height-8||Math.abs(p.z)>=1)continue;
  ray.setFromCamera(new THREE.Vector2(p.x,p.y),camera);
  const first=ray.intersectObject(root,true).find(({object})=>object.isMesh&&visible(object)&&object.material?.visible&&(!object.material.transparent||object.material.opacity>=.6));
  for(let o=first?.object;o;o=o.parent)if(o===target)return {x:px,y:py,world};
 }
 return null;
};
