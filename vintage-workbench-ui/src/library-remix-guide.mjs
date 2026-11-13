import {createLibraryRemixState,REMIX_STEPS} from './library-remix-state.mjs';
export function createLibraryRemixGuide({document,getState,actions,onOpen=()=>{}}){
  const $=id=>document.getElementById(id),model=createLibraryRemixState();
  let opened=false,working=false;
  function render(){
    const state=getState(),p=model.snapshot(state);
    $('remixGuide').hidden=!opened||!p.active;$('remixToggle').hidden=!p.active;
    $('remixToggle').setAttribute('aria-expanded',String(opened));
    $('workbenchScreen').classList[opened?'add':'remove']('remix-open');
    if(!opened||!p.active)return;
    $('remixProgress').textContent=!p.compatible?'Guide paused: keep your experiments':p.step===6?'Remix complete · source saved here':`Step ${p.step+1} of 6 · ${REMIX_STEPS[p.step]}`;
    const instructions=[
      'Build the original SNEK cartridge. This check waits for its real runtime to start and produce a frame.',
      'View the vintage screen. Press Enter to start, then use arrows to steer. Notice the lighter green squares. Confirm only after you have looked.',
      'Find FIELD_COLOR and change only $09 to $0C. These hexadecimal values select NES palette colours. Editing text does not change the running cartridge.',
      'Stop and rebuild your edited source. Then start a game on the vintage screen to see the blue-green squares. The check needs a different cartridge and a runtime frame.',
      'What changed after rebuilding, and why did editing alone leave the old game unchanged? Write your own observation. This is not automatically graded.',
      'Save your editable source project in this browser. The four files keep the original MIT licence and provenance with your remix. Export a backup for another browser or computer.',
      'Your exact remix has runtime evidence, a recorded explanation and a saved source copy. Export the source project and lesson receipt before clearing browser data. A .NES cartridge does not contain editable source.',
    ];
    $('remixInstruction').textContent=p.compatible?(p.step<=1&&!p.original?'Restore FIELD_COLOR = $09 before observing the original. Your early edit is kept; nothing is replaced automatically.':instructions[p.step]):'This guide checks one exact edit in SNEK main.asm. Your current work is untouched. Return to your SNEK copy, or save/export this experiment and open a new guided copy from Games & source.';
    const labels=['Build & run original','I saw the original field','Find FIELD_COLOR in source','Stop & rebuild remix','Record my explanation','Save editable project','Export editable project'];
    $('remixAction').textContent=labels[p.step];$('remixAction').disabled=working||state.busy||!p.compatible||(p.step===1&&!p.original)||(p.step===4&&$('remixExplanation').value.trim().length<20);
    $('remixExplanationBlock').hidden=p.step!==4;
    $('remixView').disabled=working||state.busy||!p.compatible;
    $('remixReceipt').disabled=!p.editedCurrent||!p.explanation;
    $('remixEvidence').hidden=!p.baseline;
    $('remixEvidence').textContent=p.baseline?`Original cartridge SHA-256: ${p.baseline.binarySha256}${p.edited?`\nRemix source SHA-256: ${p.edited.sourceSha256}\nRemix cartridge SHA-256: ${p.edited.binarySha256}\n${p.edited.bytes} native bytes`:''}\nRuntime checks: start + first frame. Visual comparison and explanation are your observations.`:'';
    $('remixSteps').replaceChildren(...REMIX_STEPS.map((label,index)=>{const li=document.createElement('li');li.textContent=`${index<p.step?'Done':index===p.step?'Now':'Next'}: ${label}`;if(index===p.step)li.setAttribute('aria-current','step');return li;}));
  }
  function setOpen(value,{focus=false}={}){opened=!!value&&model.snapshot(getState()).active;if(opened){onOpen();actions.releaseKeyboard();}render();if(focus)(opened?$('remixAction'):$('remixToggle')).focus();}
  function start(item,source){const state=getState();if(state.machineId!==item.machineId||state.source!==source)return false;model.start({item,source,epoch:state.epoch});$('remixExplanation').value='';setOpen(true,{focus:true});return true;}
  $('remixToggle').addEventListener('click',()=>setOpen(!opened,{focus:true}));
  $('remixClose').addEventListener('click',()=>setOpen(false,{focus:true}));
  $('remixView').addEventListener('click',()=>actions.viewMachine());
  $('remixExplanation').addEventListener('input',render);
  $('remixReceipt').addEventListener('click',()=>{try{actions.downloadReceipt(model.receipt(getState()));}catch(error){actions.report(error.message);}});
  $('remixAction').addEventListener('click',async()=>{
    const state=getState(),p=model.snapshot(state);if(working||state.busy||!p.active||!p.compatible)return;
    working=true;render();
    try{switch(p.step){case 0:case 3:await actions.build();break;case 1:model.notice(state);break;case 2:actions.focusSource(p.item.change);break;case 4:model.explain($('remixExplanation').value,state);break;case 5:await actions.saveProject();break;case 6:actions.exportProject();break;}}
    catch(error){actions.report(error.message);}finally{working=false;render();}
  });
  render();return Object.freeze({start,setOpen,refresh:render,observe(type,event){model.observe(type,event,getState());render();}});
}
