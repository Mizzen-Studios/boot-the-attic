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

export const atariDuplicateMemoryPhotos=[
 {key:'atari-ram-rear',title:'Rear 16 KiB RAM card',heading:'Rear RAM · 48 KiB expansion example'},
 {key:'atari-ram-middle',title:'Middle 16 KiB RAM card',heading:'Middle RAM · 48 KiB expansion example'},
].map(p=>({...p,aspect:960/672,author:'Evan-Amos',license:'Public domain',regions:{},
 source:'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg',
 note:'Installed upright in this 48 KiB cutaway. This position reuses the reference RAM card; the specific fitted board may differ.'}));
