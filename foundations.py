"""Survey the actual XZ bearing surface of each single house.
Generate independent support profiles without changing the registered buildings.
"""
import gzip,json
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
def read(key,origin,sel=slice(None)):
 a=np.frombuffer(gzip.decompress(Path('public/atlas',key+'.gsp').read_bytes()),np.uint8).reshape(16,-1).T[sel]
 return np.ascontiguousarray(a[:,4:10]).view('<f2').astype(float)+origin
items=json.loads(Path('public/register/items.json').read_text(encoding='utf8'))['items']
houses=[a for a in items if a['type']=='H' and a.get('model')]
peaks=json.loads(Path('peaks.json').read_text())
def terrain(mid):
 layers=[]
 for k in range(36):
  x=768+384*k
  if abs(mid-x)>384:continue
  for key in ['near','rock']:
   p=read(f'{key}{k:02}',[x,100,0])
   layers.append(p[(abs(p[:,0]-mid)<250)&(p[:,1]>-.6)&(p[:,2]>-455)])
 for key,p in peaks.items():
  if abs(mid-p['center'][0])<245+p['size'][0]/2:
   layers.append(read(p['key'],p['origin'],slice(0,p['shell'])))
 return np.concatenate(layers)
def seat(m):
 p=read(m['key'],m['origin'],slice(m['offset'],m['offset']+m['count']))
 y=np.percentile(p[:,1],.3)
 foot=p[p[:,1]<=y+min(.9,.09*m['size'][1])][:,::2]
 mn,mx=np.percentile(foot,[2,98],axis=0)
 x,z=.5*(mn+mx)
 rx,rz=np.maximum([.7,.48],np.minimum(.54*(mx-mn),np.array(m['size'])[::2]*.49))
 return x,y,z,rx,rz
def ground(o,s):
 m=o['model']
 x,y,z,rx,rz=seat(m)
 # Retain the uppermost visible surface touching the foot, not a cave
 # roof far above it or an isolated, submerged record.
 a=s[(abs(s[:,0]-x)<rx+36)&(abs(s[:,2]-z)<rz+44)&(s[:,1]<y+2.2)]
 local=cKDTree(a[:,::2])
 u,v=np.meshgrid(np.linspace(-1,1,7),np.linspace(-1,1,5))
 anchors=np.stack([x+u.ravel()*rx,z+v.ravel()*rz],1)
 beds=local.query_ball_point(anchors,1.4)
 depth=np.array([y-max([a[j,1] for j in ids]+[0]) for ids in beds])
 return (x,y,z,rx,rz),a,depth

def profile(o,s):
 (x,y,z,rx,rz),a,depth=ground(o,s)
 # Rows straddling a vertical face can have no bed directly underneath.
 # Use the nearest lower shoulder, sloping into the bank in those cases.
 if y<.7 or np.percentile(depth,85)<.92:return None
 m=o['model']
 wood=m['key'] in ('mill','harbour','fishery') or ('水榭' in o['name']) or ('水上' in o['name'])
 # Anchor the central buttress to a physical sample below the sill,
 # not to the valley floor if the building straddles a cliff.
 low=a[(a[:,1]<=y-min(1+rx*.32,6)) & (a[:,1]>-.5)]
 if len(low) and not wood:
  delta=low-[x,y,z]
  score=3*(delta[:,0]**2+delta[:,2]**2)+.64*delta[:,1]**2
  X,Y,Z=low[score.argmin()]
  if Y<.1 and y<6:X,Z=x,z
  floor=max(-.85,Y-.72)
  dx,dz=X-x,Z-z
 else:
  floor=-.75; dx=dz=0
 return [o['id'],*[round(float(v),3) for v in (x,y,z,rx,rz,floor,dx,dz)],int(wood)]

def survey():
 result={}
 for i in range(36):
  mid=768+384*i
  group=[o for o in houses if o['scope']=='单件' and o['model']['key']!='bridge' and mid-192<=o['model']['center'][0]<mid+192]
  if not group:continue
  s=terrain(mid)
  for o in group:
   row=profile(o,s)
   if row:result.setdefault(o['model']['key'],[]).append(row)
 return result
if __name__=='__main__':
 table=survey()
 entries=[t for g in table.values() for t in g]
 print(len(entries),'seats',len(table),'groups')
 for row in sorted(entries,key=lambda t:t[6]-t[2])[:12]:print(row)
 Path('foundations.json').write_text(json.dumps(table,separators=(',',':'))+'\n')
