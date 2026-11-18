// SPDX-License-Identifier: MIT
// Opt-in, browser-local copies. This module never opens project/source storage,
// uploads disks, evicts copies, or modifies an emulator's mounted disk.
import {ATARI800_MAX_ATR_BYTES,parseAtari800Media} from './atari800-media.mjs';

export const ATARI800_DISK_DATABASE = 'second-life-atari800-disk-copies';
export const ATARI800_DISK_STORE = 'disk-copies';
export const ATARI800_DISK_LIMITS = Object.freeze({
  maxDiskBytes: ATARI800_MAX_ATR_BYTES,
  maxRecords: 8,
  maxTotalBytes: 64 * 1024 * 1024,
});
const VERSION = 1;
const ID_PATTERN = /^disk_[0-9a-f]{32}$/;
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const FIELDS = ['schemaVersion','id','revision','filename','byteLength','sha256','createdAt','updatedAt','bytes'];
const RECOVERY = ' This storage operation did not change the mounted disk.';

export class Atari800DiskStoreError extends Error {
  constructor(code, message, cause) {
    super(message + RECOVERY, cause === undefined ? undefined : {cause});
    this.name = 'Atari800DiskStoreError';
    this.code = code;
  }
}
const fail = (code, message, cause) => new Atari800DiskStoreError(code, message, cause);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const validFilename = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 255
  && !/[\x00-\x1f\x7f/\\]/.test(value) && /\.atr$/i.test(value);
function storageError(error, fallback = 'UNAVAILABLE') {
  if (error instanceof Atari800DiskStoreError) return error;
  if (error?.name === 'QuotaExceededError') return fail('QUOTA_EXCEEDED', 'Browser disk storage is full. No saved copy was replaced.', error);
  if (error?.name === 'AbortError') return fail('TRANSACTION_ABORTED', 'Saving browser disk copies was interrupted. No change was committed.', error);
  return fail(fallback, 'Browser disk storage is unavailable or refused access.', error);
}
function checkId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw fail('INVALID_INPUT', 'A valid saved disk ID is required.');
}
function checkRevision(revision) {
  if (!Number.isSafeInteger(revision) || revision < 1) throw fail('INVALID_INPUT', 'The saved disk revision is required. Reload the list before changing a copy.');
}
function checkRecord(record) {
  if (!record || typeof record !== 'object' || Object.keys(record).length !== FIELDS.length
    || FIELDS.some(key => !Object.hasOwn(record,key))
    || record.schemaVersion !== VERSION || !ID_PATTERN.test(record.id) || typeof record.id !== 'string'
    || !Number.isSafeInteger(record.revision) || record.revision < 1 || !validFilename(record.filename)
    || !integer(record.createdAt) || !integer(record.updatedAt) || record.updatedAt < record.createdAt
    || typeof record.sha256 !== 'string' || !HASH_PATTERN.test(record.sha256)
    || !(record.bytes instanceof ArrayBuffer) || !integer(record.byteLength)
    || record.byteLength < 16 || record.byteLength > ATARI800_DISK_LIMITS.maxDiskBytes
    || record.bytes.byteLength !== record.byteLength) {
    throw fail('CORRUPT_RECORD', 'A saved disk copy has invalid metadata or bytes. It has been left untouched.');
  }
  return record;
}
function sameRecord(a, b) {
  if (FIELDS.some(key => key !== 'bytes' && a[key] !== b[key])) return false;
  const left = new Uint8Array(a.bytes), right = new Uint8Array(b.bytes);
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) if (left[index] !== right[index]) return false;
  return true;
}
function summary(record, withBytes = false) {
  const result = Object.fromEntries(FIELDS.filter(key => key !== 'schemaVersion' && key !== 'bytes').map(key => [key,record[key]]));
  if (withBytes) {
    // Typed arrays cannot be deeply frozen. A getter makes every access an
    // isolated copy, even when callers mutate a previously returned snapshot.
    const snapshot = new Uint8Array(record.bytes).slice();
    Object.defineProperty(result, 'bytes', {enumerable:true, get:() => snapshot.slice()});
  }
  return Object.freeze(result);
}

