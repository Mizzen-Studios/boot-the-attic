// Render genuine VGA text/font memory and graphical pixel layers from v86.
// No host font, fabricated screenshot, or DOS program interpretation is involved.
export function createVgaScreen(onFrame,onText){
 let cols=80,rows=25,cells=new Int32Array(cols*rows*4),font=null,fh=16,fw=8,ninth=false,double=false,copy=false,pageA=0,pageB=0,graphical=false,width=640,height=400,pixels=new Uint8ClampedArray(width*height*4),dirty=true,lastText='',cursorRow=0,cursorCol=0,cs=14,ce=15,cursorVisible=true,phase=true;
 const safe=(w,h)=>{if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2048||h>2048)throw Error('Invalid VGA framebuffer size.');};
 function size(w,h){safe(w,h);if(width!==w||height!==h){width=w;height=h;pixels=new Uint8ClampedArray(w*h*4);}dirty=true;}
 function color(at,value){pixels[at]=value>>16&255;pixels[at+1]=value>>8&255;pixels[at+2]=value&255;pixels[at+3]=255;}
 return {FLAG_BLINKING:1,FLAG_FONT_PAGE_B:2,
  put_char(r,c,chr,flags,bg,fg){if(r<0||c<0||r>=rows||c>=cols)return;const i=(r*cols+c)*4;cells.set([chr,flags,bg,fg],i);dirty=true;},
  set_mode(v){graphical=v;dirty=true;},set_size_text(c,r){safe(c,r);if(c*r>262144)throw Error('Excessive VGA text cells.');cols=c;rows=r;cells=new Int32Array(c*r*4);dirty=true;},
  set_size_graphical(w,h){size(w,h);},set_font_bitmap(h,w9,wd,dup,bitmap){fh=h;fw=wd?16:w9?9:8;ninth=w9;double=wd;copy=dup;font=bitmap;dirty=true;},set_font_page(a,b){pageA=a;pageB=b;dirty=true;},
  update_cursor(r,c){cursorRow=r;cursorCol=c;dirty=true;},update_cursor_scanline(s,e,visible){cs=s;ce=e;cursorVisible=!!visible;dirty=true;},
  update_buffer(layers){for(const l of layers){const {data,width:sw,height:sh}=l.image_data;for(let y=0;y<l.buffer_height;y++){const dy=l.screen_y+y,sy=l.buffer_y+y;if(dy<0||dy>=height||sy<0||sy>=sh)continue;for(let x=0;x<l.buffer_width;x++){const dx=l.screen_x+x,sx=l.buffer_x+x;if(dx<0||dx>=width||sx<0||sx>=sw)continue;const s=(sy*sw+sx)*4,t=(dy*width+dx)*4;pixels.set(data.subarray(s,s+4),t);}}}dirty=true;},
  render(){const nextPhase=Math.floor(performance.now()/500)%2===0;if(!graphical&&phase!==nextPhase){phase=nextPhase;dirty=true;}if(!dirty)return;dirty=false;if(!graphical){if(!font||!cols||!rows)return;if(cols*fw>2048||rows*fh>2048)return;size(cols*fw,rows*fh);dirty=false;const lines=[];for(let r=0;r<rows;r++){let line='';for(let c=0;c<cols;c++){const i=(r*cols+c)*4,chr=cells[i],flags=cells[i+1],bg=cells[i+2],fg=cells[i+3],page=flags&2?pageB:pageA;line+=chr>=32&&chr<127?String.fromCharCode(chr):' ';for(let y=0;y<fh;y++){const bits=font[page*8192+chr*32+y]||0;for(let x=0;x<fw;x++){const bx=double?x>>1:x;const set=bx<8?bits&(128>>bx):ninth&&copy&&chr>=0xC0&&chr<=0xDF&&(bits&1);const cursor=phase&&r===cursorRow&&c===cursorCol&&cursorVisible&&y>=cs&&y<=ce;color(((r*fh+y)*width+c*fw+x)*4,(set&&(!(flags&1)||phase))||cursor?fg:bg);}}}lines.push(line.trimEnd());}const text=lines.join('\n').trimEnd();if(text!==lastText){lastText=text;onText(text);}}
   onFrame({width,height,rgba:pixels.slice()});},
  clear_screen(){pixels.fill(0);dirty=true;},clear_text_state(){dirty=true;},set_scale(){},pause(){},continue(){dirty=true;},destroy(){}
 };
}
