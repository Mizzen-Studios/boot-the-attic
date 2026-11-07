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
      'Start with the original Ghost Garden source. Load example source asks before replacing edits. Save or export work you want to keep first.',
      'Build the original cartridge. Progress waits for a successful runtime start and its first frame. View the vintage screen: arrows move the ghost; Z / A changes the palette. Escape releases the keyboard.',
      sourceMatches ? 'In the real source editor, change only DEF START_X EQU 80 to DEF START_X EQU 96. This moves the ghost’s starting position 16 pixels right. The running cartridge will not change until you rebuild.' : 'This source differs from the lesson sample. Save or export your experiments first, then reload Ghost Garden. For this lesson, change only START_X from 80 to 96.',
      'Stop the old session and rebuild your edited source. The new run must produce a different cartridge and a frame. View the vintage screen to compare the ghost’s starting position.',
      'Open the exact build evidence. The source hash identifies your edited text; the cartridge hash identifies the native .GB bytes. A build is not a screenshot or a saved emulator state.',
      'Export the edited native .GB cartridge. Your browser may ask where to save it. Starting a download does not prove it reached disk; the next step checks the file you choose.',
      'Choose the .GB file you just downloaded using Import native program. The guide checks that its SHA-256 matches your edited build. Importing preserves your editor source and does not run the cartridge yet.',
      'Run the imported cartridge. This starts the downloaded bytes, not a fresh editor build. Progress waits for a successful start and a frame with the matching cartridge hash.',
      'You built, changed and reran real Game Boy code, then reimported and ran matching native bytes. Export project to keep editable source too. Cartridge files do not contain your source or saved emulator memory. Refreshing this page resets the lesson checks.',
    ];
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
        if (token) { $('source').setSelectionRange(token.start, token.end); $('source').focus(); }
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
