"""Partition the six object types; no duplicate Gaussians for nested objects."""
import json,zipfile,hashlib,gzip,io,csv
from collections import defaultdict,Counter
from pathlib import Path
import numpy as np
def read(file):return json.loads(Path(file).read_text(encoding='utf8'))
data=read('public/register/items.json')
types={'T':'树木','H':'房屋','K':'石头','B':'船只','P':'人物','Q':'桥梁'}
items=[o for o in data['items'] if o['type'] in types and o['scope']=='单件']
groups=defaultdict(list)
for o in items:groups[o['model']['key']].append(o)
fields='x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3'.split()
def encode(raw,origin,uid):
    n=len(raw)
    xyz=np.ascontiguousarray(raw[:,4:10]).view('<f2').astype(float)+origin
    center=(xyz.min(0)+xyz.max(0))*.5
    f=np.zeros((n,17),dtype='<f4')
    f[:,:3]=xyz-center
    f[:,6:9]=(raw[:,:3]/255.-.5)/.28209479177387814
    a=(raw[:,3]/255.).clip(.000001,.999999)
    f[:,9]=np.log(a/(1-a))
    f[:,10:13]=(raw[:,12:15]-1)*(21/254)-12
    xy=raw[:,10:12].astype(float)/127.5-1
    z=1-np.abs(xy).sum(1)
    uv=np.where(z[:,None]<0,(1-np.abs(xy[:,::-1]))*np.where(xy<0,-1,1),xy)
    axis=np.column_stack([uv,z])
    half=raw[:,15]*(np.pi/510)
    f[:,13]=np.cos(half)
    f[:,14:]=axis*(np.sin(half)/np.linalg.norm(axis,axis=1))[:,None]
    assert np.isfinite(f).all() and np.linalg.matrix_rank(np.cov(f[:,:3].T))==3,uid
    assert np.allclose(np.linalg.norm(f[:,13:17],axis=1),1,atol=.0001)
    assert np.allclose(f[:,:3]+center,xyz,atol=.00005,rtol=0)
    assert np.allclose(.5+.28209479177387814*f[:,6:9],raw[:,:3]/255,atol=.00001)
    assert np.allclose(1/(1+np.exp(-f[:,9])),raw[:,3]/255,atol=.00001)
    assert np.allclose(f[:,10:13],(raw[:,12:15]-1)*(21/254)-12,atol=.00001)
    head=['ply','format binary_little_endian 1.0',f'comment {uid} 3DGS Y-up, local space',f'element vertex {n}']
    header='\n'.join(head+['property float '+field for field in fields]+['end_header','']).encode()
    return header+f.tobytes(),center.tolist(),np.ptp(xyz,axis=0).tolist()
about="""千里江山图 · 六类独立三维高斯
按编号逐件保存。场景为 Y 向上，Z 朝向近岸。按 positions.json 的 translation 平移即可恢复世界位置，不要缩放或另行旋转。分离后中心可能不同于网页上的组合中心。桥上楼阁和船中人物等单件从父件中扣除，整包导入不会重复叠加这些高斯。要还原带人物的船，请同时导入相应人物。
采用小端二进制 3DGS PLY，球谐零阶、logit 透明度、对数三轴尺度、wxyz 四元数。请使用支持高斯的查看器。网页显色和水光着色器未烘焙进 PLY。
数字仅描述本次重建。原卷坐标见清单，原编号与复核记录见复核明细.csv。因枝叶遮叠难以判读的树木单独收在“待辨”目录，可按需导入。进深、遮挡、细部和背面为推演。
"""
archive=Path('千里江山图-六类独立物件-3DGS-PLY.zip')
records=[]
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=2) as arc:
    arc.writestr('说明.txt',about.encode('utf-8-sig'))
    arc.write('public/credits.txt','credits.txt')
    arc.write('public/register/review.csv','复核明细.csv')
    for key,entries in groups.items():
        raw=gzip.decompress(Path('public/atlas',key+'.gsp').read_bytes())
        block=np.frombuffer(raw,dtype='u1').reshape(16,-1).T
        owner=np.full(len(block),-1,int)
        entries.sort(key=lambda o:-o['model']['count'])
        for i,o in enumerate(entries):
            m=o['model'];a=m['offset'];b=a+m['count']
            prev=np.unique(owner[a:b]);assert len(prev)==1
            owner[a:b]=i
        for i,o in enumerate(entries):
            m=o['model'];a=m['offset'];b=a+m['count']
            part=block[a:b][owner[a:b]==i]
            fname=o['confidence']+'/'+types[o['type']]+'/'+o['id']+'.ply'
            binary,center,size=encode(part,m['origin'],o['id'])
            arc.writestr(fname,binary)
            records.append(dict(id=o['id'],file=fname,name=o['name'],type=o['type'],confidence=o['confidence'],
                parent=o.get('parent'),box=o['box'],basis=o.get('basis','原卷框'),translation=center,extent=size,
                gaussians=len(part),sha256=hashlib.sha256(binary).hexdigest()))
    arc.writestr('positions.json',json.dumps(records,ensure_ascii=False,indent=1))
    text=io.StringIO(newline='')
    out=csv.writer(text);out.writerow('编号 名称 父件 辨识 定位依据 文件 平移X 平移Y 平移Z 像素左 像素上 宽 高 高斯数'.split())
    for o in records:out.writerow([o['id'],o['name'],o['parent'],o['confidence'],o['basis'],o['file'],*o['translation'],*o['box'],o['gaussians']])
    arc.writestr('单件清单.csv',text.getvalue().encode('utf-8-sig'))
with zipfile.ZipFile(archive) as arc:
    assert len(records)==len(items)==len(set(r['id'] for r in records))
    for o in records:
        data=arc.read(o['file'])
        assert hashlib.sha256(data).hexdigest()==o['sha256']
        assert len(data.split(b'end_header\n',1)[1])==68*o['gaussians']
report=dict(count=len(records),byType={t:dict(Counter(r['confidence'] for r in records if r['type']==k)) for k,t in types.items()},
    gs=sum(o['gaussians'] for o in records),size=archive.stat().st_size,passed=True)
Path('checks/six-ply.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
