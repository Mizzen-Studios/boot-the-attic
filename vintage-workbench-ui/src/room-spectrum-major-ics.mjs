// Component-side original donor, normalized at 1440 x 867. For CPU and ROM
// render only the portions and contacts visible outside the fitted heatsink.
export const spectrumMajorIcs = Object.freeze({
 cpu:{outline:[913,245,986,427],rows:[[905,905,264,421,12],[991,993,247,421,13]]},
 ula:{outline:[490,259,570,561],rows:[[489,484,273,551,20],[573,568,273,551,20]],socket:true},
 rom:{outline:[1041,180,1121,343],rows:[[1034,1035,191,334,11],[1122,1125,202,334,10]]},
});

export function addSpectrumMajorIc({id,point,f,unit,parent,detail,box,mat,black,pin}){
 const {outline,rows,socket}=spectrumMajorIcs[id];
 const at=(u,v)=>{const [x,z]=point(u/1440,v/867);return [x-f.x,z-f.z];};
 const [l,n,r,s]=outline;
 const [x,z]=at((l+r)/2,(n+s)/2);
 const [x0,z0]=at(l,n),[x1,z1]=at(r,s);
 const w=x1-x0,d=z1-z0;
 const top=unit*.043,base=socket?top*.32:top*.14;
 if(socket){
  const socketFinish=mat('#161917',{roughness:.74});
  box(w*1.25,base,d*1.01,x,base/2,z,socketFinish,detail).name='spectrum-ula-visible-socket';
 }
 const body=box(w,top-base,d,x,(top+base)/2,z,black,parent);
 body.name='spectrum-donor-'+id;
 body.userData.teardownChip=id;
 body.userData.visibleContacts=rows.reduce((total,row)=>total+row[4],0);
 for(const [side,[a,b,p,q,count]] of rows.entries()){
  for(let i=0;i<count;i++){
   const t=i/(count-1),u=a+(b-a)*t,v=p+(q-p)*t;
   const [cx,cz]=at(u,v);
   const shoulder=side===0?x0:x1;
   // The low foot and raised bend share one endpoint and remain decorative.
   const foot=box(w*.085,top*.15,d*.020,cx,top*.082,cz,pin,detail);
   const lead=box(Math.abs(cx-shoulder)+w*.044,top*.20,d*.015,(cx+shoulder)/2,base+top*.095,cz,pin,detail);
   const drop=box(w*.040,base+top*.065,d*.015,cx,(base+top*.065)/2,cz,pin,detail);
   for(const visual of [foot,lead,drop])visual.raycast=()=>{};
  }
 }
 return {body,top};
}
