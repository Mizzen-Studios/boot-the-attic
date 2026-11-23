// Versioned private machine states. No firmware is included in the native payload.
// Hashes detect damage and mismatched cores/firmware, not authenticity of a file.
import {validateC64InputMode, validateC64JoystickPort} from './c64-format.mjs';
export const C64_MAX_STATE_BYTES = 1024 * 1024;
const MAGIC = [83,76,67,54,52,83,84,49], HEADER = 128;
export async function c64Digest(bytes) { return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); }
const equal = (a,b) => a.length === b.length && a.every((v,i)=>v===b[i]);
function validateHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length <= HEADER || bytes.length > C64_MAX_STATE_BYTES) throw new Error('Invalid C64 state size.');
  if (!equal(bytes.subarray(0,8),MAGIC)) throw new Error('Not a BOOT THE ATTIC C64 state file.');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (view.getUint32(12,true) !== bytes.length-HEADER || bytes.subarray(118,128).some(x=>x!==0)) throw new Error('Invalid C64 state header.');
  if (bytes[116]>1) throw new Error('Invalid C64 state input mode.');
  validateC64JoystickPort(bytes[117]);
  return view;
}
export function validateC64State(bytes) { validateHeader(bytes); return bytes; }
export async function encodeC64State(payload, {version, coreHash, firmwareHash, frames, inputMode, joystickPort}) {
  validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
  if (!(payload instanceof Uint8Array) || payload.length+HEADER > C64_MAX_STATE_BYTES || !payload.length || !Number.isInteger(version) || version<1 || !Number.isSafeInteger(frames) || frames<0 || frames>0xffffffff || coreHash?.length!==32 || firmwareHash?.length!==32) throw new Error('Invalid C64 state metadata.');
  const bytes = new Uint8Array(HEADER+payload.length), view = new DataView(bytes.buffer);
  bytes.set(MAGIC); view.setUint32(8,version,true); view.setUint32(12,payload.length,true);
  bytes.set(coreHash,16); bytes.set(firmwareHash,48); view.setUint32(112,frames,true);
  bytes[116]=inputMode==='keyboard'?1:0; bytes[117]=joystickPort; bytes.set(payload,HEADER);
  bytes.set(await c64Digest(bytes),80); return bytes;
}
export async function decodeC64State(input, {coreHash, firmwareHash} = {}) {
  const bytes=validateC64State(input).slice(), view=validateHeader(bytes), checksum=bytes.slice(80,112);
  bytes.fill(0,80,112);
  if (!equal(checksum,await c64Digest(bytes))) throw new Error('C64 state checksum failed. The file is damaged.');
  if (coreHash && !equal(bytes.subarray(16,48),coreHash)) throw new Error('C64 state uses a different core build. Keep its original workbench version.');
  if (firmwareHash && !equal(bytes.subarray(48,80),firmwareHash)) throw new Error('C64 state requires the same firmware files used when it was saved.');
  return {version:view.getUint32(8,true), payload:bytes.slice(HEADER), frames:view.getUint32(112,true), inputMode:bytes[116]?'keyboard':'joystick', joystickPort:bytes[117]};
}
