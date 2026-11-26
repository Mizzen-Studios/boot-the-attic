"""Photo-bound optical reconstruction of Atari 800 C012989 Rev E, AK414300."""
import argparse,base64,hashlib,json,math,statistics
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion,gaussian_filter,label

outline=[[264,58],[1062,355],[1047,445],[916,742],[807,704],[790,716],
         [749,699],[757,673],[736,664],[719,710],[202,507],[221,459],
         [207,453],[194,477],[154,462],[166,435],[58,402],[199,130]]
# Known revision part references where checked; location labels for uncertain fitted passives.
parts=[
 ['Z401','dip',685,259,638,384,44,16],['Z403','dip',534,421,493,527,47,14],
 ['Z402','dip',707,489,667,595,47,14],
 ['C403-visible','amber',337,111,366,120,12],['C-top-centre-visible','amber',603,210,644,226,12],
 ['R-over-Z401','resistor',680,258,718,274,12],['C411','amber',612,418,657,438,15],
 ['R-lower-1','resistor',601,484,583,528,12],['R-lower-2','resistor',626,491,606,539,14],
 ['R-lower-3','resistor',651,502,632,550,12],
 ['R-right-1','resistor',836,361,815,418,17],['D-right-1','diode',886,334,854,425,24],
 ['R-right-2','resistor',894,384,873,433,17],['D-right-2','diode',940,353,901,449,23],
 ['R-right-3','resistor',959,402,937,459,16],['D-right-3','diode',1003,377,966,470,23],
 ['R-right-4','resistor',1015,430,997,477,16],['R403','resistor',935,538,914,585,17],
 ['C-bottom','amber',829,583,810,630,13],['R-bottom','resistor',853,601,834,649,15],
]
holes=[[387.8,360.3,19.5],[838.5,534.6,20.0]]
excluded=[[(278,88),(362,117),(275,301),(180,264)],
 [(422,119),(508,151),(423,329),(320,295)],[(555,190),(642,222),(559,408),(457,371)],
 [(327,406),(457,448),(455,492),(291,447)],[(745,250),(977,343),(965,362),(735,274)],
 [(694,398),(771,415),(771,440),(693,424)],[(937,562),(976,576),(956,617),(927,604)],
 [(880,664),(907,704),(860,704)],[(209,447),(744,651),(719,711),(197,510)]]
# Measured exposed centreline fragments alongside A401 in the 1120px donor.
# They stop at visible edges; no connections under packages or net names.
left_spans = [
 [[257, 117], [199, 139], [120, 287], [140, 344], [173, 357], [180, 375], [210, 387], [231, 376], [285, 397]],
 [[244, 142], [199, 160], [132, 289], [142, 317], [192, 337], [226, 324], [273, 342]],
 [[236, 156], [208, 168], [141, 297], [146, 311], [195, 329], [227, 316], [272, 333]],
 [[223, 183], [205, 190], [150, 302]],
 [[215, 197], [209, 200], [176, 264], [182, 280], [169, 305]],
 [[187, 256], [184, 266], [194, 287], [184, 307]],
]

