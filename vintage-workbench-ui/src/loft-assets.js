import * as THREE from './vendor/three.module.js';

// Original, deterministic procedural assets. No remote images, fonts, models or HDRIs.
export function createLoftMaterials(materials, textures) {
  let seed = 7319;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  function surface(kind, palette, width = 512, height = 256) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(width, height);
    // Column-only terms are hoisted; arithmetic order is unchanged so output is identical.
    const driftX = new Float64Array(width), wanderX = new Float64Array(width), knotDx = new Float64Array(width), knot2Dx = new Float64Array(width);
    for (let x = 0; x < width; x++) { driftX[x] = Math.sin(x * .013) * 2.5; wanderX[x] = 9 * Math.sin(x * .007); knotDx[x] = (x - 172) * .14; knot2Dx[x] = (x - width * .71) * .19; }
    const out = pixels.data, r0 = palette[0], g0 = palette[1], b0 = palette[2];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const noise = random() - .5;
      const drift = driftX[x] + Math.sin(x * .031 + y * .009) * .8;
      const wandering=y+wanderX[x]+3*Math.sin(x*.021+y*.018);
      const grain=Math.sin(wandering*.20+drift)*.055-Math.pow(Math.abs(Math.sin(wandering*.37+drift*.3)),18)*.13+Math.sin(y*1.63+drift)*.022;
      let value=kind==='timber'?.80+grain+noise*.07:kind==='plastic'?.95+noise*.035:.90+noise*.07;
      if (kind === 'timber') {
        const knot = Math.hypot(knotDx[x], y - 163);
        value += Math.sin(knot * 1.5) * Math.max(0, 1 - knot / 29) * .15;
        const knot2=Math.hypot(knot2Dx[x],y-height*.34);
        value-=Math.pow(Math.abs(Math.sin(knot2*.42)),12)*Math.max(0,1-knot2/24)*.18;
        if(random()<.0018)value*=.35;
        if((y%79<1.3)&&(x%273>21)&&(x%273<202))value*=.66;
      } else if (kind === 'plastic' && random() < .004) value *= .70;
      const i = (y * width + x) * 4;
      out[i] = Math.min(255, Math.round(r0 * value));
      out[i + 1] = Math.min(255, Math.round(g0 * value));
      out[i + 2] = Math.min(255, Math.round(b0 * value));
      out[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
    textures.add(texture); return texture;
  }
  function material(color, extra = {}) { const value = new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra }); materials.add(value); return value; }
  const oakMap=surface('timber',[193,133,80],1024,256);
  const plasticMap = surface('plastic', [255, 243, 216], 512, 512);
  const paperMap = surface('paper', [255, 242, 213], 128, 128);
  // A local softbox-like environment provides restrained metal reflections.
  const env = document.createElement('canvas'); env.width = 256; env.height = 128;
  const ctx = env.getContext('2d'), data = ctx.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const top = Math.max(0, 1 - y / 100), warm = Math.exp(-((x - 72) ** 2 / 700 + (y - 55) ** 2 / 500));
    const cool = Math.exp(-((x - 210) ** 2 / 160 + (y - 58) ** 2 / 700));
    const i = (y * 256 + x) * 4;
    data.data[i] = 20 + top * 30 + warm * 140 + cool * 55;
    data.data[i + 1] = 21 + top * 28 + warm * 103 + cool * 72;
    data.data[i + 2] = 18 + top * 28 + warm * 55 + cool * 105;
    data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  const environment = new THREE.CanvasTexture(env); environment.colorSpace = THREE.SRGBColorSpace;
  environment.mapping = THREE.EquirectangularReflectionMapping; textures.add(environment);
  return {
    oak: material('#f0d4b0', {map:oakMap,bumpMap:oakMap,bumpScale:.012,roughness:.59}),
    darkOak: material('#8b6750', {map:oakMap,bumpMap:oakMap,bumpScale:.014}),
    plastic: material('#e3d2b0', {map:plasticMap,bumpMap:plasticMap,bumpScale:.0007,roughness:.55}),
    paper: material('#edddbd', {map:paperMap,roughness:.95}),
    brass: material('#c09a54', {metalness:.82,roughness:.28,envMapIntensity:.7}),
    bronze: material('#574133', {metalness:.68,roughness:.54}),
    iron: material('#222727', {metalness:.55,roughness:.45}),
    environment,
  };
}

