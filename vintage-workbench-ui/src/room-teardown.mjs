import * as THREE from './vendor/three.module.js';

import { BOARD_PHOTOS, regionPolygon } from './room-board-photos.mjs';

/** Chip explanations for the photographed board revisions. */
export const TEARDOWNS = {
  nes:{name:'Nintendo NES',revision:'Front-loading NES · NES-CPU-07',size:[.76,.54,.19],shell:'#b9bab6',board:'#205b42',chips:[
    ['cpu','RP2A03G · U6','CPU + audio','Runs 6502-family game code. The same chip generates the NES sound channels.'],
    ['ppu','RP2C02G-0 · U5','Picture processing unit','Fetches tile and sprite data and draws the TV picture.'],
    ['ram','CPU RAM','Working memory','Holds 2 KiB of temporary game data, including counters and positions.'],
    ['vram','Nametable RAM','Background map','Stores the tile numbers and attributes that arrange a background on screen.'],
    ['cart','Cartridge connector','Game Pak connection','Connects the cartridge’s program and graphics hardware to the console.'],
  ]},
  gameboy:{name:'Game Boy',revision:'Original Game Boy · DMG-CPU-04',size:[.70,1.16,.18],shell:'#a9aaa3',board:'#2d6748',vertical:true,chips:[
    ['cpu','DMG-CPU B · U1','System chip','Runs the game and contains the logic for the LCD picture and sound. The graphics and sound units aren’t separate chips.'],
    ['wram','Work RAM','Working memory','Holds 8 KiB of temporary data such as scores and positions.'],
    ['vram','Video RAM','Graphics memory','Stores tiles and tile maps for the LCD.'],
    ['amp','Audio amplifier','Speaker driver','Boosts the sound signal so it can drive the small speaker.'],
    ['bias','IR3E02','LCD bias generator','Supplies the bias voltages the LCD needs to display the picture.'],
    ['speaker','Speaker','Sound output','Turns the amplified electrical signal into sound.'],
  ]},
  spectrum:{name:'ZX Spectrum',revision:'ZX Spectrum 48K · Issue 4B',size:[.92,.56,.07],shell:'#292c33',board:'#286443',chips:[
    ['cpu','NEC D780C-1 · IC2','Z80-compatible CPU','Runs BASIC or machine code and reads and writes the computer’s memory.'],
    ['ula','ULA','Display and I/O','Builds the TV picture from RAM and handles signals for the keyboard, cassette and beeper.'],
    ['lowram','Lower RAM','Screen and working memory','The first 16 KiB of RAM includes the screen bitmap and colour attributes.'],
    ['highram','Upper RAM','Extra working memory','Adds 32 KiB of storage for programs and data; the original 16K model did not have it.'],
    ['rom','16 KiB ROM','Firmware','Contains the built-in BASIC interpreter and firmware routines.'],
  ]},
  c64:{name:'Commodore 64',revision:'Commodore 64 · ASSY 250407 Rev. B',size:[1.42,.65,.18],shell:'#b4a385',board:'#35663b',chips:[
    ['cpu','MOS 6510','CPU','Runs 6502-family instructions. Its built-in I/O port helps decide which ROM or RAM is visible to programs.'],
    ['vic','VIC-II shield','Video chip underneath','The metal shield covers the VIC-II. The chip underneath draws character graphics or a bitmap and overlays hardware sprites.'],
    ['sid','SID','Sound synthesizer','Makes sound with three voices, waveform controls and a filter.'],
    ['cia','6526 CIA pair','I/O and timers','Scans the keyboard and joysticks, handles ports and provides timers.'],
    ['ram','DRAM bank','Working memory','Stores the program and its working data. The VIC-II also reads graphics data from RAM.'],
    ['rom','Firmware ROMs','Startup and characters','Hold the KERNAL routines, BASIC and built-in character patterns.'],
  ]},
  dos:{name:'DOS PC',revision:'IBM PC 5150 · 16–64 KB board',size:[1.21,.73,.20],shell:'#d5c7a9',board:'#226548',chips:[
    ['cpu','Intel 8088','CPU','Runs x86 instructions. Its external 8-bit data bus moves one byte at a time.'],
    ['pic','8259A','Interrupt controller','Prioritises hardware requests such as keyboard events and signals the CPU.'],
    ['timer','8253','Interval timer','Provides the system clock tick and timing for the PC speaker.'],
    ['ram','DRAM banks','Working memory','Hold DOS, programs and temporary data while the computer is on.'],
    ['rom','BIOS ROM','Firmware','Starts the machine and offers basic keyboard, display and disk services.'],
    ['slots','Expansion slots','Add-in cards','Connect display, disk and other adapter cards to the system bus.'],
  ]},
  atari:{name:'Atari 800',revision:'Atari 800 · motherboard and cards',size:[1.48,.76,.20],shell:'#c8b58f',board:'#327052',chips:[
    ['cpu','6502 · C014377','CPU','Runs the game and operating system instructions.'],
    ['antic','ANTIC · C012296','Display list processor','Reads a list of display instructions and fetches graphics data so the CPU doesn’t have to draw every line.'],
    ['gtia','GTIA · C014805','TV graphics chip','Turns ANTIC data into the TV picture and combines colour, player/missile graphics and collision information.'],
    ['pokey','POKEY · C012294','Sound and input','Generates four sound channels, reads the keyboard and paddles, and handles serial I/O.'],
    ['ram','16 KiB RAM card','Working memory','Stores programs, graphics data and the ANTIC display list. Additional cards expanded total RAM.'],
    ['pia','PIA · C014795','Peripheral interface','Reads digital joystick directions and provides control lines for the Atari serial interface.'],
    ['slots','RAM card sockets','Memory expansion','These sockets connect the removable RAM cards to the main board.'],
    ['cart','Cartridge sockets','Game and program connection','Connect software cartridges to the computer.'],
  ]},
  atari2600:{name:'Atari 2600',revision:'Atari 2600 · four-switch Rev. 16',size:[.92,.53,.17],shell:'#40352c',board:'#456438',chips:[
    ['cpu','MOS 6507','CPU','Runs 6502-family instructions. The game must time its writes to the video chip as the TV draws each scanline.'],
    ['tia','TIA','Video and sound','Creates the TV picture and sound, detects collisions and reads some controller signals.'],
    ['riot','MOS 6532 RIOT','RAM, I/O and timer','Provides 128 bytes of RAM, a timer and digital I/O for joysticks and console switches.'],
    ['cart','Cartridge connector','Game connection','Connects the cartridge ROM and any extra cartridge hardware to the console.'],
  ]},
};
const surfacePoint=(x,y,z)=>new THREE.Vector3(x,y,z);

