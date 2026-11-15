import {createWorldChallengePreview} from './world-challenge-preview.mjs';
import {serializeWorldChallenge, parseWorldChallenge, summarizeWorldChallenge, WORLD_CHALLENGE_MAX_BYTES, WORLD_CHALLENGE_TRUST_NOTICE} from './world-challenge.mjs';

export const WORLD_CHALLENGE_FILENAME = 'world-foundry.challenge.json';

export function createWorldChallengeView({document: doc, mount, getInput, getRevision, isAvailable, isBusy, restore, download}) {
  const make = (tag, text, cls) => { const n = doc.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const reason = e => String(e?.message ?? e);
  const section = make('section', undefined, 'world-challenge');
  section.setAttribute('aria-label', 'Challenge capsule');
  const intro = make('p', 'Keep a reusable map, player drawing and recorded route. Open a file to review it before replacing anything. Source and the live game stay unchanged.');
  const trust = make('details'), trustSummary = make('summary', 'What this file can prove');
  trust.append(trustSummary, make('p', WORLD_CHALLENGE_TRUST_NOTICE));
  const titleLabel = make('label', 'Challenge title '), titleInput = make('input');
  titleInput.type = 'text'; titleInput.maxLength = 160; titleInput.id = 'worldChallengeTitle'; titleInput.value = 'My signal quest'; titleLabel.append(titleInput);
  const save = make('button', 'Save challenge'); save.type = 'button';
  const fileLabel = make('label', 'Open challenge file (JSON, up to 16 KiB) '), file = make('input');
  file.type = 'file'; file.id = 'worldChallengeFile'; file.accept = '.json,application/json'; fileLabel.append(file);
  const status = make('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const review = make('div', undefined, 'world-challenge-review'); review.hidden = true;
  review.setAttribute('role', 'region'); review.setAttribute('aria-label', 'Challenge review');
  const heading = make('h5', 'Review challenge'); heading.tabIndex = -1;
  const rTitle = make('p'), rRoute = make('p'), rSim = make('p');
  const rNote = make('p', 'Replace the current map, player drawing and recorded route. Map and drawing keep separate undo histories; the previous route is replaced. Native verification is not imported. Verify route on NES again after restoring.');
  const replace = make('button', 'Replace map, drawing and route'), cancel = make('button', 'Cancel');
  replace.type = cancel.type = 'button';
  const previewSlot = make('div', undefined, 'world-challenge-preview-slot');
  review.append(heading, rTitle, rRoute, rSim, previewSlot, rNote, replace, cancel);
  section.append(make('h4', 'Keep or reopen a challenge'), intro, titleLabel, save, fileLabel, trust, status, review);
  mount.append(section);

  let token = 0, reading = false, readRevision = 0, staged = null;
  const say = text => { status.textContent = text; };
  const available = () => Boolean(isAvailable()) && !isBusy();
  function clearStaged() {
    let focusInside = false;
    for (let node = doc.activeElement; node; node = node.parentNode) if (node === review) { focusInside = true; break; }
    staged = null; review.hidden = true; previewSlot.replaceChildren();
    rTitle.textContent = rRoute.textContent = rSim.textContent = '';
    if (focusInside && available()) file.focus();
  }

  function refresh() {
    const ok = available();
    section.hidden = !isAvailable();
    if (reading && (!ok || getRevision() !== readRevision)) { token++; reading = false; say('File read cancelled because the editor changed.'); }
    if (staged && (!ok || getRevision() !== staged.revision)) { clearStaged(); say('Staged challenge discarded because the editor changed. Choose the file again.'); }
    let hasRoute = false;
    try { const i = getInput(); hasRoute = Boolean(i && Array.isArray(i.route) && i.route.length); } catch { /* leave disabled */ }
    save.disabled = !ok || !hasRoute;
    file.disabled = !ok;
    replace.disabled = !staged || !ok;
    cancel.disabled = !staged;
  }
  function invalidate(why = 'The editor changed.') {
    const had = reading || staged;
    token++; reading = false; clearStaged(); file.value = '';
    if (had) say('Pending challenge discarded. ' + why);
    refresh();
  }

  save.addEventListener('click', () => {
    if (!available()) return;
    try {
      const input = getInput();
      if (!input) throw new Error('Record a route first.');
      const text = serializeWorldChallenge({title: titleInput.value, world: input.world, pixels: input.pixels, route: input.route});
      download(new Blob([text], {type: 'application/json'}), WORLD_CHALLENGE_FILENAME);
      say('Challenge download started; your browser decides whether it is saved. The file has the map, drawing, route and title only. It contains no native proof.');
    } catch (error) { say('Challenge not saved: ' + reason(error)); }
  });

  file.addEventListener('change', async () => {
    const picked = file.files?.[0];
    if (!picked) return;
    file.value = '';                       // same file can be chosen again; `picked` is already held
    if (!available()) { say('Challenge not opened: the editor is unavailable.'); return; }
    const mine = ++token, revision = getRevision();
    clearStaged(); reading = true; readRevision = revision; say('Reading challenge file. Nothing is replaced.'); refresh();
    const stale = () => mine !== token || getRevision() !== revision || !available();
    try {
      if (picked.size > WORLD_CHALLENGE_MAX_BYTES) throw new Error('Choose a challenge file of 16 KiB or less.');
      const text = await picked.text();
      if (stale()) return;
      const capsule = parseWorldChallenge(text), s = summarizeWorldChallenge(capsule);
      const preview = createWorldChallengePreview({document: doc, capsule});
      staged = {capsule, revision};
      previewSlot.replaceChildren(preview);
      rTitle.textContent = 'Title: ' + capsule.title;
      rRoute.textContent = `Recorded attempts: ${s.attempts} (${s.successfulMoves} moves, ${s.blockedAttempts} blocked).`;
      rSim.textContent = s.won ? 'Editor simulation: reaches the exit with every signal collected.' : `Editor simulation: does not reach the exit; ${s.remainingSignals} signals remain.`;
      review.hidden = false; reading = false; refresh();
      if (staged) { say('Challenge ready to review. Source and live game unchanged; nothing replaced yet.'); heading.focus(); }
    } catch (error) {
      if (!stale()) { reading = false; clearStaged(); say('Challenge not opened: ' + reason(error)); refresh(); }
    } finally {
      if (mine === token) { reading = false; refresh(); }
    }
  });

  cancel.addEventListener('click', () => {
    if (!staged) return;
    token++; clearStaged(); refresh();
    say('Challenge discarded. Nothing was replaced; source and live game are unchanged.');
    if (available()) file.focus();
  });

  replace.addEventListener('click', () => {
    if (!staged || !available()) return;
    if (getRevision() !== staged.revision) { clearStaged(); refresh(); say('The editor changed since the file was read. Choose the file again.'); return; }
    const {capsule} = staged;
    token++; reading = false; clearStaged();        // consume before calling out; re-entrant invalidate() is harmless
    let result;
    try { result = restore(capsule); }
    catch (error) {
      refresh();
      say('Restore failed part way: ' + reason(error) + '. The map, drawing or route may be partly replaced. Check each, and use Undo for the map or drawing if needed.');
      if (available()) file.focus();
      return;
    }
    refresh();
    if (result === true) { titleInput.value = capsule.title; say(`Restored "${capsule.title}". Old native verification is not imported. Use Verify route on NES to check this route again.`); }
    else say('Challenge was not restored. Check the map, drawing and route before continuing.');
    if (available()) file.focus();
  });

  refresh();
  return {refresh, invalidate};
}
