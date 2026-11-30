// Dependency-free board-photo metadata shared by room-board-photos.mjs and the
// exhibit builders. Keep this module free of Three and builder imports so the
// per-machine loader does not pull other machines' geometry code.
import {IBM_MODEL_F_KEY} from './room-teardown-catalog.mjs';

// C64 RF study: 637/603 from room-c64-rf-study.mjs frame bounds.
export const C64_RF_ASPECT=637/603;
// NES-004 controller PCB, raw 113×43 donor frame.
export const NES_004_ASPECT=113/43;
// C64 keyboard board: 1.30 × .415 installed case datum.
export const C64_KEYBOARD_ASPECT=1.30/.415;
export const SpectrumRfInstalledAspect=(960*.166)/(578*.192);
export const SpectrumRfStudyAspect=40/27;
// IBM Model F pad card: width 1.29 / depth .387 in room-ibm-model-f.mjs.
export const IBM_MODEL_F_ASPECT=1.29/.387;

export const IBM_MODEL_F_CHIPS=[
 ['ibm-f-key-matrix','Capacitive key matrix','Capacitive key matrix','A buckling spring tips a plastic flipper toward the paired electrodes. The electronics read the change in capacitance; the flipper does not short contacts.'],
 ['ibm-f-key-logic','Controller peninsula','Type 2 controller','The controller scans the rows and columns, then sends make and break codes to the IBM PC. The model shows visible solder joints; the package side is not photographed.'],
 ['ibm-f-key-harness','Cable lands','Keyboard data and power','This cable carries power, ground, clock and data to the system unit. On the common Type 2 configuration the DIN reset contact is not used.'],
];
export const IBM_MODEL_F_PHOTO={
 key:IBM_MODEL_F_KEY,aspect:IBM_MODEL_F_ASPECT,title:'Model F keyboard PCB',heading:'IBM Model F · Type 2 · 6173520',
 source:'https://commons.wikimedia.org/wiki/File:IBM_Model_F_XT_PCB.png',author:'Wodan',license:'CC BY-SA 4.0',
 regions:Object.fromEntries(IBM_MODEL_F_CHIPS.map(([key])=>[key,[]])),
 note:'An original 83-key PC/XT pad card, opened in its desk position. Optical marks and solder relief follow the 6173520 donor. This common Type 2 is not the very first 5150’s Type 1 keyboard.',
};

const psuSource='https://www.minuszerodegrees.net/5150/psu/5150_psu_from_sams_computerfacts.pdf';
const psuCredit={source:psuSource,author:'Howard W. Sams Computerfacts',license:'reference only · original 3D study',regions:{}};
export const IBM_PSU_PHOTOS=[
 {...psuCredit,key:'ibm-psu-main',aspect:467/709,title:'PSU power board (comparison)',heading:'IBM 5150 PSU · power board',
  note:'The power board turns the filtered mains input into the low-voltage DC rails the system board and drives run on. Detached comparison of one documented 63.5 W supply variant. Large bodies follow the fitted view; less distinct parts are located approximately by the service guide. Not the PSU fitted to this 3D chassis.'},
 {...psuCredit,key:'ibm-psu-solder',aspect:616/932,title:'PSU solder side (comparison)',heading:'IBM 5150 PSU · power board solder side',
  note:'The solder side is where component leads are joined to the copper tracks that carry current between the supply’s parts. Detached comparison: selected visible copper corridors from the power board’s solder face. Not a complete track map or verified circuit connectivity.'},
 {...psuCredit,key:'ibm-psu-ac',aspect:561/810,title:'PSU AC input board (comparison)',heading:'IBM 5150 PSU · AC input board 204-1067C',
  note:'The AC input board conditions the incoming mains before it reaches the power board. Detached comparison: the visible AC filter board and parts from one documented supply variant. Occluded parts are approximate. Its underside and concealed routes are not shown.'},
];

