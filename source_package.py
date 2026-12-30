from pathlib import Path
import zipfile, json
from contextlib import contextmanager, ExitStack
from hashlib import sha256
import sys
root=Path(__file__).resolve().parent
prior=root/'千里江山图-第十八版-工程与原卷.zip'
increment=root/'千里江山图-第二十六版-工程增量.zip'
full=root/'千里江山图-第二十六版-工程与原卷.zip'

def fingerprint(path):
    with path.open('rb') as f:
        h=sha256()
        for block in iter(lambda:f.read(2**20),b''):
            h.update(block)
        return h.hexdigest()

@contextmanager
def project_reader(path):
    """Read a full archive or an overlay on the exact verified V18 archive."""
    with ExitStack() as stack:
        current=stack.enter_context(zipfile.ZipFile(path))
        if Path(path).name!=increment.name:
            yield current
            return
        if current.comment.decode()!=fingerprint(prior):
            raise ValueError('V18 archive does not match incremental package')
        base=stack.enter_context(zipfile.ZipFile(prior))
        class Project:
            @staticmethod
            def infolist():
                return list((base.NameToInfo | current.NameToInfo).values())
            @staticmethod
            def namelist():
                return base.NameToInfo.keys() | current.NameToInfo.keys()
            @staticmethod
            def read(name):
                return (current if name in current.NameToInfo else base).read(name)
        yield Project()
