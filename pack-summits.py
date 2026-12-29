"""Export and verify a standalone PLY bundle, including each model's world transform."""
from pathlib import Path
import subprocess, json, zipfile, gzip
import numpy as np

root=Path('checks/ply')
subprocess.run(['node','export-summits.mjs'],check=True)
items=json.loads((root/'positions.json').read_text(encoding='utf8'))
peaks=json.loads(Path('peaks.json').read_text())
path=Path('千里江山图-128处独立山峰-3DGS-PLY.zip')
about="""千里江山图　山峰图录
128 个文件对应 128 个原画标框，含 14 处双峰、群峰组合。每件使用独立局部坐标系，Y 轴向上，Z 轴朝向观者，模型包围盒居中。要恢复全卷位置，可按 positions.json 中的 translation 对各件平移。场景单位不对应真实米数。

请用支持 3D Gaussian Splatting 的程序导入。普通点云查看器会忽略高斯形状、方向和透明度。文件采用小端二进制 PLY，旋转按 w、x、y、z 排列，三个尺度以自然对数存储，透明度用 logit，颜色只保留球谐零阶项。数据来自网页精细模型。文件不含网页专属的 GLSL 显色、雾化、微纹理与其他景物。

王希孟《千里江山图》画心正面取色，山体进深、背坡和遮挡区域为三维推演。图源见 credits.txt。
"""
with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=2) as arc:
    arc.writestr('说明.txt',about.encode('utf-8-sig'))
    arc.write(root/'positions.json','positions.json')
    arc.write('public/credits.txt','credits.txt')
    for item in items:
        f=root/item['file'];n=item['gaussians']
        h,raw=f.read_bytes().split(b'end_header\n',1)
        assert f'element vertex {n}\n'.encode() in h
        P=np.frombuffer(raw,dtype='<f4').reshape(n,17)
        assert np.isfinite(P).all()
        assert np.allclose(np.linalg.norm(P[:,13:17],axis=1),1,atol=.0001)
        m=peaks[item['id'][2:]]
        raw=gzip.decompress(Path('public/atlas',m['key']+'.gsp').read_bytes())
        src=np.frombuffer(raw,dtype='u1').reshape(16,n).T
        xyz=np.ascontiguousarray(src[:,4:10]).view('<f2').astype('f4')
        assert np.allclose(P[:,:3]+item['translation'],xyz+m['origin'],atol=.0001)
        assert np.allclose(.5+.28209479177387814*P[:,6:9],src[:,:3]/255,atol=.00001)
        assert np.allclose(1/(1+np.exp(-P[:,9])),src[:,3]/255,atol=.00001)
        assert np.allclose(P[:,10:13],(src[:,12:15]-1)*(21/254)-12,atol=.00001)
        arc.write(f,item['file'])
with zipfile.ZipFile(path) as arc:
    assert len([n for n in arc.namelist() if n.endswith('.ply')])==128
    assert arc.testzip() is None
summary=dict(files=len(items),gaussians=sum(o['gaussians'] for o in items),bytes=path.stat().st_size,passed=True)
Path('checks/ply-check.json').write_text(json.dumps(summary,indent=2))
print(summary)
