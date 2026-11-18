/** @typedef {{stage:'compile'|'replay'|'complete',step:number,total:number}} ReplayProgress */

/** Parse the bounded route-progress payload shared by native proof and cell trace.
 * @param {unknown} value
 * @param {number} total
 * @param {string} message
 * @returns {ReplayProgress}
 */
export function parseReplayProgress(value,total,message){
  if(typeof value!=='object'||value===null||!('stage' in value)||!('step' in value)||!('total' in value))throw Error(message);
  const {stage,step}=value;
  if((stage!=='compile'&&stage!=='replay'&&stage!=='complete')||typeof step!=='number'||!Number.isInteger(step)||step<0||step>total||value.total!==total)throw Error(message);
  return {stage,step,total};
}
