import * as THREE from "./vendor/three.module.js";
import {atariRamPartInfo} from "./room-board-metadata.mjs";
// Generated from docs/pcb-evidence/atari800-ram-runtime.json.
const atariRamIcs = [
 {"ref":"Z512","body":[[0.2244849,0.1213447],[0.1851659,0.2351565],42],"pinCount":16},
 {"ref":"Z511","body":[[0.3042475,0.1625858],[0.2627322,0.2738628],43],"pinCount":16},
 {"ref":"Z510","body":[[0.3844244,0.1986013],[0.3408222,0.3142105],44],"pinCount":16},
 {"ref":"Z509","body":[[0.4678449,0.2404344],[0.4242427,0.3560437],44],"pinCount":16},
 {"ref":"Z508","body":[[0.5479202,0.2804808],[0.5040052,0.3972848],43],"pinCount":16},
 {"ref":"Z507","body":[[0.631028,0.3235087],[0.5899347,0.440458],43],"pinCount":16},
 {"ref":"Z506","body":[[0.7166448,0.3678766],[0.678373,0.4849713],43],"pinCount":16},
 {"ref":"Z505","body":[[0.8069667,0.4161195],[0.7678587,0.5327675],44],"pinCount":16},
 {"ref":"Z502","body":[[0.1052474,0.4239673],[0.2234804,0.4857563],41],"pinCount":20},
 {"ref":"Z504","body":[[0.2488825,0.4979623],[0.3394154,0.5490413],41],"pinCount":16},
 {"ref":"Z503","body":[[0.3860381,0.57122],[0.4673715,0.6173854],41],"pinCount":16},
 {"ref":"Z501","body":[[0.4987296,0.6286874],[0.584659,0.6718606],41],"pinCount":14},
];
const atariRamPassives = [
 {"ref":"C517","finish":"ochre","body":[[0.2347167,0.1077452],[0.2693183,0.1248649],15],"fillets":[[0.2193503,0.1008995],[0.2821757,0.1303706]]},
 {"ref":"C515","finish":"ochre","body":[[0.3072651,0.1437714],[0.3443756,0.1622311],15],"fillets":[[0.2925241,0.1345362],[0.3552477,0.1680381]]},
 {"ref":"C513","finish":"ochre","body":[[0.3868167,0.1821763],[0.4220437,0.1969065],16],"fillets":[[0.3766792,0.1808469],[0.435323,0.2080845]]},
 {"ref":"C511","finish":"ochre","body":[[0.465743,0.2229707],[0.5051515,0.2399344],13],"fillets":[[0.4562308,0.2192518],[0.5168599,0.2461881]]},
 {"ref":"C509","finish":"ochre","body":[[0.5494761,0.2636091],[0.5850158,0.2771446],15],"fillets":[[0.5393386,0.2622797],[0.5986078,0.2871279]]},
 {"ref":"C507","finish":"ochre","body":[[0.6305987,0.3069384],[0.6703199,0.3227073],17],"fillets":[[0.6157559,0.3017341],[0.6856862,0.3295531]]},
 {"ref":"C505","finish":"ochre","body":[[0.7151682,0.3480235],[0.7537404,0.3645405],14],"fillets":[[0.7031471,0.3429645],[0.7680669,0.3790013]]},
 {"ref":"C503","finish":"ochre","body":[[0.8020431,0.3985105],[0.8411389,0.4166689],16],"fillets":[[0.7875131,0.3921114],[0.8570289,0.425156]]},
 {"ref":"C516","finish":"ochre","body":[[0.1692041,0.2742921],[0.2082999,0.2924505],15],"fillets":[[0.1565576,0.2716226],[0.2207429,0.3031818]]},
 {"ref":"C514","finish":"ochre","body":[[0.2465594,0.3101622],[0.2836699,0.328622],16],"fillets":[[0.2336003,0.3086874],[0.2949639,0.3401013]]},
 {"ref":"C512","finish":"ochre","body":[[0.3296672,0.3531901],[0.3662541,0.3700084],16],"fillets":[[0.3140974,0.3544061],[0.3784936,0.3888015]]},
 {"ref":"C510","finish":"ochre","body":[[0.4101644,0.3989088],[0.4472749,0.4173685],16],"fillets":[[0.3949072,0.3989301],[0.4596161,0.4321307]]},
 {"ref":"C508","finish":"ochre","body":[[0.4924359,0.44149],[0.5298591,0.458755],16],"fillets":[[0.4781168,0.4379271],[0.5432476,0.4768]]},
 {"ref":"C504","finish":"ochre","body":[[0.667851,0.5324594],[0.6974346,0.5468989],15],"fillets":[null,[0.7114485,0.5625545]]},
 {"ref":"C502","finish":"ochre","body":[[0.7454173,0.5711656],[0.7877566,0.5951417],16],"fillets":[[0.7249313,0.5656706],[0.7995742,0.6082625]]},
 {"ref":"C519","finish":"ochre","body":[[0.3698205,0.5421316],[0.351248,0.583958],13],"fillets":[[0.3775434,0.5271921],[0.3499029,0.6036658]]},
 {"ref":"C520","finish":"ochre","body":[[0.616846,0.6727114],[0.599008,0.7190153],15],"fillets":[[0.6205982,0.6583745],[0.5964048,0.7326041]]},
 {"ref":"R501","finish":"tan","body":[[0.6545595,0.6560878],[0.692819,0.6737995],14],"fillets":[[0.641913,0.6534183],[0.7072473,0.6842294]]},
 {"ref":"L501","finish":"green","body":[[0.68458,0.6979955],[0.7347588,0.7247971],23],"fillets":[[0.6753805,0.6930819],[0.7458419,0.7334403]]},
 {"ref":"C518","finish":"banded","body":[[0.7775126,0.7435476],[0.8199537,0.7634928],23],"fillets":[[0.7622555,0.7435689],[0.8318731,0.7725826]]},
 {"ref":"C521","finish":"glass","body":[[0.7780586,0.7778829],[0.8003264,0.7911383],12],"fillets":[[0.7569398,0.7638794],[0.8234306,0.8048405]]},
 {"ref":"C522","finish":"glass","body":[[0.7716957,0.7949105],[0.7953235,0.8102541],13],"fillets":[[0.7509988,0.7865793],[0.8178022,0.8263457]]},
 {"ref":"C523","finish":"glass","body":[[0.7676383,0.82134],[0.7910551,0.8338474],13],"fillets":[[0.7447451,0.810474],[0.8121739,0.8478509]]},
];
const atariRamEdgeFingers = [
 [[0.2214167,0.5840615],[0.2057825,0.6437983],16],
 [[0.2411027,0.5945762],[0.2254685,0.654313],16],
 [[0.2609435,0.6051736],[0.2453092,0.6649103],16],
 [[0.2806495,0.615699],[0.2650153,0.6754357],16],
 [[0.30042,0.6262588],[0.2847858,0.6859956],16],
 [[0.320346,0.6369017],[0.3047118,0.6966385],16],
 [[0.3403089,0.6475643],[0.3246746,0.707301],16],
 [[0.3603378,0.6582621],[0.3447035,0.7179989],16],
 [[0.3803892,0.6689721],[0.364755,0.7287088],16],
 [[0.4006038,0.6797691],[0.3849695,0.7395058],16],
 [[0.4209028,0.6906112],[0.4052686,0.750348],16],
 [[0.4410948,0.7013962],[0.4254605,0.7611329],16],
 [[0.4614315,0.7122584],[0.4457972,0.7719952],16],
 [[0.4819262,0.7232051],[0.4662919,0.7829418],16],
 [[0.5022946,0.7340843],[0.4866604,0.793821],16],
 [[0.5228771,0.7450778],[0.5072429,0.8048146],16],
 [[0.5434254,0.7560531],[0.5277911,0.8157898],16],
 [[0.5641392,0.7671168],[0.548505,0.8268535],16],
 [[0.5849016,0.7782064],[0.5692673,0.8379431],16],
 [[0.6057116,0.7893214],[0.5900773,0.8490582],16],
 [[0.6266378,0.8004986],[0.6110036,0.8602354],16],
 [[0.647677,0.8117361],[0.6320428,0.8714728],16],
];
const atariRamTraces = [
 {"path":[[0.824043,0.4783484],[0.8287482,0.4822233],[0.8616276,0.5787662],[0.8271156,0.692422],[0.7766614,0.721305]],"medianLocalContrast":44.17},
 {"path":[[0.8188291,0.494628],[0.8235343,0.4985029],[0.8524357,0.5847505],[0.8213632,0.6852643],[0.7702835,0.7165367]],"medianLocalContrast":42.0},
 {"path":[[0.8144515,0.5113543],[0.818844,0.5164239],[0.8435563,0.5895401],[0.816447,0.6785532],[0.7656801,0.7086309]],"medianLocalContrast":45.67},
 {"path":[[0.8104883,0.5228549],[0.8148809,0.5279246],[0.8347788,0.5902988],[0.8219512,0.628385],[0.8021055,0.6422965],[0.7892481,0.6367908]],"medianLocalContrast":35.5},
 {"path":[[0.8054854,0.5419707],[0.8098779,0.5470403],[0.8250631,0.5946417],[0.814948,0.6260062],[0.8026217,0.6330399],[0.7917496,0.6272329]],"medianLocalContrast":44.17},
 {"path":[[0.8014205,0.5575023],[0.805813,0.5625719],[0.8161838,0.5994313],[0.8094065,0.6216846],[0.8002145,0.6276689],[0.7918514,0.623202]],"medianLocalContrast":39.5},
];
const atariRamFragment = {"ref":"C506","polygon":[[0.5755437,0.4845178],[0.5869319,0.4810683],[0.598953,0.4861273],[0.6086761,0.4926823],[0.5977023,0.4909062],[0.5875648,0.4895768],[0.5762782,0.4889954]]};

