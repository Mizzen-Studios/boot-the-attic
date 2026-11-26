"""Emit a surface-only GLB of the Rev.16 donor's observed underside traces.

Geometry is normalized to board width and reflected to align with the component
view. Rear copper here is a surface, not an assertion of copper thickness.
"""
import json
import math
from pathlib import Path
import struct
import sys

SOURCE = '896c30e101054ecaed1b8b29381e54ea20a6f1b68576e68f68015acda26e6d7b'

def mesh(data):
    ids = [p['id'] for p in data.get('tracks', [])]
    initial = ids == ['outside-rf-1', 'outside-rf-2']
    expanded = ids == ['right-wide-bent', 'right-vertical-neck', 'right-short-z']
    if data.get('donor',{}).get('sha256') != SOURCE or not (initial or expanded):
        raise ValueError('Expected the pinned Rev 16 rear-track evidence')
    width,height=data['datum']['rectifiedPixels']
    if (width,height)!=(1160,622):
        raise ValueError('Unexpected optical rectification dimensions')
    scale=width-1
    carrier_depth=.006
    y=-carrier_depth-.00001
    fmt=struct.pack
    blob=bytearray()
    views,accessors,meshes,nodes=[],[],[],[]
    def accessor(payload, target, component, count, shape, extras=None):
        offset=len(blob)
        blob.extend(payload)
        length=len(blob)-offset
        blob.extend(b'\0'*(-length%4))
        index=len(views)
        views.append(dict(buffer=0,byteOffset=offset,byteLength=length,target=target))
        accessors.append(dict(bufferView=index,componentType=component,count=count,type=shape,**(extras or {})))
        return len(accessors)-1

    for track in data['tracks']:
        points=track['centerlinePx']
        radius=track['widthPx']/2
        if not 0<radius<(10 if expanded else 4) or not (2 if expanded else 3)<=len(points)<=32 or any(not (8<x<width-8 and 8<z<height-8) for x,z in points):
            raise ValueError('Invalid center-line ribbon')
        steps=[]
        for (x,y0),(u,v) in zip(points,points[1:]):
            dx,dz=u-x,v-y0
            length=math.hypot(dx,dz)
            if length <= radius*(1.0 if expanded else 2):
                raise ValueError('Ribbon segment too small')
            steps.append((-dz/length,dx/length))
        vertices=[]
        for i,(x,z) in enumerate(points):
            if i==0 or i==len(points)-1:
                nx,nz=steps[0 if i==0 else -1]
                factor=radius
            else:
                a,b=steps[i-1],steps[i]
                nx,nz=a[0]+b[0],a[1]+b[1]
                norm=math.hypot(nx,nz)
                if norm<.7: raise ValueError('Sharp ribbon corner')
                nx,nz=nx/norm,nz/norm
                factor=radius/(nx*b[0]+nz*b[1])
            for sign in (-1,1):
                vx=x+sign*nx*factor
                vz=z+sign*nz*factor
                vertices.append((.5-vx/scale,y,(vz-(height-1)*.5)/scale))
        indices=[]
        for i in range(0,len(vertices)-2,2):
            for a,b,c in ((i,i+2,i+1),(i+1,i+2,i+3)):
                p,q,r=vertices[a],vertices[b],vertices[c]
                normal_y=(q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2])
                if abs(normal_y)<1e-9: raise ValueError('Degenerate trace surface')
                indices.extend((a,b,c) if normal_y<0 else (a,c,b))
        coords=list(zip(*vertices))
        attrs={'POSITION':accessor(b''.join(fmt('<3f',*p) for p in vertices),34962,5126,len(vertices),'VEC3',
                                   {'min':[min(a) for a in coords],'max':[max(a) for a in coords]}),
               'NORMAL':accessor(fmt('<3f',0.,-1.,0.)*len(vertices),34962,5126,len(vertices),'VEC3')}
        ids=accessor(b''.join(fmt('<H',i) for i in indices),34963,5123,len(indices),'SCALAR')
        nodes.append(dict(mesh=len(meshes),name=track['id'],extras={'scope':data['scope'],'interactive':False}))
        meshes.append(dict(primitives=[dict(attributes=attrs,indices=ids,material=0)]))
    doc=dict(asset={'version':'2.0','generator':'Boot the Attic optical trace proof'},scene=0,
             scenes=[{'nodes':list(range(len(nodes)))}],nodes=nodes,meshes=meshes,bufferViews=views,accessors=accessors,
             buffers=[{'byteLength':len(blob)}],
             materials=[{'name':'Observed rear copper','pbrMetallicRoughness':{'baseColorFactor':[.67,.42,.17,1.],'metallicFactor':.5,'roughnessFactor':.55}}],
             extras=dict(donor=data['donor'],scale='one unit per board width',scope=data['scope']))
    raw=json.dumps(doc,separators=(',',':')).encode()
    raw+=b' '*(-len(raw)%4)
    return fmt('<4sII',b'glTF',2,28+len(raw)+len(blob))+fmt('<I4s',len(raw),b'JSON')+raw+fmt('<I4s',len(blob),b'BIN\0')+blob

if __name__=='__main__':
    source,output=map(Path,sys.argv[1:])
    output.write_bytes(mesh(json.loads(source.read_text())))