const tandonManual='https://www.minuszerodegrees.net/manuals/Tandon/Tandon%20TM100-1%2C%20TM100-2%20-%20OEM%20Operating%20and%20Service%20Manual%20-%20Manual%20part%20number%20179022-001B.pdf';
export const IBM_TANDON_DRIVE_KEYS=['a','b'];
const tandonLogicParts=[
 ['j1','34-contact signal connector','Signals between the drive and the IBM diskette adapter pass through this edge connector.'],
 ['j2','Four-position power connector','Separate from the signal ribbon, this connector supplies the drive’s 5 V and 12 V power.'],
 ['shunt','Removable option shunt','The link block configures hardware options. This is a representative service configuration, not a record of an individual IBM drive.'],
];
const tandonServoParts=[
 ['r4','R4 · Spindle speed trim','This trimmer calibrates the belt-driven spindle to 300 rpm. The servo uses the motor’s tachometer signal to hold speed.'],
 ['q1','Q1 · Servo power transistor','The spindle servo drives the motor through this chassis-mounted power transistor and its heat spreader.'],
 ['j1','J1 · Servo connections','The drive motor and its tachometer, plus the control connection from the logic board, meet at this service header.'],
];
export const ibmTandonLogicPrefix=side=>side==='a'?'tandon-logic':'tandon-logic-b';
export const ibmTandonServoPrefix=side=>'tandon-servo-'+side;
const tandonChipEntries=(prefix,rows)=>rows.map(([id,name,text])=>[prefix+'-'+id,name,name,text]);
export const IBM_TANDON_CHIPS=IBM_TANDON_DRIVE_KEYS.flatMap(side=>[
 ...tandonChipEntries(ibmTandonLogicPrefix(side),tandonLogicParts),...tandonChipEntries(ibmTandonServoPrefix(side),tandonServoParts),
]);
export const IBM_TANDON_PHOTOS=IBM_TANDON_DRIVE_KEYS.flatMap(side=>{
 const drive=side.toUpperCase();
 return [{
  key:'ibm-tandon-logic-'+side,title:'Drive '+drive+' · Logic PCB',aspect:.281/.225,heading:'Tandon TM100-1 · Drive '+drive+' logic PCB',
  source:tandonManual,author:'Tandon Corp. · 1983 assembly drawing B-3',license:'Reference drawing; redrawn in 3D',regions:Object.fromEntries(tandonLogicParts.map(([k])=>[ibmTandonLogicPrefix(side)+'-'+k,[]])),
  note:'Representative early IBM two-drive configuration. The logic board sits across the top rails. Fitted bodies are approximate; the exact shipped board revision and hidden copper are not established.',
 },{
  key:'ibm-tandon-servo-'+side,title:'Drive '+drive+' · Servo PCB',aspect:1037/374,heading:'Tandon 180000-002 · Drive '+drive+' servo PCB',
  source:tandonManual,author:'Tandon Corp. · 1983 assembly drawing B-7',license:'Reference drawing; redrawn in 3D',regions:Object.fromEntries(tandonServoParts.map(([k])=>[ibmTandonServoPrefix(side)+'-'+k,[]])),
  note:'Representative standard Rev G servo assembly mounted upright on rear spacers. The ribbon is faded in this view so the fitted board stays visible. Original copper routing is not shown.',
 }];
});

/**
 * @typedef {'extra'|'visibleMetal'|'logic'} BoardPartSource
 * @typedef {{source:BoardPartSource,index:number,id:string,kind:string,label:string,info:string}} BoardDiscretePart
 */
