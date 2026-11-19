import {validateC64Firmware, validateC64Launch} from './emulators/c64-media.mjs';
import {validateViceFirmware, validateViceMedia, inspectT64Entries} from './emulators/c64-vice-media.mjs';
import {C64_MAX_STATE_BYTES, decodeC64State} from './emulators/c64-state.mjs';
import {C64_VICE_MAX_STATE_BYTES, decodeViceState} from './emulators/c64-vice-state.mjs';

// Local firmware/state UI owns no source documents and never writes browser storage.
export function createC64Workbench({document, getState, report, refresh, releaseKeyboard, download, restore, confirm, onReset = () => {}}) {
  const $=id=>document.getElementById(id);
  let firmware=null, intent=0, busy=false, engine='chips', region='pal';
  const current=()=>getState().machine==='c64';
  const active=()=>['running','paused'].includes(getState().adapter?.status.state);
  const writable=()=>current() && getState().adapter?.status.disk?.writable===true;
  const recovered=()=>current() && getState().adapter?.status.state==='error' && getState().adapter?.status.disk?.recovered===true;
  const viceCapable=()=>getState().viceDiskWritableSupported===true;
  const locked=()=>busy || getState().busy;
  // Recovery belongs to the retained adapter, not the engine selected for the next launch.
  const canDownloadDisk=()=>{const adapter=getState().adapter;return current()&&!locked()&&!!adapter?.status.disk&&typeof adapter.captureDisk==='function'&&(recovered()||(active()&&(adapter.status.engine??engine)==='vice'));};
  const valid=t=>t===intent && current();
  let tapeBytes, tapeFilename, tapeContext, tapeEntries=[], tapeIndex, tapeError='';
  // Imported bytes are immutable. Rebuild the directory only when media/context changes,
  // never for each animation frame or runtime status update.
  const syncTape=()=>{
    const state=getState(), context=`${state.machine}:${engine}`;
    const eligible=current()&&engine==='vice'&&/\.t64$/i.test(state.nativeFilename||'');
    const bytes=eligible?state.nativeProgram:undefined, filename=eligible?state.nativeFilename:undefined;
    if(bytes===tapeBytes&&filename===tapeFilename&&context===tapeContext)return eligible;
    tapeBytes=bytes;tapeFilename=filename;tapeContext=context;tapeEntries=[];tapeIndex=undefined;tapeError='';
    if(eligible){
      try{tapeEntries=inspectT64Entries(bytes);if(!tapeEntries.length)throw new Error('This T64 has no usable PRG entries.');}
      catch(error){tapeError=error.message;}
      if(tapeEntries.length===1)tapeIndex=tapeEntries[0].index;
      const select=$('c64T64Entry');
      if(select){
        const option=(value,label)=>{const node=document.createElement('option');node.value=value;node.textContent=label;return node;};
        const options=tapeEntries.map(entry=>option(String(entry.index),`${entry.index+1}: ${entry.name||'Unnamed PRG'} ($${entry.startAddress.toString(16).toUpperCase().padStart(4,'0')}, ${entry.byteLength} bytes)`));
        if(tapeEntries.length!==1)options.unshift(option('','Choose a T64 program…'));
        select.replaceChildren(...options);select.value=tapeIndex===undefined?'':String(tapeIndex);
      }
    }
    return eligible;
  };
  const render=()=>{
    const tape=syncTape();
    if($('c64T64Options'))$('c64T64Options').hidden=!tape;
    if($('c64T64Entry')){
      $('c64T64Entry').disabled=locked()||active()||!tape||!!tapeError;
      $('c64T64Entry').value=tapeIndex===undefined?'':String(tapeIndex);
    }
    if($('c64T64Status'))$('c64T64Status').textContent=tapeError||'Choose the PRG to load from this archive. Startup below applies to that entry. The original T64 export stays unchanged. States contain the loaded program and machine only, not the tape device or whole archive.';
    const off=locked() || !current();
    if(current()&&active()&&engine==='vice'&&['pal','ntsc'].includes(getState().adapter?.status.region))region=getState().adapter.status.region;
    for(const id of ['c64Engine','c64Region','c64DriveRom'])if($(id))$(id).disabled=off||active()||(id==='c64Region'&&engine==='chips');
    if($('c64Engine'))$('c64Engine').value=engine;
    if($('c64Region'))$('c64Region').value=region;
    if(current()&&$('programFile'))$('programFile').accept=engine==='vice'?'.prg,.d64,.g64,.t64,.tap,.crt':'.prg';
    for(const id of ['c64BasicRom','c64KernalRom','c64CharRom','c64ApplyFirmware','c64Launch','c64Entry']) $(id).disabled=off||active();
    $('c64ClearFirmware').disabled=off||active()||!firmware;
    $('c64StateSave').disabled=off||!active()||(engine==='vice'&&getState().adapter?.status.stateSupported!==true); $('c64StateFile').disabled=off||(engine==='vice'&&!firmware);
    $('c64StateFile').accept=engine==='vice'?'.slvice':'.slc64';
    if($('c64DiskWritable'))$('c64DiskWritable').disabled=off||active()||engine!=='vice'||!viceCapable();
    if($('c64DiskDownload'))$('c64DiskDownload').disabled=!canDownloadDisk();
    if($('c64DiskStatus'))$('c64DiskStatus').textContent=recovered()?'Runtime stopped. Current D64 bytes were recovered; download and verify them before discarding.':writable()&&getState().adapter?.status.state==='error'?'Runtime recovery is unavailable; unsaved D64 writes may be lost. Original imports do not contain those writes.':writable()?'Writable D64 runtime copy. Download explicitly before discarding; no autosave.':viceCapable()?'D64 imports are read-only unless you explicitly enable a writable runtime copy.':'Writable D64 copies are unavailable in this installed VICE build.';
    if($('c64StateStatus'))$('c64StateStatus').textContent=engine==='vice'?'VICE .slvice states require matching local firmware and a compatible core. Capture supports firmware, PRG, selected T64 PRG and D64 sessions only. T64 states contain the loaded program and machine, not the tape device or whole archive. SLc64 files belong to chips.':'SLc64 states require the same chips build and matching firmware.';
    $('c64Reset').disabled=off||!active();
    $('c64FirmwareStatus').textContent=firmware?'Local firmware selected for this tab. '+(engine==='vice'?(firmware.drive1541?'1541 ROM selected.':'Disk media also requires a 16 KiB 1541 ROM.'):'State files require these same ROMs.'):engine==='vice'?'VICE requires local BASIC, KERNAL and character ROMs. Select and apply them before booting.':'Using bundled incomplete Open ROMs replacement firmware.';
    $('c64Boot').textContent=engine==='vice'?'Boot VICE with local firmware':firmware?'Boot local firmware':'Boot replacement firmware';
  };
  $('c64Engine')?.addEventListener('change',event=>{
    if(locked()||active()||!current()){render();return;}
    if(!['chips','vice'].includes(event.target.value))return;
    ++intent;engine=event.target.value;if(engine==='chips')region='pal';
    report(engine==='vice'?'VICE compatibility selected. Apply your local BASIC, KERNAL and character ROMs before booting. Disk media requires a 16 KiB 1541 ROM. VICE states use separate .slvice files.':'Homebrew chips selected. PAL PRGs and SLc64 states are available.');refresh();render();
  });
  $('c64T64Entry')?.addEventListener('change',event=>{
    syncTape();
    if(locked()||active()||!current()||engine!=='vice'){render();return;}
    const value=event.target.value;
    tapeIndex=/^\d+$/.test(value)&&tapeEntries.some(entry=>String(entry.index)===value)?Number(value):undefined;
    event.target.value=tapeIndex===undefined?'':String(tapeIndex);render();
  });
  $('c64Region')?.addEventListener('change',event=>{if(!locked()&&!active()&&current()&&engine==='vice'&&['pal','ntsc'].includes(event.target.value))region=event.target.value;render();});
  const begin=()=>{busy=true;render();return ++intent;};
  const finish=t=>{if(t===intent){busy=false;refresh();render();}};
  $('c64ApplyFirmware').addEventListener('click',async()=>{
    if(!current()||locked()||active())return;
    const {epoch}=getState(), token=begin();
    try {
      const names=[['basic','c64BasicRom',8192],['kernal','c64KernalRom',8192],['chargen','c64CharRom',4096]];
      if($('c64DriveRom')?.files?.[0])names.push(['drive1541','c64DriveRom',16384]);
      const files=names.map(([name,id,size])=>{const file=$(id).files?.[0];if(!file||file.size!==size)throw new Error(`Choose a ${size}-byte ${name} firmware file.`);return [name,file];});
      const next=Object.fromEntries(await Promise.all(files.map(async([name,file])=>[name,new Uint8Array(await file.arrayBuffer())])));
      validateViceFirmware(next);
      if(!valid(token)||getState().epoch!==epoch||active())return;
      firmware=next;report('Local C64 firmware selected for this tab only. It is not uploaded, saved in source projects or included in machine states.');
    }catch(error){if(valid(token)&&getState().epoch===epoch)report(error.message);}finally{finish(token);}
  });
  $('c64ClearFirmware').addEventListener('click',()=>{
    if(!current()||locked()||active())return;
    ++intent;firmware=null;for(const id of ['c64BasicRom','c64KernalRom','c64CharRom','c64DriveRom'])if($(id))$(id).value='';
    report(engine==='vice'?'Local firmware forgotten. Select local ROMs before starting VICE.':'Local C64 firmware forgotten. New sessions use replacement Open ROMs.');render();
  });
  $('c64Reset').addEventListener('click',()=>{
    if(!current()||locked()||!active()||!confirm('Reset the C64? Unsaved machine progress will be lost. Source and native exports stay unchanged.'))return;
    releaseKeyboard();if(getState().adapter.reset?.()){onReset();report('C64 hardware reset. Resume if paused. Source and original native exports are unchanged.');}refresh();
  });
  $('c64StateSave').addEventListener('click',async()=>{
    if(engine==='vice'&&getState().adapter?.status.stateSupported!==true){report('State capture is not supported by this VICE session or installed build.');return;}
    if(!current()||locked()||!active())return;
    const {adapter,epoch}=getState(),token=begin();
    try{
      releaseKeyboard();adapter.pause(true);refresh();const bytes=await adapter.captureState();
      if(!valid(token)||getState().adapter!==adapter||getState().epoch!==epoch)return;
      download(new Blob([bytes],{type:'application/octet-stream'}),engine==='vice'?'C64-machine.slvice':'C64-machine.slc64');
      report('C64 machine-state download started. The machine remains paused. Dedicated firmware ROM regions and source are omitted; RAM still contains program data. Restore with this workbench build and matching firmware. No autosave.');
    }catch(error){if(valid(token)&&getState().epoch===epoch&&getState().adapter===adapter)report(error.message);}finally{finish(token);}
  });
  $('c64StateFile').addEventListener('change',async event=>{
    if(engine==='vice'&&!firmware){report('VICE restore requires matching local firmware. Apply it before choosing a .slvice file.');event.target.value='';return;}
    const file=event.target.files?.[0];if(!file||!current()||locked())return;
    const {epoch}=getState(),token=begin();
    try {
      const vice=engine==='vice',extension=vice?'.slvice':'.slc64',limit=vice?C64_VICE_MAX_STATE_BYTES:C64_MAX_STATE_BYTES;
      if(!file.name.toLowerCase().endsWith(extension)||file.size<=128||file.size>limit)throw new Error(`Choose a C64 ${extension} machine-state file within the ${limit}-byte limit.`);
      const bytes=new Uint8Array(await file.arrayBuffer());await (vice?decodeViceState:decodeC64State)(bytes);
      if(!valid(token)||getState().epoch!==epoch)return;
      if(active()&&!confirm('Replace the current C64 session with this state? Download its state first if you need to keep it.'))return;
      // restore owns stop/start and reports any core/firmware mismatch.
      await restore(bytes);
    }catch(error){if(valid(token)&&getState().epoch===epoch)report(error.message);}finally{if(token===intent)event.target.value='';finish(token);}
  });
  $('c64DiskDownload')?.addEventListener('click',async()=>{
    if(!canDownloadDisk())return;
    const {adapter,epoch}=getState(),token=begin();
    try {
      releaseKeyboard();adapter.pause(true);refresh();
      const snapshot=await adapter.captureDisk();
      if(!valid(token)||getState().adapter!==adapter||getState().epoch!==epoch)return;
      if(!snapshot?.bytes)throw new Error('No current D64 disk is available.');
      const name=(snapshot.name||'C64-disk.d64').replace(/[^a-z0-9_.-]/gi,'-').replace(/\.d64$/i,'')+'-current.d64';
      download(new Blob([snapshot.bytes],{type:'application/octet-stream'}),name);
      report(recovered()?'Recovered current D64 download started. The runtime remains stopped. Verify the downloaded file before discarding the recovery copy. Original imported bytes and source are unchanged.':'Current D64 download started. The machine remains paused. Verify the downloaded file before discarding this session. Original imported bytes and source are unchanged; no autosave.');
    }catch(error){if(valid(token)&&getState().epoch===epoch&&getState().adapter===adapter)report(error.message);}finally{finish(token);}
  });
  return {render, get mayHaveWrites(){return writable();}, confirmDiscard(action='discarding this session'){return !writable()||confirm(`A writable C64 disk may contain unsaved changes. Download the current D64 and verify it before ${action}. Discard this runtime copy?`);}, get engine(){return engine;}, validateMedia(bytes,filename){
    if(engine==='vice')return validateViceMedia(bytes,filename);
    if(!/\.prg$/i.test(filename))throw new Error('The chips engine accepts PRG files only. Select VICE for disk, tape or cartridge media.');
    return null;
  }, get busy(){return busy;}, settings(native=false){
    const tape=syncTape();
    if(native&&tape){if(tapeError)throw new Error(tapeError);if(tapeIndex===undefined)throw new Error('Choose a T64 program before running this archive.');}
    const launch=native?$('c64Launch').value||'auto':'auto';
    const raw=$('c64Entry').value, entryAddress=/^\d{1,5}$/.test(raw)?Number(raw):null;
    validateC64Launch(launch,entryAddress);
    if(engine==='vice'&&!firmware)throw new Error('VICE requires local BASIC, KERNAL and character ROMs. Select the files and click Use local firmware before starting.');
    const selected=firmware&&engine==='chips'?{basic:firmware.basic,kernal:firmware.kernal,chargen:firmware.chargen}:firmware;
    if(selected)(engine==='vice'?validateViceFirmware:validateC64Firmware)(selected);
    return {engine,region,firmware:selected,launch,entryAddress,t64EntryIndex:native&&tape?tapeIndex:undefined,diskWritable:native&&/\.d64$/i.test(getState().nativeFilename||'')&&engine==='vice'&&viceCapable()&&$('c64DiskWritable')?.checked===true};
  }};
}
