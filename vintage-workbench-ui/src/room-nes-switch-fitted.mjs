import * as THREE from './vendor/three.module.js';

const prefix='nes-sw02-';
export const NES_SWITCH_CHIPS=Object.freeze([
  [prefix+'power','Power switch','Latching power switch','Stays in the selected position. It connects the unregulated supply to the mainboard’s regulator path through P6 pins 1 and 2.'],
  [prefix+'reset','Reset switch','Momentary reset switch','Returns when the button is released. Pressing it connects the reset switch contacts on the P6 reset circuit.'],
  [prefix+'led','Power LED','Red status light','The LED and its clear light guide carry the power indication to the front of the console.'],
  [prefix+'harness','P6 harness','Five-way harness','Connects the daughterboard’s switches and LED to the mainboard. The original board labels the wire colours and pin numbers beside the solder holes.'],
  [prefix+'bracket','Mounting bracket','Steel mounting bracket','Secures the assembly in the lower case and holds the button mechanisms in alignment.'],
]);

// Hole order is shared with tools/nes-sw-02/make_body.py.
// Group placement uses the observed holes; bodies are clean-room geometric
// approximations of the Nintendo manual and iFixit installed assembly photos.
export function addNesSwitchPopulation({parent,mat,mesh,box,holes,scale,top}){
  const parts=new Map();
  const makePart=name=>{
    const g=new THREE.Group();
    g.name=prefix+name;parent.add(g);
    return g;
  };
  const cast=(g,key,body,center,radius)=>{
    const id=prefix+key;
    g.userData.teardownChip=body.userData.teardownChip=id;
    body.name='teardown-chip-'+id;
    const points=Array.from({length:32},(_,i)=>{
      const a=i*Math.PI/16;
      return new THREE.Vector3(center.x+Math.cos(a)*radius,center.y+.003,center.z+Math.sin(a)*radius);
    });
    const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({color:'#ffbb58',transparent:true,opacity:.95}));
    backing.visible=false;backing.raycast=()=>{};parent.add(backing);
    parts.set(id,{body,backing});
  };
  const blue=mat('#296995',{roughness:.83}),red=mat('#a9472e',{roughness:.78});
  const steel=mat('#a8adb2',{roughness:.42,metalness:.65}),solder=mat('#b0aaa0',{roughness:.39,metalness:.67});
  const wire=(group,a,b,c,color,r=.0015)=>{
    const curve=new THREE.QuadraticBezierCurve3(...[a,b,c].map(p=>new THREE.Vector3(...p)));
    const shape=mesh(new THREE.TubeGeometry(curve,12,r,6,false),color,0,0,0,group);
    shape.raycast=()=>{};
    return shape;
  };
  const size=px=>px*scale;
  for(const [key,indexes] of [['reset',[9,10]],['power',[11,12,13,14]]]){
    const a=holes[indexes[0]],b=holes[indexes[1]],x=(a[0]+b[0])/2;
    // Front is positive depth for this 180-degree in-plane display.
    const z=(a[1]+b[1])/2+size(38);
    const g=makePart(key), w=size(149),d=size(106),h=.021;
    const body=box(w,h,d,x,top+h/2+.004,z,blue,g);
    for(const i of indexes){
      const [u,v]=holes[i];
      const geometry=new THREE.CylinderGeometry(.00133,.0015,.007,7);
      mesh(geometry,solder,u,top+.002,v,g).name='switch-terminal-or-tab';
    }
    box(w*.91,.0035,d*.86,x,top+.005,z,steel,g);
    box(w*.45,.015,size(39),x,top+.009,z+d*.61,blue,g);
    box(w*.49,.009,size(22),x,top+.007,z+d*.87,red,g);
    cast(g,key,body,new THREE.Vector3(x,top+h+.004,z),Math.max(w,d)*.62);
  }
  const [b1,b2]=holes.slice(5,7);
  const g=makePart('bracket');
  const bracketX=(b1[0]+b2[0])/2,bracketZ=(b1[1]+b2[1])/2;
  const ears=[b1,b2];
  for(const [x,z] of ears){
    box(size(52),.0035,size(30),x,top+.011,z,steel,g);
    mesh(new THREE.CylinderGeometry(.004,.0034,.0025,10),steel,x,top+.014,z,g);
  }
  const brace=box(Math.abs(b1[0]-b2[0])+size(25),.0036,size(13),bracketX,top+.011,bracketZ+size(11),steel,g);
  // Bent front flange stands along board width rather than filling the LED window.
  box(Math.abs(b1[0]-b2[0])+size(25),.009,size(5),bracketX,top+.009,bracketZ+size(20),steel,g);
  cast(g,'bracket',brace,new THREE.Vector3(bracketX,top+.013,bracketZ+size(11)),.035);

  const [[aX,aZ],[bX,bZ]]=holes.slice(7,9);
  const ledGroup=makePart('led'),ledX=(aX+bX)/2,ledZ=(aZ+bZ)/2;
  for(const [x,z] of [[aX,aZ],[bX,bZ]]) wire(ledGroup,[x,top,z],[x,top+.012,z],[ledX+(x-ledX)*.55,top+.011,ledZ+size(22)],solder,.00075);
  const led=mesh(new THREE.CapsuleGeometry(.0054,.006,5,12),mat('#de3026',{roughness:.35}),ledX,top+.011,ledZ+size(23),ledGroup);
  led.rotation.x=Math.PI/2;
  const guide=mat('#cfd8df',{roughness:.36,transparent:true,opacity:.58,depthWrite:false});
  box(.012,.009,size(34),ledX,top+.011,ledZ+size(46),guide,ledGroup).name='light-guide';
  cast(ledGroup,'led',led,new THREE.Vector3(ledX,top+.011,ledZ+size(23)),.014);

  const harness=makePart('harness'),maxX=Math.max(...holes.map(p=>p[0]));
  const connectorX=maxX+size(50),connectorZ=holes[2][1]-size(56);
  const plug=box(.017,.010,.016,connectorX,top+.011,connectorZ,blue,harness);
  box(.015,.0038,.008,connectorX,top+.017,connectorZ+.002,blue,harness);
  // Physical row from the original component-side artwork: 5, 2, 1, 4, 3.
  const colors=['#e9e6da','#c7312c','#694337','#e2b732','#e1793c'];
  for(let i=0;i<5;i++){
    const [x,z]=holes[i],p=i-2;
    const insulation=mat(colors[i],{roughness:.74}),wireX=connectorX-.009;
    const endZ=connectorZ+p*.0025;
    const line=wire(harness,[x,top+.001,z],[x+size(34),top+.030,z-size(45)],[wireX,top+.010,endZ],insulation,.00138);
    line.name='P6-wire-'+[5,2,1,4,3][i];
    box(.0021,.0025,.0014,connectorX+.0086,top+.012,endZ,solder,harness);
  }
  cast(harness,'harness',plug,new THREE.Vector3(connectorX,top+.011,connectorZ),.016);
  return parts;
}
