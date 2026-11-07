// Original deterministic, single-volume ISO9660 fixture. No third-party disk image.
export function createIsoFixture(files=[{name:'README.TXT',contents:new TextEncoder().encode('iso seed data\r\n')}],byteLength){
 const block=2048,encoder=new TextEncoder();let sector=21;
 const entries=files.map(file=>{if(!/^[A-Z0-9_]{1,8}(\.[A-Z0-9_]{1,3})?$/.test(file.name)||!(file.contents instanceof Uint8Array))throw Error('Invalid ISO test file.');const result={...file,sector};sector+=Math.max(1,Math.ceil(file.contents.length/block));return result;});
 const length=byteLength??sector*block;if(length<sector*block||length%block)throw Error('Invalid ISO fixture size.');const bytes=new Uint8Array(length),v=new DataView(bytes.buffer);
 const both16=(at,n)=>{v.setUint16(at,n,true);v.setUint16(at+2,n,false);},both32=(at,n)=>{v.setUint32(at,n,true);v.setUint32(at+4,n,false);};
 function record(at,extent,size,name,directory=false){const encoded=typeof name==='number'?new Uint8Array([name]):encoder.encode(name),n=33+encoded.length+(encoded.length%2===0?1:0);bytes[at]=n;both32(at+2,extent);both32(at+10,size);bytes.set([126,1,1,0,0,0,0],at+18);bytes[at+25]=directory?2:0;both16(at+28,1);bytes[at+32]=encoded.length;bytes.set(encoded,at+33);return n;}
 const pvd=16*block;bytes[pvd]=1;bytes.set(encoder.encode('CD001'),pvd+1);bytes[pvd+6]=1;bytes.fill(32,pvd+8,pvd+80);bytes.set(encoder.encode('SECOND_LIFE'),pvd+40);both32(pvd+80,length/block);both16(pvd+120,1);both16(pvd+124,1);both16(pvd+128,block);both32(pvd+132,10);v.setUint32(pvd+140,18,true);v.setUint32(pvd+148,19,false);record(pvd+156,20,block,0,true);bytes[pvd+881]=1;
 bytes[17*block]=255;bytes.set(encoder.encode('CD001'),17*block+1);bytes[17*block+6]=1;
 for(const [table,little] of [[18,true],[19,false]]){const at=table*block;bytes[at]=1;v.setUint32(at+2,20,little);v.setUint16(at+6,1,little);}
 let at=20*block;at+=record(at,20,block,0,true);at+=record(at,20,block,1,true);
 for(const file of entries){at+=record(at,file.sector,file.contents.length,file.name+';1');if(at>21*block)throw Error('Fixture root is full.');bytes.set(file.contents,file.sector*block);}
 return bytes;
}
