# SPDX-License-Identifier: MIT
# Rink coordinates derived from Thomas Brown's Olympic Hockey (c) 2013 Tom Brown.
# New rasterizer and geometric UI glyphs (c) 2026 Second Life contributors.
# See ../LICENSE.txt and ../LICENSING.md. No external assets are read or fetched.
import sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root
# Faithful PLOT/DRAWTO translation of upstream lines 1010-1180.
pixels=[[0]*160 for _ in range(104)]
def point(x,y,c):
 if 0<=x<160 and 0<=y<104:pixels[y][x]=c
def line(a,b,c):
 x,y=a;xx,yy=b;dx=abs(xx-x);sx=1 if x<xx else -1;dy=-abs(yy-y);sy=1 if y<yy else -1;err=dx+dy
 while True:
  point(x,y,c)
  if (x,y)==(xx,yy):break
  e=2*err
  if e>=dy:err+=dy;x+=sx
  if e<=dx:err+=dx;y+=sy
# Upstream XIO polygon fill interpreted as a trapezoid bounded by these points.
for y in range(63,89):
 left=round(26*(88-y)/25);right=159-round(27*(88-y)/25)
 for x in range(left,right+1):point(x,y,1)
paths=[(1,[(159,88),(132,63),(26,63),(0,88)]),
(2,[(0,88),(26,63),(26,58),(0,77)]),(2,[(159,88),(132,63),(132,58),(159,77)]),
(2,[(26,58),(132,58)]),(2,[(132,63),(26,63)]),(2,[(24,57),(0,32)]),(2,[(159,32),(133,57)]),
(3,[(100,64),(105,88)]),(3,[(60,64),(55,88)]),(3,[(80,64),(80,70)]),(3,[(80,84),(80,88)]),
(3,[(80,70),(88,77),(80,84),(72,77),(80,70)]),
(3,[(26,81),(30,77),(30,70),(26,74),(26,81),(20,81),(20,78),(28,69)]),
(3,[(29,69)]),(3,[(25,74)]),(3,[(22,88),(25,82)]),(3,[(31,74),(35,64)]),
(3,[(132,81),(128,77),(128,70),(132,74),(132,81),(138,81),(138,78),(130,69)]),
(3,[(129,69)]),(3,[(133,74)]),(3,[(136,88),(133,82)]),(3,[(127,74),(123,64)])]
for c,ps in paths:
 point(*ps[0],c)
 for a,b in zip(ps,ps[1:]):line(a,b,c)
pixels[40:104]=pixels[32:96]
pixels[32:40]=[[0]*160 for _ in range(8)]
# Original geometric 3x5 glyphs, not copied from Atari OS or upstream ROM font.
font={'A':['010','101','111','101','101'],'C':['111','100','100','100','111'],'E':['111','100','110','100','111'],'G':['111','100','101','101','111'],'H':['101','101','111','101','101'],'I':['111','010','010','010','111'],'K':['101','101','110','101','101'],'L':['100','100','100','100','111'],'M':['101','111','111','101','101'],'N':['101','111','111','111','101'],'O':['111','101','101','101','111'],'P':['110','101','110','100','100'],'R':['110','101','110','101','101'],'S':['111','100','111','001','111'],'T':['111','010','010','010','010'],'U':['101','101','101','101','111'],'V':['101','101','101','101','010'],'W':['101','101','111','111','101'],'Y':['101','101','010','010','010'],' ':['000']*5,'/':['001','001','010','100','100'],':':['000','010','000','010','000']}
def text(s,x,y,c=1):
 for char in s:
  for yy,row in enumerate(font[char]):
   for xx,p in enumerate(row):
    if p=='1':point(x+xx,y+yy,c)
  x+=4
text('OLYMPIC HOCKEY',52,3)
text('HOME',16,12);text('TIME',72,12);text('AWAY',128,12)
text('SPACE / START',52,27)
# Pack Atari graphics 7 (ANTIC D) pixels into 40 bytes per row.
data=[sum(pixels[y][x+i]<<(6-2*i) for i in range(4)) for y in range(104) for x in range(0,160,4)]
data=data[:3840]+[0]*256+data[3840:]
current=(root/'main.asm').read_text()
asm=current.split('\n.segment "RODATA"\nrink_bitmap:',1)[0]
asm+='\n.segment "RODATA"\nrink_bitmap:\n'
for i in range(0,len(data),32):asm+='.byte '+','.join(f'${v:02x}' for v in data[i:i+32])+'\n'
pixels=[[0]*160 for _ in range(104)]
text('MATCH OVER',60,0)
end=[sum(pixels[y][x+i]<<(6-2*i) for i in range(4)) for y in range(5) for x in range(0,160,4)]
asm+='end_banner:\n'
for i in range(0,len(end),40):asm+='.byte '+','.join(f'${v:02x}' for v in end[i:i+40])+'\n'
if '--write' in sys.argv:
 (out/'main.asm').write_text(asm)
elif current != asm:
 raise SystemExit('Bitmap regeneration differs from main.asm. Use --write to update intentionally.')
print('source bytes',len(asm.encode()))
