// Independent adversarial tests for the local, unsigned challenge capsule.
// Pure data checks only. No compiler, emulator, network, or real-browser claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldChallenge, serializeWorldChallenge, parseWorldChallenge, summarizeWorldChallenge} from '../src/world-challenge.mjs';

function input() {
  const tiles = Array(192).fill(1);
  tiles[17] = 0; tiles[18] = 2; tiles[19] = 3;
  return {title:'Signal corridor', world:{tiles,start:17}, pixels:Array(64).fill(1), route:['right','right']};
}
const capsule = () => createWorldChallenge(input());
const copy = value => structuredClone(value);
const encode = value => JSON.stringify(value);

test('round trip captures only title, playable map, visible sprite and route', () => {
  const original = input(), result = createWorldChallenge(original);
  assert.deepEqual(Object.keys(result).sort(), ['format','pixels','route','title','version','world']);
  assert.equal(result.version, 1);
  assert.match(result.format, /^second-life-world-challenge$/);
  assert.deepEqual(result.world, original.world);
  assert.deepEqual(result.pixels, original.pixels);
  assert.deepEqual(result.route, original.route);
  assert.equal(result.title, original.title);
  assert.deepEqual(parseWorldChallenge(serializeWorldChallenge(result)), result);
  const before = serializeWorldChallenge(result);
  original.world.tiles[18] = 0; original.world.start = 18; original.pixels[0] = 3; original.route[0] = 'up';
  assert.equal(serializeWorldChallenge(result), before, 'Caller mutation must not rewrite a captured capsule');
});
test('parsed capsules are independent and deterministic when serialized again', () => {
  const text = serializeWorldChallenge(capsule()), a = parseWorldChallenge(text), b = parseWorldChallenge(text);
  assert.notEqual(a, b); assert.notEqual(a.world.tiles, b.world.tiles); assert.notEqual(a.pixels, b.pixels); assert.notEqual(a.route, b.route);
  assert.equal(serializeWorldChallenge(a), serializeWorldChallenge(b));
});
test('summary is deterministic and cannot promote capsule data to native proof', () => {
  const value = capsule(), before = serializeWorldChallenge(value), a = summarizeWorldChallenge(value), b = summarizeWorldChallenge(value);
  assert.deepEqual(a, b); assert.equal(serializeWorldChallenge(value), before);
  const text = JSON.stringify(a);
  assert.ok(!/"(?:verified|matched|proof|signature|binarySha256)"\s*:/.test(text), 'Summary is not a native verification record');
});
for (const field of ['proof','status','observations','binarySha256','source','program','frame','__proto__']) {
  test('import rejects unknown or proof-bearing field ' + field, () => {
    const value = copy(capsule());
    Object.defineProperty(value, field, {value:field === '__proto__' ? {polluted:true} : 'untrusted', enumerable:true});
    assert.throws(() => parseWorldChallenge(encode(value)));
    assert.throws(() => serializeWorldChallenge(value));
    assert.equal({}.polluted, undefined);
  });
}
test('import rejects unsupported format, version, missing keys and non-record roots', () => {
  for (const [key,value] of [['format','second-life-world-native-proof'],['version',2],['version','1']]) {
    const altered = copy(capsule()); altered[key] = value; assert.throws(() => parseWorldChallenge(encode(altered)));
  }
  for (const key of Object.keys(capsule())) { const altered = copy(capsule()); delete altered[key]; assert.throws(() => parseWorldChallenge(encode(altered))); }
  for (const text of ['null','[]','true','"hello"','{}','{']) assert.throws(() => parseWorldChallenge(text));
  for (const value of [null, {}, 2, new Uint8Array()]) assert.throws(() => parseWorldChallenge(value));
});
test('capsule file limit is enforced before JSON parsing', () => {
  const text = serializeWorldChallenge(capsule());
  assert.ok(new TextEncoder().encode(text).length < 16384);
  const boundary = text + ' '.repeat(16384 - new TextEncoder().encode(text).length);
  assert.deepEqual(parseWorldChallenge(boundary), capsule());
  assert.throws(() => parseWorldChallenge(boundary + ' '));
});
test('title bounds and control characters are rejected without trimming invalid content away', () => {
  for (const title of ['', 'x'.repeat(81), '\nTitle', 'Title\t', 'a\0b', 'a\x7fb']) assert.throws(() => createWorldChallenge({...input(),title}));
  assert.equal(createWorldChallenge({...input(),title:'x'.repeat(80)}).title.length, 80);
});
test('route accepts blocked attempts, an unfinished route and the full 256-attempt boundary', () => {
  for (const route of [['left'], ['left','right'], [...Array(254).fill('left'),'right','right']]) {
    const value = createWorldChallenge({...input(), route}); assert.deepEqual(value.route, route);
  }
});
test('route rejects empty, too long, unknown, non-string and post-victory attempts', () => {
  for (const route of [[], Array(257).fill('left'), ['RIGHT'], ['right',null], ['right',{}], ['right','right','left']]) assert.throws(() => createWorldChallenge({...input(),route}));
});
test('invalid and unreachable maps are rejected', () => {
  for (const edit of [
    w => w.tiles.pop(), w => w.tiles[17] = 1, w => w.start = -1, w => w.start = 192,
    w => w.tiles[18] = 0, w => w.tiles[19] = 0, w => w.tiles[20] = 3,
    w => {w.tiles[18]=0;w.tiles[21]=2;}, w => w.tiles[18] = 4,
  ]) { const value = input(); edit(value.world); assert.throws(() => createWorldChallenge(value)); }
});
test('sprite must be exactly 64 bounded integer indices with a visible pixel', () => {
  for (const pixels of [[],Array(63).fill(1),Array(65).fill(1),Array(64).fill(0),Array(64).fill(4),Array(64).fill(0.5),Array(64).fill('1')]) assert.throws(() => createWorldChallenge({...input(),pixels}));
});
test('dense arrays reject holes, custom prototypes, symbols and extra properties', () => {
  for (const name of ['route','pixels','tiles']) {
    for (const mutate of [a => delete a[0], a => a.extra=1, a => a[Symbol('extra')]=1, a => Object.setPrototypeOf(a,{})]) {
      const value = input(), array = name === 'tiles' ? value.world.tiles : value[name]; mutate(array);
      assert.throws(() => createWorldChallenge(value));
    }
  }
});
test('accessor-bearing input is rejected without invoking getters', () => {
  for (const key of ['title','world','pixels','route']) {
    let reads=0; const value=input(); Object.defineProperty(value,key,{enumerable:true,get(){reads++;throw Error('Getter executed');}});
    assert.throws(() => createWorldChallenge(value)); assert.equal(reads,0,key);
  }
  for (const name of ['start','tiles','route0','pixel0','tile0']) {
    let reads=0; const value=input();
    const [object,key]=name==='start'||name==='tiles'?[value.world,name]:[name==='route0'?value.route:name==='pixel0'?value.pixels:value.world.tiles,'0'];
    Object.defineProperty(object,key,{enumerable:true,get(){reads++;throw Error('Getter executed');}});
    assert.throws(() => createWorldChallenge(value)); assert.equal(reads,0,name);
  }
});
test('prototype-bearing and unexpected creation records are rejected', () => {
  const cases=[Object.assign(Object.create({inherited:true}),input()), {...input(),proof:{status:'matched'}}, {...input(),[Symbol('extra')]:true}];
  for (const value of cases) assert.throws(() => createWorldChallenge(value));
});