// Extrude + triangulation is the costly part; repeated sizes are built once and
// each caller receives its own clone, so later disposal or mutation stays isolated.
const roundedBoxCache = new Map();
export function roundedBoxGeometry(width, height, depth, radius = .025) {
  const key = width + '|' + height + '|' + depth + '|' + radius;
  let cached = roundedBoxCache.get(key);
  if (!cached) { cached = buildRoundedBoxGeometry(width, height, depth, radius); roundedBoxCache.set(key, cached); }
  return cached.clone();
}

function buildRoundedBoxGeometry(width, height, depth, radius) {
  const r = Math.max(.001, Math.min(radius, width / 3, height / 3, depth / 3));
  const w = width / 2 - r, h = height / 2 - r;
  const shape = new THREE.Shape();
  const corner=Math.min(r,w/2,h/2);
  shape.moveTo(-w+corner,-h);shape.lineTo(w-corner,-h);shape.quadraticCurveTo(w,-h,w,-h+corner);
  shape.lineTo(w,h-corner);shape.quadraticCurveTo(w,h,w-corner,h);shape.lineTo(-w+corner,h);
  shape.quadraticCurveTo(-w,h,-w,h-corner);shape.lineTo(-w,-h+corner);shape.quadraticCurveTo(-w,-h,-w+corner,-h);shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - r * 2, bevelEnabled: true, bevelSegments: Math.max(width,height,depth)<.2?2:3, curveSegments: Math.max(width,height,depth)<.2?2:5, steps: 1, bevelSize: r, bevelThickness: r });
  geometry.translate(0, 0, -depth / 2 + r);
  const position=geometry.attributes.position,normal=geometry.attributes.normal,uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));if(ny>=nx&&ny>=nz)uv.setXY(i,position.getX(i)/width+.5,position.getZ(i)/depth+.5);else if(nz>=nx)uv.setXY(i,position.getX(i)/width+.5,position.getY(i)/height+.5);else uv.setXY(i,position.getZ(i)/depth+.5,position.getY(i)/height+.5);}
  return geometry;
}

// Batch inert set dressing by material without any third-party geometry dependency.
// Interactive hardware and key travel never enter this path.
export function batchStaticLoft(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), batches = new Map(), source = [];
  root.traverse(object => {
    if (!object.isMesh || Array.isArray(object.material)) return;
    for(let ancestor=object;ancestor&&ancestor!==root;ancestor=ancestor.parent)if(ancestor.userData.keepUnbatched)return;
    const original = object.geometry;
    const geometry = original.index ? original.toNonIndexed() : original.clone();
    geometry.applyMatrix4(inverse.clone().multiply(object.matrixWorld));
    // Sky/rain and label planes must not become opaque shadow casters after batching.
    const key=object.material.uuid+':'+Number(object.castShadow)+':'+Number(object.receiveShadow);
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = { material:object.material, castShadow:object.castShadow, receiveShadow:object.receiveShadow, position: [], normal: [], uv: [] });
    for (const key of ['position','normal','uv']) {
      const values = geometry.attributes[key]?.array;
      if (values) for (const value of values) batch[key].push(value);
    }
    geometry.dispose(); source.push(object);
  });
  for (const object of source) { object.removeFromParent(); object.geometry.dispose(); }
  for (const batch of batches.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, batch.material); mesh.castShadow = batch.castShadow; mesh.receiveShadow = batch.receiveShadow; root.add(mesh);
  }
  return { sourceMeshes: source.length, drawCalls: batches.size };
}

// Collapse inert siblings only. Named validation landmarks, editable key meshes,
// framebuffers, visibility-controlled parts and direct raycast targets stay intact.
export function batchInertHardware(root) {
  const groups=[]; root.traverse(o=>{if(o.isGroup&&!o.userData.staticBatch)groups.push(o);});
  let sourceMeshes=0,drawCalls=0;
  for(const group of groups) {
    const meshes=group.children.filter(o=>o.isMesh&&!o.userData.action&&!o.userData.keyCodes&&!o.userData.dynamic&&!o.name&&o!==group.userData.tag);
    if(meshes.length<3)continue;
    const batch=new THREE.Group();batch.name='batched-inert-hardware';batch.userData.staticBatch=true;group.add(batch);
    for(const mesh of meshes)batch.add(mesh);
    const stats=batchStaticLoft(batch);sourceMeshes+=stats.sourceMeshes;drawCalls+=stats.drawCalls;
  }
  return {sourceMeshes,drawCalls};
}

