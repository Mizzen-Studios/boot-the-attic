import {ATARI_CX40_CHIPS,buildAtariCx40Board} from './room-atari-cx40-board.mjs';
import {buildC64RfStudy} from './room-c64-rf-study.mjs';
import {buildIbmPsuStudy} from './room-ibm5150-psu.mjs';
import {IBM_MODEL_F_CHIPS,IBM_MODEL_F_KEY,mountIbmModelF} from './room-ibm-model-f.mjs';
import {IBM_TANDON_CHIPS,mountIbmTandonDrives} from './room-ibm-tandon-drive.mjs';
import {mountC64Keyboard,C64_KEYBOARD_CHIPS} from './room-c64-keyboard-board.mjs';
import {IBM_FDC_CHIPS,buildIbmFdc} from './room-ibm-fdc.mjs';
import {mountIbm5150Adapter,mountIbm5150Planar} from './room-ibm5150-installed.mjs';
import {IBM_MDA_CHIPS,buildIbmMda} from './room-ibm-mda.mjs';
import { SPECTRUM_RF_CHIPS, buildSpectrumRf } from './room-spectrum-rf.mjs';
import { ATARI_POWER_CHIPS, buildAtariPowerBoard } from './room-atari-power-board.mjs';
import {mountAtariInstalledBoards} from './room-atari-installed.mjs';
import { buildAtariRfBView } from './room-atari-rf-b.mjs';
import * as THREE from './vendor/three.module.js';
import {attachAtariKeyboardToLid,ATARI_KEYBOARD_CHIPS} from './room-atari-keyboard.mjs';
import { buildAtari2600RearView } from './room-atari2600-optical.mjs';
import {buildC64ReplicaRearView} from './room-c64-replica.mjs';

import { BOARD_PHOTOS } from './room-board-photos.mjs';
import { buildTeardownCase, buildRemovedCover } from './room-teardown-case.mjs';
import { buildBoardMesh } from './room-board-mesh.mjs';
import { NES_SWITCH_CHIPS } from './room-nes-switch-fitted.mjs';
import { buildNesSwitchBoard } from './room-nes-switch.mjs';
import {buildDmgLcd06Exhibit, attachDmgLcd06ToLid, DMG_LCD06_CHIPS, DMG_LCD06_INSTALLED_CHIPS} from './room-dmg-lcd06.mjs';
import {DMG_A2_CHIPS,buildDmgA2Power} from './room-dmg-a2-power.mjs';
import {buildDmgCpu04Rear} from './room-dmg-cpu04-rear.mjs';
import {buildDmgCpu06Exhibit, DMG_CPU06_CHIPS} from './room-dmg-cpu06.mjs';
import { buildDmgJack03Exhibit, buildDmgJack03Installed, JACK03_CHIPS, JACK03_INSTALLED_CHIP } from './room-dmg-jack03.mjs';
import { buildNesAlpsRF, NES_RF_CHIPS } from './room-nes-rf-optical.mjs';
import {buildNes004,NES_004_CHIPS} from './room-nes-004.mjs';
import { buildNesCpu07RearView } from './room-nes-cpu07-rear.mjs';
import {buildNesInstalled} from './room-nes-installed.mjs';