export function buildTeardownTools({box,cylinder,mat,parent,batch}) {
  const group=new THREE.Group();group.name='teardown-tools';parent.add(group);
  const tool=new THREE.Group();tool.name='teardown-screwdriver';tool.userData.staticBatch=true;group.add(tool);
  const grip=mat('#ba6b27',{roughness:.38}), rubber=mat('#61341e'), steel=mat('#a8b9b8',{metalness:.72,roughness:.32}), slot=mat('#465048');
  const shaft=(r,l,x,material)=>{const item=cylinder(r,l,x,.052,0,material,tool);item.rotation.z=Math.PI/2;};
  shaft(.055,.26,-.15,grip);shaft(.044,.03,-.292,rubber);shaft(.038,.065,.012,rubber);shaft(.015,.26,.162,steel);
  box(.054,.016,.022,.305,.052,0,steel,tool);
  for(let i=0;i<4;i++)shaft(.057,.013,-.247+i*.051,rubber);
  for(const [x,z,turn] of [[.16,.16,.35],[.26,.13,1.12],[.33,.23,2.4]]){
    const screw=new THREE.Group();screw.name='teardown-screw';screw.userData.staticBatch=true;screw.position.set(x,0,z);screw.rotation.y=turn;group.add(screw);
    cylinder(.027,.014,0,.020,0,steel,screw);box(.043,.002,.005,0,.028,0,slot,screw);box(.005,.002,.043,0,.028,0,slot,screw);
  }
  tool.rotation.y=-.26;
  batch(group);group.userData.staticBatch=true;
  const hit=new THREE.Mesh(new THREE.BoxGeometry(.73,.13,.17),mat('#000000',{visible:false}));
  hit.position.y=.052;hit.name='teardown-tool-hit';tool.add(hit); // padded raycast target, not a rendered object
  return {group,tool,hit};
}

