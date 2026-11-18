/**
 * Mounted ATR persistence rules. No DOM, pauses, dialogs or downloads here.
 * Callers still own explicit save/discard decisions and runtime lifecycle.
 *
 * @typedef {{id:string,revision:number}} SavedDiskIdentity
 * @typedef {{saved?:SavedDiskIdentity|null}} NativeDiskIdentity
 * @typedef {{filename:string,bytes:Uint8Array,baseline:Uint8Array,importBaseline:Uint8Array,
 * writable:boolean,mayHaveWrites:boolean,savedId?:string,revision?:number,
 * nativeIdentity:NativeDiskIdentity}} MountedDisk
 * @typedef {{bytes:Uint8Array,writable:boolean}} RuntimeDiskSnapshot
 * @typedef {{captureDisk:()=>Promise<RuntimeDiskSnapshot|null>}} DiskRuntime
 * @typedef {{runtime:DiskRuntime|null,epoch:number,disk:MountedDisk|null,machineId:string}} DiskSession
 * @typedef {{disk:MountedDisk,bytes:Uint8Array}} CapturedDisk
 * @typedef {{filename:string,bytes:Uint8Array,id?:string,expectedRevision?:number}} SaveRequest
 * @typedef {{save:(request:SaveRequest)=>Promise<SavedDiskIdentity>}} DiskStore
 */

/** @param {Uint8Array|null|undefined} a @param {Uint8Array|null|undefined} b */
export function sameDiskBytes(a,b) {
  return Boolean(a&&b&&a.length===b.length&&a.every((value,index)=>value===b[index]));
}

/**
 * Capture authority is the exact runtime, epoch and mounted disk identity.
 * Copies prevent the emulator's reusable snapshot buffer from becoming a baseline.
 * @param {()=>DiskSession} readSession
 * @returns {Promise<CapturedDisk>}
 */
export async function captureMountedDisk(readSession) {
  const {runtime,epoch,disk,machineId}=readSession();
  if(!disk||!runtime||machineId!=='atari')throw new Error('No ATR disk is mounted.');
  const snapshot=await runtime.captureDisk(),current=readSession();
  if(runtime!==current.runtime||epoch!==current.epoch||disk!==current.disk)throw new Error('The runtime changed while capturing the disk.');
  if(!snapshot)throw new Error('The Atari runtime has no mounted disk.');
  disk.bytes=snapshot.bytes.slice();disk.writable=snapshot.writable;disk.mayHaveWrites ||= snapshot.writable;
  return {disk,bytes:snapshot.bytes.slice()};
}

/**
 * The store owns validation and optimistic revisions. Only its successful result
 * can advance the live baseline, and only while that exact disk remains selected.
 * @param {CapturedDisk} captured
 * @param {DiskStore} store
 * @param {()=>MountedDisk|null} readMountedDisk
 * @param {()=>NativeDiskIdentity|undefined} readSelectedNative
 * @returns {Promise<SavedDiskIdentity>}
 */
export async function saveMountedDisk({disk,bytes},store,readMountedDisk,readSelectedNative) {
  const record=await store.save({filename:disk.filename,bytes,
    ...(disk.savedId?{id:disk.savedId,expectedRevision:disk.revision}:{})});
  if(readMountedDisk()!==disk)throw new Error('The disk changed while saving. The stored copy is available in Saved ATR disks.');
  disk.savedId=record.id;disk.revision=record.revision;disk.baseline=bytes.slice();
  if(readSelectedNative()===disk.nativeIdentity)disk.nativeIdentity.saved={id:record.id,revision:record.revision};
  return record;
}