def include():
    yield root/'近飞复查清单.csv'
    yield root/'LICENSE'
    yield root/'.gitignore'
    for sub in ['v26','v25','v24','v23','v22','v21','v20','v19','v18','v17','v16','v15','v14','v13','accept12']:
        for f in (root/'checks'/sub).rglob('*'):
            if sub=='v26':
                top=f.relative_to(root/'checks'/sub).parts[0]
                if top in ('v25-bundle','static') or top.startswith(('test-','trial-','check-','probe','pale-','gate-','blend-','leaf-','slip-','shelf-','facet-','trim-')):continue
                if f.name.endswith('-rapid.json') and not f.name.startswith(('old-','old2-','new-','new2-','release-','repeat-','reference-')):continue
            if sub=='v25':
                top=f.relative_to(root/'checks'/sub).parts[0]
                if top in ('v24-bundle','static') or top.startswith(('test-','trial-','check-','probe','pale-','gate-','shelf-','facet-','trim-')):continue
                if f.name.endswith('-rapid.json') and not f.name.startswith(('old-','old2-','new-','new2-','release-','repeat-','reference-')):continue
            if sub=='v24':
                top=f.relative_to(root/'checks'/sub).parts[0]
                if top in ('v23-bundle','static') or top.startswith(('test-','trial-','check-','probe','pale-','gate-')):continue
                if f.name.endswith('-rapid.json') and not f.name.startswith(('old-','old2-','new-','new2-','release-','repeat-','reference-')):continue
            if sub=='v23':
                top=f.relative_to(root/'checks'/sub).parts[0]
                if top in ('v22-bundle','static') or top.startswith(('test-','trial-','check-')):continue
                if f.name.endswith('-rapid.json') and not f.name.startswith(('old-','old2-','new-','new2-','release-','repeat-','reference-')):continue
            if sub=='v22':
                top=f.relative_to(root/'checks'/sub).parts[0]
                if top in ('v21-bundle','static') or top.startswith(('lens-','cells-','vein-','brush-','preview-','trial-')):continue
                if f.name=='original.jpg':continue
            if sub=='v21':
                if f.relative_to(root/'checks'/sub).parts[0] in ('v20-bundle','static'):continue
                if f.name.startswith(('cap','native','trial','step','test','rim','compare-')):continue
            if sub=='v20':
                if f.name=='contact21.jpg':continue
                if f.relative_to(root/'checks'/sub).parts[0]=='v19-bundle':continue
                if f.name.startswith(('trial','step','rim','test','compare-')):continue
            if sub=='v19':
                if f.relative_to(root/'checks'/sub).parts[0] in ('taper','fibre','dry','mineral','v18-bundle','first-study','updated'):continue
                if f.name.endswith('.tmp.mjs') or f.name.startswith(('compare-', 'noLip','noRings','noPigment','original','taper','fibre','dry','mineral')):continue
                if f.name.endswith('-rapid.json') and not f.name.startswith(('before','repeat','after')):continue
            if sub=='v18' and f.name.startswith(('worker-','clip-','sort-','compare-')):continue
            if sub=='v17' and f.relative_to(root/'checks'/sub).parts[0].startswith(('wash','detail','compare')):continue
            if sub=='v16' and (f.relative_to(root/'checks'/sub).parts[0] in {'test1','test2'} or f.name.startswith('compare')):continue
            if sub=='v15' and (f.relative_to(root/'checks'/sub).parts[0] in {'base','split','volume'} or f.name.startswith('compare')):continue
            if sub=='v14' and f.name=='cleanup-result.json':continue
            if sub=='v14' and f.name in ('storage.json','storage.py','清理建议.md','probe.mjs','test.jpg','start.jpg','check-delta.jpg','skyview.jpg','overview-test.jpg','fly-look.jpg','falls.jpg','last.jpg'):continue
            if f.is_file() and f.suffix in ('.mjs','.json','.jpg','.html','.py') and f.name not in ('stage.jpg','initial.jpg','grid.jpg','first-pass.json','small.jpg'):
                yield f
    for sub in ('','before','after'):
        for suffix in ('*.json','*.jpg'):
            yield from (root/'checks'/'v11'/sub).glob(suffix)
            yield from (root/'checks'/'v12'/sub).glob(suffix)
    studies=root/'checks'/'v10'
    for pattern in ['*.json','*.jpg','loft.log','lines.log','bake.log']:
        yield from studies.glob(pattern)
    for ver in ['v9','v10']:
        yield studies/ver/'report.json'
        for sample in ['0801-flank','0301-back','0405-detail','fly-0801','fly-1106','fly-1207']:
            yield studies/ver/(sample+'.png')
    for pattern in ['after*.jpg','before*.jpg','wide-*.jpg','phone-*.jpg','loft.log','bake.log','lines.log','*.json']:
        for f in (root/'checks'/'v9').glob(pattern):
            if f.name!='sample.json' and not f.name.startswith(('wide-stage','wide-base')):yield f
    for sub in ['before','after']:
        yield from (root/'checks'/'v8'/sub).glob('*.jpg')
        yield root/'checks'/'v8'/sub/'record.json'
    for name in ['sight','earth','neighbours','mountains','motion','motion-test','feet','overview','focus','final']:
        yield root/'checks'/'v8'/(name+'.json')
    for pattern in ['panel*.jpg','*-one.jpg','*-two.jpg','angles-*.jpg','palettes.jpg','mobile*.jpg','wide*.jpg','*-stop.jpg','*-stay.jpg']:
        yield from (root/'checks'/'v8').glob(pattern)
    yield root/'checks'/'v8'/'peaks.log'
    for name in ['stems','stems-west','banks','groups','shores','trunk-review']:
        yield root/(name+'.txt')
    yield from (root/'checks'/'small').glob('*.jpg')
    yield from (root/'checks'/'v6').glob('*.jpg')
    yield from (root/'checks'/'v7').glob('*.jpg')
    for name in ['anchors','contacts','paired','sight','shore','focus','ledge','feet']:
        yield root/'checks'/'v7'/(name+'.json')
    yield root/'checks'/'v6'/'cuts.json'
    for name in ['tree','B-0503','B-0607','H-0880','P-1049','T-0144','T-0302-34']:
        yield root/'checks'/('v6-'+name+'.jpg')
    for name in ['small/test.json','six.json','six-ply.json','objects-build.txt','v6-report.json','v6-proof.json','v6-visual.json','v6-desk.jpg','v6-phone.jpg']:
        yield root/'checks'/name
    yield from [p for p in root.iterdir() if p.is_file() and p.suffix in ['.md','.html','.js','.glsl','.css','.json','.py','.mjs']]
    yield from [p for p in (root/'public').rglob('*') if p.is_file()]
    yield from (root/'reference').glob('*.jpg')
    for n in ['compare.json','results.json','package.json.txt','home.jpg','bridge-side.jpg','bridge-back.jpg','phone.jpg','phone-peak.jpg','landscape.jpg','static-orbit.jpg','static-fly.jpg','static-raw.jpg']:
        yield root/'checks'/n
    yield from (root/'checks').glob('raw-*.png')
    yield from (root/'checks').glob('folio-*.jpg')
    for name in ['mountain-views.json','summit-proof.json','mountain-build.txt','base3/compare.json','base3/results.json']:
        yield root/'checks'/name
    for name in ['index','mobile-index','mobile-fly','mobile-back','entry','gallery-back','0801-front','0801-side','0801-back','inplace','fly','back','side','rock','last']:
        yield root/'checks'/'summits'/(name+'.jpg')
    for name in ['register.json','folio.json','compare-v2.json','ply-check.json']:
        yield root/'checks'/name
    for sub in ['before','after']:
        yield from (root/'checks'/sub).glob("*.jpg")
        yield root/'checks'/sub/'poses.json'
    for n in ['archive/compare.json','near-menu.jpg','near-phone.jpg','flight.json','comparison.jpg','proof.json','static-eaves.jpg','static-cabin.jpg','static-peak.jpg']:
        yield root/'checks'/n