export function buildTeardownBoard({id,original,box,roundBox,cylinder,mesh,mat,materials,textures,document}) {
  const spec=TEARDOWNS[id], [w,d,height]=spec.size;
  const group=new THREE.Group();group.name='teardown-'+id;group.visible=false;original.parent.add(group);
  const board=new THREE.Group();board.name='teardown-board';group.add(board);
  if(spec.vertical){board.position.y=d/2;board.rotation.x=Math.PI/2;}
  const shell=mat(spec.shell);
  const views=new Map();
  const chips=new Map();
  for(const photo of BOARD_PHOTOS[id]){
    const group=new THREE.Group();board.add(group);group.visible=false;
    // Preserve the photograph's measured aspect ratio. It is a flat photograph,
    // not a guessed 3D replica of the board or any of its hidden layers.
    const width=Math.min(w,d*photo.aspect)*.93,depth=width/photo.aspect;
    const ink=new THREE.MeshBasicMaterial({color:'#1b211b',toneMapped:false});materials.add(ink);
    const surface=mesh(new THREE.PlaneGeometry(width,depth),ink,0,.06,0,group);
    surface.name='teardown-pcb';surface.rotation.x=-Math.PI/2;
    surface.receiveShadow=surface.castShadow=false;
    const view={photo,group,width,depth,surface,ready:false,error:false};
    const photograph=document.createElement('img');
    photograph.onload=()=>{
      if(!materials.has(ink))return;
      // WebGL allocates immutable storage on first upload. Never resize an
      // already-rendered 1×1 placeholder texture to fit the decoded photo.
      const texture=new THREE.Texture(photograph);
      texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;textures.add(texture);
      ink.color.set('#ffffff');ink.map=texture;ink.needsUpdate=true;view.ready=true;
    };
    photograph.onerror=()=>{view.error=true;};
    photograph.src=photo.asset;
    for(const [key,region] of Object.entries(photo.regions)){
      const polygon=regionPolygon(region);
      const points=polygon.map(([u,v])=>[(u-.5)*width,(v-.5)*depth]);
      const shape=new THREE.Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
      const material=new THREE.MeshBasicMaterial({visible:false});
      materials.add(material);
      const body=mesh(new THREE.ShapeGeometry(shape),material,0,.062,0,group);
      body.name='teardown-chip-'+key;body.rotation.x=-Math.PI/2;body.userData.teardownChip=key;body.castShadow=body.receiveShadow=false;
      const borderGeometry=new THREE.BufferGeometry().setFromPoints(points.map(([x,z])=>new THREE.Vector3(x,.064,z)));
      const borderMaterial=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});materials.add(borderMaterial);
      const backing=new THREE.LineLoop(borderGeometry,borderMaterial);backing.visible=false;
      backing.raycast=()=>{};group.add(backing);
      chips.set(key,{body,backing,view});
    }
    views.set(photo.key,view);
  }
  const first=views.values().next().value;
  first.group.visible=true;
  // The front/top shell opens like an exhibit rather than suggesting a real hinge.
  const lid=new THREE.Group();lid.name='teardown-lifted-shell';lid.position.set(0,.08,-d*.475);board.add(lid);
  roundBox(w,.036,d,0,.01,d*.475,shell,lid,.012);
  box(w*.94,Math.min(height,.09),.024,0,-.024,d*.95,shell,lid);
  const lip=mat(id==='nes'?'#555a5a':id==='atari2600'?'#866344':'#47483f');
  box(w*.93,.006,.023,0,.031,d*.89,lip,lid);
  if(id==='gameboy'){
    roundBox(w*.80,.018,d*.33,0,.034,d*.28,mat('#5c5f66'),lid,.009);
    roundBox(w*.54,.009,d*.23,0,.047,d*.28,mat('#718353'),lid,.006);
  }else if(id==='c64'||id==='spectrum'||id==='atari'){
    for(let r=0;r<3;r++)for(let c=0;c<9;c++)box(w*.069,.01,d*.078,(c-4)*w*.088,.033,(.5+r*.12)*d,lip,lid);
  }else{
    for(let i=0;i<6;i++)box(w*.010,.008,d*.30,w*(.22+i*.026),.033,d*.58,lip,lid);
  }
  const syncPose=()=>{group.position.copy(original.position);group.rotation.copy(original.rotation);group.scale.copy(original.scale);};
  function setLift(amount){lid.rotation.x=-amount*(spec.vertical?1.80:2.2);}
  return {group,board,chips,lid,syncPose,setLift,center:surfacePoint(0,.078,0),spec,views,activeView:first};
}
