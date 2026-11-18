import {test} from 'node:test';
import assert from 'node:assert/strict';
import {iterateSourceMatches,replaceSourceText} from '../src/source-search.mjs';
const matches=(...args)=>Array.from(iterateSourceMatches(...args));
test('empty queries do not match or replace; empty sources remain empty',()=>{
 assert.deepEqual(matches('text',''),[]);
 assert.deepEqual(replaceSourceText('text','','added'),{source:'text',count:0});
 assert.deepEqual(replaceSourceText('','x','added'),{source:'',count:0});
});
test('non-overlapping literal match offsets and case selection agree',()=>{
 assert.deepEqual(matches('aaaaa','aa'),[{start:0,end:2},{start:2,end:4}]);
 assert.deepEqual(matches('AaA','a',true),[{start:1,end:2}]);
 assert.equal(matches('AaA','a').length,3);
 assert.deepEqual(matches('a.b a?b','a.b'),[{start:0,end:3}]);
});
test('replacement strings are literal including regex replacement syntax',()=>{
 assert.deepEqual(replaceSourceText('x-X','x',"$&$$$1"),{source:"$&$$$1-$&$$$1",count:2});
 assert.deepEqual(replaceSourceText('aaaaa','aa',''),{source:'a',count:2});
});
test('multiline offsets include newline boundaries',()=>{
 assert.deepEqual(matches('one\ntwo\none','one'),[{start:0,end:3},{start:8,end:11}]);
 assert.deepEqual(replaceSourceText('a\nb','\n','\n\n'),{source:'a\n\nb',count:1});
});
test('Unicode queries preserve existing case folding against supported ASCII source',()=>{
 assert.deepEqual(matches('K k','K'),[{start:0,end:1},{start:2,end:3}]);
 assert.deepEqual(matches('I i','İ'),[]);
 assert.deepEqual(matches('ascii','😀'),[]);
 // UTF-16 offsets remain correct for case-sensitive supplementary literals.
 assert.deepEqual(matches('a😀b😀','😀',true),[{start:1,end:3},{start:4,end:6}]);
});
test('full result limit includes trailing unchanged text and allows exact boundary',()=>{
 const source='x'+'a'.repeat(32766);
 assert.equal(replaceSourceText(source,'x','xx').source.length,32768);
 assert.throws(()=>replaceSourceText(source,'x','xxx'),/32768/);
 assert.throws(()=>replaceSourceText('x','x','a'.repeat(32769)),/32768/);
 assert.deepEqual(replaceSourceText('x'.repeat(32768),'x',''),{source:'',count:32768});
});
test('seeded printable-ASCII matching and replacement match independent reference',()=>{
 let seed=719;
 const random=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n;};
 const alphabet='abcABC .?$\n';
 for(let i=0;i<300;i++){
  const text=Array.from({length:random(100)},()=>alphabet[random(alphabet.length)]).join('');
  const query=Array.from({length:1+random(4)},()=>alphabet[random(alphabet.length)]).join('');
  const replacement=['','X','$&','abc\n'][random(4)],sensitive=Boolean(random(2));
  const haystack=sensitive?text:text.toLowerCase(),needle=sensitive?query:query.toLowerCase();
  let output='',count=0;const expected=[];
  for(let position=0;position<text.length;){
   if(haystack.slice(position,position+needle.length)===needle){expected.push({start:position,end:position+query.length});output+=replacement;position+=query.length;count++;}
   else output+=text[position++];
  }
  assert.deepEqual(matches(text,query,sensitive),expected);
  assert.deepEqual(replaceSourceText(text,query,replacement,sensitive),{source:output,count});
 }
});
