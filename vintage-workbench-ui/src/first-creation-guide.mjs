import { createGhostByteLens } from './ghost-byte-lens.mjs';
import { createFirstCreationState, CREATION_STEPS, startXToken } from './first-creation-state.mjs';

// Native, opt-in controls live inside the physical code monitor. No document
// key handlers, modal, storage, network call, automatic edit or model dependency.
export function createFirstCreationGuide({ document, getState, actions, onOpen = () => {} }) {
  const $ = id => document.getElementById(id);
  const model = createFirstCreationState();
  let opened = false, evidenceVisible = false, lastChecklistStep = null;
  const byteLens = createGhostByteLens({ document, getContext: () => ({ state: getState(), ...model.snapshot(getState()) }), focusSource: actions.focusSource });
  const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
  function render() {
    const state = getState(), progress = model.snapshot(state);
    $('creationGuide').hidden = !opened;
    $('creationToggle').setAttribute('aria-expanded', String(opened));
    $('workbenchScreen').classList[opened ? 'add' : 'remove']('creation-guide-open');
    byteLens.refresh();
    if (!opened) return;
    const { step, wrongMachine, sourceMatches } = progress;
    setText($('creationProgress'), wrongMachine ? 'Paused · Game Boy lesson' : step === 8 ? '8 of 8 steps verified this session' : `Step ${step + 1} of 8 · ${CREATION_STEPS[step]}`);
    const instructions = [
      'Load Ghost Garden. Save experiments first; replacing edited source asks for confirmation.',
      'Build the original cartridge, then view the vintage screen. Arrows move; Z changes colour. Checks wait for runtime start and a first frame.',
      sourceMatches ? 'Change only START_X from 80 to 96 in the source. Rebuild next to move the ghost 16 pixels right.' : 'This source differs from the lesson sample. Save or export your experiments first, then reload Ghost Garden. For this lesson, change only START_X from 80 to 96.',
      'Rebuild the edit and compare the ghost’s starting position. Checks need a different cartridge and a runtime frame.',
      'Compare the source and cartridge hashes. One identifies your text; the other identifies the native .GB bytes.',
      'Download the edited .GB cartridge. Next you’ll choose that file to check it arrived intact.',
      'Choose the .GB you just downloaded. Its SHA-256 must match your edited build. Importing does not replace source or run it yet.',
      'Run your imported cartridge. Checks wait for those matching downloaded bytes to start and produce a frame.',
      'You ran the same cartridge you exported. Export the project too: .GB files do not contain editable source. Session checks reset on reload.',
    ];
    const phase=step===8?3:step<2?0:step<5?1:2;
    $('creationPhases').replaceChildren(...['Make','Change','Keep'].map((label,index)=>{const li=document.createElement('li');const number=document.createElement('span');number.textContent=String(index+1).padStart(2,'0');li.append(number,document.createTextNode(label));li.setAttribute('data-state',index<phase?'done':index===phase?'current':'upcoming');if(index===phase)li.setAttribute('aria-current','step');return li;}));
    $('creationInstruction').textContent = wrongMachine ? 'Choose Game Boy to continue. Your other machine’s source is never replaced by the guide; normal save/discard/cancel checks still apply.' : instructions[step];
    const labels = ['Load Ghost Garden', 'Build & run original', sourceMatches ? 'Find START_X in source' : 'Reload Ghost Garden', 'Stop & rebuild edit', 'Open exact build evidence', 'Export edited .GB', 'Choose downloaded .GB', 'Run imported .GB', 'Export editable project'];
    $('creationAction').textContent = wrongMachine ? 'Choose Game Boy' : labels[step];
    $('creationAction').disabled = !!state.busy;
    $('creationView').disabled = wrongMachine;
    $('creationImportNote').hidden = wrongMachine || step !== 6 || !progress.importMismatch;
    setText($('creationImportNote'), progress.importMismatch ? 'That .GB is valid, but its SHA-256 does not match the edited cartridge exported for this lesson. Choose the matching downloaded .GB to continue. Your source is unchanged.' : '');
    const proof = progress.edited;
    $('creationEvidence').hidden = !evidenceVisible || !proof;
    if (evidenceVisible && proof) $('creationEvidence').textContent = `Edited Game Boy build\n${proof.program.length} bytes · ${proof.compilerVersion || 'RGBDS'}\nSource SHA-256: ${proof.sourceSha256}\nCartridge SHA-256: ${proof.binarySha256}`;
    if (lastChecklistStep !== step) $('creationChecklist').replaceChildren(...CREATION_STEPS.map((label, index) => {
      const item = document.createElement('li');
      item.textContent = `${index < step ? 'Verified' : index === step ? 'Current' : 'Upcoming'}: ${label}`;
      if (index === step) item.setAttribute('aria-current', 'step');
      return item;
    }));
    lastChecklistStep = step;
  }
  function setOpen(value, { restoreFocus = false } = {}) {
    opened = value;
    if (!opened) byteLens.close();
    if (opened) { onOpen(); model.start(); actions.releaseKeyboard(); }
    render();
    if (!opened && restoreFocus) $('creationToggle').focus();
  }
  $('creationToggle').addEventListener('click', () => setOpen(!opened));
  $('creationClose').addEventListener('click', () => setOpen(false, { restoreFocus: true }));
  $('creationReset').addEventListener('click', () => { model.reset(); byteLens.close(); evidenceVisible = false; render(); });
  $('creationView').addEventListener('click', () => actions.viewMachine());
  $('creationAction').addEventListener('click', async () => {
    const state = getState(), progress = model.snapshot(state);
    if (state.busy) return;
    if (progress.wrongMachine) { actions.chooseMachine('gameboy'); return; }
    switch (progress.step) {
      case 0: await actions.loadSample(); break;
      case 1: case 3: await actions.build(); break;
      case 2: {
        if (!progress.sourceMatches) { await actions.loadSample(); break; }
        // The lesson concerns the build entry, which may not be the open tab.
        // Open it before reading offsets or selecting in the primary editor.
        actions.focusSource?.();
        const token = startXToken(getState().source);
        if (token) actions.revealSource?.(token);
        break;
      }
      case 4:
        evidenceVisible = true;
        model.observe('inspect', { machineId: state.machineId, build: state.build });
        break;
      case 5: actions.exportNative(); break;
      case 6: actions.importNative(); break;
      case 7: await actions.runImported(); break;
      case 8: actions.exportProject(); break;
    }
    render();
  });
  render();
  return { setOpen, refresh: render, observe(type, event) { model.observe(type, event); render(); } };
}
