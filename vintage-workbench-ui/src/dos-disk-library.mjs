// SPDX-License-Identifier: MIT
// Explicit browser-local disk copies, separate from source and CPU snapshots.
import {createDosDiskStore,DOS_DISK_LIMITS} from './emulators/dos-disk-store.mjs';

// canSelect/canCapture report other page operations only, not this module's
// onBusy flag: they are rechecked during the operation's own busy period.
export function createDosDiskLibrary({root,adapter,onSelectDisk,canSelect = () => true,canCapture = () => true,
  say = () => {},onBusy = () => {},confirm = text => globalThis.confirm(text),
  downloadDisk,store = createDosDiskStore()}) {
  if (!root || typeof onSelectDisk !== 'function') throw new TypeError('A disk-library root and selection callback are required.');
  const document = root.ownerDocument ?? globalThis.document;
  root.innerHTML = `<details class="dos-disk-library">
    <summary>Browser-local saved disks</summary>
    <p class="hint">Save inside DOS and return to its prompt first. Saved copies contain disk bytes, not CPU or application memory. No autosave, uploads or automatic deletion. Browser storage can be cleared: keep downloaded backups.</p>
    <label for="dosSavedDiskName">Name for a saved disk</label>
    <input id="dosSavedDiskName" type="text" value="DOS-WORKSPACE.img" maxlength="255" autocomplete="off" spellcheck="false">
    <div class="controls"><button id="dosSaveNewDisk" type="button">Save chosen drive as new copy</button><button id="dosRefreshDisks" type="button">Refresh saved disks</button></div>
    <label for="dosSavedDiskList">Saved copies on this browser</label>
    <select id="dosSavedDiskList"><option value="">Refresh to see saved copies</option></select>
    <div class="controls"><button id="dosLoadSavedDisk" type="button">Select for next session</button><button id="dosDownloadSavedDisk" type="button">Download selected copy</button><button id="dosReplaceSavedDisk" type="button">Replace selected revision</button><button id="dosDeleteSavedDisk" type="button">Delete selected revision</button></div>
    <p class="hint" id="dosDiskLibraryStatus" role="status" aria-live="polite">Storage opens only when you use it. Up to ${DOS_DISK_LIMITS.maxRecords} separate floppy copies, at most 2.88 MiB each. The Copy drive selector chooses A: or B: for saving. C: hard disks and read-only D: CD images use downloads or machine states, not this A:/B: floppy library. Imported originals and source projects are unchanged.</p>
  </details>`;
  const get = id => root.querySelector('#'+id);
  const name = get('dosSavedDiskName'),list = get('dosSavedDiskList');
  const buttons = {
    save:get('dosSaveNewDisk'),refresh:get('dosRefreshDisks'),load:get('dosLoadSavedDisk'),
    replace:get('dosReplaceSavedDisk'),remove:get('dosDeleteSavedDisk'),download:get('dosDownloadSavedDisk'),
  };
  let busy = false,closed = false,records = [],epoch = 0;
  const selected = () => records.find(record => record.id === list.value) ?? null;
  const active = () => ['running','paused'].includes(adapter.status.state);
  const selectable = () => !['loading','running','paused','stopping'].includes(adapter.status.state) && canSelect();
  const report = text => { if (!closed) { get('dosDiskLibraryStatus').textContent = text; say(text); } };
  function update() {
    const disabled = busy || closed,hasSelection = !!selected();
    buttons.save.disabled = disabled || !active() || !canCapture();
    buttons.refresh.disabled = disabled;
    buttons.load.disabled = disabled || !hasSelection || !selectable();
    buttons.replace.disabled = disabled || !hasSelection || !active() || !canCapture();
    buttons.remove.disabled = disabled || !hasSelection;
    buttons.download.disabled = disabled || !hasSelection;
    list.disabled = disabled || !records.length;
    name.disabled = disabled;
    root.setAttribute('aria-busy',String(busy));
  }
  function showRecords(next,preferred = list.value) {
    records = [...next];list.replaceChildren();
    const empty = document.createElement('option');empty.value = '';
    empty.textContent = records.length ? 'Choose a saved disk' : 'No saved disks in this browser';list.append(empty);
    for (const record of records) {
      const option = document.createElement('option');option.value = record.id;
      option.textContent = `${record.filename} · revision ${record.revision} · ${new Date(record.updatedAt).toLocaleString()}`;
      list.append(option);
    }
    list.value = records.some(record => record.id === preferred) ? preferred : '';
    update();
  }
  async function operation(work) {
    if (busy || closed) return;
    busy = true;const own = ++epoch;
    try {
      onBusy(true);update();
      await work(() => !closed && own === epoch);
    } catch (error) { if (!closed && own === epoch) report(error.message || String(error)); }
    finally { busy = false;if (!closed) { onBusy(false);update(); } }
  }
  async function refresh() {
    return operation(async current => {
      const next = await store.list();if (!current()) return;
      showRecords(next);report(`${next.length} browser-local disk ${next.length === 1 ? 'copy' : 'copies'}. Select one to mount a private working copy, replace its displayed revision or delete it.`);
    });
  }
  async function save(replace) {
    if (!active() || !canCapture()) return;
    // Capture selection and label before any asynchronous work or confirmation.
    const previous = replace ? selected() : null,filename = name.value.trim();
    if (replace && !previous) return;
    if (!filename || filename.length > 255 || /[\x00-\x1f\x7f/\\]/.test(filename) || !/\.img$/i.test(filename)) {
      report('Use an .img filename of up to 255 characters, without folder separators or control characters.');return;
    }
    return operation(async current => {
      if (replace && !await confirm(`Replace ${previous.filename}, revision ${previous.revision}, with the captured current DOS disk? Its previous saved bytes will be replaced. Download a backup first if you need them.`)) return;
      if (!current() || !active() || !canCapture()) return;
      const bytes = await adapter.exportDisk();if (!current()) return;
      const saved = await store.save({filename,bytes,...(previous ? {id:previous.id,expectedRevision:previous.revision} : {})});
      if (!current()) return;
      // The write is committed even if a subsequent list refresh fails. Never
      // invite a duplicate save by reporting a successful commit as a failure.
      const committed = `${saved.filename}, revision ${saved.revision}, saved in this browser. This is the captured disk only; later DOS writes and unsaved application memory are not included.`;
      showRecords([...records.filter(record => record.id !== saved.id),saved],saved.id);
      report(committed);
      try { const next = await store.list();if (current()) showRecords(next,saved.id); }
      catch (error) { if (current()) report(`${committed} The saved-copy list could not refresh: ${error.message}`); }
    });
  }
  async function load() {
    if (!selectable()) return;const choice = selected();if (!choice) return;
    return operation(async current => {
      const record = await store.read(choice.id);if (!current()) return;
      if (!record) throw new Error('That saved disk no longer exists. Refresh the list.');
      if (record.revision !== choice.revision || record.sha256 !== choice.sha256) throw new Error('This saved disk changed in another tab. Refresh and select its current revision before booting.');
      if (!selectable()) throw new Error('The DOS session changed while reading. Power off before selecting a saved disk; its running disk was not changed.');
      await onSelectDisk(record);if (!current()) return;
      name.value = record.filename;
      report(`${record.filename}, revision ${record.revision}, selected as a private working copy. Power on to mount it at the selected destination. If booting it as A:, saved AUTOEXEC commands may run again; the saved copy itself remains unchanged.`);
    });
  }
  async function download() {
    const choice = selected();if (!choice) return;
    return operation(async current => {
      const record = await store.read(choice.id);if (!current()) return;
      if (!record) throw new Error('That saved disk no longer exists. Refresh the list.');
      if (record.revision !== choice.revision || record.sha256 !== choice.sha256) throw new Error('This saved disk changed in another tab. Refresh and select its current revision before downloading.');
      if (downloadDisk) await downloadDisk({filename:record.filename,bytes:record.bytes});
      else {
        const url = URL.createObjectURL(new Blob([record.bytes],{type:'application/octet-stream'}));
        try { const link = document.createElement('a');link.href = url;link.download = record.filename;link.click(); }
        finally { setTimeout(() => URL.revokeObjectURL(url),60000); }
      }
      if (current()) report(`Download requested for ${record.filename}, revision ${record.revision}. Verify the download finished before replacing or deleting this saved copy. The running DOS disk was not changed.`);
    });
  }
  async function remove() {
    const choice = selected();if (!choice) return;
    return operation(async current => {
      if (!await confirm(`Delete the browser-local copy ${choice.filename}, revision ${choice.revision}? This cannot be undone. Download a backup first if you need it. The mounted DOS disk and source projects will not be changed.`)) return;
      if (!current()) return;
      await store.remove({id:choice.id,expectedRevision:choice.revision});if (!current()) return;
      showRecords(records.filter(record => record.id !== choice.id),'');
      report(`Deleted ${choice.filename}, revision ${choice.revision}, from this browser. The live disk, imported originals and source projects were not changed.`);
    });
  }
  buttons.save.addEventListener('click',() => save(false));
  buttons.refresh.addEventListener('click',refresh);
  buttons.load.addEventListener('click',load);
  buttons.download.addEventListener('click',download);
  buttons.replace.addEventListener('click',() => save(true));
  buttons.remove.addEventListener('click',remove);
  list.addEventListener('change',() => { const record = selected();if (record) name.value = record.filename;update(); });
  update();
  return Object.freeze({update,refresh,get busy() { return busy; },
    close() { if (closed) return;closed = true;epoch++;store.close();update(); },
  });
}
