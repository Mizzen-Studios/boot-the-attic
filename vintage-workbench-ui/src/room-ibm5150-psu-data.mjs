// Original discrete geometric observations from Sams Computerfacts IBM 5150
// pp. 25, 36–39. See IBM-5150-PSU-COMPARISON.md. No scan or raster included.
const guide=`
C1:F14 C2:D13 C3:H13 C4:H9 C5:I9 C6:I13 C7:F11 C8:D10 C9:A10 C10:E12 C11:C11 C12:D12 C13:F12 C14:A11 C15:I11 C16:C6 C17:C7 C18:B6 C19:A6 C20:G2 C21:E5 C22:D5 C23:E6 C24:F6 C25:J9 C26:F4 C27:I5 C28:F1 C29:F4 C30:G1 C31:H1 C32:G4 C33:F3 C34:E4 C35:G2 C36:G3 C38:F7 C41:F8 C43:C9 C44:C9
CR1:B14 CR2:B14 CR3:F8 CR4:H10 CR5:H9 CR6:E9 CR7:A10 CR8:C7 CR9:E8 CR10:I4 CR11:I5
IC1:E11 IC2:A9 IC3:B9 IC4:A7 IC5:A3 IC6:A2 IC7:I2 L1:G5 PJ3:D15 PJ5:E8
Q1:G10 Q2:J12 Q3:C5 Q4:C3 Q5:C1 Q6:E2 Q7:D2
R1:E15 R2:G11 R3:G12 R4:G12 R5:H14 R6:H14 R7:H14 R8:G14 R9:I13 R10:F9 R11:J9 R12:H11 R13:I14 R14:G11 R15:F10 R16:F10 R17:C10 R18:A10 R19:C10 R20:A5 R21:D11 R22:D11 R23:D11 R24:F11 R25:D9 R26:D10 R27:A9 R28:B7 R29:A8 R30:A5 R31:D7 R32:D6 R33:C7 R34:B7 R35:B6 R36:D4 R37:C5 R38:C4 R39:C5 R40:B5 R41:F2 R42:F3 R43:E2 R44:E1 R45:A4 R49:E7 R50:I4 R51:I11 R52:B5 R53:B5 R54:A3 R55:C6 R56:A4 R57:B4 R58:B1 R59:B1 R60:B1 R61:C8 R62:D8 R63:C4 R64:C4 R66:G14 R67:G14 R69:B13 R70:A12 R71:A11 R72:B11 R73:B11 R74:B11 R75:C11 R76:I3 R77:H3
T1:I10 T2:I7
`;
const mainX=143,mainY=122,mainW=467,mainD=709;
// The clearly outlined packages use measured reference-image body centres,
// rather than one generic grid-cell position.
const visible={
 C1:[409,182,'can-big'],C2:[306,190,'can-big'],C20:[484,742,'can'],C21:[381,617,'can'],
 C22:[319,617,'can'],C23:[377,546,'can'],C24:[427,574,'can'],C38:[430,516,'can'],
 IC1:[356,327,'dip-z'],IC2:[181,427,'dip'],IC3:[233,427,'dip'],IC4:[177,508,'dip-z'],
 IC5:[186,697,'dip'],IC6:[190,752,'dip'],T1:[568,357,'transformer-small'],
 T2:[538,508,'transformer'],L1:[467,624,'toroid'],PJ5:[361,450,'plug'],
};
function genericKind(ref){
 if(ref.startsWith('CR'))return 'diode';
 if(ref.startsWith('IC'))return 'dip';
 if(ref.startsWith('PJ'))return 'plug';
 if(ref.startsWith('Q'))return 'transistor';
 if(ref.startsWith('C'))return 'cap';
 return 'resistor';
}
const groups=new Map();
export const ibmPsuPowerPopulation=guide.trim().split(/\s+/).map(word=>{
 const [ref,coordinate]=word.split(':');
 const column=coordinate.charCodeAt(0)-65;
 const row=+coordinate.slice(1);
 const offset=groups.get(coordinate)||0;
 groups.set(coordinate,offset+1);
 const gx=Math.min(mainX+mainW-16,166+column*49);
 const gy=Math.max(mainY+16,804-(row-1)*49);
 const explicit=visible[ref];
 const gridKind=genericKind(ref);
 // Give the approximate plug body room to sit on the PCB inside its grid cell.
 // Photo-located bodies retain their measured centres.
 const gridY=Math.max(mainY+(gridKind==='plug'?28:0),gy+(offset>=3?10:-4));
 const [x,y,kind]=explicit||[gx+((offset%3)-1)*12,gridY,gridKind];
 return {ref,u:(x-mainX)/mainW,v:(y-mainY)/mainD,kind,basis:explicit?'visible-body':'grid-cell',longitudinal:kind==='resistor'||kind==='diode'?row===11||row===14:false};
});

