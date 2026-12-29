"""Reproducible inventory. Rebuild with populate.py after baking the terrain."""
import csv, hashlib, gzip, json
from pathlib import Path
import numpy as np
from craft import W,projected
from surveys import TYPES,CHAPTERS,PANELS
from landmarks import mill,sail,add
from math import degrees
OUT=Path('public/register')

def labels():
    # All measurements use left,top,width,height in the review window.
    for i,panel in enumerate(PANELS):
        origin=max(0,(11-i)*39974/12-60)
        step=(39974/12+(60 if i in (0,11) else 120))/1250
        for line in panel.strip().splitlines():
            code,name,x,y,w,h,*reference=line.split()
            x,y,w,h=[float(s)*step for s in (x,y,w,h)]
            x+=origin
            key=f'{code[0]}-{i+1:02d}{int(code[1:]):02d}'
            box=list(map(round,[x,y,w,h]))
            typ=code[0]
            obj=dict(id=key,name=name.rstrip('~*?'),type=typ,chapter=i//2+1,panel=i+1,
                     scope='群组' if '*' in name else '区段' if '~' in name or typ in 'AW' else '单件',
                     confidence='待辨' if '?' in name else '可辨',box=box)
            yield obj,reference[0] if reference else ''

def publish(field,catalog,house):
    OUT.mkdir(parents=True,exist_ok=True)
    img=np.load('reference/colors.npy',mmap_mode='r')
    def terrain(x,y):
        return float(field[max(0,min(579,round(y))),max(0,min(13823,round(x)-576))])
    def flush(key,center,rad):
        total=W.finish(key,center)['n']
        catalog.append([key,center,rad,total])
    W.quality=.92
    mill()
    flush('mill',[5428,18,269],68)
    sail()
    flush('sail',[3779,12,289],29)
    W.quality=1.16
    rows=list(labels())
    for i in range(36):
        tile='detail%02d'%i
        center=[768+i*384,90,0]
        for obj,ref in rows:
            a,b,c,d=obj['box']
            x=(a+c/2)*.3625
            if int((x-576)//384)!=i:continue
            v,w,h=np.array([b,c,d])*.3625
            assert 1875<=a and b>=0 and a+c<=39303 and b+d<=1601,obj
            rgb=np.median(img[b:b+d,a:a+c].reshape(-1,3),axis=0).astype(int)
            obj['color']='#%02x%02x%02x'%tuple(rgb)
            obj['world']=projected(x,v+h*.5,terrain(x,v+h*.5)).round(3).tolist()
            obj['field']=round(max(h*1.65,w*1.16,46),2)
            if ref.startswith('+'):
                typ=obj['type']
                k=W.counter.get(typ,0)+1
                yaw=add(ref[1:],(x,v,w,h),terrain,house,obj['id'])
                obj['yaw']=round(degrees(yaw),2)
                ref=tile+'.'+typ+str(k)
                assert W.counter.get(typ)==k,(ref,obj)
            if ref:obj['ref']=ref
        if W.lines:flush(tile,center,253)
    summits=json.loads(Path('peaks.json').read_text(encoding='utf-8'))
    assert len(summits)==128
    items=[]
    for obj,ref in rows:
        if obj['type']=='M':
            model=summits[obj['id'][2:]]
            obj['ref']=model['key']+'.M1'
            W.parts[obj['ref']]=model
        if 'ref' in obj:
            ref=obj['ref']
            model=W.parts[ref]
            obj['model']=model
            obj['world']=model['center']
            dx,dy,dz=model['size']
            obj['field']=round(max(12,dx*.99,dy*1.48,dz*1.18),2)
            obj['yaw']=obj.get('yaw',{'moored.B1':-2.92,'moored.B2':12.03,'fisher.B1':-4.35,
                'fisher.B2':3.44,'fisher.B3':-1.72,'orchard.B1':16.04,'fishery.B1':1.09,'fishery.B2':-2.29}.get(ref,0))
        items.append(obj)
    assert len({o['id'] for o in items})==len(items)
    assert len({o['ref'] for o in items if 'ref' in o})==sum('ref' in o for o in items)
    assert set(o['type'] for o in items)==set(TYPES)
    # A parent part includes its descendants. Never sum these overlapping counts.
    for obj in items:
        if 'model' not in obj:continue
        m=obj['model']
        a=m['offset'];b=a+m['count']
        found=[]
        for other in items:
            n=other.get('model')
            if not n or n['key']!=m['key'] or n['count']<=m['count']:continue
            if n['offset']<=a and b<=n['offset']+n['count']:found.append(other)
        if found:obj['parent']=min(found,key=lambda p:p['model']['count'])['id']
    items.sort(key=lambda o:(o['panel'],-o['box'][0]-.5*o['box'][2],o['id']))
    manifest=dict(width=39974,height=1600,limits=[1880,39294],types=TYPES,chapters=CHAPTERS,
        sha256=hashlib.sha256(Path('reference/scroll.jpg').read_bytes()).hexdigest(),
        note='原卷像素框为左上 x、y、宽、高。三维坐标是模型中心或地表参考点，朝向为场景布置角。尺寸为高斯中心轴对齐包围盒。背面与遮挡部位均为推演。',items=items)
    write_register(manifest)

def write_register(manifest):
    items=manifest['items']
    (OUT/'items.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    with (OUT/'items.csv').open('w',encoding='utf-8-sig',newline='') as f:
        wr=csv.writer(f)
        wr.writerow('编号,景别,分段,类别,名称,范围,辨识,像素左,像素上,像素宽,像素高,原画框中位色,场景X,场景Y,场景Z,建模状态,父件,组件,布置角度,长X,高Y,深Z,数据文件,首序号,高斯数,背面,定位依据,树根X,树根Y,树冠偏移'.split(','))
        for o in items:
            m=o.get('model')
            wr.writerow([o['id'],CHAPTERS[o['chapter']-1],o['panel'],TYPES[o['type']],o['name'],o['scope'],
                o['confidence'],*o['box'],o['color'],*o['world'],'可单独查看' if m else '仅定位',o.get('parent',''),
                o.get('ref',''),o.get('yaw',''),*(m['size']+[m['key']+'.gsp',m['offset'],m['count']] if m else ['']*6),'推演' if m else '',
                o.get('basis','原卷框'),*o.get('stem',['','',''])])
    print(len(items),'reference entries,',sum('model' in o for o in items),'linked components')
