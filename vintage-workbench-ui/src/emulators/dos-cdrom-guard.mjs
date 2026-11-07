// SPDX-License-Identifier: MIT
// Pinned-v86 integration guard: an ATAPI CD is never a writable ATA disk.
// v86 already aborts PIO ATA writes to ATAPI, but its DMA path lacks that guard.
// Keep source originals intact and intercept both actual disk-write entrypoints.
const guarded=new WeakSet();
export function protectDosCdrom(device){
 if(!device?.is_atapi||device.sector_size!==2048)throw Error('The DOS CD device is not a compatible read-only ATAPI drive.');
 if(guarded.has(device))return;
 const prototype=Object.getPrototypeOf(device);
 const methods=['ata_write_sectors','ata_write_sectors_dma','do_ata_write_sectors_dma','do_write'];
 if(methods.some(name=>typeof prototype[name]!=='function'))throw Error('The pinned v86 CD write interface has changed.');
 for(const name of methods){
  const original=prototype[name];
  prototype[name]=function(...args){
   if(this===device){this.channel.dma_status=(this.channel.dma_status&~1)|2;this.ata_abort_command();return;}
   return original.apply(this,args);
  };
 }
 guarded.add(device);
}