export const ibmPsuAcPopulation=[
 ['F1',383,37,'fuse',false],['L3',237,170,'wound',false],
 ['J4',247,278,'plug',false],['L2',502,206,'wound',false],
 ['C5',497,130,'cap',true],['C6',450,332,'cap',false],
 ['R1',583,427,'resistor',true],['C1',637,457,'can-laid',true],
 ['C2',213,662,'can-laid',true],['L1',441,660,'choke',false],
].map(([ref,x,y,kind,longitudinal])=>({ref,u:(x-137)/561,v:y/810,kind,longitudinal,
 basis:['C5','C6','L2','R1'].includes(ref)?'callout-partly-obscured':'visible-body'}));

// Observed solder-face corridors, expressed as original centreline strokes in
// the rear-facing image frame. Ends stop where the view or overlay is unclear;
// the strokes do not assign pins/nets or complete joins. No rasterized source.
export const ibmPsuSolderCorridors=[
 [11,[[257,630],[257,696],[273,722],[346,722]]],
 [12,[[242,525],[272,525],[316,501],[362,501],[419,450]]],
 [13,[[247,506],[271,506],[300,484],[338,484]]],
 [11,[[264,490],[264,431],[278,416]]],
 [12,[[296,452],[306,438],[306,406],[315,393]]],
 [10,[[326,385],[339,397],[338,438],[358,456],[388,456]]],
 [10,[[312,616],[333,599],[354,599]]],
 [11,[[299,648],[329,621],[356,621],[375,644]]],
 [11,[[318,675],[336,659],[365,659],[386,683]]],
 [10,[[321,704],[321,681],[337,665]]],
 [12,[[382,676],[405,676],[427,698],[427,720]]],
 [13,[[261,766],[277,784],[334,784],[346,801],[455,801],[490,818],[528,818],[553,845],[553,915],[524,945],[488,945]]],
 [9,[[280,759],[301,777],[326,777]]],
 [10,[[331,757],[349,771],[436,771],[454,785],[475,785],[497,807]]],
 [10,[[375,842],[399,819],[473,819],[489,835],[489,889],[464,912],[423,912]]],
 [9,[[415,837],[463,837],[472,846],[472,880],[460,891],[418,891]]],
 [12,[[516,757],[549,789],[570,789],[602,821],[631,821],[655,838],[735,838],[772,811],[790,811]]],
 [12,[[624,860],[642,879],[658,879],[679,898],[719,898],[741,874],[782,874]]],
 [10,[[751,895],[751,950],[726,976],[690,976],[667,1000],[639,1000]]],
 [11,[[803,918],[788,934],[788,953],[775,967],[775,1008],[750,1035]]],
 [23,[[255,893],[354,893],[401,937],[498,937]]],
 [25,[[252,933],[303,933],[338,973],[452,973],[510,1022],[555,1022]]],
 [23,[[309,987],[330,1001],[428,1001],[474,1038],[537,1038]]],
 [27,[[277,1019],[418,1019],[460,1064],[560,1064],[606,1098],[697,1098],[723,1078]]],
 [24,[[730,1063],[771,1063],[805,1032]]],
 [29,[[480,647],[561,647],[609,611],[650,611],[697,567]]],
 [25,[[478,547],[523,578],[627,491],[672,491],[722,447]]],
 [45,[[524,607],[573,566],[649,566],[702,521],[744,521]]],
 [31,[[587,657],[631,625],[681,625],[718,592],[749,592]]],
 [23,[[663,688],[697,658],[749,658]]],
 [13,[[684,738],[744,738],[769,714],[793,714]]],
 [10,[[715,785],[750,785],[775,760],[803,760]]],
].map(([width,points])=>({width:width/616,path:points.map(([x,y])=>[(x-213)/616,(y-220)/932])}));
