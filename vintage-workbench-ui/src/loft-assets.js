import * as THREE from './vendor/three.module.js';

// Original, deterministic procedural assets. No remote images, fonts, models or HDRIs.
export function createLoftMaterials(materials, textures) {
  let seed = 7319;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  function surface(kind, palette, width = 512, height = 256) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const noise = random() - .5;
      const drift = Math.sin(x * .013) * 2.5 + Math.sin(x * .031 + y * .009) * .8;
      const wandering=y+9*Math.sin(x*.007)+3*Math.sin(x*.021+y*.018);
      const grain=Math.sin(wandering*.20+drift)*.055-Math.pow(Math.abs(Math.sin(wandering*.37+drift*.3)),18)*.13+Math.sin(y*1.63+drift)*.022;
      let value=kind==='timber'?.80+grain+noise*.07:kind==='plastic'?.95+noise*.035:.90+noise*.07;
      if (kind === 'timber') {
        const knot = Math.hypot((x - 172) * .14, y - 163);
        value += Math.sin(knot * 1.5) * Math.max(0, 1 - knot / 29) * .15;
        const knot2=Math.hypot((x-width*.71)*.19,y-height*.34);
        value-=Math.pow(Math.abs(Math.sin(knot2*.42)),12)*Math.max(0,1-knot2/24)*.18;
        if(random()<.0018)value*=.35;
        if((y%79<1.3)&&(x%273>21)&&(x%273<202))value*=.66;
      } else if (kind === 'plastic' && random() < .004) value *= .70;
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) pixels.data[i + c] = Math.min(255, Math.round(palette[c] * value));
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4;
    textures.add(texture); return texture;
  }
  function material(color, extra = {}) { const value = new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra }); materials.add(value); return value; }
  const oakMap=surface('timber',[193,133,80],1024,256);
  const oliveMap=surface('timber',[133,140,92],512,256);oliveMap.center.set(.5,.5);oliveMap.rotation=Math.PI/2;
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
    panel: material('#a9ad91', {map:oliveMap,bumpMap:oliveMap,bumpScale:.008}),
    panelEdge: material('#313721', {roughness:.92}),
    plastic: material('#e3d2b0', {map:plasticMap,bumpMap:plasticMap,bumpScale:.0007,roughness:.55}),
    paper: material('#edddbd', {map:paperMap,roughness:.95}),
    brass: material('#c09a54', {metalness:.82,roughness:.28,envMapIntensity:.7}),
    bronze: material('#574133', {metalness:.68,roughness:.54}),
    iron: material('#222727', {metalness:.55,roughness:.45}),
    environment,
  };
}

export function roundedBoxGeometry(width, height, depth, radius = .025) {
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
    const original = object.geometry;
    const geometry = original.index ? original.toNonIndexed() : original.clone();
    geometry.applyMatrix4(inverse.clone().multiply(object.matrixWorld));
    let batch = batches.get(object.material);
    if (!batch) batches.set(object.material, batch = { position: [], normal: [], uv: [] });
    for (const key of ['position','normal','uv']) {
      const values = geometry.attributes[key]?.array;
      if (values) for (const value of values) batch[key].push(value);
    }
    geometry.dispose(); source.push(object);
  });
  for (const object of source) { object.removeFromParent(); object.geometry.dispose(); }
  for (const [material, batch] of batches) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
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