def check_left_spans(image):
 luma=image.convert('L')
 def value(x,y):
  return luma.getpixel((round(x),round(y)))
 scores=[]
 for path in left_spans:
  contrast=[]
  for (ax,ay),(bx,by) in zip(path,path[1:]):
   dx,dy=bx-ax,by-ay
   length=math.hypot(dx,dy)
   tx,ty=dx/length,dy/length
   nx,ny=ty*4,-tx*4
   for distance in range(2,int(length)-2,2):
    x,y=ax+distance*tx,ay+distance*ty
    contrast.append(value(x,y)-(value(x+nx,y+ny)+value(x-nx,y-ny))/2)
  median=statistics.median(contrast)
  if median<5:
   raise ValueError(f'Left of A401, weak donor feature: {median}')
  scores.append(median)
 return scores

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('source',type=Path);parser.add_argument('module',type=Path);parser.add_argument('--preview',type=Path)
 a=parser.parse_args()
 if hashlib.sha256(a.source.read_bytes()).hexdigest()!='f7cb7651bf0af2e1c805cf81fc89375bef7d40bb2c9647ac14e05c03e1e5b7d7':parser.error('Expected pinned 4470×3210 original photograph.')
 img=Image.open(a.source).convert('RGB').resize((1120,804),Image.Resampling.BICUBIC)
 W,H=img.size
 left_scores=check_left_spans(img)
 window=Image.new('L',img.size);draw=ImageDraw.Draw(window)
 draw.polygon([tuple(x) for x in outline],fill=255)
 for shape in excluded:draw.polygon(shape,fill=0)
 for x,y,r in holes:draw.ellipse((x-r-3,y-r-3,x+r+3,y+r+3),fill=0)
 for _,_,x1,y1,x2,y2,w,*extra in parts:
  draw.line((x1,y1,x2,y2),fill=0,width=w+6)
 rgb=np.asarray(img,float);r,g,b=np.moveaxis(rgb,2,0);gray=(r+g*2+b)/4
 ridge=np.zeros((H,W))
 for sigma in (.83,1.35,2.05):
  yy=gaussian_filter(gray,sigma,order=(2,0));xx=gaussian_filter(gray,sigma,order=(0,2));xy=gaussian_filter(gray,sigma,order=(1,1))
  d=np.sqrt((xx-yy)**2+4*xy**2);lo=(xx+yy-d)*.5;hi=(xx+yy+d)*.5
  ridge=np.maximum(ridge,np.maximum(-lo,0)*sigma**2*np.maximum(0,1-np.abs(hi)/np.maximum(np.abs(lo),.01)))
 mask=binary_erosion(np.asarray(window)>0,iterations=2)&(g>r-7)&(g>b+11)&(g<223)&(ridge>2.1)&(gray-gaussian_filter(gray,3)>1.05)
 labs,_=label(mask,np.ones((3,3))); mask&=np.bincount(labs.ravel())[labs]>=16
 flat=mask.ravel();cuts=np.r_[0,np.flatnonzero(flat[1:]!=flat[:-1])+1,flat.size]
 packed=bytearray()
 for start,end in zip(cuts[:-1],cuts[1:]):
  word=(int(end-start)<<1)|int(flat[start])
  while word>127:packed.append((word&127)|128);word>>=7
  packed.append(word)
 theta=np.deg2rad(20.5)
 aligned=img.rotate(20.5,expand=True,fillcolor='white',resample=Image.Resampling.BICUBIC)
 w,h=aligned.size
 ar=np.asarray(aligned,dtype=np.int16);rr,gg,bb=np.moveaxis(ar,2,0)
 xg,yg=np.meshgrid(np.arange(w),np.arange(h))
 # Preserve the earlier proven 22-contact threshold check on the common central scanline.
 mid=(xg>=375)&(xg<928)&(yg>=752)&(yg<783)
 def extract(d):
  mask=(rr>170+d)&(gg>110+d)&(rr>gg+18)&(gg>bb+50)
  lab,n=label(mask&mid)
  return sorted([(float(np.mean(xg[lab==i])),float(np.mean(yg[lab==i]))) for i in range(1,n+1) if np.sum(lab==i)>=100])
 assert [len(extract(d)) for d in (-7,0,7)]==[22,22,22]
 def inverse(x,y):
  c,s=np.cos(theta),np.sin(theta)
  return [round((x-w/2)*c-(y-h/2)*s+W/2,2),round((x-w/2)*s+(y-h/2)*c+H/2,2)]
 fingers=[]
 for x,y in extract(0):
  # Midpoints measured from the gold regions. Ends are moderate placement proxies.
  fingers.append([*inverse(x,y-19),*inverse(x,y+21),15.5])
 def decl(n,v):return f'export const {n}='+json.dumps(v,separators=(',',':'))+';\n'
 a.module.write_text('// Generated by pack_atari800_os_optical.py. Front appearance only.\n'+
  decl('atariOsSize',[W,H])+decl('atariOsOutline',[[round(x/W,7),round(y/H,7)] for x,y in outline])+
  decl('atariOsHoles',[[round(x/W,7),round(y/H,7),round(r/W,7)] for x,y,r in holes])+
  decl('atariOsLeftTraces',left_spans)+decl('atariOsParts',parts)+decl('atariOsFingers',fingers)+decl('atariOsCopperPixels',int(mask.sum()))+
  decl('atariOsCopperBits',base64.b64encode(packed).decode()))
 if a.preview:
  rgb[mask]=[255,145,0];Image.fromarray(rgb.astype(np.uint8)).save(a.preview)
 print('A401 side path contrast:',left_scores)
 print(len(parts),'additional 3D placements,',len(fingers),'fingers,',int(mask.sum()),'front mask pixels')
if __name__=='__main__':main()
