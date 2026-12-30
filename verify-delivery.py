"""Cross-check the three deliverables against the active web build."""
from pathlib import Path
from hashlib import sha256
from collections import Counter
import zipfile,json
from source_package import project_reader, increment, full
import sys
def read(file):
    return json.loads(Path(file).read_text(encoding='utf8'))
def digest(path):
    h=sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(2**20),b''):h.update(block)
    return h.hexdigest()
def archive(path):
    return zipfile.ZipFile(path,'r')
web=Path('千里江山图-第二十六版-静态网页.zip')
models=Path('千里江山图-六类独立物件-3DGS-PLY.zip')
source=increment if '--incremental' in sys.argv else full
with archive(web) as site,archive(models) as ply,project_reader(source) as dev:
    data=site.read('register/items.json')
    assert data==dev.read('public/register/items.json')==Path('public/register/items.json').read_bytes()
    assert dev.read('六类物件-近景对照.html')==Path('六类物件-近景对照.html').read_bytes()
    assert dev.read('README.md')==Path('README.md').read_bytes()
    for name in ['renderer.js','pigment.glsl','rock-grain.js','motion.js','forms.html','forms.js','forms.css','cabinet.js','checks/v15/验收报告.html']:
        assert dev.read(name)==Path(name).read_bytes()
    inspection=json.loads(dev.read('checks/v15/inspection.json'))
    assert inspection['passed'] and inspection['texture']['same']==128
    assert inspection['texture']['images']==544 and inspection['nibs']['newMax'] < 3.2
    for name in ['strata16.py','strata.js','strata.glsl','checks/v16/验收报告.html']:
        assert dev.read(name)==Path(name).read_bytes()
    build16=json.loads(dev.read('checks/v16/inspection.json'))
    assert build16['passed'] and build16['texture']['same']==128
    assert build16['palette']['peaks']==build16['texture']['macro']['pairs']==128
    payload=site.read('strata16.gsz')
    assert payload==dev.read('public/strata16.gsz')
    assert sha256(payload).hexdigest()==build16['strata']['sha256']
    assert build16['strata']['front']==build16['models']['front']
    for name in ['foothills.js','checks/v17/targets.mjs','checks/v17/验收报告.html']:
        assert dev.read(name)==Path(name).read_bytes()
    build17=json.loads(dev.read('checks/v17/inspection.json'))
    assert build17['passed'] and build17['texture']['same']==128
    assert build17['texture']['images']==582 and build17['palette']['improved']==10
    assert json.loads(dev.read('checks/v17/offline.json'))['decoded']==1420
    assert build17['strata']['sha256']==build16['strata']['sha256']
    for name in ['atlas.js','main.js','splat-pack.js','splat-pool.js','splat-pack.worker.js','checks/v18/report.mjs','checks/v18/验收报告.html']:
        assert dev.read(name)==Path(name).read_bytes()
    workers=[n for n in site.namelist() if n.startswith('assets/splat-pack.worker-') and n.endswith('.js')]
    assert len(workers)==1 and site.read(workers[0])==(Path('dist')/workers[0]).read_bytes()
    build18=json.loads(dev.read('checks/v18/inspection.json'))
    assert build18['passed'] and build18['texture']['same']==128
    assert build18['records']==656 and build18['texture']['images']==582
    assert json.loads(dev.read('checks/v18/offline.json'))['decoded']==1420
    build19=json.loads(dev.read('checks/v19/inspection.json'))
    assert build19['passed'] and build19['texture']['same']==128
    assert build19['texture']['images']==582 and build19['records']==656
    assert json.loads(dev.read('checks/v19/offline.json'))['decoded']==1934
    build26=json.loads(dev.read('checks/v26/inspection.json'))
    assert build26['passed'] and build26['texture']['same']==128 and build26['texture']['images']==582
    assert build26['cells']['active']==128 and build26['dolly']['samples']==39936 and build26['falls']==11
    assert json.loads(dev.read('checks/v26/offline.json'))['views']==1820
    for path in ['vite.config.js','forms.js','motion.js','rock-detail.js','closeup.js','cabinet.js','flight-order.js','atlas.js','main.js','renderer.js','pigment.glsl','stone-cells.js','checks/v26/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes(),path
    for mode,n in [('solo',640),('orbit',15)]:
        captures=[name for name in dev.namelist() if name.startswith(f'checks/v26/after-{mode}/') and name.endswith('.jpg')]
        assert len(captures)==n,(mode,len(captures))
    assert build26['greens']['after']>build26['greens']['before']
    for version in ('before','after'):
        assert len([k for k in dev.namelist() if k.startswith(f'checks/v26/{version}-motion/') and k.endswith('.jpg')])==16
    assert all(v['full'] for v in build26['motion'][1])
    assert build26['ridge']['after']>max(build26['ridge']['reference'],build26['ridge']['before'])
    assert len(build26['burst'])==3
    assert all(r['resolution']==[1560,1014] for r in build26['flights'][1]['routes'])
    assert all(r['relief']==0 for r in build26['flights'][1]['routes'])
    assert build26['macro']['count']==127 and build26['macro']['current']>build26['macro']['prior']
    assert len(build26['turns'][1]['cases'])==6 and len(build26['reverse'][1]['routes'])==6
    assert all(t['resolution']==[1560,1014] and t['relief']==0 for t in build26['reverse'][1]['routes'])
    for version in ('before','after'):
        assert len([k for k in dev.namelist() if k.startswith(f'checks/v26/{version}-turn-') and k.endswith('.jpg')])==12
    build25=json.loads(dev.read('checks/v25/inspection.json'))
    assert build25['passed'] and build25['texture']['same']==128 and build25['texture']['images']==582
    assert build25['cells']['active']==128 and build25['dolly']['samples']==39936 and build25['falls']==11
    assert json.loads(dev.read('checks/v25/offline.json'))['views']==1668
    for path in ['forms.js','motion.js','rock-detail.js','closeup.js','cabinet.js','flight-order.js','atlas.js','main.js','renderer.js','pigment.glsl','stone-cells.js','checks/v25/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes(),path
    for mode,n in [('solo',640),('orbit',15)]:
        captures=[name for name in dev.namelist() if name.startswith(f'checks/v25/after-{mode}/') and name.endswith('.jpg')]
        assert len(captures)==n,(mode,len(captures))
    assert build25['greens']['after']>build25['greens']['before']
    for version in ('before','after'):
        assert len([k for k in dev.namelist() if k.startswith(f'checks/v25/{version}-motion/') and k.endswith('.jpg')])==16
    assert all(v['full'] for v in build25['motion'][1])
    assert build25['ridge']['after']>max(build25['ridge']['reference'],build25['ridge']['before'])
    assert len(build25['burst'])==3
    assert all(r['resolution']==[1560,1014] for r in build25['flights'][1]['routes'])
    assert all(r['relief']==0 for r in build25['flights'][1]['routes'])
    build24=json.loads(dev.read('checks/v24/inspection.json'))
    assert build24['passed'] and build24['texture']['same']==128 and build24['texture']['images']==582
    assert build24['cells']['active']==128 and build24['dolly']['samples']==39936 and build24['falls']==11
    assert json.loads(dev.read('checks/v24/offline.json'))['views']==1668
    for path in ['rock-detail.js','closeup.js','cabinet.js','flight-order.js','atlas.js','main.js','renderer.js','pigment.glsl','stone-cells.js','checks/v24/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes(),path
    for mode,n in [('solo',640),('orbit',15)]:
        captures=[name for name in dev.namelist() if name.startswith(f'checks/v24/after-{mode}/') and name.endswith('.jpg')]
        assert len(captures)==n,(mode,len(captures))
    assert build24['greens']['after']>build24['greens']['before']
    for version in ('before','after'):
        assert len([k for k in dev.namelist() if k.startswith(f'checks/v24/{version}-motion/') and k.endswith('.jpg')])==16
    assert all(v['full'] for v in build24['motion'][1])
    build23=json.loads(dev.read('checks/v23/inspection.json'))
    assert build23['passed'] and build23['texture']['same']==128 and build23['texture']['images']==582
    assert build23['cells']['active']==128 and build23['dolly']['samples']==39936 and build23['falls']==11
    assert json.loads(dev.read('checks/v23/offline.json'))['views']==1636
    for path in ['cabinet.js','flight-order.js','atlas.js','main.js','renderer.js','pigment.glsl','stone-cells.js','checks/v23/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes(),path
    for mode,n in [('solo',640),('orbit',15)]:
        captures=[name for name in dev.namelist() if name.startswith(f'checks/v23/after-{mode}/') and name.endswith('.jpg')]
        assert len(captures)==n,(mode,len(captures))
    build22=json.loads(dev.read('checks/v22/inspection.json'))
    assert build22['passed'] and build22['texture']['same']==128 and build22['texture']['images']==582
    assert build22['cells']['active']==128 and build22['dolly']['samples']==39936
    assert json.loads(dev.read('checks/v22/offline.json'))['views']==1310
    for path in ['rock-detail.js','stone-cells.js','stone.worker.js','lens.js','checks/v22/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes()
    assert len([name for name in site.namelist() if name.startswith('assets/stone.worker-') and name.endswith('.js')])==1
    for mode,n in [('solo',640),('orbit',15)]:
        for phase in ('before','after'):
            captures=[name for name in dev.namelist() if name.startswith(f'checks/v22/{phase}-{mode}/') and name.endswith('.jpg')]
            assert len(captures)==n,(mode,phase,len(captures))
    build21=json.loads(dev.read('checks/v21/inspection.json'))
    assert build21['passed'] and build21['texture']['same']==128 and build21['texture']['images']==582
    assert build21['geometry']['extra']==43008 and len(build21['water'])==11
    assert len(build21['orbit']['samples'])==12 and len(build21['flights'])==12
    assert json.loads(dev.read('checks/v21/offline.json'))['views']==60
    for path in ['watercourse.js','main.js','atlas.js','checks/v21/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes()
    build20=json.loads(dev.read('checks/v20/inspection.json'))
    assert build20['passed'] and build20['texture']['same']==128
    assert build20['geometry']['contacts']==46 and build20['geometry']['original']==93720
    assert build20['geometry']['extra']==17664 and len(build20['water'])==11
    for path in ['cascade.js','cascade.glsl','cascade20.py','cascade20.json','checks/v20/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes()
    for name in ['checks/v19/lines.py','checks/v19/gallery.html','checks/v19/验收报告.html']:
        assert dev.read(name)==Path(name).read_bytes()
    assert not any('/cleanup-result.json' in name for name in dev.namelist())
    assert dev.read('近飞复查清单.csv')==Path('近飞复查清单.csv').read_bytes()
    contacts=json.loads(dev.read('checks/v8/feet.json'))
    checklist=json.loads(site.read('register/passes/data.json'))
    assert len(checklist)==104
    assert {o['id'] for o in checklist}==set(json.loads(dev.read('v7-blocked.json')))
    for o in checklist:
        for suffix in ['-7','-8','-ink']:
            name='register/passes/'+o['id']+suffix+'.webp'
            assert site.getinfo(name).file_size>200 and site.read(name)==dev.read('public/'+name)
    assert json.loads(dev.read('checks/ply-check.json'))['files']==128
    assert len(json.loads(dev.read('checks/v8/mountains.json')))==128
    assert len(json.loads(dev.read('motion.json'))['data'])==2410
    for key in ['before/record','after/record','motion-test','overview','final','focus']:
        assert json.loads(dev.read('checks/v8/'+key+'.json'))['passed']
    assert len(json.loads(dev.read('checks/v8/sight.json')))==2705
    assert all(max(a[1] for a in view)<=.52 for view in json.loads(dev.read('checks/v8/sight.json')).values())
    assert len(contacts['samples'])==2502 and all(not t['outside'] for t in contacts['summary'].values())
    assert dev.read('山林近飞-同机位对照.html')==Path('山林近飞-同机位对照.html').read_bytes()
    assert len([n for n in site.namelist() if n.startswith('atlas/shore') and n.endswith('.gsz')])==36
    for key in ('contacts','paired','focus','ledge'):
        assert json.loads(dev.read('checks/v7/'+key+'.json'))['passed']
    for name in ['stems','stems-west','banks','shores','groups']:
        assert dev.read(name+'.txt')==Path(name+'.txt').read_bytes()
    assert dev.read('catalog.json')==Path('catalog.json').read_bytes()
    for fn in ('items.csv','items.json','review.json','review.csv'):
        assert dev.read('public/register/'+fn)==site.read('register/'+fn)
    for item in (Path('dist').rglob('*')):
        if item.is_file():
            assert site.read(item.relative_to('dist').as_posix())==item.read_bytes()
    assert {i.filename[7:]:i.CRC for i in dev.infolist() if i.filename.startswith('public/atlas/')}=={i.filename:i.CRC for i in site.infolist() if i.filename.startswith('atlas/')}
    records=json.loads(data)['items']
    assert site.getinfo('forms.html').file_size>1000
    assert len(json.loads(dev.read('mineral.json')))==256*12*3
    assert json.loads(dev.read('checks/v9/valleys.json'))['passed']
    assert dev.read('checks/v9/v8-poses.json')==dev.read('checks/v9/v9-poses.json')
    assert dev.read('checks/v9/wide-valleys.jpg')==Path('checks/v9/wide-valleys.jpg').read_bytes()
    assert dev.read('checks/v9/geometry.json')==Path('checks/v9/geometry.json').read_bytes()
    for key in ['geometry','turns','approach','inspection','plates','v9/report','v10/report']:
        assert json.loads(dev.read('checks/v10/'+key+'.json'))['passed']
    assert dev.read('checks/v10/geometry.json')==Path('checks/v10/geometry.json').read_bytes()
    assert dev.read('checks/v10/flight.jpg')==Path('checks/v10/flight.jpg').read_bytes()
    for path in ['v11-notes.md','lens.js','main.js','gorges.py','gorges.json','gestures11.mjs','zoom-pair.mjs','zoom-live.mjs','zoom-sweep.mjs','zoom-proof.mjs','clearance11.mjs','landscape11.mjs','checks/v11/proof.json','checks/v11/zoom.jpg','checks/v11/rock.jpg','checks/v11/valley.jpg']:
        assert dev.read(path)==Path(path).read_bytes()
    for key in ['gorges','approach','gestures','proof','pair','inspection','clearance','after/landscape','after/zoom']:
        assert json.loads(dev.read('checks/v11/'+key+'.json'))['passed']
    for path in ['v12-notes.md','main.js','atlas.js','renderer.js','cabinet.js','movement.glsl','motion.js','craft-worker.js','filaments.js','closeup.js','close-index.py','close-index.json','seams.py','turn12.mjs','audit12.mjs','detail12.mjs','proof12.mjs','checks/v12/proof.json','checks/v12/close.jpg','checks/v12/slopes.jpg','checks/v12/timber.jpg','checks/v12/leaf.jpg','checks/v12/source.jpg','checks/v12/angles.jpg','source12.mjs','angles12.mjs']:
        assert dev.read(path)==Path(path).read_bytes()
    import gzip
    build14=json.loads(dev.read('checks/v14/inspection.json'))
    assert build14['passed'] and build14['frontSame']==128
    extra=json.loads(dev.read('reverse14.json'))
    assert len(extra)==128
    for key,row in extra.items():
        path='relief/'+key+'.gsz'
        src=site.read(path)
        assert len(gzip.decompress(src))==16*row['count'] and src==dev.read('public/'+path)
    for path in ['main.js','atlas.js','renderer.js','motion.js','movement.glsl','pigment.glsl','closeup.js','cabinet.js','reverse14.py','falls.json','v14-notes.md','checks/v14/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes()
    for name in ['inspection','audit','runs','relief','gestures','turn','after/record','motion-test','clearance']:
        path='checks/v13/'+name+'.json'
        assert dev.read(path)==Path(path).read_bytes() and json.loads(dev.read(path))['passed'],name
    runs=json.loads(dev.read('checks/v13/runs.json'))
    assert len(runs['transitions'])==133 and len(runs['direct'])==104
    assert max(t['movement'] for t in runs['transitions'].values())<1e-4
    d13=json.loads(dev.read('checks/v13/audit.json'))
    assert len(d13['records'])==2511 and not d13['summary']['capped']
    for path in ['rock-grain.js','motion.js','pigment.glsl','renderer.js','filaments.js','main.js','atlas.js','lens.js','closeup.js','v13-notes.md','checks/v13/验收报告.html']:
        assert dev.read(path)==Path(path).read_bytes()
    def checked12(key):
        payload=json.loads(dev.read('checks/v12/'+key+'.json'))
        assert payload.get('passed'),key
        return payload
    d12=checked12('audit')
    index12={entry[0]:entry for records in json.loads(dev.read('close-index.json')).values() for entry in records}
    assert len(index12)==2511 and set(index12)==set(d12['records'])
    assert d12['summary']['capped']==[] and d12['summary']['hull']==58 and d12['summary']['animated']==2339
    assert all(r['count']>0 and r['actor']==index12[i][9] for i,r in d12['records'].items())
    assert checked12('seams')['summary']['covered']==128
    assert len(gzip.decompress(site.read('atlas/meeting.gsz')))==3456*3840
    assert any(name.startswith('assets/craft-worker-') and name.endswith('.js') for name in site.namelist())
    assert len(checked12('gestures')['tests'])==8 and len(checked12('turn')['turns'])==4
    assert len(checked12('proof')['matched'])==19
    assert checked12('clearance')['ok']==26624
    assert json.loads(dev.read('checks/v12/after-sweep.json'))['summary']['downshifts']==0
    assert checked12('inspection')['passed']
    def layersMatch(row):
        return row['detail']==sum(d12['records'][i]['count'] for i in row['sets'])
    assert all(layersMatch(row) for row in checked12('after/record')['views'].values())
    assert all(layersMatch(row) for row in json.loads(dev.read('checks/v8/after/record.json'))['shots'].values())
    for t in checked12('turn')['turns'].values():
        assert len(t)==9 and all(layersMatch(row) for row in t)
    zoom=json.loads(dev.read('checks/v11/proof.json'))['summary']
    assert zoom['current']['samples']==zoom['pre']['samples']==29064
    assert zoom['current']['downshifts']==zoom['current']['missed']==0
    assert zoom['ground']['samples']==zoom['ground']['ok']==26624 and zoom['ground']['lowest']>0
    assert zoom['gaps'][1]==0 and zoom['orbitMin'][1]>0 and zoom['fullPoses']==64
    layers=json.loads(dev.read('gorges.json'))
    assert layers==json.loads(dev.read('checks/v11/gorges.json'))['counts']
    result=json.loads(dev.read('checks/results.json'))
    assert sum(layers.values())==result['gorges'] and result['splats']==65826409+result['gorges']
    import gzip
    for name,n in layers.items():
        raw=gzip.decompress(site.read('atlas/'+name+'.gsp'))
        assert len(raw)==16*n and 0 not in raw[12*n:15*n] and 0 not in raw[3*n:4*n]
    assert site.read('passages.html')==dev.read('public/passages.html')
    summary=json.loads(dev.read('checks/v10/geometry.json'))['summary']
    assert summary['old']==json.loads(dev.read('checks/v9/geometry.json'))['summary']['new']
    assert summary['before']['p99']>summary['after']['p99']
    assert json.loads(dev.read('checks/results.json'))['summits']==summary['new']==json.loads(dev.read('checks/ply-check.json'))['gaussians']
    for path in ['README.md','v9-notes.md','v10-notes.md','brushwork.py','probes.py','peak-probes.json','atlas.js','pigment.glsl','cabinet.js','renderer.js','forms.js','forms.html','motion.js','mineral.json','valleys.py']:
        assert dev.read(path)==Path(path).read_bytes()
    for key in ['geometry','turns','before','inspection']:
        assert json.loads(dev.read('checks/v9/'+key+'.json'))['passed']
    looked=json.loads(dev.read('checks/v10/turns.json'))['views']
    mountain={o['id']:o['model'] for o in records if o['type']=='M'}
    assert len(looked)==len(mountain)==128 and all(r['count']==mountain[r['id']]['count'] and len(r['views'])==3 for r in looked)
    with archive(Path('千里江山图-128处独立山峰-3DGS-PLY.zip')) as mountains:
        offsets=json.loads(mountains.read('positions.json'))
        assert len(offsets)==128
        for x in offsets:
            k=x['id']
            assert mountain[k]['count']==x['gaussians']
            assert mountains.getinfo(x['file']).file_size>68*x['gaussians']
            for folder,face in [('v8-back','back'),('v8-side','side'),('v9-turn','side'),('v9-back','back'),('v10-turn','side'),('peaks','back'),('peaks','front'),('peaks','source')]:
                file='register/'+folder+'/'+k+'-'+face+'.webp'
                assert site.getinfo(file).file_size>300
                assert site.read(file)==dev.read('public/'+file)
    singles={o['id']:o for o in records if o['scope']=='单件' and o['type'] in 'THKBPQ'}
    objects=json.loads(ply.read('positions.json'))
    assert set(singles)=={o['id'] for o in objects}
    for obj in objects:
        ref=singles[obj['id']]
        assert ref['box']==obj['box'] and ref['confidence']==obj['confidence']
        assert obj['gaussians']<=ref['model']['count']
        assert sha256(ply.read(obj['file'])).hexdigest()==obj['sha256']
    for name in ('results','six','six-ply','small/test','flight','folio','mountain-views','v6-proof','v6-visual'):
        assert json.loads(dev.read('checks/'+name+'.json'))['passed']
    assert json.loads(dev.read('checks/package.json.txt'))['sha256']==digest(web)
    counts=Counter(o['type'] for o in singles.values())
comparison = Path("千里江山图-第二十六版-离线验收.zip")
details = read("checks/v26/report-delivery.json")
assert details["fullAcceptance"] and details["visualImages"] == 1820
with archive(comparison) as offline:
    assert offline.read("checks/v26/验收报告.html") == Path("checks/v26/验收报告.html").read_bytes()
    assert len(offline.namelist()) == details["visualImages"] + 2
stats={f.name:dict(bytes=f.stat().st_size,sha256=digest(f)) for f in [web,models,source,comparison,Path('六类物件-近景对照.html'),Path('山林近飞-同机位对照.html'),Path('千里江山图-128处独立山峰-3DGS-PLY.zip')]}
report={'edition18':build18,'edition17':build17,'edition16':build16,'edition15':inspection,'edition14':build14,'near':d13['summary'],'handoff':runs['summary'],'zoom':zoom,'mountains':summary,'counts':counts,'matched':len(singles),'files':stats,'passed':True}
report['edition19']=build19
report['edition20']=build20
report['edition21']=build21
report['edition22']=build22
report['edition23']=build23
report['edition24']=build24
report['edition25']=build25
assert all(stats[k] == v for k, v in details["files"].items())
report['edition26']=build26
Path('checks/delivery.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
