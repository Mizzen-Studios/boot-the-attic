// One authoritative, transactional browser-local document per domain.
// Legacy localStorage is imported once and retained only as a recovery backup.
export const DOCUMENT_DATABASE='second-life-documents';
export const DOCUMENT_STORE='documents';
const VERSION=1;
export const MAX_LEGACY_BACKUPS=8;
const validGeneration=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const validRaw=value=>value===null||(typeof value==='string'&&value.length<=8*1024*1024);
const fields=['schemaVersion','id','generation','revision','value','legacyRaw','acceptedLegacyRaw','legacyHistory'];
export class DocumentStorageError extends Error {
  constructor(code,message,cause){super(message,cause===undefined?undefined:{cause});this.name='DocumentStorageError';this.code=code;}
}
const fail=(code,message,cause)=>new DocumentStorageError(code,message,cause);
function storageError(error){
  if(error instanceof DocumentStorageError)return error;
  if(error?.name==='QuotaExceededError')return fail('QUOTA_EXCEEDED','Browser storage is full. No change was committed. Export a backup of your open work.',error);
  if(error?.name==='AbortError')return fail('TRANSACTION_ABORTED','Browser storage was interrupted. No change was committed.',error);
  return fail('UNAVAILABLE','Browser storage is unavailable or refused access. Your open work is unchanged.',error);
}
/** parse(raw) validates the domain and accepts null as its empty value.
 * read() => {documentId,revision,value,legacyBackupRetained}.
 * change(transform,{expectedRevision}) applies a synchronous transform atomically.
 * It resolves only after transaction completion. No localStorage write/fallback.
 * close() rejects pending opens, aborts outstanding transactions and permanently closes this instance.
 */
