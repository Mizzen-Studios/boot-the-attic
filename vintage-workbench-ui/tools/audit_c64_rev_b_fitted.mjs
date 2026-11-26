import {c64ReplicaPlacements} from '../src/room-c64-replica-data.mjs';
const runs=(prefix, text)=>text.split(' ').flatMap(token=>{
 const [a,b=a]=token.split('-').map(Number);
 return Array.from({length:b-a+1},(_,i)=>prefix+(a+i));
});
const source=[
 // Identifiable designators, conditional geographic substitutes folded to one location.
 ...runs('U','1-32'),
 ...runs('C','1-24 25-34 36-54 56-57 59-60 62 65-68 70 74 82-86 88-103 105 107-108 200 203'),
 ...runs('R','1-7 16-17 19 26-31 33-39 41-45 50-53 100'),
 ...runs('RP','1-4'),
 ...runs('FB','1-5 7-23'),
 ...runs('CR','1-2 4-6'),
 ...runs('Q','1-3 7-8'),
 ...runs('L','2 4-5'),
 ...runs('CN','1 4-10'),
 'VR1','VR2','M1','F1','SW1','Y1'
];
const scene=new Set(c64ReplicaPlacements.map(row=>row[0]));
const wanted=new Set(source);
const uncovered=[...wanted].filter(ref=>!scene.has(ref));
const additional=[...scene].filter(ref=>!wanted.has(ref));
console.log(JSON.stringify({sourceDesignators:wanted.size,sceneDesignators:scene.size,intersection:wanted.size-uncovered.length,uncovered,additional},null,2));
