import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createFat12,readFat12} from '../src/emulators/dos-fat12.js';
import {createVgaScreen} from '../src/emulators/v86-screen.js';
const boot=new Uint8Array(fs.readFileSync(new URL('../src/vendor/freedos/boot12.bin',import.meta.url)));
const contents=new Uint8Array(2300).map((_,i)=>i%251),disk=createFat12(boot,[{name:'ONE.BIN',contents},{name:'EMPTY.TXT',contents:new Uint8Array()}]);
assert.deepEqual(readFat12(disk).get('ONE.BIN').read(),contents);assert.equal(readFat12(disk).get('EMPTY.TXT').read().length,0);
assert.throws(()=>createFat12(boot,[{name:'../../BAD',contents}]),/filename/);
assert.throws(()=>createFat12(boot,[{name:'A',contents},{name:'A',contents}]),/Duplicate/);
assert.throws(()=>createFat12(boot,[{name:'BIG',contents:new Uint8Array(3000000)}]),/full/);
assert.throws(()=>createFat12(boot.slice(1),[]),/512-byte/);
assert.throws(()=>readFat12(disk).get('ONE.BIN').read(2000),/limit/);
const geometry=disk.slice();geometry[13]=1;assert.throws(()=>readFat12(geometry),/geometry/);
const cycle=disk.slice();cycle[515]=2;cycle[516]&=240;assert.throws(()=>readFat12(cycle).get('ONE.BIN').read(),/chain/);
const outside=disk.slice();const view=new DataView(outside.buffer);view.setUint16(19*512+26,0xEE0,true);assert.throws(()=>readFat12(outside).get('ONE.BIN').read(),/chain/);
let image,text;const screen=createVgaScreen(x=>image=x,x=>text=x),font=new Uint8Array(65536);font[65*32]=0x80;font[8192+65*32]=0x40;
screen.set_size_text(1,1);screen.set_font_bitmap(1,false,false,false,font);screen.update_cursor_scanline(32,0,false);screen.put_char(0,0,65,0,0x010203,0xAABBCC);screen.render();assert.equal(text,'A');assert.equal(image.width,8);assert.deepEqual([...image.rgba.slice(0,8)],[170,187,204,255,1,2,3,255]);
screen.set_font_page(0,1);screen.put_char(0,0,65,2,0x010203,0xAABBCC);screen.render();assert.deepEqual([...image.rgba.slice(0,8)],[1,2,3,255,170,187,204,255]);
screen.set_mode(true);screen.set_size_graphical(2,1);screen.update_buffer([{image_data:{data:Uint8ClampedArray.from([2,3,4,255,5,6,7,255]),width:2,height:1},screen_x:0,screen_y:0,buffer_x:0,buffer_y:0,buffer_width:2,buffer_height:1}]);screen.render();assert.deepEqual([...image.rgba],[2,3,4,255,5,6,7,255]);
const nowDescriptor=Object.getOwnPropertyDescriptor(globalThis,'performance');let fakeNow=0;
Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>fakeNow}});
function cursorRows(height,start,end,visible,time){let img;const s=createVgaScreen(x=>img=x,()=>{});s.set_size_text(1,1);s.set_font_bitmap(height,false,false,false,new Uint8Array(65536));s.put_char(0,0,65,0,0x010203,0xAABBCC);s.update_cursor(0,0);s.update_cursor_scanline(start,end,visible);fakeNow=time;s.render();
 const rows=[];for(let y=0;y<img.rgba.length/(img.width*4);y++){const p=[...img.rgba.slice(y*img.width*4,y*img.width*4+img.width*4)];if(p.every((v,i)=>v===[170,187,204,255][i%4]))rows.push(y);else assert.ok(p.every((v,i)=>v===[1,2,3,255][i%4]));}return rows;}
const sample=(...a)=>Array.from({length:25},(_,i)=>JSON.stringify(cursorRows(...a,i*100)));
try{
 const shown=sample(16,14,15,true);assert.ok(shown.includes('[14,15]'));assert.ok(shown.every(r=>r==='[14,15]'||r==='[]'));
 assert.ok(sample(16,14,15,false).every(r=>r==='[]'));
 assert.ok(sample(8,6,12,true).includes('[6,7]'));assert.ok(sample(8,14,15,true).every(r=>r==='[]'));
 assert.ok(shown.includes('[]'),'blink hides cursor');assert.equal(JSON.stringify(cursorRows(16,14,15,true,0)),shown[0]);assert.equal(JSON.stringify(cursorRows(16,14,15,true,2400)),shown[24]);
}finally{Object.defineProperty(globalThis,'performance',nowDescriptor);}
assert.throws(()=>screen.set_size_graphical(2049,1),/framebuffer/);
screen.set_mode(false);screen.set_size_text(80,1024);screen.render(); // Bounded transient register state, do not allocate giant pixels.
console.log('v86 disk/screen: FAT12 roundtrip, empty files, full disk, invalid names, caps, geometry, cyclic/out-of-range chains; VGA glyphs, font pages, graphics layers and bounds passed.');