export function createDocumentStorage(options){
  const {id,storage,parse}=options;
  if(typeof id!=='string'||!id||typeof parse!=='function')throw fail('INVALID_INPUT','A document domain and validator are required.');
  let closed=false,database=null,opening=null;
  /** @type {null | (() => void)} */
  let cancelOpening=null;
  const transactions=new Set();
  const assertOpen=()=>{if(closed)throw fail('CLOSED','This browser document store is closed.');};
  const validate=value=>{try{return parse(JSON.stringify(value));}catch(error){throw fail('VALIDATION',error.message||'The requested document is invalid.',error);}};
  function checkRecord(record){
    if(!record||typeof record!=='object'||Object.keys(record).length!==fields.length||fields.some(key=>!Object.hasOwn(record,key))||record.schemaVersion!==VERSION||record.id!==id||!validGeneration(record.generation)||!Number.isSafeInteger(record.revision)||record.revision<1||!validRaw(record.legacyRaw)||!validRaw(record.acceptedLegacyRaw)||!Array.isArray(record.legacyHistory)||record.legacyHistory.length>MAX_LEGACY_BACKUPS||record.legacyHistory.some(raw=>typeof raw!=='string'||!validRaw(raw))||new Set(record.legacyHistory).size!==record.legacyHistory.length||(record.acceptedLegacyRaw!==null&&record.acceptedLegacyRaw!==record.legacyRaw&&!record.legacyHistory.includes(record.acceptedLegacyRaw)))throw fail('CORRUPT_RECORD','Saved browser data has an unexpected format. It has been left untouched.');
    try{validate(record.value);parse(record.legacyRaw);}catch(error){throw fail('CORRUPT_RECORD','Saved browser data or its recovery backup is invalid. It has been left untouched.',error);}
    return record;
  }
  function legacyStatus(record){
    try{const currentRaw=storage.getItem(id);return {currentRaw,legacyChanged:currentRaw!==record.acceptedLegacyRaw,legacyCheckUnavailable:false};}
    catch{return {currentRaw:null,legacyChanged:false,legacyCheckUnavailable:true};}
  }
  const snapshot=(record,status)=>Object.freeze({documentId:id,generation:record.generation,revision:record.revision,value:validate(record.value),legacyBackupRetained:record.legacyRaw!==null||record.legacyHistory.length>0,legacyChanged:status.legacyChanged,legacyCheckUnavailable:status.legacyCheckUnavailable});
  function open(){
    assertOpen();if(database)return Promise.resolve(database);if(opening)return opening;
    opening=new Promise((resolve,reject)=>{
      let request,settled=false,upgradeError;
      const rejectOnce=error=>{if(!settled){settled=true;cancelOpening=null;reject(error);}};
      // IDBOpenDBRequest cannot be canceled. Settle callers now; late events
      // still abort upgrades or close the connection without starting work.
      cancelOpening=()=>rejectOnce(fail('CLOSED','Browser storage closed while opening.'));
      try{
        const indexedDB=Object.hasOwn(options,'indexedDB')?options.indexedDB:globalThis.indexedDB;
        if(typeof indexedDB?.open!=='function')throw fail('UNAVAILABLE','IndexedDB browser storage is unavailable. Your open work and legacy recovery data are unchanged.');
        request=indexedDB.open(DOCUMENT_DATABASE,VERSION);
      }catch(error){rejectOnce(storageError(error));return;}
      request.onupgradeneeded=event=>{
        try{
          if(closed||settled)throw fail('CLOSED','Browser storage closed while opening.');
          if(event.oldVersion!==0||request.result.objectStoreNames.length!==0)throw fail('CORRUPT_RECORD','The browser document database has an unexpected schema. It has been left untouched.');
          request.result.createObjectStore(DOCUMENT_STORE,{keyPath:'id'});
        }catch(error){upgradeError=error;request.transaction.abort();}
      };
      request.onblocked=()=>rejectOnce(fail('BLOCKED','Another tab is blocking browser storage. Close older tabs and reopen this app; export unsaved work first.'));
      request.onerror=()=>rejectOnce(upgradeError??storageError(request.error));
      request.onsuccess=()=>{
        const db=request.result;
        if(closed||settled){db.close();rejectOnce(fail('CLOSED','Browser storage closed while opening.'));return;}
        if(db.objectStoreNames.length!==1||!db.objectStoreNames.contains(DOCUMENT_STORE)){db.close();rejectOnce(fail('CORRUPT_RECORD','The browser document database has an unexpected schema. It has been left untouched.'));return;}
        settled=true;cancelOpening=null;database=db;
        db.onversionchange=()=>{db.close();if(database===db)database=null;};
        db.onclose=()=>{if(database===db)database=null;};
        resolve(db);
      };
    });
    opening.finally(()=>{opening=null;}).catch(()=>{});return opening;
  }
  async function run(transform,expectedRevision,expectedGeneration,recoveryAction){
    assertOpen();
    const db=await open();assertOpen();
    return new Promise((resolve,reject)=>{
      let tx,value,failure;
      try{tx=db.transaction(DOCUMENT_STORE,'readwrite');}catch(error){reject(storageError(error));return;}
      transactions.add(tx);
      tx.oncomplete=()=>{transactions.delete(tx);resolve(value);};
      tx.onabort=()=>{transactions.delete(tx);reject(failure??(tx.error?storageError(tx.error):fail('TRANSACTION_ABORTED','Browser storage was interrupted. No change was committed.')));};
      tx.onerror=event=>{failure??=storageError(event.target?.error??tx.error);};
      const abort=error=>{failure=error instanceof DocumentStorageError?error:storageError(error);try{tx.abort();}catch{transactions.delete(tx);reject(failure);}};
      try{
        const store=tx.objectStore(DOCUMENT_STORE);
        if(store.keyPath!=='id'||store.autoIncrement)throw fail('CORRUPT_RECORD','The browser document store has an unexpected schema. It has been left untouched.');
        const request=store.get(id);
        request.onerror=()=>{failure=storageError(request.error);};
        request.onsuccess=()=>{
          try{
            let record=request.result,fresh=record===undefined;
            if(fresh){
              // Read only on first initialization, inside the serial transaction.
              // Preserve the original bytes in both legacy storage and the record.
              const legacyRaw=storage.getItem(id);
              if(legacyRaw!==null&&typeof legacyRaw!=='string')throw fail('CORRUPT_LEGACY','Legacy browser data is not a string. It has been left untouched.');
              let parsed;try{parsed=parse(legacyRaw);}catch(error){throw fail('CORRUPT_LEGACY','Legacy browser data is invalid or from another version. It has been left untouched; recover it before saving.',error);}
              record={schemaVersion:VERSION,id,generation:globalThis.crypto.randomUUID(),revision:0,value:parsed,legacyRaw,acceptedLegacyRaw:legacyRaw,legacyHistory:[]};
            }else checkRecord(record);
            if(expectedRevision!==undefined&&(record.revision!==expectedRevision||record.generation!==expectedGeneration))throw fail('CONFLICT',recoveryAction?.accept?'Saved records changed after the recovery export. Export and review the latest copies before confirming again.':'Learning records changed in another tab. Review the latest records and confirm Clear again.');
            let status=fresh?{currentRaw:record.legacyRaw,legacyChanged:false,legacyCheckUnavailable:false}:legacyStatus(record);
            if(recoveryAction?.accept){
              if(status.legacyCheckUnavailable)throw fail('UNAVAILABLE','The old browser data could not be checked. Recovery acknowledgment was not saved.');
              if(status.currentRaw!==recoveryAction.currentRaw)throw fail('CONFLICT','The old browser data changed after the recovery export. Export and review the latest copies before confirming again.');
              if(!validRaw(status.currentRaw))throw fail('RECOVERY_LIMIT','The recovery copy is too large. Export it separately; existing copies were kept.');
              const history=[...record.legacyHistory];
              if(status.currentRaw!==null&&status.currentRaw!==record.legacyRaw&&!history.includes(status.currentRaw))history.push(status.currentRaw);
              if(history.length>MAX_LEGACY_BACKUPS)throw fail('RECOVERY_LIMIT','The recovery archive is full. Export all copies and move reviewed work to a fresh browser profile. Existing copies were kept.');
              record={...record,acceptedLegacyRaw:status.currentRaw,legacyHistory:history};status={...status,legacyChanged:false};
            }
            if(transform&&status.legacyChanged)throw fail('LEGACY_CHANGED','An older tab changed the pre-upgrade recovery data. Existing copies were kept. Export open work, close older tabs, and recover their changes before saving again.');
            let next=record.value;
            if(transform){try{next=transform(validate(record.value));}catch(error){throw error instanceof DocumentStorageError?error:fail('VALIDATION',error.message||'The requested change is invalid.',error);}if(next&&typeof next.then==='function')throw fail('INVALID_INPUT','A storage transaction cannot await asynchronous work.');next=validate(next);}
            const changed=fresh||JSON.stringify(next)!==JSON.stringify(record.value);
            // Skip identical saves without invalidating another tab's revision.
            // Explicit recovery acknowledgment remains a persisted operation.
            if(changed||recoveryAction?.accept){
              if(record.revision>=Number.MAX_SAFE_INTEGER)throw fail('CORRUPT_RECORD','The stored revision cannot be advanced. Existing data was kept.');
              record={...record,revision:record.revision+1,value:next};
              const put=store.put(record);put.onerror=()=>{failure=storageError(put.error);};
            }
            value=recoveryAction?.read?Object.freeze({documentId:id,generation:record.generation,revision:record.revision,originalRaw:record.legacyRaw,acceptedRaw:record.acceptedLegacyRaw,previousAcceptedRaws:Object.freeze([...record.legacyHistory]),currentRaw:status.currentRaw,currentUnavailable:status.legacyCheckUnavailable}):snapshot(record,status);
          }catch(error){abort(error);}
        };
      }catch(error){abort(error);}
    });
  }
  return Object.freeze({
    read:()=>run(),
    async readRecovery(){
      try{return await run(undefined,undefined,undefined,{read:true});}
      catch(error){
        // An invalid legacy document cannot initialize authority, but its exact
        // bytes can still be exported. Such a recovery has no acceptance token.
        if(error?.code!=='CORRUPT_LEGACY')throw error;
        let currentRaw=null,currentUnavailable=false;try{currentRaw=storage.getItem(id);}catch{currentUnavailable=true;}
        return Object.freeze({documentId:id,generation:null,revision:null,originalRaw:null,acceptedRaw:null,previousAcceptedRaws:Object.freeze([]),currentRaw,currentUnavailable});
      }
    },
    acceptLegacy(recovery){
      const documentId=recovery?.documentId,generation=recovery?.generation,revision=recovery?.revision,currentRaw=recovery?.currentRaw;
      if(documentId!==id||!validGeneration(generation)||!Number.isSafeInteger(revision)||revision<1||recovery?.currentUnavailable!==false||!validRaw(currentRaw))return Promise.reject(fail('INVALID_INPUT','Export and review the current recovery copies before confirming.'));
      return run(undefined,revision,generation,{accept:true,currentRaw});
    },
    change(transform,{expectedRevision,expectedGeneration}={}){
      if(typeof transform!=='function')return Promise.reject(fail('INVALID_INPUT','A storage transform is required.'));
      if(expectedRevision!==undefined&&(!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!validGeneration(expectedGeneration)))return Promise.reject(fail('INVALID_INPUT','Read the current saved records before confirming a change.'));
      return run(transform,expectedRevision,expectedGeneration);
    },
    close(){if(closed)return;closed=true;cancelOpening?.();for(const tx of transactions)try{tx.abort();}catch{}database?.close();database=null;},
  });
}