def write(delta=False):
    f=increment if delta else full
    files=list(include())
    if delta:
        with zipfile.ZipFile(prior) as base:
            names={p.relative_to(root).as_posix():p for p in files}
            if base.NameToInfo.keys() - names.keys():
                raise ValueError('An overlay cannot express a removed file')
            files=[p for name,p in names.items() if name not in base.NameToInfo or
                   p.stat().st_size!=base.getinfo(name).file_size or p.read_bytes()!=base.read(name)]
    with zipfile.ZipFile(f,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        if delta:z.comment=fingerprint(prior).encode()
        for p in files:
            z.write(p,p.relative_to(root),compress_type=zipfile.ZIP_STORED if p.suffix in ('.gsp','.jpg','.png') else zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(f) as z:
        assert z.testzip() is None
        assert len(z.namelist())==len(files)
    with project_reader(f) as z:
        assert json.loads(z.read('checks/results.json'))['passed']
        for name in ('inspection','offline','dolly','cells','recovery','before-turn','after-turn','before-motion/data','after-motion/data','burst','after-solo/data','after-orbit/data','texture','after/slopes','flight','flow','gestures','macro','runs','clearance','fallback','heights','models','field','nibs','release-rapid','old-falls-rapid','release-falls-rapid','reference-falls-rapid','repeat-falls-rapid','new-pair-rapid','new2-pair-rapid','old-pair-rapid','old2-pair-rapid'):
            assert json.loads(z.read(f'checks/v26/{name}.json'))['passed'],name
        for label in ('old','new'):
            for repeat in range(1,5):
                assert json.loads(z.read(f'checks/v26/{label}-reverse{repeat}-rapid.json'))['passed']
        for name in ('inspection','offline','dolly','cells','recovery','before-motion/data','after-motion/data','burst','after-solo/data','after-orbit/data','texture','after/slopes','flight','flow','gestures','macro','runs','clearance','fallback','heights','models','field','nibs','release-rapid','old-falls-rapid','release-falls-rapid','reference-falls-rapid','repeat-falls-rapid','new-pair-rapid','new2-pair-rapid','old-pair-rapid','old2-pair-rapid'):
            assert json.loads(z.read(f'checks/v25/{name}.json'))['passed'],name
        for name in ('inspection','offline','dolly','cells','recovery','before-motion/data','after-motion/data','burst','after-solo/data','after-orbit/data','texture','after/slopes','flight','flow','gestures','macro','runs','clearance','fallback','heights','models','field','nibs','release-rapid','old-falls-rapid','release-falls-rapid','reference-falls-rapid','repeat-falls-rapid','new-pair-rapid','new2-pair-rapid','old-pair-rapid','old2-pair-rapid'):
            assert json.loads(z.read(f'checks/v24/{name}.json'))['passed'],name
        for name in ('inspection','offline','dolly','cells','recovery','after-solo/data','after-orbit/data','texture','after/slopes','flight','flow','gestures','macro','runs','clearance','fallback','heights','models','field','nibs','release-rapid','old-falls-rapid','release-falls-rapid','reference-falls-rapid','repeat-falls-rapid','new-pair-rapid','new2-pair-rapid','old-pair-rapid','old2-pair-rapid'):
            assert json.loads(z.read(f'checks/v23/{name}.json'))['passed'],name
        for name in ('inspection','offline','dolly','cells','recovery','before-solo/data','before-orbit/data','after-solo/data','after-orbit/data','texture','after/slopes','gestures','macro','runs','clearance','fallback','heights','release-rapid','release-falls-rapid','reference-falls-rapid','repeat-falls-rapid','new-pair-rapid','new2-pair-rapid','old-pair-rapid','old2-pair-rapid'):
            assert json.loads(z.read(f'checks/v22/{name}.json'))['passed'],name
        for name in ['inspection','offline','geometry','flow','texture','macro','heights','models','water/data','runs','after/slopes','gestures','clearance','release-rapid','release-heavy-rapid','release2-heavy-rapid','release-falls-rapid']:
            for ver in ('v20','v21'):
                assert json.loads(z.read(f'checks/{ver}/'+name+'.json'))['passed'],name
        for name in ('new-orbit','old-orbit','field','nibs','fallback','mobile'):
            assert json.loads(z.read(f'checks/v21/{name}.json'))['passed'],name
        for name in ['inspection','offline','field','lines','fallback','nibs','texture','macro','heights','models','water/data','runs','after/slopes','repeat-rapid','repeat-heavy-rapid','after-rapid','after-heavy-rapid','gestures','clearance']:
            assert json.loads(z.read('checks/v19/'+name+'.json'))['passed'],name
        for name in ['inspection','offline','field','records','fallback','nibs','texture','macro','heights','models','water/data','runs','after/slopes','repeat-rapid','repeat-heavy-rapid','after-rapid','after-heavy-rapid','gestures','clearance']:
            assert json.loads(z.read('checks/v18/'+name+'.json'))['passed'],name
        for name in ['inspection','offline','field','palette','switch','nibs','texture','macro','heights','models','water/data','runs','before/slopes','after/slopes','repeat-rapid','after-rapid','gestures','clearance']:
            assert json.loads(z.read('checks/v17/'+name+'.json'))['passed'],name
        for name in ['inspection','offline','strata','field','palette','switch','nibs','texture','macro','heights','models','water/data','runs','after/slopes','repeat-rapid','after-rapid','gestures','clearance']:
            assert json.loads(z.read('checks/v16/'+name+'.json'))['passed'],name
        for name in ['inspection','nibs','texture','macro','heights','models','water/data','runs','after/slopes','after-rapid','gestures','clearance']:
            assert json.loads(z.read('checks/v15/'+name+'.json'))['passed'],name
        for name in ['inspection','heights','models','water/data','runs','after/slopes','after-rapid']:
            assert json.loads(z.read('checks/v14/'+name+'.json'))['passed'],name
        for name in ['inspection','audit','clearance','runs','relief','after/record','turn','gestures','motion-test']:
            assert json.loads(z.read('checks/v13/'+name+'.json'))['passed'],name
        for key in ['audit','gestures','proof','seams','before/record','after/record','inspection','clearance','turn']:
            assert json.loads(z.read('checks/v12/'+key+'.json'))['passed']
        for key in ['gorges','approach','gestures','proof','pair','inspection','clearance','after/landscape','after/zoom']:
            assert json.loads(z.read('checks/v11/'+key+'.json'))['passed']
        for key in ['geometry','turns','approach','inspection','plates','v9/report','v10/report']:
            assert json.loads(z.read('checks/v10/'+key+'.json'))['passed']
        for key in ['geometry','before','turns','inspection']:
            assert json.loads(z.read('checks/v9/'+key+'.json'))['passed']
        for report in ('six','six-ply','small/test','flight','folio','v6-proof','v6-visual','v7/contacts','v7/paired','v7/focus','v8/before/record','v8/after/record','v8/overview','v8/motion-test'):
            assert json.loads(z.read('checks/'+report+'.json'))['passed']
        assert json.loads(z.read('checks/six.json'))['single']==json.loads(z.read('checks/six-ply.json'))['count']
        assert len(json.loads(z.read('peaks.json')))==128
        assert json.loads(z.read('checks/summit-proof.json'))['passed']
        assert json.loads(z.read('checks/mountain-views.json'))['passed']
    print(len(files),'files,',f.stat().st_size,'bytes')
if __name__=='__main__':write('--incremental' in sys.argv)