/** Chip explanations for the photographed board revisions. */
export const TEARDOWNS = {
  nes:{name:'Nintendo NES',revision:'Front-loading NES · NES-CPU-07',size:[.76,.54,.19],shell:'#b9bab6',board:'#205b42',chips:[
    ['cpu','RP2A03G · U6','CPU + audio','Runs 6502-family game code. The same chip generates the NES sound channels.'],
    ['ppu','RP2C02G-0 · U5','Picture processing unit','Fetches tile and sprite data and draws the TV picture.'],
    ['ram','CPU RAM','Working memory','Holds 2 KiB of temporary game data, including counters and positions.'],
    ['vram','Nametable RAM','Background map','Stores the tile numbers and attributes that arrange a background on screen.'],
    ['cart','Game Pak connection','Cartridge interface','The removable 72-pin connector joins the front-loading Game Pak tray to the mainboard.'],
    ['expansion','Expansion connector','Bottom expansion port','This separate connector is reached from underneath the console; it is not where the Game Pak plugs in.'],
    ...NES_SWITCH_CHIPS,
    ...NES_RF_CHIPS,
    ...NES_004_CHIPS,
  ]},
  gameboy:{name:'Game Boy',revision:'Original Game Boy · DMG-CPU-04',size:[.70,1.16,.18],shell:'#a9aaa3',board:'#2d6748',vertical:true,chips:[
    ['cpu','DMG-CPU B · U1','System chip','Runs the game and contains the logic for the LCD picture and sound. The graphics and sound units aren’t separate chips.'],
    ['wram','LH5264TN-L · U3','Working memory','Holds 8 KiB of temporary data such as scores and positions.'],
    ['vram','LH5264TN-L · U2','Graphics memory','Stores tiles and tile maps for the LCD.'],
    ['amp','IR3R40 · U4','Speaker driver','Boosts the sound signal so it can drive the small speaker.'],
    ['bias','Sharp IR3E02','LCD bias generator','Supplies the bias voltages the LCD needs to display the picture.'],
    ['speaker','Speaker','Sound output','Turns the amplified electrical signal into sound.'],
    ...JACK03_CHIPS, JACK03_INSTALLED_CHIP,
    ...DMG_CPU06_CHIPS, ...DMG_A2_CHIPS,
    ...DMG_LCD06_CHIPS, ...DMG_LCD06_INSTALLED_CHIPS,
  ]},
  spectrum:{name:'ZX Spectrum',revision:'ZX Spectrum 48K · Issue 4B',size:[.92,.56,.07],shell:'#292c33',board:'#286443',chips:[
    ['cpu','NEC D780C-1 · IC2','Z80-compatible CPU','Runs BASIC or machine code and reads and writes the computer’s memory.'],
    ['ula','ULA','Display and I/O','Builds the TV picture from RAM and handles signals for the keyboard, cassette and beeper.'],
    ['lowram','Lower RAM','Screen and working memory','The first 16 KiB of RAM includes the screen bitmap and colour attributes.'],
    ['highram','Upper RAM','Extra working memory','Adds 32 KiB of storage for programs and data; the original 16K model did not have it.'],
    ['rom','16 KiB ROM','Firmware','Contains the built-in BASIC interpreter and firmware routines.'],
    ...SPECTRUM_RF_CHIPS,
  ]},
  c64:{name:'Commodore 64',revision:'Commodore 64 · ASSY 250407 Rev. B',size:[1.42,.65,.18],shell:'#b4a385',board:'#35663b',chips:[
    ['cpu','MOS 6510','CPU','Runs 6502-family instructions. Its built-in I/O port helps decide which ROM or RAM is visible to programs.'],
    ['vic','VIC-II shield','Video chip underneath','Select to lift the cap and expose the socketed VIC-II, its clock circuit and nearby passives. The cap also helps carry heat away from the chip. Positions and routing are a Rev. B replica comparison.'],
    ['sid','SID','Sound synthesizer','Makes sound with three voices, waveform controls and a filter.'],
    ['cia','6526 CIA pair','I/O and timers','Scans the keyboard and joysticks, handles ports and provides timers.'],
    ['ram','DRAM bank','Working memory','Stores the program and its working data. The VIC-II also reads graphics data from RAM.'],
    ['rom','Firmware ROMs','Startup and characters','Hold the KERNAL routines, BASIC and built-in character patterns.'],
    ...C64_KEYBOARD_CHIPS,
  ]},
  dos:{name:'DOS PC',revision:'IBM PC 5150 · 16–64 KB board',size:[1.21,.73,.20],shell:'#d5c7a9',board:'#226548',chips:[
    ['cpu','Intel 8088','CPU','Runs x86 instructions. Its external 8-bit data bus moves one byte at a time.'],
    ['pic','8259A','Interrupt controller','Prioritises hardware requests such as keyboard events and signals the CPU.'],
    ['timer','8253','Interval timer','Provides the system clock tick and timing for the PC speaker.'],
    ['ram','DRAM banks','Working memory','Hold DOS, programs and temporary data while the computer is on.'],
    ['rom','BIOS ROM','Firmware','Starts the machine and offers basic keyboard, display and disk services.'],
    ['slots','Expansion slots','Add-in cards','Connect display, disk and other adapter cards to the system bus.'],
    ...IBM_MDA_CHIPS, ...IBM_FDC_CHIPS, ...IBM_TANDON_CHIPS, ...IBM_MODEL_F_CHIPS,
  ]},
  atari:{name:'Atari 800',revision:'Atari 800 · motherboard and cards',size:[1.48,.76,.20],shell:'#c8b58f',board:'#327052',chips:[
    ['cpu','6502 · C014377','CPU','Runs the game and operating system instructions.'],
    ['antic','ANTIC · C012296','Display list processor','Reads a list of display instructions and fetches graphics data so the CPU doesn’t have to draw every line.'],
    ['gtia','GTIA · C014805','TV graphics chip','Turns ANTIC data into the TV picture and combines colour, player/missile graphics and collision information.'],
    ['pokey','POKEY · C012294','Sound and input','Generates four sound channels, reads the keyboard and paddles, and handles serial I/O.'],
    ['atariOs1','A401 · 4 KiB ROM','Atari OS firmware','Holds one half of the 8 KiB operating system ROM.'],
    ['atariOs2','A403 · 4 KiB ROM','Atari OS firmware','Holds the other half of the 8 KiB operating system ROM.'],
    ['atariFp','A402 · 2 KiB ROM','Floating-point library','Contains reusable routines for working with fractional numbers, used by Atari BASIC.'],
    ['ram','16 KiB RAM card','Working memory','Stores programs, graphics data and the ANTIC display list. Additional cards expanded total RAM.'],
    ['pia','PIA · C014795','Peripheral interface','Reads digital joystick directions and provides control lines for the Atari serial interface.'],
    ['slots','Memory and OS card sockets','Memory and firmware','Three rear sockets accept removable RAM cards. The front socket, nearest the keyboard, accepts the 10 KiB OS personality card.'],
    ['cart','Cartridge sockets','Game and program connection','Connect software cartridges to the computer.'],
    ...ATARI_POWER_CHIPS, ...ATARI_KEYBOARD_CHIPS,
  ]},
  atari2600:{name:'Atari 2600',revision:'Atari 2600 · four-switch Rev. 16',size:[.92,.53,.17],shell:'#40352c',board:'#456438',chips:[
    ['cpu','MOS 6507','CPU','Runs 6502-family instructions. The game must time its writes to the video chip as the TV draws each scanline.'],
    ['tia','TIA','Video and sound','Creates the TV picture and sound, detects collisions and reads some controller signals.'],
    ['riot','MOS 6532 RIOT','RAM, I/O and timer','Provides 128 bytes of RAM, a timer and digital I/O for joysticks and console switches.'],
    ...ATARI_CX40_CHIPS,
    ['r234','R234 · 820 Ω','TIA blanking resistor','The Rev. 16 board has this resistor between TIA pins 6 and 9. It is the grey, red, brown and gold axial part beside the TIA.'],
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

export function buildTeardownBoard({id,original,controller,keyboardOriginal,box,roundBox,cylinder,mesh,mat,materials,batch}) {
  const spec=TEARDOWNS[id];
  const group=new THREE.Group();group.name='teardown-'+id;group.visible=false;original.parent.add(group);
  const board=new THREE.Group();board.name='teardown-board';group.add(board);
  if(spec.vertical){board.position.y=spec.size[1]/2;board.rotation.x=Math.PI/2;}
  const chassis=buildTeardownCase({id,parent:board,box,mesh,mat});
  const {w,d,lip,floor}=chassis;
  const chassisGroup=board.getObjectByName('teardown-lower-case');
  const lid=buildRemovedCover({id,spec,c:chassis,original,parent:board,roundBox,mat,box,mesh});
  const views=new Map(),chips=new Map();
  let cx40=null;
  for(const photo of BOARD_PHOTOS[id]){
    if(photo.key==='atari2600-cx40'){
      if(!controller)continue;
      const {group:holder,plate,parts,...framing}=buildAtariCx40Board({parent:board,mesh,box,cylinder,mat});
      const view={photo,group:holder,surface:plate,installed:true,...framing};
      cx40=holder;
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='nes-installed'||photo.key.startsWith('ibm-tandon-')||photo.key===IBM_MODEL_F_KEY)continue;
    if(photo.key==='atari-ram-rear'||photo.key==='atari-ram-middle')continue;
    const exhibit=new THREE.Group();board.add(exhibit);exhibit.visible=false;
    if(photo.key.startsWith('ibm-psu-')){
      const {plate,width,depth,center}=buildIbmPsuStudy({key:photo.key,parent:exhibit,mesh,box,cylinder,mat,batch,floor});
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center});
      continue;
    }
    if(photo.key==='ibm-mda'||photo.key==='ibm-fdc'){
      const build=photo.key==='ibm-mda'?buildIbmMda:buildIbmFdc;
      const card=build({parent:exhibit,mat,mesh,box,cylinder,batch,floor});
      const {plate,width,depth,parts}=card;
      const mounted=mountIbm5150Adapter({key:photo.key,card,group:exhibit,planar:views.get('dos'),chassis});
      const view={photo,group:exhibit,width,depth,surface:plate,installed:true,...mounted};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='spectrum-rf-installed'||photo.key==='spectrum-rf-8438'){
      const installed=photo.key==='spectrum-rf-installed';
      const {plate,width,depth,center,parts,cameraNormal}=buildSpectrumRf({
        parent:exhibit,mesh,box,cylinder,mat,materials,batch,
        floor:installed?.032:floor,sourceView:installed?views.get('spectrum'):undefined,
      });
      const view={photo,group:exhibit,width,depth,surface:plate,center,cameraNormal,installed};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='atari-keyboard'){
      board.remove(exhibit);
      const {group,plate,width,depth,center,cameraNormal,parts}=attachAtariKeyboardToLid({lid,mesh,box,cylinder,mat,batch,mainboardWidth:views.get('atari').width});
      const view={photo,group,width,depth,surface:plate,center,cameraNormal,installed:true,followLift:true};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='atari-power'){
      const {plate,width,depth,center,parts,cameraNormal}=buildAtariPowerBoard({parent:exhibit,mesh,box,cylinder,mat,batch,floor});
      const view={photo,group:exhibit,width,depth,surface:plate,center,cameraNormal,installed:true};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='c64-keyboard'){
      board.remove(exhibit);
      const {group,plate,width,depth,center,cameraNormal,parts}=mountC64Keyboard({lid,mesh,box,cylinder,mat,batch});
      const view={photo,group,width,depth,surface:plate,center,cameraNormal,installed:true,followLift:true};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='c64-rf-comparison'){
      const {plate,width,depth,top}=buildC64RfStudy({parent:exhibit,mesh,box,cylinder,mat,batch,floor});
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)});
      continue;
    }
    if(photo.key==='c64-replica-solder'){
      const rear=buildC64ReplicaRearView({sourceView:views.get('c64'),parent:exhibit,mesh,materials,floor});
      if(!rear){board.remove(exhibit);continue;}
      const {plate,width,depth,top}=rear;
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)});
      continue;
    }
    if(photo.key==='atari2600-rf-b'){
      const {plate,width,depth,top}=buildAtariRfBView({parent:exhibit,mesh,box,cylinder,mat,floor});
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)});
      continue;
    }
    if(photo.key==='atari2600-rev16-solder'){
      const rear=buildAtari2600RearView({sourceView:views.get('atari2600'),parent:exhibit,mesh,box,mat,floor});
      if(!rear){board.remove(exhibit);continue;}
      const {plate,width,depth,top}=rear;
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)});
      continue;
    }
    if(photo.key==='nes-004-register'||photo.key==='nes-004-contacts'){
      const {plate,width,depth,top,parts}=buildNes004({
        parent:exhibit,mesh,box,mat,floor,registerFace:photo.key==='nes-004-register',
      });
      const view={photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='nes-rf-optical' || photo.key==='nes-rf-shield'){
      const width=.22,depth=width/photo.aspect;
      const {plate,top,parts}=buildNesAlpsRF({parent:exhibit,mesh,box,mat,width,depth,bottom:floor,detached:true,shieldFace:photo.rfShield});
      const view={photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='nes-cpu07-solder'){
      const rear=buildNesCpu07RearView({sourceView:views.get('nes'),parent:exhibit,mesh,mat,floor});
      if(!rear){board.remove(exhibit);continue;}
      const {plate,width,depth,top}=rear;
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0)});
      continue;
    }
    if(photo.key==='dmg-lcd06-installed'){
      board.remove(exhibit); // The display PCB travels with the removed shell.
      const {plate,width,depth,center,parts,group,cameraNormal}=attachDmgLcd06ToLid({lid,mat,mesh,box,cylinder});
      const view={photo,group,width,depth,surface:plate,center,cameraNormal,installed:true,followLift:true};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='gameboy-lcd' || photo.key==='gameboy-lcd-rear'){
      const {plate,width,depth,center,parts}=buildDmgLcd06Exhibit({parent:exhibit,mat,mesh,box,cylinder,floor,solderFace:photo.solderFace});
      const view={photo,group:exhibit,width,depth,surface:plate,center};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='dmg-cpu04-rear'){
      const {plate,width,depth,center}=buildDmgCpu04Rear({parent:exhibit,mat,mesh,box,floor,batch});
      views.set(photo.key,{photo,group:exhibit,width,depth,surface:plate,center});
      continue;
    }
    if(photo.key==='dmg-cpu06' || photo.key==='dmg-cpu06-solder'){
      const {plate,width,depth,center,parts}=buildDmgCpu06Exhibit({parent:exhibit,mat,mesh,box,cylinder,floor,solderFace:photo.solderFace});
      const view={photo,group:exhibit,width,depth,surface:plate,center};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key.startsWith('dmg-a2-')){
      const mode=photo.key.slice('dmg-a2-'.length);
      const {plate,width,depth,center,parts,cameraNormal}=buildDmgA2Power({parent:exhibit,mesh,box,cylinder,mat,batch,floor,w,d,mode});
      const view={photo,group:exhibit,width,depth,surface:plate,center,cameraNormal,installed:mode==='installed'};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='dmg-jack03-installed'){
      const {plate,width,depth,center,parts}=buildDmgJack03Installed({parent:exhibit,mat,mesh,box,cylinder,floor,w,d});
      plate.userData.photoAspect=photo.aspect;
      const view={photo,group:exhibit,width,depth,surface:plate,center,installed:true};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='dmg-jack03' || photo.key==='dmg-jack03-rear'){
      const {plate,width,depth,center,parts}=buildDmgJack03Exhibit({parent:exhibit,mat,mesh,box,floor,solderFace:photo.solderFace});
      const view={photo,group:exhibit,width,depth,surface:plate,center};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    if(photo.key==='nes-sw-02' || photo.key==='nes-sw-02-fitted'){
      const installed=photo.key==='nes-sw-02-fitted';
      const {plate,width,depth,top,parts}=buildNesSwitchBoard({parent:exhibit,mat,mesh,box,floor,solderFace:photo.solderFace,mounted:installed});
      const view={photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,top,0),installed,
        cameraNormal:installed?new THREE.Vector3(.055,1,.22):undefined};
      for(const [key,part] of parts)chips.set(key,{...part,view});
      views.set(photo.key,view);
      continue;
    }
    // The hand-held reference includes the disconnected power/audio boards
    // and the Atari photo includes white margins. Fit the occupied extents,
    // not the raw image, preserving the photographed relative dimensions.
    const maxWidth=id==='dos'?d-lip*3.5:w-lip*2;
    const width=Math.min(maxWidth,(d-lip*2)*photo.aspect)*.97;
    const depth=width/photo.aspect;
    const primary=views.size===0&&id!=='nes';
    if(id==='dos')mountIbm5150Planar(exhibit);
    const boardTop=id==='gameboy'?-.037:id==='spectrum'?.032:.054;
    const {plate,chips:parts}=buildBoardMesh({key:photo.key,width,depth,regions:photo.regions,parent:exhibit,mesh,box,cylinder,mat,materials,batch,boardTop,floor:primary?floor:null});
    const view={photo,group:exhibit,width,depth,surface:plate,center:surfacePoint(0,boardTop+.013,0)};
    if(id==='dos')Object.assign(view,{frameWidth:w,frameDepth:d});
    for(const [key,part] of parts)chips.set(key,{...part,view});
    views.set(photo.key,view);
  }
  const ibmDrives=id==='dos'?mountIbmTandonDrives({board,views,photos:BOARD_PHOTOS.dos,mesh,box,cylinder,mat,batch,
    fdcBody:chips.get('fdc-internal')?.body}):null;
  if(ibmDrives)for(const [key,part] of ibmDrives.parts)chips.set(key,part);
  const ibmKeyboard=id==='dos'&&keyboardOriginal?mountIbmModelF({board,original:keyboardOriginal,mesh,box,roundBox,mat}):null;
  if(ibmKeyboard){
    const view={...ibmKeyboard,photo:BOARD_PHOTOS.dos.find(photo=>photo.key===IBM_MODEL_F_KEY)};
    views.set(IBM_MODEL_F_KEY,view);
    for(const [key,part] of ibmKeyboard.parts)chips.set(key,{...part,view});
  }
  if(id==='atari')mountAtariInstalledBoards({board,views});
  if(id==='nes'){
    const exhibit=new THREE.Group();board.add(exhibit);
    const fit=buildNesInstalled({sourceView:views.get('nes'),parent:exhibit,mesh,box,cylinder,mat,batch,floor});
    if(fit){
      const photo=BOARD_PHOTOS.nes.find(p=>p.key==='nes-installed');
      const {plate,width,depth,center,cameraNormal}=fit;
      const next={photo,group:exhibit,width,depth,surface:plate,center,cameraNormal,installed:true};
      const entries=[...views];views.clear();views.set(photo.key,next);
      for(const [key,value] of entries)views.set(key,value);
    }else board.remove(exhibit);
  }
  const ibmPsuAssemblyDetails=id==='dos'?[lid,chassisGroup,...board.children.filter(part=>
    ['ibm-tandon-adapter-cable-socket','ibm-tandon-signal-ribbon','ibm-tandon-signal-pin1-stripe'].includes(part.name)
  )].filter(Boolean):[];
  const first=views.values().next().value;
  first.installed=true;
  let focusedView=first,currentLift=0;
  // Installed boards share one physical assembly; loose study models do not.
  const showView=view=>{
    focusedView=view;
    if(id==='dos'){
      setLift(currentLift);
      const comparison=view.photo.key.startsWith('ibm-psu-');
      for(const detail of ibmPsuAssemblyDetails)detail.visible=!comparison;
    }
    ibmDrives?.showView(view.photo.key);
    // The isolated front-face teaching model is not mounted in the bottom shell.
    if(id==='nes')chassisGroup.visible=view.photo.key!=='nes';
    for(const other of views.values()){
      other.group.visible=other.onlyWhenFocused?other===view:view.installed?!!other.installed:other===view;
      // Give every fitted body a board-level target even without a named part.
      other.group.userData.teardownView=other.photo.key;
    }
  };
  showView(first);
  const syncPose=()=>{
    group.position.copy(original.position);group.rotation.copy(original.rotation);group.scale.copy(original.scale);
    ibmKeyboard?.sync();
    if(cx40){
      controller.updateWorldMatrix(true,false);board.updateWorldMatrix(true,false);
      cx40.matrix.copy(board.matrixWorld).invert().multiply(controller.matrixWorld);
      cx40.matrix.decompose(cx40.position,cx40.quaternion,cx40.scale);
    }
  };
  function setLift(amount){
    currentLift=amount;
    if(id==='c64'){
      const lift=Math.min(1,amount/.32),park=Math.max(0,(amount-.32)/.68);
      lid.position.set(w*.98*park,.17*lift+.065*park+.17*Math.sin(Math.PI*park),-d*.02*park);
      lid.rotation.set(-Math.PI*.91*park,.06*park,0);
      return;
    }
    if(id==='atari'){
      // First clear the seated cards, then park the unplugged keyboard lid
      // upside down to their right so its solder face can be inspected.
      const lift=Math.min(1,amount/.32),park=Math.max(0,(amount-.32)/.68);
      lid.position.set(w*.94*park,.34*lift+.05*park+.22*Math.sin(Math.PI*park),-d*.04*park);
      lid.rotation.set(-Math.PI*.91*park,.06*park,0);
      return;
    }
    if(id==='dos'){
      // IBM 6025072 (Aug 1981), printed p. 3-98: release the two rear
      // retainers and slide forward until clear. Travel here is scene scale;
      // parking afterward is presentation, not a measured service motion.
      const slide=Math.min(1,amount/.62),park=Math.max(0,(amount-.62)/.38);
      lid.position.set(w*(focusedView.photo.key===IBM_MODEL_F_KEY?1.36:.94)*park,.31*park,d*1.06*slide);
      lid.rotation.set(-.18*park,-.12*park,0);
      return;
    }
    // Lift clear of the mounting posts first, then park the detached cover
    // behind/beside the machine rather than rotating it on an imaginary hinge.
    const lift=Math.min(1,amount*2.15),clear=Math.max(0,(amount-.32)/.68);
    lid.position.set((spec.vertical?-w*1.12:w*.32)*clear,
      (spec.vertical?.24:.145)*lift,
      (spec.vertical?-.035:-d*1.12)*clear);
    lid.rotation.set(spec.vertical?-.24*clear:-.43*clear,-.12*clear,0);
  }
  // Hover highlight: one reusable soft glow quad per board. It is parented to the
  // hovered chip's exhibit group, so it follows lifts, detached lids and either
  // face. Depth testing stays on, so closed shells and other parts still hide it.
  // Legacy per-part yellow outlines stay hidden and never participate in picking.
  for(const {backing} of chips.values())if(backing){backing.visible=false;backing.raycast=noRaycast;}
  const glowMaterial=new THREE.MeshBasicMaterial({map:acquireGlowTexture(),color:0xffd98a,transparent:true,opacity:.85,
    blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true,toneMapped:false,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const glowGeometry=new THREE.PlaneGeometry(1,1);
  const glow=new THREE.Mesh(glowGeometry,glowMaterial);
  glow.name='teardown-hover-glow';glow.visible=false;glow.renderOrder=20;glow.raycast=noRaycast;
  glow.rotation.x=-Math.PI/2;glow.userData.noPick=true;
  let glowDisposed=false;
  const setHighlight=chipId=>{
    const part=glowDisposed?null:chips.get(chipId);
    const target=part?.body;
    const holder=part?.view.group;
    if(!target?.isObject3D||!holder){glow.visible=false;return;}
    if(!localBox(target,holder,boxA)){glow.visible=false;return;}
    let below=false;
    if(part.view.surface&&localBox(part.view.surface,holder,boxB))below=(boxA.min.y+boxA.max.y)<(boxB.min.y+boxB.max.y);
    const sx=boxA.max.x-boxA.min.x,sz=boxA.max.z-boxA.min.z;
    if(glow.parent!==holder)holder.add(glow);
    glow.position.set((boxA.min.x+boxA.max.x)/2,below?boxA.min.y-.004:boxA.max.y+.004,(boxA.min.z+boxA.max.z)/2);
    glow.scale.set(Math.max(.05,sx*1.9+.03),Math.max(.05,sz*1.9+.03),1);
    glow.visible=true;
  };
  /** Releases this board's glow geometry, material and its share of the glow texture. Idempotent. */
  const disposeHighlight=()=>{
    if(glowDisposed)return;
    glowDisposed=true;glow.visible=false;glow.parent?.remove(glow);
    glowGeometry.dispose();glowMaterial.dispose();releaseGlowTexture();
  };
  return {group,board,chassis,chips,lid,syncPose,setLift,spec,views,showView,activeView:first,setHighlight,disposeHighlight};
}

const noRaycast=()=>{};
const boxA=new THREE.Box3(),boxB=new THREE.Box3(),glowBounds=new THREE.Box3();
const glowInverse=new THREE.Matrix4(),glowRelative=new THREE.Matrix4();
/** Bound actual geometry in the mounted view, not a world AABB rotated back. */
function localBox(obj,holder,out){
  holder.updateWorldMatrix(true,false);obj.updateWorldMatrix(true,true);
  glowInverse.copy(holder.matrixWorld).invert();out.makeEmpty();
  obj.traverseVisible(mesh=>{
    if(!mesh.geometry)return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    glowRelative.multiplyMatrices(glowInverse,mesh.matrixWorld);
    out.union(glowBounds.copy(mesh.geometry.boundingBox).applyMatrix4(glowRelative));
  });
  return !out.isEmpty();
}

// One radial falloff texture shared by every board's glow (reference counted).
let glowTexture=null,glowRefs=0;
function acquireGlowTexture(){
  glowRefs++;
  if(glowTexture)return glowTexture;
  const N=64,data=new Uint8ClampedArray(N*N*4);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const r=Math.hypot((x+.5)/N-.5,(y+.5)/N-.5)*2,t=Math.min(1,Math.max(0,1-r));
    const a=Math.round(255*t*t*(3-2*t)*t); // smooth feathered falloff, zero at the quad edge
    const i=(y*N+x)*4;data[i]=data[i+1]=data[i+2]=255;data[i+3]=a;
  }
  try{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=N;
    const ctx=canvas.getContext('2d');const image=ctx.createImageData(N,N);
    image.data.set(data);ctx.putImageData(image,0,0);
    glowTexture=new THREE.CanvasTexture(canvas);
  }catch{
    glowTexture=new THREE.DataTexture(new Uint8Array(data),N,N,THREE.RGBAFormat);glowTexture.needsUpdate=true;
  }
  glowTexture.name='teardown-glow';
  return glowTexture;
}
function releaseGlowTexture(){
  if(--glowRefs<=0&&glowTexture){glowTexture.dispose();glowTexture=null;glowRefs=0;}
}