test('editor-only summary distinguishes blocked attempts, moves and unfinished routes', () => {
  assert.deepEqual(summarizeWorldChallenge({...input(),route:['left','right','right']}),{attempts:3,successfulMoves:2,blockedAttempts:1,remainingSignals:0,won:true});
  assert.deepEqual(summarizeWorldChallenge({...input(),route:['left']}),{attempts:1,successfulMoves:0,blockedAttempts:1,remainingSignals:1,won:false});
});
test('UTF-8 byte limit rejects multibyte text below the UTF-16 length boundary', () => {
  const raw=serializeWorldChallenge(createWorldChallenge({...input(),title:'é'}));
  const padded=raw+' '.repeat(16384-raw.length);
  assert.equal(padded.length,16384);assert.ok(new TextEncoder().encode(padded).length>16384);assert.throws(()=>parseWorldChallenge(padded));
});
test('nested world fields must be enumerable data with no extra symbols', () => {
  for(const key of ['tiles','start']){const value=input();Object.defineProperty(value.world,key,{value:value.world[key],enumerable:false});assert.throws(()=>createWorldChallenge(value));}
  const value=input();value.world[Symbol('extra')]=true;assert.throws(()=>createWorldChallenge(value));
});
test('titles reject bidi controls, malformed surrogates and coercible non-string values', () => {
  let coerced=0;
  for(const title of ['a\u202eb','a\u0085b','a\ud800b','a\u2028b',{toString(){coerced++;return 'Title';}}])assert.throws(()=>createWorldChallenge({...input(),title}));
  assert.equal(coerced,0);
});