// Reference 01 has painted tongue-and-groove boards, not patterned wallpaper.
// Each face gets subtly shifted paint, with physical hairline seams and no giant knots.
export function buildLoftWall({root, box, mat, materials, textures}) {
  const wall=new THREE.Group();wall.name='painted-olive-wall';root.add(wall);
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=512;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,512);
  let seed=8019;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  for(let y=0;y<512;y++)for(let x=0;x<128;x++) {
    // Quiet brushed paint: low contrast, fine vertical pores, restrained age spots.
    const broad=Math.sin(x*.041+y*.009)*.025+Math.sin(y*.023-x*.019)*.019;
    const pores=Math.pow(Math.abs(Math.sin(x*1.71+Math.sin(y*.009)*.5)),22)*.026;
    const wear=random()<.0014?-.12:0,value=.95+broad-pores+(random()-.5)*.035+wear;
    const i=(y*128+x)*4,out=pixels.data;out[i]=Math.round(117*value);out[i+1]=Math.round(121*value);out[i+2]=Math.round(81*value);out[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);const paint=new THREE.CanvasTexture(canvas);paint.colorSpace=THREE.SRGBColorSpace;paint.wrapS=paint.wrapT=THREE.RepeatWrapping;paint.anisotropy=4;paint.name='fine-olive-paint';textures.add(paint);
  const tones=['#b7b7a3','#b0b09d','#bcbbaa'].map(color=>mat(color,{map:paint,bumpMap:paint,bumpScale:.0023,roughness:.91}));
  const seam=mat('#353c26',{roughness:1}),edge=mat('#777a51',{roughness:.93});
  // A genuine opening behind the angled casement, rather than wall boards
  // intersecting the exterior layers. Interior reveals close its exposed edges.
  const opening={left:-5.16,right:-2.98,bottom:1.02,top:5.08};
  for(const [left,right,bottom,top] of [[-5.5,5.5,-.6,opening.bottom],[-5.5,5.5,opening.top,8.4],[-5.5,opening.left,opening.bottom,opening.top],[opening.right,5.5,opening.bottom,opening.top]])box(right-left,top-bottom,.12,(left+right)/2,(bottom+top)/2,-1.84,seam,wall);
  for(let i=0;i<22;i++) {
    const x=-5.04+i*.48,left=x-.237,right=x+.237;
    const sections=right<=opening.left||left>=opening.right?[[left,right,-.37,8.23]]:[[left,right,-.37,opening.bottom],[left,right,opening.top,8.23],...(left<opening.left?[[left,opening.left,opening.bottom,opening.top]]:[]),...(right>opening.right?[[opening.right,right,opening.bottom,opening.top]]:[])];
    for(const [a,b,c,d] of sections){
      const board=box(b-a,d-c,.068,(a+b)/2,(c+d)/2,-1.75,tones[i%3],wall),uv=board.geometry.attributes.uv;
      for(let v=0;v<uv.count;v++)uv.setXY(v,uv.getX(v)+i*.277,uv.getY(v)*(d-c)/3.3+c/3.3+i*.137);
      box(.008,d-c,.008,b-.006,(c+d)/2,-1.712,edge,wall);
    }
  }
  wall.userData.design={boardCount:22,finish:'matte olive painted tongue-and-groove',paintTexture:[128,512],seamWidth:.006,opening};
  return wall;
}