/**
 * No storage access at construction. Call only after the user opts into local
 * disk copies. Methods never fall back to localStorage, project saves or upload.
 *
 * list() => frozen metadata[]; read(id) => frozen metadata + copied bytes | null.
 * save({filename,bytes}) creates a NEW id, even when its filename already exists.
 * save({id,expectedRevision,filename,bytes}) is compare-and-swap replacement.
 * remove({id,expectedRevision}) is explicit compare-and-swap deletion => true.
 * close() rejects pending opens, aborts pending transactions and permanently closes this instance.
 *
 * indexedDB, crypto and now may be injected by protocol tests. Quota options can
 * only lower the production limits. Tests of injected IDB are not browser QA.
 */
export function createAtari800DiskStore(options = {}) {
  const indexedDB = Object.hasOwn(options,'indexedDB') ? options.indexedDB : globalThis.indexedDB;
  const crypto = Object.hasOwn(options,'crypto') ? options.crypto : globalThis.crypto;
  const now = options.now ?? Date.now;
  const maxRecords = options.maxRecords ?? ATARI800_DISK_LIMITS.maxRecords;
  const maxTotalBytes = options.maxTotalBytes ?? ATARI800_DISK_LIMITS.maxTotalBytes;
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > ATARI800_DISK_LIMITS.maxRecords
    || !Number.isInteger(maxTotalBytes) || maxTotalBytes < 16 || maxTotalBytes > ATARI800_DISK_LIMITS.maxTotalBytes
    || typeof now !== 'function') throw fail('INVALID_INPUT', 'Invalid browser disk storage limits.');
  let closed = false, database = null, opening = null;
  /** @type {null | (() => void)} */
  let cancelOpening = null;
  const transactions = new Set();
  const assertOpen = () => { if (closed) throw fail('CLOSED', 'This browser disk store has been closed.'); };
  const timestamp = () => {
    const value = now();
    if (!integer(value)) throw fail('INVALID_INPUT', 'A valid disk-copy timestamp is required.');
    return value;
  };
  async function digest(bytes) {
    if (typeof crypto?.subtle?.digest !== 'function') throw fail('UNAVAILABLE', 'SHA-256 integrity checks are unavailable in this browser.');
    try {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if (hash.length !== 32) throw new Error('Invalid SHA-256 output.');
      return [...hash].map(byte => byte.toString(16).padStart(2,'0')).join('');
    } catch (error) { throw storageError(error); }
  }
  function newId() {
    if (typeof crypto?.getRandomValues !== 'function') throw fail('UNAVAILABLE', 'Secure saved disk identifiers are unavailable in this browser.');
    try { return 'disk_' + [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2,'0')).join(''); }
    catch (error) { throw storageError(error); }
  }
  function open() {
    assertOpen();
    if (database) return Promise.resolve(database);
    if (opening) return opening;
    if (typeof indexedDB?.open !== 'function') return Promise.reject(fail('UNAVAILABLE', 'IndexedDB browser disk storage is unavailable.'));
    opening = new Promise((resolve,reject) => {
      let request, settled = false, upgradeError;
      const rejectOnce = error => { if (!settled) { settled = true; cancelOpening = null; reject(error); } };
      // IDB open requests cannot be canceled; settle callers now and guard late events.
      cancelOpening = () => rejectOnce(fail('CLOSED', 'Browser disk storage was closed while opening.'));
      try { request = indexedDB.open(ATARI800_DISK_DATABASE, VERSION); }
      catch (error) { rejectOnce(storageError(error)); return; }
      request.onupgradeneeded = event => {
        try {
          // There is deliberately no migration, store deletion, or reset path.
          if (closed || settled) throw fail('CLOSED', 'Browser disk storage was closed while opening.');
          if (event.oldVersion !== 0 || request.result.objectStoreNames.length !== 0) throw fail('CORRUPT_RECORD', 'The saved disk database has an unexpected schema. It has been left untouched.');
          request.result.createObjectStore(ATARI800_DISK_STORE,{keyPath:'id'});
        } catch (error) { upgradeError = error; request.transaction.abort(); }
      };
      request.onblocked = () => rejectOnce(fail('BLOCKED', 'Another tab is blocking browser disk storage. Close that tab and try again.'));
      request.onerror = () => rejectOnce(upgradeError ?? storageError(request.error));
      request.onsuccess = () => {
        const db = request.result;
        if (closed || settled) { db.close(); rejectOnce(fail('CLOSED', 'Browser disk storage was closed while opening.')); return; }
        if (db.objectStoreNames.length !== 1 || !db.objectStoreNames.contains(ATARI800_DISK_STORE)) {
          db.close(); rejectOnce(fail('CORRUPT_RECORD', 'The saved disk database has an unexpected schema. It has been left untouched.')); return;
        }
        settled = true; cancelOpening = null;
        database = db;
        db.onversionchange = () => { db.close(); if (database === db) database = null; };
        db.onclose = () => { if (database === db) database = null; };
        resolve(db);
      };
    });
    opening.finally(() => { opening = null; }).catch(() => {});
    return opening;
  }
  async function transaction(mode, work) {
    const db = await open();
    assertOpen();
    return new Promise((resolve,reject) => {
      let tx, value, failure;
      try { tx = db.transaction(ATARI800_DISK_STORE,mode); }
      catch (error) { reject(storageError(error)); return; }
      transactions.add(tx);
      tx.oncomplete = () => { transactions.delete(tx); resolve(value); };
      tx.onabort = () => { transactions.delete(tx); reject(failure ?? storageError(tx.error, 'TRANSACTION_ABORTED')); };
      tx.onerror = event => { failure ??= storageError(event.target?.error ?? tx.error); };
      const abort = error => {
        failure = storageError(error);
        try { tx.abort(); } catch { transactions.delete(tx); reject(failure); }
      };
      const request = (operation, callback) => {
        let result;
        try { result = operation(); }
        catch (error) { abort(error); return; }
        result.onerror = () => { failure = storageError(result.error); };
        result.onsuccess = () => { try { callback(result.result); } catch (error) { abort(error); } };
      };
      try {
        const store = tx.objectStore(ATARI800_DISK_STORE);
        if (store.keyPath !== 'id' || store.autoIncrement) throw fail('CORRUPT_RECORD', 'The saved disk object store has an unexpected schema. It has been left untouched.');
        work({store,request,setResult:result => { value = result; },abort});
      } catch (error) { abort(error); }
    });
  }
  function collect({store,request}, callback) {
    const records = [], ids = new Set();
    let total = 0;
    request(() => store.openCursor(), cursor => {
      if (!cursor) { callback(records); return; }
      const record = checkRecord(cursor.value);
      if (cursor.primaryKey !== record.id || ids.has(record.id)) throw fail('CORRUPT_RECORD', 'A saved disk has an inconsistent identifier. It has been left untouched.');
      total += record.byteLength;
      if (records.length >= maxRecords || total > maxTotalBytes) throw fail('QUOTA_EXCEEDED', 'Saved disk copies exceed the browser disk-copy limits. No copies were removed.');
      ids.add(record.id); records.push(record); cursor.continue();
    });
  }
  async function verify(record) {
    checkRecord(record);
    try { parseAtari800Media(new Uint8Array(record.bytes),{format:'atr'}); }
    catch (error) { throw fail('CORRUPT_RECORD', 'A saved disk copy is not a valid ATR. It has been left untouched.',error); }
    if (await digest(new Uint8Array(record.bytes)) !== record.sha256) throw fail('CORRUPT_RECORD', 'A saved disk copy failed its SHA-256 integrity check. It has been left untouched.');
    assertOpen();
    return record;
  }
  async function snapshot() {
    const records = await transaction('readonly', api => collect(api,api.setResult));
    // No promises or hashing inside IDB transactions: browsers may auto-commit
    // a transaction while asynchronous crypto is pending.
    for (const record of records) await verify(record);
    assertOpen();
    return records;
  }
  function unchanged(before, after) {
    const previous = new Map(before.map(record => [record.id,record]));
    if (after.length !== before.length || after.some(record => !previous.has(record.id) || !sameRecord(previous.get(record.id),record))) {
      throw fail('CONFLICT', 'Saved disk copies changed in another tab. Reload the list before saving or deleting.');
    }
  }
  function match(records, id, expectedRevision) {
    const record = records.find(item => item.id === id);
    if (!record) throw fail('NOT_FOUND', 'That saved disk copy no longer exists. Reload the list.');
    if (record.revision !== expectedRevision) throw fail('CONFLICT', 'A newer saved disk revision exists. Use Export current ATR to keep your mounted disk before loading the newer saved copy.');
    return record;
  }
  return Object.freeze({
    async list() {
      return Object.freeze((await snapshot()).sort((a,b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)).map(record => summary(record)));
    },
    async read(id) {
      assertOpen(); checkId(id);
      const record = await transaction('readonly', ({store,request,setResult}) => request(() => store.get(id),setResult));
      if (record === undefined) return null;
      await verify(record);
      if (record.id !== id) throw fail('CORRUPT_RECORD', 'A saved disk has an inconsistent identifier. It has been left untouched.');
      return summary(record,true);
    },
    async save(input) {
      assertOpen();
      if (!input || typeof input !== 'object') throw fail('INVALID_INPUT', 'Provide a filename and ATR bytes to save a disk copy.');
      const {id,expectedRevision,filename,bytes} = input;
      if (!validFilename(filename)) throw fail('INVALID_INPUT', 'Use an ATR filename of up to 255 characters, without folder separators or control characters.');
      if (!(bytes instanceof Uint8Array) || bytes.byteLength < 16 || bytes.byteLength > ATARI800_DISK_LIMITS.maxDiskBytes) throw fail('INVALID_INPUT', 'Disk copies require ATR Uint8Array bytes, up to 16 MiB.');
      if (id !== undefined) { checkId(id); checkRevision(expectedRevision); }
      else if (expectedRevision !== undefined) throw fail('INVALID_INPUT', 'A revision may only be supplied with an existing disk ID.');
      // Copy synchronously before the first await, including Buffer/subarray input.
      const owned = new Uint8Array(bytes);
      try { parseAtari800Media(owned,{format:'atr'}); }
      catch (error) { throw fail('INVALID_INPUT', 'The disk copy is not a valid ATR.',error); }
      const sha256 = await digest(owned);
      const before = await snapshot();
      const previous = id === undefined ? null : match(before,id,expectedRevision);
      if (previous?.revision === Number.MAX_SAFE_INTEGER) throw fail('CONFLICT', 'This saved disk has reached its revision limit. Save a new copy instead.');
      const time = Math.max(timestamp(),previous?.updatedAt ?? 0);
      const record = {schemaVersion:VERSION,id:id ?? newId(),revision:previous ? previous.revision+1 : 1,
        filename,byteLength:owned.byteLength,sha256,createdAt:previous?.createdAt ?? time,updatedAt:time,bytes:owned.buffer};
      return transaction('readwrite', api => collect(api, current => {
        if (id !== undefined) match(current,id,expectedRevision);
        unchanged(before,current);
        if (!previous && current.some(item => item.id === record.id)) throw fail('CONFLICT', 'A saved disk identifier collision occurred. Try saving a new copy again.');
        const nextCount = current.length + (previous ? 0 : 1);
        const nextBytes = current.reduce((sum,item) => sum+item.byteLength,0) - (previous?.byteLength ?? 0) + record.byteLength;
        if (nextCount > maxRecords || nextBytes > maxTotalBytes) throw fail('QUOTA_EXCEEDED', `Browser disk copies are limited to ${maxRecords} copies and ${maxTotalBytes} bytes. Export a disk or explicitly delete an unwanted saved copy first.`);
        api.request(() => previous ? api.store.put(record) : api.store.add(record), () => api.setResult(summary(record)));
      }));
    },
    async remove(input) {
      assertOpen();
      if (!input || typeof input !== 'object') throw fail('INVALID_INPUT', 'Provide a saved disk ID and revision to delete a copy.');
      const {id,expectedRevision} = input;
      checkId(id); checkRevision(expectedRevision);
      const before = await snapshot();
      match(before,id,expectedRevision);
      return transaction('readwrite', api => collect(api,current => {
        match(current,id,expectedRevision); unchanged(before,current);
        api.request(() => api.store.delete(id),() => api.setResult(true));
      }));
    },
    close() {
      if (closed) return;
      closed = true;
      cancelOpening?.();
      for (const tx of transactions) { try { tx.abort(); } catch { /* Already committed/aborted. */ } }
      database?.close(); database = null;
    },
  });
}
