// Bounded structural properties; synthetic bytes are never executed by an emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAtari800Media,parseAtari800ATR} from '../src/emulators/atari800-media.mjs';
import {makeATR} from './fixtures/atari800-disk-fixtures.mjs';

function segmentsFixture(variant) {
  const bytes=[255,255],segments=[],completeEnds=new Set();
  const lengths=[1,2,3,16,31];
  for(let index=0;index<lengths.length;index++) {
    const length=lengths[(index+variant)%lengths.length];
    // Overlap and INITAD/RUNAD are legal; end $FFFF is legal, start $FFFF
    // is intentionally avoided because that word denotes a separator.
    const start=[0x2000,0x2000,0x02e2,0x02e0,0x10000-length][index];
    const safeStart=start===0xffff?0xfffe:start,end=safeStart+length-1;
    for(let marker=0;marker<(index+variant)%3;marker++)bytes.push(255,255);
    bytes.push(safeStart&255,safeStart>>>8,end&255,end>>>8);
    const offset=bytes.length;
    for(let byte=0;byte<length;byte++)bytes.push((variant*29+index*17+byte)&255);
    segments.push({start:safeStart,end,length,offset});completeEnds.add(bytes.length);
  }
  return {bytes:Uint8Array.from(bytes),segments,completeEnds};
}

test('every synthetic XEX prefix accepts only complete segment boundaries and preserves caller bytes',()=>{
  for(let variant=0;variant<12;variant++) {
    const {bytes,segments,completeEnds}=segmentsFixture(variant);
    for(let cut=0;cut<=bytes.length;cut++) {
      const prefix=bytes.slice(0,cut),before=prefix.slice();
      if(completeEnds.has(cut)) {
        const parsed=parseAtari800Media(prefix);
        assert.deepEqual(parsed.segments,segments.filter(segment=>segment.offset+segment.length<=cut));
        assert.deepEqual(parsed.bytes,before);
        assert.notEqual(parsed.bytes.buffer,prefix.buffer);
      }else assert.throws(()=>parseAtari800Media(prefix),Error,`variant ${variant}, prefix ${cut}`);
      assert.deepEqual(prefix,before,`parse must not modify variant ${variant}, prefix ${cut}`);
    }
  }
});

test('every strict prefix of small supported ATR layouts is rejected without rewriting metadata or payload',()=>{
  for(const sectorSize of [128,256])for(const layout of sectorSize===128?['logical']:['logical','physical'])for(const sectors of [3,4,7]) {
    const bytes=makeATR({sectorSize,layout,sectors});
    // Metadata and write protection are retained, not normalized by validation.
    bytes.set([0x91,0x82,0x73,0x64,0x55,0x46,0x37,0x80],8);
    const parsed=parseAtari800ATR(bytes);
    assert.equal(parsed.sectors,sectors);assert.equal(parsed.sectorSize,sectorSize);assert.equal(parsed.writeProtected,true);
    assert.deepEqual(parsed.bytes,bytes);assert.notEqual(parsed.bytes.buffer,bytes.buffer);
    for(let cut=0;cut<bytes.length;cut++) {
      const prefix=bytes.slice(0,cut),before=prefix.slice();
      assert.throws(()=>parseAtari800ATR(prefix),Error,`${sectorSize}/${layout}/${sectors}, prefix ${cut}`);
      assert.deepEqual(prefix,before);
    }
  }
});

test('rejected truncations do not poison a later valid parse or retain caller/output aliases',()=>{
  const validXex=segmentsFixture(5).bytes,validAtr=makeATR({sectorSize:256,sectors:4,layout:'logical'});
  for(const [bytes,parse] of [[validXex,parseAtari800Media],[validAtr,parseAtari800ATR]]) {
    const before=bytes.slice();
    for(let cycle=0;cycle<8;cycle++) {
      assert.throws(()=>parse(bytes.subarray(0,bytes.length-1)),Error);
      const padded=new Uint8Array(bytes.length+4);padded.set(bytes,2);
      const view=padded.subarray(2,-2),parsed=parse(view);
      view[view.length-1]^=255;assert.deepEqual(parsed.bytes,before);
      parsed.bytes[parsed.bytes.length-2]^=255;
      assert.equal(view[view.length-2],before[before.length-2]);
      assert.deepEqual(parse(bytes).bytes,before);
    }
    assert.deepEqual(bytes,before);
  }
});
