import test from 'node:test';
import assert from 'node:assert/strict';
import {createDosDiskStore} from '../src/emulators/dos-disk-store.mjs';
import {createAtari800DiskStore} from '../src/emulators/atari800-disk-store.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
// Shared lifecycle contract; injected IDB protocol, not browser acceptance.
for(const [name,create] of [['DOS',createDosDiskStore],['Atari',createAtari800DiskStore]]) {
  test(`${name}: close settles shared pending opens and closes late connections`,async()=>{
    const request={},outcomes=[];let opens=0,closes=0,transactions=0;
    const store=create({indexedDB:{open(){opens++;return request;}}});
    const observe=p=>p.then(()=>outcomes.push('success'),error=>outcomes.push(error.code));
    const pending=[observe(store.list()),observe(store.read('disk_'+'0'.repeat(32)))];
    store.close();store.close();await tick();
    assert.deepEqual(outcomes,['CLOSED','CLOSED']);assert.equal(opens,1);
    request.result={close(){closes++;},transaction(){transactions++;throw Error('late transaction');}};
    request.onsuccess();await Promise.all(pending);
    assert.equal(closes,1);assert.equal(transactions,0);
    await assert.rejects(store.list(),error=>error.code==='CLOSED');assert.equal(opens,1);
  });
  test(`${name}: late upgrade after close creates no storage`,async()=>{
    const request={};let aborts=0,creates=0,code;
    const store=create({indexedDB:{open(){return request;}}});
    const pending=store.list().catch(error=>{code=error.code;});
    store.close();await tick();assert.equal(code,'CLOSED');
    request.result={createObjectStore(){creates++;}};
    request.transaction={abort(){aborts++;}};
    request.onupgradeneeded({oldVersion:0});request.onerror();await pending;
    assert.equal(aborts,1);assert.equal(creates,0);
  });
}