// Stable picking records for discrete parts generated by room-board-mesh-core.mjs
// from its extra/visibleMetal/logic tables. `index` is the position inside that
// table for the board key. Labels identify the component. The first sentence of
// `info` teaches what that kind of part does; the rest says what the model draws.
// No reference designators, revisions, part numbers or pinouts are claimed. Where
// the exact part is unidentified the lesson is stated for the part family and
// says so. Lessons here are general IBM PC/XT and Atari 8-bit background, not
// readings of a marking on the photographed board.
// The Game Boy entries are learning text: a plain title saying what the part is,
// then a first sentence saying what it does (the visible tooltip shows only that
// sentence). Where the role is unverified they name the likely part family and its
// general use. Reference designators like U1 or R1 stay out of these strings
// (the audit below enforces it); sourced designators live in
// room-dmg-cpu04-population.mjs, which cites the same sources:
//  - Nintendo Game Boy Technical Manual, model 18404, CPU schematic and parts list
//    p2-9 (PDF page 20): the gold strip is the P1 game cartridge connector (32 pins)
//    and the 4.194304 MHz crystal. https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf#page=20
//  - Silvestron DMG-01 board map: https://boardmaps.silvestron.com/nintendo-game-boy/DMG-01
// The 'gameboy-lcd' entries describe the LCD assembly, which reuses some CPU-board
// designators for different parts, so nothing is carried over from the CPU board.
// Only boards whose core build path reaches those tables have entries. The NES
// build returns before them (its parts come from room-nes-cpu07-components.mjs),
// so the stock NES rows in the core tables are unrendered and carry no metadata.
export const BOARD_DISCRETE_UNRENDERED_KEYS=Object.freeze(['nes']);
const notModelled=' Markings, value and function are not modelled.';
const greyBlock=what=>'Grey metal-toned block traced where the photo shows '+what+'.'+notModelled;
// Family-level lesson only: the package type and markings of these ICs are not identified.
const ic=(pins,where)=>'A logic IC of this size usually holds a few gates, buffers, decoders or latches that combine or route digital signals. On a memory-style board that often means address decoding or bus buffering, but this exact chip is not identified. Black package with '+pins/2+' leads per side, traced '+where+'.';
const capacitor='A capacitor stores and releases electrical charge, which smooths supply voltage or filters signals. This one’s exact circuit role has not been verified.';
const plugHeader='Joins two circuits so signals or power can pass between them. What this one connects has not been verified.';
const edgeConnector='Joins the board to something outside it, such as a cable or accessory. Which port this one is has not been verified in this model.';
/** @type {Readonly<Record<string,ReadonlyArray<BoardDiscretePart>>>} */
export const BOARD_DISCRETE_PARTS=Object.freeze({
 gameboy:[
  {source:'extra',index:0,id:'gameboy-slot-0',kind:'slot',label:'Game cartridge connector (P1)',
   info:'Carries address, data, control and power signals between the Game Boy and the ROM in a game cartridge. The real connector has 32 pins; this simplified model shows 20.'},
  {source:'extra',index:1,id:'gameboy-knob-0',kind:'knob',label:'Volume control',
   info:'Sets how loud the sound output is. The player turns this wheel to change the level; its exact part type and wiring are not modelled.'},
  {source:'extra',index:2,id:'gameboy-jack-0',kind:'jack',label:'Board-edge connector, left',info:edgeConnector},
  {source:'extra',index:3,id:'gameboy-jack-1',kind:'jack',label:'Board-edge connector, right',info:edgeConnector},
  {source:'extra',index:4,id:'gameboy-switch-0',kind:'switch',label:'Switch, top right',
   info:'Opens or closes an electrical path so a function can be switched on or off. Which function this one controls has not been verified.'},
  {source:'extra',index:5,id:'gameboy-crystal-0',kind:'crystal',label:'Crystal, 4.194304 MHz',
   info:'Sets the Game Boy’s master timing by vibrating at a steady 4.194304 MHz. The technical manual parts list gives this frequency; the model does not read the marking.'},
  {source:'extra',index:6,id:'gameboy-cap-0',kind:'cap',label:'Likely capacitor',info:capacitor},
  {source:'visibleMetal',index:0,id:'gameboy-spring-0',kind:'spring',label:'Likely spring contact',
   info:'Keeps a metal contact pressed against its mating surface so current can flow. Which contact this one serves has not been verified.'},
  {source:'visibleMetal',index:1,id:'gameboy-plug-0',kind:'plug',label:'Likely plug or header',info:plugHeader},
  {source:'visibleMetal',index:2,id:'gameboy-cap-1',kind:'cap',label:'Likely capacitor, top left',info:capacitor},
 ],
 'gameboy-lcd':[
  {source:'extra',index:0,id:'gameboy-lcd-plug-0',kind:'plug',label:'Likely plug or header, top edge',info:plugHeader},
  {source:'extra',index:1,id:'gameboy-lcd-knob-0',kind:'knob',label:'Rotary control',
   info:'Lets a person adjust a variable setting by turning it. Which setting this one adjusts has not been verified on this board.'},
  {source:'extra',index:2,id:'gameboy-lcd-cap-0',kind:'cap',label:'Likely capacitor',info:capacitor},
 ],
 // Crystal lesson: general IBM PC/XT system-board background (14.31818 MHz crystal,
 // divided down for the CPU clock and the colour-burst reference). The frequency
 // printed on this photographed can is not read here.
 dos:[{source:'extra',index:0,id:'dos-crystal-0',kind:'crystal',label:'Metal-cased crystal',
  info:'A quartz crystal sets the board’s timing reference: with its oscillator circuit it produces the steady clock that the processor and other logic count against. On original IBM PC and XT system boards the crystal runs at 14.31818 MHz and is divided down for the CPU clock and the colour-burst reference. '+greyBlock('the crystal')}],
 atari:[
  // Edge-connector lesson: family-level. Atari 8-bit plug-in memory cards connect
  // to the computer through edge contacts that carry address, data and power lines.
  // This model does not identify which card this is or what each strip carries.
  {source:'extra',index:0,id:'atari-edge-0',kind:'edge',label:'Gold-toned edge contact strip',
   info:'Edge contacts are the card’s plug: each strip meets a spring contact in the mating socket and carries one line, such as address, data or power, between the card and the computer. Low row of 28 thin gold-toned strips traced along the top edge. Which strip carries which line is not labelled.'},
  {source:'logic',index:0,id:'atari-logic-0',kind:'ic14',label:'14-pin logic IC',info:ic(14,'above the other three packages')},
  {source:'logic',index:1,id:'atari-logic-1',kind:'ic16',label:'16-pin logic IC, upper',info:ic(16,'below the 14-pin package')},
  {source:'logic',index:2,id:'atari-logic-2',kind:'ic16',label:'16-pin logic IC, lower left',info:ic(16,'at the lower left of the group')},
  {source:'logic',index:3,id:'atari-logic-3',kind:'ic16',label:'16-pin logic IC, lower right',info:ic(16,'at the lower right of the group')},
 ],
});
/** @returns {BoardDiscretePart|null} */
export const describeDiscretePart=(key,source,index)=>
 (Object.hasOwn(BOARD_DISCRETE_PARTS,key)?BOARD_DISCRETE_PARTS[key]:[]).find(p=>p.source===source&&p.index===index)||null;