// Exact pictured specimen, moderate-detail view only. Z profile, pin pitch,
// and coating finishes are proxies. No underside or guessed hidden continuation.
export function buildAtariRamOptical({group,detail,box,cylinder,mesh,mat,point,pixel,batch,register}){
 // Interactive picks live outside every batched group. Each is an invisible,
 // exactly fitted box tagged with its own registry id; visuals stay inert.
 const picks=new THREE.Group();picks.name='atari-ram-picks';group.add(picks);
 const pickMaterial=mat('#000',{visible:false});
 function addPick(ref,w,h,d,x,y,z,parent){
  const info=atariRamPartInfo(ref);
  const target=box(w,h,d,x,y,z,pickMaterial,parent);
  target.name='atari-ram-pick-'+info.id;target.userData.teardownChip=info.id;
  target.castShadow=target.receiveShadow=false;
  register?.(info.id,{body:target,label:info.label,info:info.info});
 }
 const black=mat('#282521',{roughness:.63}),socket=mat('#24231f',{roughness:.79});
 const pin=mat('#ad9d78',{metalness:.48,roughness:.42});
 const solder=mat('#afb1a1',{metalness:.40,roughness:.47});
 const finishes={ochre:mat('#cf8a22',{roughness:.62}),tan:mat('#a77856',{roughness:.69}),
  green:mat('#8fad28',{roughness:.65}),banded:mat('#b69f45',{roughness:.67}),glass:mat('#ae472d',{roughness:.44})};
 const gold=mat('#cb9b40',{metalness:.42,roughness:.42}), trace=mat('#8f9e72',{metalness:.12,roughness:.55});
 function axis([a,b,w]){
  const [x,z]=point(a),[u,v]=point(b);
  return {x:(x+u)/2,z:(z+v)/2,l:Math.hypot(u-x,v-z),w:w*pixel,angle:-Math.atan2(v-z,u-x)};
 }
 function mount([a,b,w],parent){
  const f=axis([a,b,w]), node=new THREE.Group();
  node.position.set(f.x,0,f.z);
  node.rotation.y=f.angle;parent.add(node);
  return [f,node];
 }
 function patchPoly(points,y,material,parent){
  const [a,...rest]=points.map(point);
  const s=new THREE.Shape();s.moveTo(a[0],-a[1]);for(const [x,z] of rest)s.lineTo(x,-z);s.closePath();
  const p=mesh(new THREE.ShapeGeometry(s),material,0,y,0,parent);p.rotation.x=-Math.PI/2;p.raycast=()=>{};return p;
 }
 const axialWire=new THREE.CylinderGeometry(.85*pixel,.85*pixel,1,8);
 const up=new THREE.Vector3(0,1,0);
 const leadFits=[];
 function segment(a,b,parent){
  const middle=a.clone().lerp(b,.5), span=b.clone().sub(a);
  if(span.lengthSq()<=1e-12)return;
  const piece=mesh(axialWire,pin,middle.x,middle.y,middle.z,parent);
  piece.quaternion.setFromUnitVectors(up,span.clone().normalize());
  piece.scale.y=span.length();
 }
 const partHeights={socket:6.0*pixel,ic:10.0*pixel};
 let body=null;
 for(const [i,p] of atariRamIcs.entries()){
  const [f,n]=mount(p.body,i<8?group:detail);
  box(f.l*1.05,partHeights.socket,f.w*1.35,0,partHeights.socket/2,0,socket,n);
  const shown=box(f.l,partHeights.ic,f.w,0,partHeights.socket+partHeights.ic/2,0,black,n);
  shown.name='atari-ram-ic-'+p.ref;
  shown.raycast=()=>{};
  addPick(p.ref,f.l*1.02,partHeights.socket+partHeights.ic,f.w*1.02,0,(partHeights.socket+partHeights.ic)/2,0,mount(p.body,picks)[1]);
  if(i<8)body??=shown;
  const sides=p.pinCount/2;
  for(const sign of [-1,1])for(let j=0;j<sides;j++){
   const pos=((j+.5)/sides-.5)*f.l;
   box(f.l/sides*.37,2.5*pixel,f.w*.19,pos,partHeights.socket+1.25*pixel,sign*f.w*.57,pin,n);
  }
  if(i<8){
   // Keep standalone body and aggregate pins per fitted RAM IC to reduce draw calls.
   const pinGroup=new THREE.Group();pinGroup.userData.staticBatch=true; n.add(pinGroup);
   for(const item of [...n.children])if(item.isMesh&&item!==shown)pinGroup.add(item);
   batch(pinGroup);pinGroup.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
  }
 }
 for(const p of atariRamPassives){
  const [f,n]=mount(p.body,detail);
  const thick=Math.min(f.w*.62,9*pixel);
  // Shape and height are display proxies: optical axis and body extent are the measured inputs.
  const part=cylinder(f.w*.48,f.l,0,thick*.68,0,finishes[p.finish],n);
  part.rotation.z=Math.PI/2;
  part.scale.x=thick/f.w;
  addPick(p.ref,f.l,thick*.96,f.w*.96,0,thick*.68,0,mount(p.body,picks)[1]);
  for(const [i,q] of p.fillets.entries())if(q){
   const [x,z]=point(q),[u,v]=point(p.body[i]);
   cylinder(3.5*pixel,1.15*pixel,x,.575*pixel,z,solder,detail);
   // Each lead terminates at an observed same-side fillet. The bends and
   // heights are approximations; retain the unseen C504 end as absent.
   const a=new THREE.Vector3(u,thick*.68,v),b=new THREE.Vector3(x,pixel*.95,z);
   const knee=a.clone().lerp(b,.72);knee.y=a.y*.96;
   segment(a,knee,detail);segment(knee,b,detail);
   leadFits.push({ref:p.ref,end:i,terminal:q,pad:[x,z]});
  }
 }
 patchPoly(atariRamFragment.polygon,1.1*pixel,finishes.ochre,detail);
 {
  const pts=atariRamFragment.polygon.map(point);
  const xs=pts.map(q=>q[0]),zs=pts.map(q=>q[1]);
  const [x0,x1,z0,z1]=[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)];
  addPick(atariRamFragment.ref,x1-x0,2.2*pixel,z1-z0,(x0+x1)/2,1.1*pixel,(z0+z1)/2,picks);
 }
 for(const p of atariRamEdgeFingers){
  const [f,n]=mount(p,detail);
  box(f.l,.66*pixel,f.w,0,.33*pixel,0,gold,n);
 }
 // Source-visible right-side fan-out only; omitted/hide-under-component
 // destinations not invented. Use independent thin planar segments, not nets.
 for(const {path} of atariRamTraces)for(let i=0;i<path.length-1;i++){
  const [f,n]=mount([path[i],path[i+1],1.35],detail);
  box(f.l+pixel,.20*pixel,f.w,0,.10*pixel,0,trace,n);
 }
 detail.userData.atariRamLeads=leadFits;
 group.userData.atariRamOptical={
  fittedIcs:atariRamIcs.length,fittedPassives:atariRamPassives.length,
  partialPassives:1,edgeFingers:atariRamEdgeFingers.length,visibleTraceFragments:atariRamTraces.length
 };
 batch(detail);
 detail.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return {body,top:partHeights.socket+partHeights.ic};
}
