/** One discoverable native menu replaces the canvas action rail. The original
 * controls and their actual handlers stay intact; no duplicate proxy actions. */
export function createRoomControls({document:doc=document,releaseKeyboard,onMachines,isKeyboardCaptured=()=>false}) {
  const $=id=>doc.getElementById(id),dialog=$('roomControlsDialog'),opener=$('roomControlsOpen');
  function close(restore=true){if(!dialog.open)return;dialog.close();opener.setAttribute('aria-expanded','false');if(restore)(doc.body.classList.contains('ide-full-window')?$('ideFullscreen'):opener).focus();}
  function open(){if(dialog.open)return;releaseKeyboard();dialog.showModal();opener.setAttribute('aria-expanded','true');$('roomControlsClose').focus();}
  opener.addEventListener('click',open);
  $('skipRoomControls').addEventListener('click',event=>{event.preventDefault();open();});
  $('roomControlsClose').addEventListener('click',()=>close());
  dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation?.();close();});
  dialog.addEventListener('close',()=>opener.setAttribute('aria-expanded','false'));
  // Registered before existing handlers: close the modal before its action
  // tries to focus a surface or open another native dialog.
  for(const id of ['editorOpen','playOpen','physicalOpen','gameboyTools','readableView','deskReturn','viewBtn','disksOpen','teardownOpen','teardownBrowse'])$(id).addEventListener('click',()=>close(false));
  $('roomMachines').addEventListener('click',()=>{close(false);onMachines();});
  $('skipMachines').addEventListener('click',event=>{event.preventDefault();onMachines();});
  doc.addEventListener('keydown',event=>{if(!isKeyboardCaptured()&&!event.isComposing&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key==='?'&&[doc.body,$('viewport')].includes(event.target)&&!doc.querySelector('dialog[open]')){event.preventDefault();open();}});
  return {open,close};
}