// A layered miniature exterior: cloudy blue sky, distant roofs, near buildings,
// bare branches and rain on the glass. No photograph, network asset or refraction pass.
export function buildLoftWindow({root,mesh,box,roundBox,mat,wood,edgeWood,materials,textures,reduced=false,animated=false}) {
  const group=new THREE.Group();group.name='rain-window';group.position.set(-4.07,3.06,-1.58);group.rotation.set(0,0,0);root.add(group);
  const w=1.78,h=3.56;
  const motionLayers=[];
  const layer=name=>{if(!animated)return group;const item=new THREE.Group();item.name=name;item.userData.keepUnbatched=true;item.userData.staticBatch=true;group.add(item);motionLayers.push(item);return item;};
  const farLayer=layer('window-distant-roofs'),nearLayer=layer('window-near-houses'),branchLayer=layer('window-wind-branches');
  let seed=40931;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const makeTexture=(width,height,paint,name)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d'),data=ctx.createImageData(width,height);paint(data.data,width,height);ctx.putImageData(data,0,0);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.name=name;textures.add(texture);return texture;};
  const skyMap=makeTexture(128,256,(data,width,height)=>{
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
      const t=y/(height-1),cloud=Math.sin(x*.037+y*.027)*Math.sin(y*.031-x*.013)*.12+Math.sin(x*.10+y*.016)*.025;
      const moon=Math.exp(-((x-width*.70)**2/(width*width*.18)+(y-height*.18)**2/(height*height*.07)));
      const shade=cloud+moon*.13+(random()-.5)*.025,i=(y*width+x)*4;
      data[i]=48+t*15+shade*110;data[i+1]=69+t*17+shade*120;data[i+2]=95+t*18+shade*145;data[i+3]=255;
    }
  },'rainy-blue-evening');
  const sky=new THREE.MeshBasicMaterial({map:skyMap,color:'#ffffff',toneMapped:false});materials.add(sky);
  const back=mesh(new THREE.PlaneGeometry(w+.86,h+.70),sky,0,0,-.61,group);back.castShadow=back.receiveShadow=false;
  const far=mat('#283648',{roughness:1}),near=mat('#182b37',{roughness:.95}),roof=mat('#17232f',{roughness:.94});
  const warm=new THREE.MeshBasicMaterial({color:'#d6a163',toneMapped:false});materials.add(warm);
  const darkWindow=mat('#344b5b',{roughness:.9});
  // Rain-dark slate at street level belongs to the exterior lightbox, never the
  // warm timber room floor. A tapered path and quiet puddles recede behind houses.
  const groundMaterial=new THREE.MeshBasicMaterial({color:'#202f3b',toneMapped:false});materials.add(groundMaterial);
  const ground=mesh(new THREE.PlaneGeometry(w+.40,.44),groundMaterial,0,-1.68,-.34,nearLayer);ground.name='exterior-wet-ground';ground.castShadow=ground.receiveShadow=false;
  const pathMaterial=new THREE.MeshBasicMaterial({color:'#344856',toneMapped:false});materials.add(pathMaterial);
  const pathShape=new THREE.Shape();pathShape.moveTo(-.34,-1.90);pathShape.lineTo(.45,-1.90);pathShape.lineTo(.14,-1.48);pathShape.lineTo(.07,-1.48);pathShape.closePath();
  const lane=mesh(new THREE.ShapeGeometry(pathShape),pathMaterial,0,0,-.325,nearLayer);lane.name='exterior-receding-lane';lane.castShadow=lane.receiveShadow=false;
  for(let i=0;i<6;i++){const puddle=mesh(new THREE.PlaneGeometry(.06+i*.024,.008+i*.0015),pathMaterial,-.04+i*.017,-1.56-i*.047,-.31,nearLayer);puddle.castShadow=puddle.receiveShadow=false;}
  let buildingCount=0;const roofCache=new Map();
  function building(x,y,width,height,z,material,lit=false) {
    const buildingLayer=z<-.35?farLayer:nearLayer;
    box(width,height,.055,x,y+height/2,z,material,buildingLayer);
    const peak=height*.30,roofKey=width+'|'+height;
    let roofGeometry=roofCache.get(roofKey);
    if(!roofGeometry){const shape=new THREE.Shape();shape.moveTo(-width*.57,0);shape.lineTo(0,peak);shape.lineTo(width*.57,0);shape.closePath();roofGeometry=new THREE.ExtrudeGeometry(shape,{depth:.06,bevelEnabled:false});roofCache.set(roofKey,roofGeometry);}
    mesh(roofGeometry.clone(),roof,x,y+height,z-.025,buildingLayer);
    box(width*.09,height*.24,.045,x+width*.22,y+height+peak*.52,z-.014,roof,buildingLayer);
    for(let row=0;row<2;row++)for(let col=0;col<2;col++) {
      const wx=x+(col-.5)*width*.44,wy=y+height*(.27+row*.35),ww=width*.12,wh=height*.16;
      box(ww+.014,wh+.014,.008,wx,wy,z+.031,roof,buildingLayer);
      box(ww,wh,.009,wx,wy,z+.037,lit&&(row+col)%3!==0?warm:darkWindow,buildingLayer);
      box(.004,wh,.01,wx,wy,z+.043,roof,buildingLayer);
    }
    buildingCount++;
  }
  for(let i=0;i<7;i++)building(-.88+i*.29,-1.78,.29,.30+(i%3)*.13,-.43,far,i%3===0);
  building(-.57,-1.78,.48,.86,-.27,near,true);building(.35,-1.78,.58,.60,-.25,near,true);building(.84,-1.78,.30,.79,-.30,near,false);
  const branch=mat('#1d2d38',{roughness:1});
  let branchSegments=0;
  const twig=(from,to,radius)=>{const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a),mid=a.clone().add(b).multiplyScalar(.5);const value=mesh(new THREE.CylinderGeometry(radius*.56,radius,delta.length(),6),branch,mid.x,mid.y,mid.z,branchLayer);value.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());branchSegments++;};
  // Irregular tapered forks, not a ladder-like repeated tree icon.
  const trunk=[[-.76,-1.77,-.12],[-.64,-.96,-.115],[-.51,-.21,-.10],[-.37,.45,-.08],[-.20,1.10,-.075],[-.27,1.76,-.06]];
  for(let i=1;i<trunk.length;i++)twig(trunk[i-1],trunk[i],.025-i*.0032);
  const forks=[
    [[-.64,-.96,-.115],[-.23,-.59,-.10],[.12,-.17,-.085],[.48,.04,-.07]],
    [[-.51,-.21,-.10],[-.83,.29,-.085],[-.87,.78,-.065]],
    [[-.37,.45,-.08],[.04,.75,-.07],[.31,1.17,-.06],[.69,1.40,-.045]],
    [[-.20,1.10,-.075],[-.57,1.40,-.06],[-.72,1.79,-.045]],
    [[.12,-.17,-.085],[.18,.22,-.065],[.43,.57,-.05]],
    [[.04,.75,-.07],[.01,1.18,-.05],[.18,1.58,-.035]],
  ];
  forks.forEach((points,i)=>{
    for(let j=1;j<points.length;j++) {
      twig(points[j-1],points[j],.013-j*.0024);
      const p=points[j],sign=(i+j)%2?1:-1;
      const tip=[Math.max(-.88,Math.min(.87,p[0]+sign*(.11+random()*.13))),Math.min(1.77,p[1]+.12+random()*.17),p[2]+.006];
      twig(p,tip,.0036);twig(tip,[tip[0]-sign*.06,Math.min(1.78,tip[1]+.12),tip[2]+.004],.0020);
    }
    const p=points[1],sign=i%2?1:-1;twig(p,[Math.max(-.88,Math.min(.88,p[0]+sign*.17)),Math.min(1.77,p[1]+.21),p[2]+.012],.0045);
  });
  // One alpha sheet: animate only its UV offset, never regenerate pixels or geometry.
  const rainMap=makeTexture(reduced?256:512,reduced?512:1024,(data,width,height)=>{
    const pixel=(x,y,a)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=width||y>=height)return;const i=(y*width+x)*4;data[i]=179;data[i+1]=205;data[i+2]=224;data[i+3]=Math.max(data[i+3],a);};
    const scale=width/512;
    for(let n=0;n<260;n++) {
      const x=random()*width,y=random()*height,length=(5+random()*29)*scale;
      for(let j=0;j<length;j++)pixel(x+j*.12,y-j,Math.round((1-j/length)*(70+random()*80)));
      const rx=(.7+random()*.9)*scale,ry=rx*(1.5+random());
      for(let a=0;a<Math.PI*2;a+=.30)pixel(x+Math.cos(a)*rx,y+Math.sin(a)*ry,a<3.2?170:65);
    }
    for(let n=0;n<15;n++) {const x=random()*width,y=random()*height,len=height*(.08+random()*.15);for(let j=0;j<len;j++)pixel(x+Math.sin(j*.05)*scale*1.5,y+j,30+Math.sin(j*.12)*18);}
  },'individual-rain-beads');
  rainMap.wrapT=THREE.RepeatWrapping;
  const rain=new THREE.MeshBasicMaterial({map:rainMap,transparent:true,opacity:.82,depthWrite:false,toneMapped:false});materials.add(rain);
  const glazing=mesh(new THREE.PlaneGeometry(w,h),rain,0,0,.065,group);glazing.castShadow=glazing.receiveShadow=false;
  const putty=mat('#76664b',{roughness:.85}),seal=mat('#292c27',{roughness:.96});
  for(const x of [-.96,.96]) {roundBox(.15,3.91,.22,x,0,.08,edgeWood,group,.012);box(.028,3.64,.052,x-Math.sign(x)*.093,0,.131,putty,group);}
  for(const y of [-1.88,1.88])roundBox(2.06,.15,.22,0,y,.08,wood,group,.012);
  for(const x of [-.90,0,.90]) {box(.046,3.65,.13,x,0,.112,seal,group);box(.026,3.65,.15,x,0,.137,wood,group);}
  for(const y of [-1.80,-.59,.61,1.80]) {box(1.84,.046,.13,0,y,.112,seal,group);box(1.84,.026,.15,0,y,.137,wood,group);}
  const sill=roundBox(2.14,.11,.43,0,-1.96,.19,wood,group,.018);sill.name='window-sill';box(2.10,.045,.05,0,-1.91,.36,edgeWood,group);
  const latch=mat('#927044',{metalness:.76,roughness:.48});box(.05,.14,.045,.055,-.58,.26,latch,group);roundBox(.13,.025,.035,.095,-.51,.29,latch,group,.006);
  // Square plumb casement and shallow timber reveals join the true wall aperture.
  group.updateMatrixWorld(true);const inverse=group.matrixWorld.clone().invert();
  const frontCorners=[[-1.045,1.95,.08],[1.045,1.95,.08],[1.045,-1.95,.08],[-1.045,-1.95,.08]].map(p=>new THREE.Vector3(...p));
  const rearCorners=[[-5.16,5.08,-1.71],[-2.98,5.08,-1.71],[-2.98,1.02,-1.71],[-5.16,1.02,-1.71]].map(p=>new THREE.Vector3(...p).applyMatrix4(inverse));
  const revealMaterial=mat('#a67a4f',{map:wood.map,roughness:.86,side:THREE.DoubleSide});
  for(let i=0;i<4;i++){const j=(i+1)%4,reveal=new THREE.BufferGeometry();reveal.setAttribute('position',new THREE.Float32BufferAttribute([...frontCorners[i],...rearCorners[i],...rearCorners[j],...frontCorners[i],...rearCorners[j],...frontCorners[j]],3));reveal.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));reveal.computeVertexNormals();mesh(reveal,revealMaterial,0,0,0,group);}
  group.userData.design={plumb:true,sillHeight:1.10,sillBottom:new THREE.Box3().setFromObject(sill).min.y,frontLimit:-1.175,layers:6,exteriorGround:true,buildingCount,branchSegments,rainTexture:[rainMap.image.width,rainMap.image.height],rainSheets:1,animated};
  let elapsed=0;
  const motionStats={sourceMeshes:0,drawCalls:0};
  for(const item of motionLayers){const stats=batchStaticLoft(item);motionStats.sourceMeshes+=stats.sourceMeshes;motionStats.drawCalls+=stats.drawCalls;}
  group.userData.motionStats=motionStats;
  group.userData.updateWeather=(delta,enabled,lookX=0,lookY=0)=>{
    if(!animated)return;
    if(enabled)elapsed+=Math.max(0,Math.min(delta,.1));else elapsed=0;
    const x=enabled?Math.max(-1,Math.min(1,lookX)):0,y=enabled?Math.max(-1,Math.min(1,lookY)):0;
    skyMap.offset.x=enabled?Math.sin(elapsed*.045)*.018:0;
    rainMap.offset.y=enabled?(elapsed*.014)%1:0;
    farLayer.position.set(x*.004,y*.002,0);
    nearLayer.position.set(x*.012,y*.005,0);
    branchLayer.position.set(x*.022+(enabled?Math.sin(elapsed*.63)*.006:0),y*.008,0);
    branchLayer.rotation.z=enabled?Math.sin(elapsed*.47)*.0025:0;
  };
  return group;
}

