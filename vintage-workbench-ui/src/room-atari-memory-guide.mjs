// Generated optical stations from docs/pcb-evidence/atari800-installed-guide.json.
export const atariMemoryGuideRows = [
  ["rear RAM",[157,109,363,132],[
    [117,[175.88,183.77,191.81,199.71,207.6,215.5,223.39,231.43,239.33,247.22,254.97,262.87,270.91,278.8,286.55,294.59,302.34,310.38,318.13,326.17,333.92,341.81]],
    [126,[176.02,183.92,191.81,199.85,207.75,215.5,223.39,231.29,239.18,247.08,255.12,262.87,270.76,278.65,286.7,294.59,302.49,310.38,318.27,326.17,334.06,341.96]],
  ]],
  ["middle RAM",[157,145,363,167],[
    [153,[176.02,183.92,191.81,199.71,207.6,215.5,223.39,231.29,239.18,247.08,255.12,263.01,270.76,278.8,286.7,294.59,302.49,310.38,318.27,326.32,334.21,342.11]],
    [162,[176.02,183.92,191.81,199.71,207.6,215.64,223.39,231.29,239.18,247.08,255.12,263.01,270.91,278.8,286.7,294.74,302.63,310.53,318.42,326.32,334.21,342.11]],
  ]],
  ["front RAM",[157,180,364,201],[
    [188,[176.17,184.06,191.96,199.85,207.75,215.64,223.68,231.43,239.33,247.22,255.26,263.16,271.05,278.95,286.99,294.74,302.78,310.67,318.57,326.46,334.5,342.4]],
    [197,[176.17,184.21,192.11,200.0,207.89,215.79,223.68,231.58,239.47,247.37,255.26,263.16,271.05,279.09,286.99,294.88,302.78,310.53,318.57,326.46,334.5,342.25]],
  ]],
  ["front ROM / OS J107",[148,218,370,237],[
    [224.2,[176.17,184.21,192.11,199.85,207.6,215.5,223.54,231.29,239.33,247.08,255.41,262.72,270.91,278.95,286.7,294.59,302.49,310.38,318.13,326.02,333.48,341.52]],
    [232.4,[176.75,184.94,192.69,200.44,206.29,216.23,224.12,232.02,240.06,247.95,255.99,263.89,271.78,279.53,287.43,295.61,303.22,311.11,319.15,326.9,334.8,342.69]],
  ]],
];

// The installed guide hides the CPU-side connector; never add a fifth visible slot
// from a different bare motherboard donor. The guide/cavity height is stylized.
export function buildAtariMemoryGuide({group,detail,box,mat,screenPoint,batch}) {
  const beige=mat('#aa976e',{roughness:.77}), green=mat('#397f65',{roughness:.64});
  const plastic=mat('#272622',{roughness:.65}), recess=mat('#152421',{roughness:.85});
  const spring=mat('#b29a5e',{roughness:.49,metalness:.50});
  const [x0,z0]=screenPoint(0,0),[x1,z1]=screenPoint(500,671);
  const unit=Math.min(x1-x0,z1-z0);
  const wallTop=unit*.073;
  function rectangle([left,top,right,bottom],height,y,material,parent){
    const [a,b]=screenPoint(left,top),[c,d]=screenPoint(right,bottom);
    return box(c-a,height,d-b,(a+c)/2,y,(b+d)/2,material,parent);
  }
  // Only the frame surfaces visible around these four openings. The existing
  // lower case and original lid remain untouched; cart cut-outs stay separate.
  for(const outline of [[89,89,107,242],[414,89,432,242],
    [104,89,417,107],[104,133,417,143],[104,169,417,177],
    [104,203,417,213],[104,238,417,242]]){
    rectangle(outline,wallTop*.89,wallTop*.445,beige,detail);
  }
  let body=null;
  group.userData.atariGuideOpticalStationCount=0;
  for(const [index,[role,bounds,faces]] of atariMemoryGuideRows.entries()){
    const [l,t,r,b]=bounds;
    const housing=index===3?plastic:green;
    const lip=(b-t)*.15, end=(r-l)*.075;
    const visible=rectangle([l,t,r,t+lip],wallTop*.72,wallTop*.36,housing,group);
    visible.name='atari-installed-slot-'+index;
    visible.userData.atariSlotRole=role;
    body??=visible;
    rectangle([l,b-lip,r,b],wallTop*.72,wallTop*.36,housing,detail);
    rectangle([l,t+lip,l+end,b-lip],wallTop*.72,wallTop*.36,housing,detail);
    rectangle([r-end,t+lip,r,b-lip],wallTop*.72,wallTop*.36,housing,detail);
    rectangle([l+end,t+lip,r-end,b-lip],wallTop*.23,wallTop*.115,recess,detail);
    for(const [y,centres] of faces)for(const x of centres){
      group.userData.atariGuideOpticalStationCount++;
      // A small marker at the measured optical station, not a reconstructed
      // spring, width, physical installed height, or electrical pin number.
      rectangle([x-1.64,y-1.35,x+1.64,y+1.35],
        wallTop*.13,wallTop*.345,spring,detail);
    }
  }
  // The parent already names and tags the logical slot hit area as one exhibit.
  // Preserve that path so guide decoration cannot steal selection.
  batch(detail);
  detail.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
  return {body,top:wallTop};
}
