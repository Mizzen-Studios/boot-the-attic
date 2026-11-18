/** @typedef {{start:number,end:number}} SourceMatch */
/** @typedef {{source:string,count:number}} SourceReplacement */

/**
 * Literal, non-overlapping matches using the IDE's existing case-fold behavior.
 * Offsets are UTF-16 textarea offsets. Project source is validated printable
 * ASCII upstream; this is not a locale-aware Unicode normalization search.
 * @param {string} text @param {string} query @param {boolean} matchCase
 * @returns {Generator<SourceMatch,void,unknown>}
 */
export function* iterateSourceMatches(text,query,matchCase=false) {
  if(!query)return;
  const haystack=matchCase?text:text.toLowerCase(),needle=matchCase?query:query.toLowerCase();
  for(let start=0;(start=haystack.indexOf(needle,start))!==-1;start+=needle.length){
    yield {start,end:start+query.length};
  }
}

/**
 * Replace literal matches without String.replace replacement-pattern expansion.
 * Validate the entire resulting length, including the trailing unchanged text,
 * before allocating the result. The project validator still owns ASCII/bytes.
 * @param {string} text @param {string} query @param {string} replacement
 * @param {boolean} matchCase
 * @returns {SourceReplacement}
 */
export function replaceSourceText(text,query,replacement,matchCase=false) {
  const maxLength=32768;
  /** @type {string[]} */
  const parts=[];
  let last=0,count=0,length=0;
  for(const match of iterateSourceMatches(text,query,matchCase)){
    length+=match.start-last+replacement.length;
    if(length>maxLength)throw new Error('Replacement exceeds the 32768-byte file limit.');
    parts.push(text.slice(last,match.start),replacement);last=match.end;count++;
  }
  if(length+text.length-last>maxLength)throw new Error('Replacement exceeds the 32768-byte file limit.');
  parts.push(text.slice(last));
  return {source:parts.join(''),count};
}
