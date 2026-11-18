import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchKiroService} from '../src/kiro-transport.mjs';
const location=new URL('http://127.0.0.1:8779/room.html'),token='t'.repeat(43);
test('private requests stay on the page origin and preserve exact reviewed JSON',async()=>{
  const calls=[],reply={ok:true},body={text:'reviewed source',consent:true};
  const fetcher=async(...args)=>{calls.push(args);return reply;};
  assert.equal(await fetchKiroService({location,token,route:'prompt',body,fetcher}),reply);
  const [url,options]=calls[0];assert.equal(url,'/api/kiro/prompt');assert.equal(options.body,JSON.stringify(body));
  assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.mode,'same-origin');
  assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.referrerPolicy,'no-referrer');
  assert.equal(options.headers.Authorization,'Bearer '+token);
  await fetchKiroService({location,token,route:'status',fetcher});
  assert.equal(calls[1][1].method,'GET');assert.equal(calls[1][1].body,undefined);
  assert.equal(calls[1][1].headers['Content-Type'],undefined);
});
test('untrusted origins, route injection and malformed tokens cannot invoke fetch',()=>{
  let calls=0;const base={location,token,route:'status',fetcher(){calls++;}};
  for(const location of [null,new URL('https://127.0.0.1/'),new URL('http://localhost/'),new URL('https://hosted.example/'),new URL('http://127.0.0.1.evil.example/')])assert.throws(()=>fetchKiroService({...base,location}),/local/);
  for(const route of ['../export','https://other.example','//other.example','prompt?redirect=1','constructor'])assert.throws(()=>fetchKiroService({...base,route}),/route/);
  for(const token of ['',null,'x'.repeat(42),'x'.repeat(44),'x'.repeat(43)+'\n'])assert.throws(()=>fetchKiroService({...base,token}),/token/);
  assert.equal(calls,0);
});
test('redirect or network rejection is propagated once without fallback or retry',async()=>{
  let calls=0;const failure=new TypeError('redirect rejected');
  await assert.rejects(fetchKiroService({location,token,route:'prompt',body:{text:'private'},fetcher:async(url,options)=>{calls++;assert.equal(options.redirect,'error');throw failure;}}),error=>error===failure);
  assert.equal(calls,1);
});
