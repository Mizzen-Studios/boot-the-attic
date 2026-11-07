import {validateC64Firmware, validateC64Launch} from './emulators/c64-media.mjs';
import {validateViceFirmware, validateViceMedia} from './emulators/c64-vice-media.mjs';
import {C64_MAX_STATE_BYTES, decodeC64State} from './emulators/c64-state.mjs';

// Local firmware/state UI owns no source documents and never writes browser storage.
export function createC64Workbench({document, getState, report, refresh, releaseKeyboard, download, restore, confirm, onReset = () => {}}) {
  const $=id=>document.getElementById(id);
  let firmware=null, intent=0, busy=false, engine='chips', region='pal';
  const current=()=>getState().machine==='c64';
  const active=()=>['running','paused'].includes(getState().adapter?.status.state);
  const locked=()=>busy || getState().busy;
  const valid=t=>t===intent && current();
  const render=()=>{
    const off=locked() || !current();
    for(const id of ['c64Engine','c64Region','c64DriveRom'])if($(id))$(id).disabled=off||active()||(id==='c64Region'&&engine==='chips');
    if($('c64Engine'))$('c64Engine').value=engine;
    if($('c64Region'))$('c64Region').value=region;
    if(current()&&$('programFile'))$('programFile').accept=engine==='vice'?'.prg,.d64,.g64,.t64,.tap,.crt':'.prg';
    for(const id of ['c64BasicRom','c64KernalRom','c64CharRom','c64ApplyFirmware','c64Launch','c64Entry']) $(id).disabled=off||active();
    $('c64ClearFirmware').disabled=off||active()||!firmware;
    $('c64StateSave').disabled=off||!active()||engine==='vice'; $('c64StateFile').disabled=off||engine==='vice';
    if($('c64StateStatus'))$('c64StateStatus').textContent=engine==='vice'?'VICE state downloads and restores are not supported. SLc64 files belong to the chips engine.':'SLc64 states require the same chips build and matching firmware.';
    $('c64Reset').disabled=off||!active();
    $('c64FirmwareStatus').textContent=firmware?'Local firmware selected for this tab. '+(engine==='vice'?(firmware.drive1541?'1541 ROM selected.':'Disk media also requires a 16 KiB 1541 ROM.'):'State files require these same ROMs.'):engine==='vice'?'VICE requires local BASIC, KERNAL and character ROMs. Select and apply them before booting.':'Using bundled incomplete Open ROMs replacement firmware.';
    $('c64Boot').textContent=engine==='vice'?'Boot VICE with local firmware':firmware?'Boot local firmware':'Boot replacement firmware';
  };
  $('c64Engine')?.addEventListener('change',event=>{
    if(locked()||active()||!current()){render();return;}
    if(!['chips','vice'].includes(event.target.value))return;
    ++intent;engine=event.target.value;if(engine==='chips')region='pal';
    report(engine==='vice'?'VICE compatibility selected. Apply your local BASIC, KERNAL and character ROMs before booting. Disk media requires a 16 KiB 1541 ROM. State download/restore is unavailable.':'Homebrew chips selected. PAL PRGs and SLc64 states are available.');refresh();render();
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
    if(engine==='vice'){report('VICE state download is not supported. SLc64 states are only for the chips engine.');return;}
    if(!current()||locked()||!active())return;
    const {adapter,epoch}=getState(),token=begin();
    try{
      releaseKeyboard();adapter.pause(true);refresh();const bytes=await adapter.captureState();
      if(!valid(token)||getState().adapter!==adapter||getState().epoch!==epoch)return;
      download(new Blob([bytes],{type:'application/octet-stream'}),'C64-machine.slc64');
      report('C64 machine-state download started. The machine remains paused. Dedicated firmware ROM regions and source are omitted; RAM still contains program data. Restore with this workbench build and matching firmware. No autosave.');
    }catch(error){if(valid(token)&&getState().epoch===epoch&&getState().adapter===adapter)report(error.message);}finally{finish(token);}
  });
  $('c64StateFile').addEventListener('change',async event=>{
    if(engine==='vice'){report('VICE state restore is not supported. Select chips for SLc64 files.');event.target.value='';return;}
    const file=event.target.files?.[0];if(!file||!current()||locked())return;
    const {epoch}=getState(),token=begin();
    try {
      if(!file.name.toLowerCase().endsWith('.slc64')||file.size<=128||file.size>C64_MAX_STATE_BYTES)throw new Error('Choose a C64 .slc64 machine-state file (at most 1 MiB).');
      const bytes=new Uint8Array(await file.arrayBuffer());await decodeC64State(bytes);
      if(!valid(token)||getState().epoch!==epoch)return;
      if(active()&&!confirm('Replace the current C64 session with this state? Download its state first if you need to keep it.'))return;
      // restore owns stop/start and reports any core/firmware mismatch.
      await restore(bytes);
    }catch(error){if(valid(token)&&getState().epoch===epoch)report(error.message);}finally{if(token===intent)event.target.value='';finish(token);}
  });
  return {render, get engine(){return engine;}, validateMedia(bytes,filename){
    if(engine==='vice')return validateViceMedia(bytes,filename);
    if(!/\.prg$/i.test(filename))throw new Error('The chips engine accepts PRG files only. Select VICE for disk, tape or cartridge media.');
    return null;
  }, get busy(){return busy;}, settings(native=false){
    const launch=native?$('c64Launch').value||'auto':'auto';
    const raw=$('c64Entry').value, entryAddress=/^\d{1,5}$/.test(raw)?Number(raw):null;
    validateC64Launch(launch,entryAddress);
    if(engine==='vice'&&!firmware)throw new Error('VICE requires local BASIC, KERNAL and character ROMs. Select the files and click Use local firmware before starting.');
    const selected=firmware&&engine==='chips'?{basic:firmware.basic,kernal:firmware.kernal,chargen:firmware.chargen}:firmware;
    if(selected)(engine==='vice'?validateViceFirmware:validateC64Firmware)(selected);
    return {engine,region,firmware:selected,launch,entryAddress};
  }};
}
