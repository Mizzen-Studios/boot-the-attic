import {createWorldCellTraceView} from './world-cell-trace-view.mjs';
// FILE: src/world-native-proof-view.mjs
/**
 * Explicit native verification, isolated from the open source editor and live game.
 *
 * Optional live-play surface: when getPlaybackState, chooseMachine, and
 * playVerified are all supplied, a compact action area appears below a matched
 * result.  Choose and Play are independent of the source editor.  Live play
 * begins at console reset; it does not replay the recorded route.
 *
 * When no playback callbacks are supplied, every existing verification path
 * is unchanged and all existing tests remain compatible.
 */
export function createWorldNativeProofView({
  document: doc,
  mount,
  getInput,
  getRevision,
  isAvailable,
  isBusy,
  download,
  runProof = async (input, options) =>
    (await import('./world-native-proof-client.mjs')).runWorldNativeProof(input, options),
  // Optional live-play callbacks — only used when all three are supplied.
  getPlaybackState = () => ({}),
  chooseMachine    = null,
  playVerified     = null,
  onProofChanged  = null,
}) {
  // ── DOM helpers ────────────────────────────────────────────────────────────
  const make = (tag, text, cls) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };

  const notifyProof = event => { try { onProofChanged?.(event); } catch { /* Observers cannot change proof lifecycle. */ } };

  // ── Live-play capability flag ──────────────────────────────────────────────
  // Both chooseMachine AND playVerified must be supplied; getPlaybackState has
  // a default no-op so it is always present.
  const hasPlayback = typeof chooseMachine === 'function' && typeof playVerified === 'function';

  // ── Section scaffold ───────────────────────────────────────────────────────
  const section = make('section', undefined, 'world-native-proof');
  section.setAttribute('aria-label', 'Verify recorded route on NES');

  const heading = make('h4', 'Does your route match the real NES game?');
  const help    = make('p',
    'After testing your map, compile that exact drawing and route locally, ' +
    'then compare real NES CPU state after every recorded attempt. ' +
    'This does not replace your editor or live game.');

  // Verification actions (always present)
  const actions = make('div', undefined, 'world-playtest-actions');
  const start  = make('button', 'Verify route on NES');
  const cancel = make('button', 'Cancel verification');
  start.type = cancel.type = 'button';
  actions.append(start);actions.append(cancel);

  const status = make('p', 'Make at least one playtest move to record a route.');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const output = make('div', undefined, 'world-native-proof-output');

  // Live-play actions (conditionally appended after output)
  let playActions   = null;
  let chooseButton  = null;
  let playButton    = null;
  let cancelPlay    = null;
  let targetLine    = null;

  if (hasPlayback) {
    playActions = make('div', undefined, 'world-playtest-actions');
    playActions.hidden = true;   // shown only on matched result

    // Target / identity line — identifies NES, hashes, attempts, exit status
    // This is distinct from the editor identity block.
    targetLine = make('p');
    targetLine.className = 'world-native-playback-target';

    chooseButton = make('button', 'Choose NES to play');
    chooseButton.type = 'button';
    chooseButton.setAttribute('aria-label', 'Switch the active machine to NES');

    playButton = make('button', 'Play this verified NES cartridge');
    playButton.type = 'button';

    cancelPlay = make('button', 'Cancel pending launch');
    cancelPlay.type = 'button';
    cancelPlay.hidden = true;

    playActions.append(targetLine, chooseButton, playButton, cancelPlay);
    // Explanation paragraph — always visible when play actions are shown
    const playHelp = make('p',
      'Choosing NES switches the active machine (you will be prompted to save ' +
      'or discard unsaved source). You must press Play after switching. ' +
      'Live play begins at console reset and does not replay the recorded route.');
    playActions.append(playHelp);
  }

  // Assemble section
  for (const node of [heading, help, actions, status, output]) section.append(node);
  if (hasPlayback) section.append(playActions);
  mount.append(section);

  // ── Verification state ─────────────────────────────────────────────────────
  let generation  = 0;
  let abort       = null;   // AbortController for verification
  let captured    = null;
  let cellTrace   = null;
  let result      = null;   // current validated proof (or null)

  // ── Playback state ─────────────────────────────────────────────────────────
  // Separate from verification state.  A matched result persists across
  // machine selection and play cancellation.
  let playAbort   = null;   // AbortController for pending launch
  let playBusy    = false;  // true only while playVerified() is in flight

  // ── Guards ─────────────────────────────────────────────────────────────────
  const current = () =>
    captured && isAvailable() && !isBusy() && getRevision() === captured.revision;

  // isBusy() is editor-application busy (source compilation etc.).
  // getPlaybackState().busy is runtime/session busy.
  // Proof validity is not invalidated by runtime busy alone (refresh may run
  // while async startSession is in progress).
  const proofIsValid = () => result !== null && result.status === 'matched' && current();

  function clearOutput() {
    cellTrace?.dispose();cellTrace=null;
    output.replaceChildren();
  }

  // ── invalidate ─────────────────────────────────────────────────────────────
  // Aborts verification and pending playback, clears all output and proof.
  function invalidate(message = 'Route or drawing changed. Verify the current route again.') {
    generation++;
    abort?.abort();     abort     = null;
    playAbort?.abort(); playAbort = null;
    playBusy = false;
    captured = null;
    result   = null;
    notifyProof(null);
    clearOutput();
    status.textContent = message;
    refresh();
  }

  // ── refresh ────────────────────────────────────────────────────────────────
  function refresh() {
    // If captured proof no longer matches the current editor state, clear it.
    // Do NOT clear merely because getPlaybackState().busy is true — that
    // represents runtime session busy, not a stale proof.
    if (captured && !current()) {
      generation++;
      abort?.abort();     abort     = null;
      playAbort?.abort(); playAbort = null;
      playBusy = false;
      captured = null;
      result   = null;
      notifyProof(null);
      clearOutput();
      status.textContent = 'Verification cleared because the drawing, map or panel changed.';
    }

    cellTrace?.refresh();
    const input = isAvailable() ? getInput() : null;
    start.disabled  = Boolean(abort) || playBusy || isBusy() || !input || input.route.length < 1;
    cancel.hidden   = !abort;
    cancel.disabled = !abort;

    if (hasPlayback) {
      if(playBusy && getPlaybackState().machineId !== 'nes' && !playAbort?.signal.aborted){
        playAbort?.abort();
        status.textContent='Launch cancelled because the selected machine changed. The verified route and downloads are kept.';
      }
      refreshPlayActions();
    }
  }

  // ── refreshPlayActions ─────────────────────────────────────────────────────
  function refreshPlayActions() {
    if (!hasPlayback) return;

    const matched = proofIsValid();
    playActions.hidden = !matched;

    if (!matched) return;

    // Update target / identity line on every refresh so it is always current.
    // Short hashes (first 12 hex chars) for readability; full hashes in details.
    const short = h => (h ?? '').slice(0, 12);
    const p = result;
    const exitText = p.observations.at(-1).observed.won === 1 ? 'exit reached' : 'exit not reached';
    targetLine.textContent =
      `NES: cartridge ${short(p.binarySha256)}\u2026 ` +
      `source ${short(p.sourceSha256)}\u2026 ` +
      `input ${short(p.inputSha256)}\u2026 ` +
      `${p.totalMoves} attempt${p.totalMoves === 1 ? '' : 's'}, ${exitText}. ` +
      `Distinct from editor.`;

    const ps          = getPlaybackState();
    const onNes       = ps.machineId === 'nes';
    const runtimeBusy = Boolean(ps.busy);
    const anyBusy     = playBusy || runtimeBusy || Boolean(abort) || isBusy();

    // Hide Choose when already on NES
    chooseButton.hidden = onNes;
    chooseButton.disabled = anyBusy || !matched;

    // Play disabled when: wrong machine, proof not valid/current, any busy
    playButton.disabled = !onNes || !matched || anyBusy;

    cancelPlay.hidden   = !playBusy;
    cancelPlay.disabled = !playBusy;
  }

  // ── exportButton ──────────────────────────────────────────────────────────
  function exportButton(parent, label, fn) {
    const evidence = result;
    const node = make('button', label);
    node.type = 'button';
    node.addEventListener('click', () => {
      if (evidence !== result || !current() || abort) return;
      fn(evidence);
    });
    parent.append(node);
  }

  // ── show ──────────────────────────────────────────────────────────────────
  function show(proof) {
    clearOutput();
    const last = proof.observations.at(-1);

    const summary = make('p');
    summary.className =
      proof.status === 'matched' ? 'world-native-match' : 'world-native-mismatch';

    if (proof.status === 'matched') {
      summary.textContent =
        `${proof.comparedMoves} recorded attempts matched real NES execution. ` +
        `${last.observed.remaining} signals remain. ` +
        `${last.observed.won === 1 ? 'The exit was reached.' : 'The exit has not been reached.'} ` +
        `Only this route was checked.`;
    } else {
      const mismatch = proof.mismatch;
      summary.textContent =
        `Mismatch ${mismatch.step === 0 ? 'at the initial state' : `after attempt ${mismatch.step}`}: ` +
        `${mismatch.field}, editor expected ${mismatch.expected}, ` +
        `native NES observed ${mismatch.observed}. ` +
        `This route did not pass verification.`;
    }
    output.append(summary);

    const figure = make('figure');
    const canvas = make('canvas');
    canvas.width  = proof.width;
    canvas.height = proof.height;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Actual final frame from this isolated NES route replay.');
    const context = canvas.getContext?.('2d');
    if (context) {
      const pixels = context.createImageData(proof.width, proof.height);
      pixels.data.set(proof.frame);
      context.putImageData(pixels, 0, 0);
    } else {
      canvas.hidden = true;
    }
    figure.append(canvas);
    figure.append(make('figcaption',
      'Actual final NES replay frame. Browser emulation, not a physical-console test.'));
    output.append(figure);

    const checkpoints = make('details');
    checkpoints.append(make('summary',
      `Inspect ${proof.observations.length} native state comparisons`));
    const list = make('ol');
    for (const item of proof.observations) {
      const e = item.expected, n = item.observed;
      list.append(make('li',
        `${item.step === 0 ? 'Initial state' : `${item.step}. ${item.direction}`}: ` +
        `${item.matched ? 'match' : 'mismatch'}. ` +
        `Editor position ${e.position}, signals ${e.remaining}, won ${e.won}; ` +
        `NES position ${n.position}, signals ${n.remaining}, won ${n.won}. ` +
        `Map SHA-256 ${e.mapSha256 === n.mapSha256 ? 'matches' : 'differs'}.`));
    }
    checkpoints.append(list);
    output.append(checkpoints);

    const identities = make('details');
    identities.append(make('summary', 'Exact source, cartridge and frame identities'));
    identities.append(make('pre',
      `Input SHA-256: ${proof.inputSha256}\n` +
      `Source SHA-256: ${proof.sourceSha256}\n` +
      `Cartridge SHA-256: ${proof.binarySha256}\n` +
      `Native frame SHA-256: ${proof.frameSha256}\n` +
      `${proof.compilerVersion}\n` +
      `${proof.runtimeVersion}`));
    output.append(identities);

    if(proof.status==='matched')cellTrace=createWorldCellTraceView({document:doc,mount:output,proof,isCurrent:()=>result===proof&&proofIsValid(),isBusy:()=>isBusy()||playBusy,download});

    const downloads = make('div', undefined, 'world-playtest-actions');
    exportButton(downloads, 'Download NES cartridge',
      p => download(new Blob([p.program], { type: 'application/octet-stream' }), 'world-route.nes'));
    exportButton(downloads, 'Download exact source',
      p => download(new Blob([p.source], { type: 'text/plain;charset=utf-8' }), 'world-route-nes.asm'));
    exportButton(downloads, 'Download verification receipt', p => {
      const { program, frame, ...receipt } = p;
      download(new Blob([JSON.stringify(receipt, null, 2) + '\n'],
        { type: 'application/json' }), 'world-route-proof.json');
    });
    output.append(downloads);

    output.append(make('p',
      'Exports contain this captured map, drawing and route. ' +
      'A match is not proof of every possible route, another machine, or physical hardware. ' +
      'The receipt is an unsigned local record.'));
  }

  // ── Verification: start click ─────────────────────────────────────────────
  start.addEventListener('click', async () => {
    if (abort || playBusy || !isAvailable() || isBusy()) return;
    const raw = getInput();
    if (!raw || !raw.route.length) return;

    let input;
    try {
      input = {
        world:  { tiles: raw.world.tiles.slice(), start: raw.world.start },
        pixels: raw.pixels.slice(),
        route:  raw.route.slice(),
      };
    } catch {
      status.textContent =
        'Verification unavailable: the current drawing could not be captured.';
      return;
    }

    invalidate('Compiling your captured NES cartridge locally\u2026');
    captured = { revision: getRevision() };
    abort    = new AbortController();
    const token  = generation;
    const signal = abort.signal;
    refresh();

    try {
      const proof = await runProof(input, {
        signal,
        onProgress: progress => {
          if (token !== generation || signal.aborted || !current()) return;
          status.textContent =
            progress.stage === 'compile'  ? 'Compiling your captured NES cartridge locally\u2026' :
            progress.stage === 'replay'   ? `Replaying real NES input ${progress.step} of ${progress.total}\u2026` :
                                            'Comparing exact replay identities\u2026';
        },
      });

      if (token !== generation || signal.aborted || !current()) return;
      result = proof;
      show(proof);
      notifyProof({proof,input,revision:captured.revision});
      status.textContent =
        proof.status === 'matched'
          ? 'Recorded route matched. Inspect the actual frame, state comparisons and exact exports below.'
          : 'Native replay differed from the editor. Inspect the first mismatch below.';
    } catch (error) {
      if (token === generation && !signal.aborted) {
        result = null;
        notifyProof(null);
        clearOutput();
        status.textContent =
          'Verification unavailable: ' +
          (error.message || 'local replay failed') +
          '. No predicted result is substituted.';
      }
    } finally {
      if (token === generation) {
        abort = null;
        refresh();
      }
    }
  });

  // ── Verification: cancel click ────────────────────────────────────────────
  cancel.addEventListener('click', () => {
    invalidate('Verification cancelled. Your map, drawing, source and live game are unchanged.');
    start.focus();
  });

  // ── Live-play: choose click ───────────────────────────────────────────────
  if (hasPlayback) {
    chooseButton.addEventListener('click', async () => {
      if(!proofIsValid()||playBusy||abort||getPlaybackState().busy||getPlaybackState().machineId==='nes')return;
      const token=generation,evidence=result;
      const unchanged=()=>token===generation&&result===evidence&&current();
      status.textContent='Choose NES through the normal unsaved-source and media checks, then press Play this verified NES cartridge. Switching alone never starts it.';
      try{await chooseMachine('nes');if(unchanged())refresh();}
      catch(error){if(unchanged()){
        status.textContent=error?.name==='AbortError'?'Machine switch cancelled. Your verified cartridge is still available.':'Could not switch machine: '+(error?.message||'unknown error')+'. Try choosing again.';
        refresh();
      }}
    });

    // ── Live-play: play click ───────────────────────────────────────────────
    playButton.addEventListener('click', async event => {
      // Guard: re-check all conditions even if a synthetic event reaches a
      // disabled / stale / detached button.
      if (!hasPlayback) return;
      const ps = getPlaybackState();
      if (
        !proofIsValid()       ||  // proof not matched/current
        ps.machineId !== 'nes'||  // wrong machine
        ps.busy               ||  // runtime busy
        playBusy              ||  // launch already in progress
        Boolean(abort)        ||  // verification in progress
        isBusy()                  // editor busy
      ) return;

      // Capture generation and result at click time
      const launchToken  = generation;
      const launchResult = result;

      playBusy  = true;
      playAbort = new AbortController();
      const signal    = playAbort.signal;
      const isCurrent = () =>
        launchToken === generation && result === launchResult && proofIsValid() && !signal.aborted && getPlaybackState().machineId === 'nes';

      status.textContent = 'Preparing to launch verified NES cartridge\u2026';
      refresh();

      try {
        const outcome=await playVerified(launchResult,{signal,isCurrent});
        if(launchToken!==generation||result!==launchResult||!current())return;
        if(signal.aborted||!isCurrent()||outcome?.status!=='started'){
          if(outcome?.status==='failed')throw outcome.error||Error('Native runtime did not start.');
          status.textContent='Launch cancelled or superseded. Your verified cartridge and matched result are still available.';
          if(getPlaybackState().machineId==='nes')playButton.focus();
          return;
        }
        status.textContent=`Live NES session ${outcome.runtime==='paused'?'paused':'ready'}: cartridge ${launchResult.binarySha256.slice(0,12)}. Play begins at console reset; the recorded route is not replayed. The live game may diverge from the replay. Editor source is unchanged.`;
      } catch (err) {
        if (signal.aborted || err?.name === 'AbortError') {
          // Cancellation — leave matched proof available; restore play button focus
          if (launchToken === generation) {
            status.textContent =
              'Launch cancelled. Your verified cartridge and matched result are still available.';
            playButton.focus();
          }
        } else {
          // Failure — leave measurements / downloads in place, show error
          if (launchToken === generation) {
            status.textContent =
              'Launch failed: ' +
              (err?.message || 'unknown error') +
              '. Measurement and download exports are still available.';
          }
        }
      } finally {
        if (launchToken === generation) {
          playBusy  = false;
          playAbort = null;
          refresh();
        }
      }
    });

    // ── Live-play: cancel launch click ────────────────────────────────────
    cancelPlay.addEventListener('click', () => {
      if (!playBusy || !playAbort) return;
      playAbort.abort();
      status.textContent='Launch cancelled. Your verified cartridge and matched result are still available.';
      playButton.focus();
      // State and status are set in playButton's catch/finally above.
    });
  }

  refresh();
  return { invalidate, refresh };
}