/** @returns {BoardDiscretePart|null} */
export const findDiscretePart=id=>{
 for(const list of Object.values(BOARD_DISCRETE_PARTS)){const hit=list.find(p=>p.id===id);if(hit)return hit;}
 return null;
};
/**
 * Compare metadata with generator tables. Returns problems; empty means consistent.
 * @param {string} key
 * @param {Readonly<Record<BoardPartSource,ReadonlyArray<ReadonlyArray<unknown>>>>} tables
 * @returns {string[]}
 */
export const auditDiscretePartMetadata=(key,tables)=>{
 const problems=[],list=Object.hasOwn(BOARD_DISCRETE_PARTS,key)?BOARD_DISCRETE_PARTS[key]:[];
 if(BOARD_DISCRETE_UNRENDERED_KEYS.includes(key)){
  // Stock rows exist in the generator tables but the build never draws them.
  return list.length?[key+' stock is not rendered but has '+list.length+' metadata entries']:[];
 }
 for(const source of /** @type {BoardPartSource[]} */(['extra','visibleMetal','logic'])){
  (tables[source]||[]).forEach((row,index)=>{
   const entry=list.find(p=>p.source===source&&p.index===index);
   if(!entry)problems.push(key+' '+source+'['+index+'] has no metadata');
   else if(source!=='logic'&&entry.kind!==row[0])problems.push(entry.id+' kind '+entry.kind+' != '+String(row[0]));
  });
 }
 for(const p of list){
  if(!(p.source in tables)||!tables[p.source][p.index])problems.push(p.id+' points at a missing generator row');
  if(!p.label||/\b(?:U|R|C|Q|J|X|IC)\d+\b/.test(p.label))problems.push(p.id+' label is empty or guesses a reference');
  if(!p.info||/\b(?:U|R|C|Q|J|X|IC)\d+\b/.test(p.info))problems.push(p.id+' info is empty or guesses a reference');
 }
 const ids=list.map(p=>p.id);
 if(new Set(ids).size!==ids.length)problems.push(key+' has duplicate ids');
 return problems;
};

// Lesson: each 16 KiB card adds read/write memory to the Atari 800; three such cards
// give the 48 KiB shown in the heading. Photo credit and licence are in `source`,
// `author` and `license` below. Edge contact assignments are not labelled.
export const atariDuplicateMemoryPhotos=[
 {key:'atari-ram-rear',title:'Rear 16 KiB RAM card',heading:'Rear RAM · 48 KiB expansion example'},
 {key:'atari-ram-middle',title:'Middle 16 KiB RAM card',heading:'Middle RAM · 48 KiB expansion example'},
].map(p=>({...p,aspect:960/672,author:'Evan-Amos',license:'Public domain',regions:{},
 source:'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg',
 note:'A 16 KiB RAM card adds read/write memory to the computer, and its gold edge contacts plug into a motherboard slot that carries address, data and power lines. Installed upright in this 48 KiB cutaway. This position reuses the reference RAM card; the specific fitted board may differ.'}));
