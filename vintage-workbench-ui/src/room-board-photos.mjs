import {C64_RF_ASPECT} from './room-c64-rf-study.mjs';
import {IBM_MODEL_F_PHOTO} from './room-ibm-model-f.mjs';
import { NES_004_ASPECT } from './room-nes-004.mjs';
import {IBM_TANDON_PHOTOS} from './room-ibm-tandon-drive.mjs';
import {C64_KEYBOARD_ASPECT} from './room-c64-keyboard-board.mjs';
import {SpectrumRfInstalledAspect,SpectrumRfStudyAspect} from './room-spectrum-rf.mjs';
import {atariDuplicateMemoryPhotos} from './room-atari-installed.mjs';
/** First-hand photographs of specific production boards. Coordinates are in the
 * natural photograph frame: [left, top, right, bottom] as proportions from top left.
 * Unmapped components remain visible without a guessed explanation. */
const photo=(key,title,aspect,author,source,license,regions)=>({
 key,title,aspect,author,source:'https://commons.wikimedia.org/wiki/File:'+source,
 license,asset:'/teardown-photos/'+key+'.webp',regions,
});
const PD='Public domain', SA3='CC BY-SA 3.0', SA4='CC BY-SA 4.0';
const evan='Evan-Amos';
export const BOARD_PHOTOS={
 nes:[{
  key:'nes-installed',aspect:960/700,title:'Installed assembly',author:evan,license:PD,solderFace:true,
  source:'https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg',
  regions:{},heading:'NES-CPU-07 · Installed assembly',
  note:'Solder face up with the cartridge connector and RF shield at the rear and power/reset PCB at the front-left. Upper shield and cartridge tray removed to show the boards. Seating is approximate.',
 },{
 ...photo('nes','NES-CPU-07',960/700,evan,'Nintendo-NES-Mk1-Motherboard-Top.jpg',PD,{
  cpu:[.073,.386,.301,.466],ppu:[.408,.311,.641,.389],ram:[.14,.554,.30,.596],
  vram:[.409,.57,.545,.607],expansion:[.199,.174,.512,.263],cart:[.065,.671,.652,.795],
 }),note:'Detached teaching view of the component face. Choose Installed assembly for the board’s original solder-face-up orientation.'},{
  key:'nes-rf-optical',aspect:572/663,title:'ALPS RF board',heading:'ALPS RF module · Exposed solder face',
  author:evan,license:PD,source:'https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg',
  regions:Object.fromEntries(['face','io'].map(k=>['nes-alps-rf-'+k,[]])),
  note:'Detached study. The exposed RF board shows its 3D packages, solder and photographed isolation gaps. The hidden face is not inferred.',
  traceSummary:'Dark grooves outline visible solder-side routing. Geometry is approximate and does not establish continuity.',
 },{
  key:'nes-rf-shield',aspect:572/663,title:'RF shield side',heading:'ALPS RF module · Shield side',
  author:evan,license:PD,rfShield:true,source:'https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg',
  regions:Object.fromEntries(['cap'].map(k=>['nes-alps-rf-'+k,[]])),
  note:'Detached shield study. The capacitor protrudes through a round opening; circuitry under the shield is not shown.',
 },{
  key:'nes-cpu07-solder',aspect:960/700,title:'CPU-07 underside',author:evan,license:PD,solderFace:true,
  source:'https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg',
  regions:{},heading:'NES-CPU-07 · Underside study',
  note:'15 observed rear paths and 323 visible solder joints from the original donor. Complete routing is not reconstructed.',
  traceSummary:'The highlighted copper shows photographed paths, not tested electrical continuity or inferred connections.',
 },{
  key:'nes-sw-02-fitted',aspect:2.332241943822161,title:'Power/reset PCB',author:'deiol / NES-PCB; Nintendo service photos',license:'GPL-3.0 board geometry',
  source:'https://github.com/deiol/NES-PCB/tree/0d014476acfeefaa9e0e9559e2c1207f99e02d09/Images',
  heading:'NES-SW-02 · Fitted power/reset board',solderFace:false,
  regions:Object.fromEntries(['power','reset','led','harness','bracket'].map(k=>['nes-sw02-'+k,[]])),
  note:'Seated beneath the two front-left buttons. Switch housings and the display position of the loose harness end are approximate.',
 },{
  key:'nes-sw-02',aspect:2.332241943822161,title:'Power/reset copper',heading:'NES-SW-02 · Rear copper',solderFace:true,author:'deiol / NES-PCB',license:'GPL-3.0',
  source:'https://github.com/deiol/NES-PCB/tree/0d014476acfeefaa9e0e9559e2c1207f99e02d09/Images',
  regions:{},note:'Rear copper traced from original scans. The seven regions are shown without solder, plating or fitted parts.',
  traceSummary:'P6 pins 1–2 go to power, pin 3 to reset and LED anode, pin 4 to reset, pin 5 to LED cathode.',
 },{
  key:'nes-004-register',aspect:NES_004_ASPECT,title:'Controller PCB',heading:'NES-004 · Controller register face',
  author:'Michael Rodriguez (reference only)',license:'Original 3D geometry',
  source:'https://mrod.space/2021/01/06/nes-controller-teardown',
  regions:{'nes-004-register':[]},
  note:'Detached North American controller study. The 16-pin register and five wired terminals are modeled. Not the PAL NES-004E variant.',
 },{
  key:'nes-004-contacts',aspect:NES_004_ASPECT,title:'Controller contacts',heading:'NES-004 · Controller contact face',
  author:'Michael Rodriguez (reference only)',license:'Original 3D geometry',
  source:'https://mrod.space/2021/01/06/nes-controller-teardown',
  regions:{'nes-004-direction':[],'nes-004-actions':[]},
  note:'Eight contact patterns, observed route spans and solder relief. Layout is approximate; this is not a verified connectivity map.',
  traceSummary:'Routes are visible but cannot be selected. The D-pad and action contact groups have explanations.',
 }],
 gameboy:[
  {...photo('gameboy','DMG-CPU-04 mainboard',500/820,evan,'Nintendo-Game-Boy-Original-Motherboard-1-Top.jpg',PD,{
   cpu:[.33,.162,.565,.262],vram:[.649,.129,.761,.236],wram:[.604,.308,.787,.361],amp:[.808,.270,.886,.316],
  }),source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1 / Evan-Amos outline',license:SA4,
   note:'34 photo-located fitted bodies and visible component-face route fragments. Approximate positions and shapes; the stamped rear plate obscures most rear routes.'},
  {
   key:'dmg-lcd06-installed',aspect:.435/.638,title:'LCD board in front shell',heading:'DMG-LCD-06 · In the front shell',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1',license:SA4,
   regions:{'dmg-mounted-bias':[],'dmg-mounted-dmg-lcd06-contrast':[]},
   note:'The LCD board, speaker and its two yellow leads stay in the removed front shell. Both case halves stay in the scene.',
  },{
   key:'gameboy-lcd',aspect:.435/.638,title:'LCD-06 display (detached)',heading:'DMG-LCD-06 · Front assembly',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html',
   author:'Gekkio · G24364283 front reference',license:SA4,
   regions:{speaker:[],...Object.fromEntries(['display','column-driver','row-driver','main-flex','button-dpad'].map(k=>['dmg-lcd06-'+k,[]]))},
   note:'Detached 3D display, speaker and keypad. Copper appearance follows the visible donor routes; traces under fitted hardware are not reconstructed.',
  },{
   key:'gameboy-lcd-rear',aspect:.435/.638,title:'LCD-06 rear (detached)',heading:'DMG-LCD-06 · Fitted rear face',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html',
   author:'Gekkio · G24364283 rear reference',license:SA4,solderFace:true,
   regions:{bias:[],'dmg-lcd06-contrast':[]},
   note:'Detached rear face shows the bias circuit, contrast wheel, passives, speaker wiring and six soldered links. Hidden rear copper is not included.',
  },
  {
   key:'dmg-cpu04-rear',aspect:.514/.503,title:'CPU-04 underside (detached)',heading:'DMG-CPU-04 · Unit #1 underside',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1',license:SA4,solderFace:true,
   regions:{},
   note:'Detached view of the installed board revision. The copper shield stays in place; only visible route fragments, joints and the ribbon socket are modelled.',
  },
  {
   key:'dmg-cpu06',aspect:.514/.503,title:'CPU-06 components',heading:'DMG-CPU-06 · Fitted mainboard',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html',
   author:'Gekkio · G24364283 fitted reference',license:SA4,
   regions:Object.fromEntries(['u1','u2','u3','u4','x1','p1','p2'].map(k=>['dmg06-'+k,[]])),
   note:'Detached later revision, not the installed CPU-04. Package sizes and positions are approximate. Component-face copper: Gekkio and Alex (ArcadeTV), CC BY 4.0.',
  },{
   key:'dmg-cpu06-solder',aspect:.514/.503,title:'CPU-06 copper',heading:'DMG-CPU-06 · Solder-side copper',
   source:'https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-CPU-06/DMG-CPU-06.svg',
   author:'Gekkio · based on scans by Alex (ArcadeTV)',license:'CC BY 4.0',solderFace:true,
   regions:{'dmg06-p4':[]},
   note:'Detached view with the shield hidden to reveal the routes. Both copper faces use traced artwork; colours, mounting holes and plating are not exact.',
  },
  {
   key:'dmg-a2-installed',aspect:.084/.458,title:'Power board in rear shell',heading:'DC CONV DMG · Type A2 installed',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1',license:SA4,
   regions:{'dmg-a2-j1':[],'dmg-a2-coil-back':[]},
   note:'The Type A2 converter stands in the rear housing’s left channel. Selecting it keeps the other installed boards in place.',
  },{
   key:'dmg-a2-front',aspect:.084/.458,title:'Power components (detached)',heading:'DC CONV DMG · Type A2 components',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1',license:SA4,
   regions:{'dmg-a2-coil':[],'dmg-a2-cap':[]},
   note:'Original Type A2 component-side study. Visible shapes, lead positions and heights are approximate.',
  },{
   key:'dmg-a2-rear',aspect:.084/.458,title:'Power copper (detached)',heading:'DC CONV DMG · Type A2 solder side',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',author:'Gekkio · Unit #1',license:SA4,
   regions:{},
   note:'Original Type A2 solder-side study. Selected visible copper paths are modelled without inferring hidden routes.',
  },{
   key:'dmg-jack03-installed',aspect:2.3882538674353566,title:'Headphone board',heading:'DMG JACK 03 · Installed',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',
   author:'Gekkio · Unit #1',license:SA4,regions:{'dmg-jack-installed-socket':[]},
   note:'Seated at the lower edge of the rear housing, solder-side up. The mainboard stays in place as you zoom in.',
  },{
   key:'dmg-jack03',aspect:2.3882538674353566,title:'Headphone components (detached)',heading:'DMG JACK 03 · Fitted components',
   source:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html',
   author:'Gekkio · Unit #1 component reference',license:SA4,
   regions:Object.fromEntries(['socket','l1','l2','l3','c1','c2','j1'].map(k=>['dmg-jack-'+k,[]])),
   note:'Detached optical study, not the installed position. Socket, five passives and four harness ends are modelled; heights and lead bend depth are approximate.',
  },{
   key:'dmg-jack03-rear',aspect:2.3882538674353566,title:'Headphone copper (detached)',heading:'DMG JACK 03 · Rear copper',
   source:'https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK-03.svg',
   author:'Gekkio · original copper tracing',license:'CC BY 4.0',solderFace:true,
   regions:{},
   note:'Detached optical study. All nine known solder-side copper regions are shown; plating, solder shape and case clearance are not reconstructed.',
   traceSummary:'The four harness pins feed switch detect, ground, right audio and left audio. The rear copper is shown as geometry, not an inferred route.',
  },
 ],
 c64:[{...photo('c64','ASSY 250407 Rev. B',960/502,'Sven Petersen','0430_-_C64_Mainboard_ASSY250407_RevB.jpg',SA4,{
  cpu:[.344,.183,.384,.420],vic:[.535,.399,.752,.725],sid:[.411,.430,.448,.589],
  cia:[.066,.182,.177,.418],ram:[.061,.665,.431,.786],rom:[.188,.265,.333,.417],
 }),note:'Commodore 64 Rev. B. Fitted bodies and routing are a labelled replica study, with original-photo contacts and selected placement overrides.',
 traceSummary:'Replica routing (bwack, CERN-OHL-1.2), with original CN2/CN3 contact and cassette trace observations preserved.'},{
 key:'c64-keyboard',aspect:C64_KEYBOARD_ASPECT,title:'Keyboard board',heading:'C64 · Mitsumi keyboard assembly',
 source:'https://refurbished-commodore.com/c64-s-no-unknown02',author:'Original breadbin service reference',license:'Based on visual observations; no reference image used',
 regions:{'c64-key-matrix':[.15,.23,.71,.76],'c64-key-cable':[.20,.20,.42,.44]},
 note:'Representative KSR-A66YF keyboard stays with the upper shell. CN1 is unplugged, and the board is not attributed to the WG mainboard donor. No hidden copper is reconstructed.',
 },{
 key:'c64-replica-solder',aspect:960/502,title:'Replica underside',
 author:'bwack and contributors',license:'CERN-OHL-1.2',solderFace:true,
 source:'/teardown-pcb/C64-REPLICA-NOTICE.md',
 regions:{},heading:'C64 Rev. B · Replica underside',note:'Detached replica comparison surface, not original WG A 47284 rear artwork or factory mounting.',
 traceSummary:'Solder-side routing is from the pinned replica, presented separately from the original-photo evidence.'
 },{
 key:'c64-rf-comparison',aspect:C64_RF_ASPECT,title:'PAL RF board',heading:'C64 · PAL Mitsumi MD6-UE3603',
 source:'https://refurbished-commodore.com/c64-s-no-397220',author:'Refurbished Commodore',license:'Original 3D model from observations; no photo distributed',
 regions:{},note:'Detached PAL comparison from serial 397220. It is not a confirmed match to the fitted WG A 47284 can. The inner shield stays in place.',
 traceSummary:'The visible component-side routing is approximate and non-interactive. Concealed areas and the reverse are not inferred.',
 },{
 key:'c64-replica-solder',aspect:960/502,title:'Replica underside',
 author:'bwack and contributors',license:'CERN-OHL-1.2',solderFace:true,
 source:'/teardown-pcb/C64-REPLICA-NOTICE.md',
 regions:{},heading:'C64 Rev. B · Replica underside',note:'Detached replica comparison surface, not original WG A 47284 rear artwork or factory mounting.',
 traceSummary:'Solder-side routing is from the pinned replica, presented separately from the original-photo evidence.'
 }],
 spectrum:[{...photo('spectrum','Issue 4B',960/578,'Fernando Sáenz / AUIC Oficial','Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg',PD,{
  cpu:[.630,.276,.682,.482],ula:[.343,.305,.387,.642],lowram:[.09,.705,.397,.841],
  highram:[.539,.705,.666,.842],rom:[.728,.212,.774,.397],
 }),note:'Photo-located 3D parts with approximate visible component-side copper. Twelve separately checked spans remain distinct. Hidden routing and the solder-side pattern are not reconstructed.'},
  {key:'spectrum-rf-installed',aspect:SpectrumRfInstalledAspect,title:'RF modulator',heading:'Issue 4B · Fitted Astec UM1233',
   source:'https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg',
   author:'Fernando Sáenz / AUIC Oficial',license:PD,regions:{'zx-rf-installed-socket':[]},
   note:'The seated 8423 E36 enclosure, lid aperture and rear socket follow the original Issue 4B donor. The mainboard stays in place.'},
  {key:'spectrum-rf-8438',aspect:SpectrumRfStudyAspect,title:'RF interior (comparison)',heading:'Astec UM1233 E36 · 8438 comparison',
   source:'https://retrorepairsandrefurbs.com/2021/07/06/sinclair-zx-spectrum-48k-rubber-key-restoration/',
   author:'Adam’s Vintage Computer Restorations',license:'Reference only; no photo reproduced',
   regions:{'zx-rf-study-socket':[],'zx-rf-study-tuner':[]},
   note:'Detached interior of a separate Issue 4B’s 8438 module. Visible fitted packages only; hidden copper is not reconstructed.'},
 ],
 dos:[{...photo('dos','IBM 5150 16–64 KB planar',960/687,'German','IBM_PC_Motherboard_(1981).jpg',SA3,{
  cpu:[.086,.277,.256,.332],pic:[.147,.378,.252,.427],timer:[.515,.298,.620,.338],
  ram:[.633,.451,.955,.920],rom:[.517,.406,.633,.924],slots:[.065,.485,.355,.975],
 }),note:'IBM 5150 early planar, with IBM’s recommended display and diskette card placement. Photo-located 3D parts and approximate visible traces on the component face. Solder-side and buried routing are not shown.'},{
  key:'ibm-mda',aspect:1200/426,title:'Monochrome adapter · slot 2',heading:'IBM Monochrome Display and Printer Adapter',
  source:'https://commons.wikimedia.org/wiki/File:IBM_PC_Original_Monochrome_Display_and_Parallel_Printer_Adapter.jpg',
  author:'German',license:SA3,regions:{'mda-crtc':[],'mda-bracket':[],'mda-edge':[]},
  note:'Installed in IBM’s recommended slot 2. Approximate fitted parts and visible front routes follow the original donor. The underside and hidden tracks are not shown.',
 },{
  key:'ibm-fdc',aspect:1000/512,title:'Diskette adapter · slot 5',heading:'IBM 5¼-inch Diskette Drive Adapter',
  source:'https://commons.wikimedia.org/wiki/File:IBM_PC_Original_5.25_Diskette_Drive_Adapter.jpg',
  author:'German',license:SA3,regions:{'fdc-controller':[],'fdc-internal':[],'fdc-external':[]},
  note:'Installed nearest the IBM diskette drive, in slot 5. Fitted packages, connectors and visible trace corridors are approximate. Hidden or reverse tracks are not shown.',
 },...IBM_TANDON_PHOTOS,IBM_MODEL_F_PHOTO],
 atari:[
  {...photo('atari','Atari 800 motherboard',500/671,evan,'Atari-800-Motherboard-Flat-Top.jpg',PD,{
   pokey:[.205,.549,.401,.584],pia:[.18,.666,.38,.704],slots:[.297,.164,.735,.351],cart:[.239,.432,.835,.478],
  }),note:'Open 48 KiB example: motherboard, rear CPU card, three RAM cards, and front OS card stay in place. Routing under the card guide, fitted packages and on the reverse is not shown.'},
  {...photo('atari-cpu','Atari 800 processor card',960/679,evan,'Atari-800-Expansion-Board-CPU.jpg',PD,{
   antic:[[.192,.107],[.28,.15],[.175,.465],[.087,.424]],gtia:[[.358,.218],[.45,.253],[.35,.563],[.259,.519]],
   cpu:[[.659,.351],[.74,.397],[.64,.73],[.554,.684]],
  }),note:'Installed at the rear. GTIA and 6502B packages and front copper follow the AB612981 reference. Hidden tracks and underside are not reconstructed.'},
  {
   key:'atari-os',title:'Atari 800 OS personality card',aspect:1120/804,author:evan,license:PD,
   source:'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-10K-ROM.jpg',
   heading:'C012989 Rev E · 10 KiB OS personality card',
   regions:{
    atariOs1:[[.249,.114],[.318,.148],[.244,.359],[.167,.324]],
    atariOs2:[[.376,.152],[.443,.187],[.371,.400],[.300,.365]],
    atariFp:[[.494,.239],[.560,.273],[.494,.486],[.420,.455]],
   },
   note:'AK414300 donor: six ICs, fitted passives, 22 contacts and approximate visible front routing. Not the underside or a tested net map.',
  },
  {...photo('atari-ram','Atari 800 16 KiB RAM card',960/672,evan,'Atari-800-Expansion-Board-16K-RAM.jpg',PD,{
   ram:[[.183,.14],[.835,.517],[.796,.648],[.152,.27]],
  }),note:'C014700 Rev F optical study: fitted parts, 22 visible edge fingers and six photographed trace fragments. Unverified hidden routing is omitted.'},
  ...atariDuplicateMemoryPhotos,
  {key:'atari-keyboard',aspect:1.29/.455,title:'Keyboard board',heading:'Atari 800 · Hi-Tek keyboard assembly',
   source:'https://atari.timhinds.com/atari-800-keyboard-restoration/',
   author:'Tim Hinds · mechanical keyboard reference',license:'Reference only; no photo bundled',
   regions:{'a8-key-matrix':[],'a8-key-plug':[]},
   note:'Representative Hi-Tek mechanical assembly mounted beneath the upper case, with its motherboard cable unplugged. Switch and mount positions are approximate; unverified copper is omitted.'},
  {key:'atari-power',aspect:282/652,title:'Power and I/O',heading:'Atari 800 · Power and I/O',
   source:'https://commons.wikimedia.org/wiki/File:Atari-800-Powerboard-Flat.jpg',
   author:evan,license:PD,
   regions:Object.fromEntries(['a8-rf','a8-j201','a8-j202','a8-s204','a8-s205','a8-s206','a8-s207'].map(key=>[key,[]])),
   note:'The fitted power/I/O sideboard stays beside the motherboard. The open RF can shows a documented service-module cutaway. Mounting is approximate; hidden traces are not shown.'},

 ],
 atari2600:[{...photo('atari2600','Atari 2600 four-switch Rev. 16',960/574,evan,'Atari-2600-Four-Switch-Motherboard-Flat.jpg',PD,{
  cpu:[.393,.638,.541,.725],tia:[.346,.783,.541,.857],riot:[.383,.512,.623,.574],r234:[.552,.778,.567,.873],cart:[.324,.313,.673,.495],
 }),note:'Rev. 16 study. Fitted packages and approximate front routing follow the original board; hidden routes are not shown.'},{
  key:'atari2600-cx40',aspect:.228/.233,title:'CX40 joystick PCB',author:'Atari service reference + Atari2600PAL donor',license:'Reference only; original photo not included',
  source:'https://ates.dev/posts/2025-01-20-joystick-hack/',heading:'CX40 · C017025 Rev. 1',
  regions:Object.fromEntries(['fire','up','left','right','down','wires'].map(key=>['cx40-'+key,[]])),
  note:'Five metal domes and six slide-on terminals sit inside the open joystick. Visible front tracks are approximate; no hidden copper is shown.',
 },{
  key:'atari2600-rev16-solder',aspect:960/574,title:'Rev. 16 underside',author:evan,license:PD,solderFace:true,
  source:'https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg',
  regions:{},heading:'Atari 2600A · Underside study',
  note:'Detached solder-side view. Approximate visible routing and five checked spans; the EMI shield still obscures central traces.',
  traceSummary:'Copper is shown as a visual reference, not a tested electrical map.'
 },{
  key:'atari2600-rf-b',aspect:834/335,title:'RF module (comparison)',author:'Sams Computerfacts CC7',license:'Reference only; original photo not included',
  source:'https://markfixesstuff.com/wp-content/uploads/2026/10/Sams-Computerfacts-Technical-Service-Data-Atari-Model-800-Computer-1984Sams.pdf#page=39',
  regions:{},heading:'CA012174 · RF module component face',
  note:'Detached shared-service module study. Fitted parts are shown; exact console fit and hidden copper are not reconstructed.',
 }],
};

export const regionPolygon=region=>Array.isArray(region[0])?region:[
 [region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]],
];

/** Link to documentation; do not republish third-party manual scans. */
export const BOARD_REFERENCES={
 nes:{label:'NES-CPU-07 component map',url:'https://boardmaps.silvestron.com/nintendo-entertainment-system/NES-CPU-07'},
 gameboy:{label:'DMG-CPU-04 parts and board photos',url:'https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html'},
 c64:{label:'Commodore service manual and schematic 251138',url:'https://zimmers.net/anonftp/pub/cbm/c64/schematics/manual-html/contents.html'},
 spectrum:{label:'Sinclair service manual, including Issue 4B',url:'https://markfixesstuff.com/wp-content/uploads/2026/11/Sinclair-ZX-Spectrum-48K-Service-Manual.pdf'},
 dos:{label:'IBM Technical Reference, August 1981',url:'https://retrotechwiki.com/IBM_PC_5150_Technical_Reference_(August_1981)'},
 atari:{label:'Atari 400/800 Field Service Manual',url:'https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf'},
 atari2600:{label:'Atari 2600A Field Service Manual, Rev. 16 onward',url:'https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf'},
};
