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
  note:'Detached comparison of one documented 63.5 W supply variant. Large bodies follow the fitted view; less distinct parts are located approximately by the service guide. Not the PSU fitted to this 3D chassis.'},
 {...psuCredit,key:'ibm-psu-solder',aspect:616/932,title:'PSU solder side (comparison)',heading:'IBM 5150 PSU · power board solder side',
  note:'Detached comparison: selected visible copper corridors from the power board’s solder face. Not a complete track map or verified circuit connectivity.'},
 {...psuCredit,key:'ibm-psu-ac',aspect:561/810,title:'PSU AC input board (comparison)',heading:'IBM 5150 PSU · AC input board 204-1067C',
  note:'Detached comparison: the visible AC filter board and parts from one documented supply variant. Occluded parts are approximate. Its underside and concealed routes are not shown.'},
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
// table for the board key. Labels and `info` describe only what the model draws:
// no reference designators, revisions, part numbers or pinouts are claimed.
// Only boards whose core build path reaches those tables have entries. The NES
// build returns before them (its parts come from room-nes-cpu07-components.mjs),
// so the stock NES rows in the core tables are unrendered and carry no metadata.
export const BOARD_DISCRETE_UNRENDERED_KEYS=Object.freeze(['nes']);
const gold='Gold-toned contact connector';
const cylCap='Cylindrical capacitor-style part';
const notModelled=' Markings, value and function are not modelled.';
const blackBlock=where=>'Black block traced '+where+'. Openings, pins and function are not modelled.';
const greyBlock=what=>'Grey metal-toned block traced where the photo shows '+what+'.'+notModelled;
const greyCylinder='Grey cylinder with a dark top disc.'+notModelled;
const blackDisc='Black cylinder with a thin top disc.'+notModelled;
const ic=(pins,where)=>'Black package with '+pins/2+' leads per side, traced '+where+'. Type and markings are not identified.';
/** @type {Readonly<Record<string,ReadonlyArray<BoardDiscretePart>>>} */
export const BOARD_DISCRETE_PARTS=Object.freeze({
 gameboy:[
  {source:'extra',index:0,id:'gameboy-slot-0',kind:'slot',label:gold+' (horizontal strip)',
   info:'Black-walled receptacle with a row of 20 gold-toned contact strips, traced as a long strip across the board. The model does not label its pins or mating part.'},
  {source:'extra',index:1,id:'gameboy-knob-0',kind:'knob',label:'Round knob part, left',
   info:'Black cylinder with a thin top disc, traced at the left edge. Its function and travel are not modelled.'},
  {source:'extra',index:2,id:'gameboy-jack-0',kind:'jack',label:'Jack, left',info:blackBlock('at the left edge')},
  {source:'extra',index:3,id:'gameboy-jack-1',kind:'jack',label:'Jack, right',info:blackBlock('at the right edge')},
  {source:'extra',index:4,id:'gameboy-switch-0',kind:'switch',label:'Switch, top right',
   info:'Black block traced at the top right. Slider, contacts and function are not modelled.'},
  {source:'extra',index:5,id:'gameboy-crystal-0',kind:'crystal',label:'Metal-cased crystal',info:greyBlock('the crystal')},
  {source:'extra',index:6,id:'gameboy-cap-0',kind:'cap',label:cylCap,info:greyCylinder},
  {source:'visibleMetal',index:0,id:'gameboy-spring-0',kind:'spring',label:'Metal coil spring',
   info:'Metal coil of five turns, traced at the photographed position. Mounting and contact points are not modelled.'},
  {source:'visibleMetal',index:1,id:'gameboy-plug-0',kind:'plug',label:'Metal plug or header',info:greyBlock('a plug or header')},
  {source:'visibleMetal',index:2,id:'gameboy-cap-1',kind:'cap',label:'Metal cylindrical can, top left',
   info:'Grey cylinder with a dark top disc, traced at the top left corner.'+notModelled},
 ],
 'gameboy-lcd':[
  {source:'extra',index:0,id:'gameboy-lcd-plug-0',kind:'plug',label:'Plug or header at top edge',info:greyBlock('a plug or header at the top edge')},
  {source:'extra',index:1,id:'gameboy-lcd-knob-0',kind:'knob',label:'Round knob part',
   info:blackDisc},
  {source:'extra',index:2,id:'gameboy-lcd-cap-0',kind:'cap',label:cylCap,info:greyCylinder},
 ],
 dos:[{source:'extra',index:0,id:'dos-crystal-0',kind:'crystal',label:'Metal-cased crystal',info:greyBlock('the crystal')}],
 atari:[
  {source:'extra',index:0,id:'atari-edge-0',kind:'edge',label:'Gold-toned edge contact strip',
   info:'Low row of 28 thin gold-toned strips traced along the top edge. Pin assignments are not labelled.'},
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

export const atariDuplicateMemoryPhotos=[
 {key:'atari-ram-rear',title:'Rear 16 KiB RAM card',heading:'Rear RAM · 48 KiB expansion example'},
 {key:'atari-ram-middle',title:'Middle 16 KiB RAM card',heading:'Middle RAM · 48 KiB expansion example'},
].map(p=>({...p,aspect:960/672,author:'Evan-Amos',license:'Public domain',regions:{},
 source:'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg',
 note:'Installed upright in this 48 KiB cutaway. This position reuses the reference RAM card; the specific fitted board may differ.'}));
