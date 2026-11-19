/** @typedef {{stop:()=>void|Promise<void>,dispose?:()=>void|Promise<void>}} OwnedRuntime */

/** Release an adapter whose owner will never reuse it. Reusable Stop remains an
 * adapter-level operation; DOS disposal additionally closes its audio context.
 * @param {OwnedRuntime} runtime
 * @returns {Promise<void>}
 */
export async function releaseRuntime(runtime){
  if(typeof runtime.dispose==='function')await runtime.dispose();
  else await runtime.stop();
}
