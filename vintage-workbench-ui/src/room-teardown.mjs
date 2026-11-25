import * as THREE from './vendor/three.module.js';

/** Representative teaching layouts, not measurements or repair diagrams. */
export const TEARDOWNS = {
  nes:{name:'Nintendo NES',revision:'Front-loading NTSC NES',size:[.76,.54,.19],shell:'#b9bab6',board:'#205b42',chips:[
    ['cpu','Ricoh 2A03','CPU + audio','Runs 6502-family game code. The same chip generates the NES sound channels.'],
    ['ppu','Ricoh 2C02','Picture processing unit','Fetches tile and sprite data and draws the TV picture.'],
    ['ram','CPU RAM','Working memory','Holds 2 KiB of temporary game data, including counters and positions.'],
    ['vram','Nametable RAM','Background map','Stores the tile numbers and attributes that arrange a background on screen.'],
    ['cart','Cartridge connector','Game Pak connection','Connects the cartridge’s program and graphics hardware to the console.'],
  ]},
  gameboy:{name:'Game Boy',revision:'Original monochrome DMG',size:[.70,1.16,.18],shell:'#a9aaa3',board:'#2d6748',vertical:true,chips:[
    ['cpu','DMG-CPU','System chip','Runs the game and contains the logic for the LCD picture and sound. The graphics and sound units aren’t separate chips.'],
    ['wram','Work RAM','Working memory','Holds 8 KiB of temporary data such as scores and positions.'],
    ['vram','Video RAM','Graphics memory','Stores tiles and tile maps for the LCD.'],
    ['amp','Audio amplifier','Speaker driver','Boosts the sound signal so it can drive the small speaker.'],
    ['cart','Cartridge connector','Game connection','Links the system chip to program memory and any extra hardware inside the cartridge.'],
  ]},
  spectrum:{name:'ZX Spectrum',revision:'Sinclair ZX Spectrum 48K',size:[.92,.56,.07],shell:'#292c33',board:'#286443',chips:[
    ['cpu','Z80A','CPU','Runs BASIC or machine code and reads and writes the computer’s memory.'],
    ['ula','ULA','Display and I/O','Builds the TV picture from RAM and handles signals for the keyboard, cassette and beeper.'],
    ['lowram','Lower RAM','Screen and working memory','The first 16 KiB of RAM includes the screen bitmap and colour attributes.'],
    ['highram','Upper RAM','Extra working memory','Adds 32 KiB of storage for programs and data; the original 16K model did not have it.'],
    ['rom','16 KiB ROM','Firmware','Contains the built-in BASIC interpreter and firmware routines.'],
  ]},
  c64:{name:'Commodore 64',revision:'Breadbin-era C64',size:[1.42,.65,.18],shell:'#b4a385',board:'#35663b',chips:[
    ['cpu','MOS 6510','CPU','Runs 6502-family instructions. Its built-in I/O port helps decide which ROM or RAM is visible to programs.'],
    ['vic','VIC-II','Video chip','Draws character graphics or a bitmap and overlays hardware sprites.'],
    ['sid','SID','Sound synthesizer','Makes sound with three voices, waveform controls and a filter.'],
    ['cia','6526 CIA pair','I/O and timers','Scans the keyboard and joysticks, handles ports and provides timers.'],
    ['ram','DRAM bank','Working memory','Stores the program and its working data. The VIC-II also reads graphics data from RAM.'],
    ['rom','Firmware ROMs','Startup and characters','Hold the KERNAL routines, BASIC and built-in character patterns.'],
  ]},
  dos:{name:'DOS PC',revision:'IBM PC 5150-style system unit',size:[1.21,.73,.20],shell:'#d5c7a9',board:'#226548',chips:[
    ['cpu','Intel 8088','CPU','Runs x86 instructions. Its external 8-bit data bus moves one byte at a time.'],
    ['pic','8259A','Interrupt controller','Prioritises hardware requests such as keyboard events and signals the CPU.'],
    ['timer','8253','Interval timer','Provides the system clock tick and timing for the PC speaker.'],
    ['ram','DRAM banks','Working memory','Hold DOS, programs and temporary data while the computer is on.'],
    ['rom','BIOS ROM','Firmware','Starts the machine and offers basic keyboard, display and disk services.'],
    ['slots','Expansion slots','Add-in cards','Connect display, disk and other adapter cards to the system bus.'],
  ]},
  atari:{name:'Atari 800',revision:'Atari 800 with GTIA',size:[1.48,.76,.20],shell:'#c8b58f',board:'#327052',chips:[
    ['cpu','6502','CPU','Runs the game and operating system instructions.'],
    ['antic','ANTIC','Display list processor','Reads a list of display instructions and fetches graphics data so the CPU doesn’t have to draw every line.'],
    ['gtia','GTIA','TV graphics chip','Turns ANTIC data into the TV picture and combines colour, player/missile graphics and collision information.'],
    ['pokey','POKEY','Sound and input','Generates four sound channels, reads the keyboard and paddles, and handles serial I/O.'],
    ['ram','RAM modules','Working memory','Store programs, graphics data and the ANTIC display list.'],
  ]},
  atari2600:{name:'Atari 2600',revision:'NTSC Atari VCS / 2600',size:[.92,.53,.17],shell:'#40352c',board:'#456438',chips:[
    ['cpu','MOS 6507','CPU','Runs 6502-family instructions. The game must time its writes to the video chip as the TV draws each scanline.'],
    ['tia','TIA','Video and sound','Creates the TV picture and sound, detects collisions and reads some controller signals.'],
    ['riot','MOS 6532 RIOT','RAM, I/O and timer','Provides 128 bytes of RAM, a timer and digital I/O for joysticks and console switches.'],
    ['cart','Cartridge connector','Game connection','Connects the cartridge ROM and any extra cartridge hardware to the console.'],
  ]},
};
const connectorIds=new Set(['cart','slots']);
const memoryIds=new Set(['ram','rom','wram','vram','lowram','highram']);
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
  const shell=mat(spec.shell), plated=mat('#c7a65e',{metalness:.56,roughness:.4}), dark=mat('#283034');
  roundBox(w,.042,d,0,.022,0,shell,board,.012);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=320;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=spec.board;ctx.fillRect(0,0,512,320);
  ctx.strokeStyle='#7f9a58';
  for(let i=0;i<23;i++){
    const x=25+(i*73)%460,y=28+(i*39)%270;
    ctx.strokeRect(x,y,Math.min(48+(i*13)%95,490-x),Math.min(11+(i*11)%65,305-y));
    ctx.fillStyle='#bdb074';ctx.fillRect(x-2,y-2,5,5);
  }
  ctx.strokeStyle='#d0cb83';ctx.strokeRect(9,9,494,302);
  const locations=spec.chips.map(([key,label],i)=>{
    const count=spec.chips.length;
    const columns=3, row=Math.floor(i/columns), col=i%columns, rowCount=Math.min(columns,count-columns*row);
    const x=(col-(rowCount-1)/2)*.29, z=row===0?-.23:.23;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px monospace';ctx.fillStyle='#e0d8a8';
    ctx.fillText(label,256+x*512,160+(z+.13)*320,138);
    return {key,x,z};
  });
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);
  const ink=new THREE.MeshStandardMaterial({map,roughness:.82});materials.add(ink);
  const pcb=box(w*.94,.019,d*.92,0,.052,0,mat(spec.board),board);pcb.name='teardown-pcb';
  mesh(new THREE.PlaneGeometry(w*.94,d*.92),ink,0,.062,0,board).rotation.x=-Math.PI/2;
  const chips=new Map();
  for(const {key,x,z} of locations){
    const connector=connectorIds.has(key), memory=memoryIds.has(key);
    const chip=new THREE.Group();chip.name='teardown-chip-'+key;chip.position.set(x*w,.062,z*d);board.add(chip);
    const cw=w*(connector?.222:memory?.165:.215),cd=d*(connector?.12:.164);
    const backing=box(cw*1.03,.006,cd*1.16,0,.004,0,plated,chip);backing.visible=false;
    const body=roundBox(cw,connector?.034:.024,cd,0,.019,0,dark,chip,.004);body.userData.teardownChip=key;
    for(const side of [-1,1])for(let pin=0;pin<(memory?4:6);pin++)
      box(cw*.07,.008,cd*.19,(-.40+pin*(memory?.265:.16))*cw,.008,side*cd*.54,plated,chip);
    if(!connector)cylinder(Math.min(cw,cd)*.085,.004,-cw*.35,.033,-cd*.25,plated,chip);
    chips.set(key,{body,backing});
  }
  for(const signX of [-1,1])for(const signZ of [-1,1]){
    cylinder(.015,.014,signX*w*.437,.066,signZ*d*.418,plated,board);
  }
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
  return {group,board,pcb,chips,lid,syncPose,setLift,center:surfacePoint(0,.078,0),spec};
}