// A mechanically coherent articulated lamp: turned base, paired arms, springs,
// stepped pivots and a hollow bell shade with rolled rim and a visible warm bulb.
export function buildLoftLamp({root,mesh,box,cylinder,segment,mat,materials,loftMaterials}) {
  const group=new THREE.Group();group.name='brass-task-lamp';root.add(group);
  const brass=loftMaterials.brass,bronze=loftMaterials.bronze;
  const shadeMetal=mat('#967044',{metalness:.80,roughness:.39,envMapIntensity:.78});
  const lathe=(points,material,parent=group)=>mesh(new THREE.LatheGeometry(points.map(p=>new THREE.Vector2(...p)),32),material,0,0,0,parent);
  const base=new THREE.Group();base.position.set(-3.38,.99,.22);group.add(base);
  lathe([[0,0],[.30,0],[.31,.028],[.30,.065],[.24,.083],[.21,.12],[.13,.16],[.10,.20],[.075,.22],[.075,.31]],brass,base);
  cylinder(.304,.018,0,.025,0,bronze,base);cylinder(.09,.022,0,.215,0,bronze,base);
  const joints=[[-3.38,1.30,.22],[-3.64,2.83,.16],[-3.67,3.98,.11]];
  const armSegments=[];
  for(let i=1;i<joints.length;i++)for(const dz of [-.055,.055]){const from=joints[i-1].map((v,k)=>k===2?v+dz:v),to=joints[i].map((v,k)=>k===2?v+dz:v);armSegments.push({from,to,radius:i===1?.022:.024});segment(from,to,i===1?.022:.024,brass,group);}
  for(const [x,y,z] of joints) {
    cylinder(.085,.17,x,y,z,bronze,group).rotation.x=Math.PI/2;
    for(const dz of [-.10,.10]) {cylinder(.068,.025,x,y,z+dz,brass,group).rotation.x=Math.PI/2;cylinder(.024,.029,x,y,z+dz*1.12,bronze,group).rotation.x=Math.PI/2;}
    const slot=box(.026,.005,.003,x,y,z+.128,brass,group);slot.rotation.z=.45;
  }
  // The spring has real open coils, not a thick cylinder pasted along an arm.
  function spring(from,to) {
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),axis=b.clone().sub(a),direction=axis.clone().normalize(),normal=new THREE.Vector3(0,0,1),side=new THREE.Vector3().crossVectors(direction,normal).normalize(),points=[];
    for(let i=0;i<=96;i++){const t=i/96,angle=t*Math.PI*20;points.push(a.clone().addScaledVector(axis,t).addScaledVector(normal,Math.cos(angle)*.027).addScaledVector(side,Math.sin(angle)*.027));}
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),96,.007,5,false),bronze,0,0,0,group);
  }
  spring([-3.45,1.54,.29],[-3.55,2.12,.27]);spring([-3.64,2.90,.25],[-3.65,3.29,.23]);
  const shade=new THREE.Group();shade.name='hollow-lamp-shade';shade.position.set(-3.20,3.56,.18);shade.scale.setScalar(.88);shade.rotation.set(-.30,0,.20);group.add(shade);
  // The yoke meets the top cap. Its upper elbow stays above the bell, and the
  // paired arms are entirely left of the shell instead of piercing its opening.
  shade.updateMatrixWorld(true);const cap=shade.localToWorld(new THREE.Vector3(0,.342,0));
  const yoke=[new THREE.Vector3(...joints[2]),new THREE.Vector3(cap.x,4.015,cap.z),cap];
  for(let i=1;i<yoke.length;i++)segment(yoke[i-1].toArray(),yoke[i].toArray(),.026,brass,group);
  const outer=[[.079,.27],[.12,.24],[.13,.16],[.19,.13],[.29,.055],[.365,-.055],[.39,-.135],[.39,-.151]];
  lathe(outer,shadeMetal,shade);
  const enamel=mat('#e6d0a1',{roughness:.50,emissive:'#b78042',emissiveIntensity:.10});
  lathe([[.377,-.145],[.375,-.128],[.35,-.05],[.275,.052],[.18,.12],[.119,.151]],enamel,shade);
  const rim=mesh(new THREE.TorusGeometry(.385,.011,8,40),brass,0,-.146,0,shade);rim.rotation.x=Math.PI/2;
  cylinder(.105,.055,0,.282,0,brass,shade);cylinder(.082,.024,0,.318,0,bronze,shade);
  const vents=mat('#392f23',{roughness:.8});for(let i=0;i<12;i++){const a=i*Math.PI/6;const vent=box(.014,.055,.008,Math.sin(a)*.122,.211,Math.cos(a)*.122,vents,shade);vent.rotation.y=a;}
  cylinder(.047,.08,0,.105,0,bronze,shade);
  const bulbMaterial=mat('#fff1c4',{roughness:.27,emissive:'#ffd38e',emissiveIntensity:2.1});
  const bulb=mesh(new THREE.SphereGeometry(.074,16,12),bulbMaterial,0,.003,0,shade);bulb.scale.y=1.23;
  // A real front-facing rocker on the base, with an independent transform.
  const switchGroup=new THREE.Group();switchGroup.name='lamp-light-switch';switchGroup.position.set(-3.38,1.115,.485);switchGroup.userData.keepUnbatched=true;switchGroup.userData.staticBatch=true;group.add(switchGroup);
  box(.145,.115,.025,0,0,0,brass,switchGroup);box(.109,.083,.027,0,0,.012,bronze,switchGroup);
  const rocker=box(.081,.061,.024,0,0,.032,mat('#252a25',{roughness:.50}),switchGroup);rocker.name='lamp-switch-rocker';rocker.rotation.x=-.20;
  box(.006,.016,.002,0,.014,.013,mat('#eadbb4',{roughness:.8}),rocker);
  const wire=new THREE.CatmullRomCurve3([new THREE.Vector3(-3.40,1.25,.18),new THREE.Vector3(-3.48,1.05,-.05),new THREE.Vector3(-3.35,1.00,-.49),new THREE.Vector3(-3.00,1.00,-.72)]);
  mesh(new THREE.TubeGeometry(wire,18,.010,5,false),mat('#342e24',{roughness:.73}),0,0,0,group);
  group.updateMatrixWorld(true);shade.updateMatrixWorld(true);const shadeBounds=new THREE.Box3().setFromObject(shade);group.userData.shadeCorners=[];for(const x of [shadeBounds.min.x,shadeBounds.max.x])for(const y of [shadeBounds.min.y,shadeBounds.max.y])for(const z of [shadeBounds.min.z,shadeBounds.max.z])group.userData.shadeCorners.push(new THREE.Vector3(x,y,z));
  group.userData.design={pairedArmSegments:4,springs:2,pivots:3,openShade:true,rolledRim:true,bulb:true,armSegments,yoke:yoke.map(p=>p.toArray()),switch:true};
  const light=new THREE.PointLight('#ffd092',6.5,5,2);light.name='task-lamp-warm-light';light.position.set(-3.17,3.39,.25);
  const setPowered=on=>{light.intensity=on?6.5:0;bulbMaterial.emissiveIntensity=on?2.1:0;enamel.emissiveIntensity=on?.10:0;rocker.rotation.x=on?-.20:.20;};
  return {group,light,switchGroup,setPowered};
}

// Original room spirit: a rounded closed volume with a soft three-lobed hem.
// Built independently from numeric profiles, not traced/imported mascot artwork.
export function softSpiritGeometry() {
  const profile=[[0,.075],[.068,.075],[.092,.083],[.104,.12],[.106,.20],[.100,.265],[.084,.310],[.055,.340],[.022,.351],[0,.353]];
  const geometry=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),28),position=geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i),a=Math.atan2(z,x);
    const hem=Math.max(0,1-(y-.075)/.085)*.014*(.6+Math.cos(a*3+.5));
    position.setXYZ(i,x*(1+.025*Math.sin(a)),y+hem,z);
  }
  geometry.computeVertexNormals();return geometry;
}
