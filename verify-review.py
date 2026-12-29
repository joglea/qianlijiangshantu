"""Check every decision, every group cross-reference, old and new 3DGS inventory."""
import csv,json,hashlib,zipfile
from collections import Counter
from pathlib import Path
def load(p):return json.loads(Path(p).read_text(encoding='utf8'))
old=load('v5-pending.json')
data=load('public/register/items.json')
review=load('public/register/review.json')
sha=hashlib.sha256(Path('reference/scroll.jpg').read_bytes()).hexdigest()
assert old['sha256']==data['sha256']==review['sha256']==sha
before={o['id']:o for o in old['records']}
after={o['id']:o for o in data['items']}
fixed={o['id']:o for o in review['rows'] if o['status']!='补录'}
extra={o['id']:o for o in review['rows'] if o['status']=='补录'}
assert len(fixed)==len(before)==1241 and set(before)==set(fixed)
assert not set(extra).intersection(fixed) and len(fixed)+len(extra)==len(review['rows'])
assert Counter(r['status'] for r in fixed.values())==review['total']
assert sum(review['trees'].values())==1209
assert all(fixed[uid]['status']=='待辨' for uid in after if after[uid]['confidence']=='待辨')
assert Counter(o['id'][0] for o in extra.values())==review['added']
with open('public/register/review.csv',encoding='utf-8-sig',newline='') as f:
    rows=list(csv.reader(f))
assert len(rows)==len(review['rows'])+1 and all(len(r)==len(rows[0]) for r in rows)
for r,d in zip(rows[1:],review['rows']):
    uid=d['id'];status=d['status'];match=d.get('match')
    assert r[2]==status and r[3]==(match or '') and r[4]==d['reason'] and d['reason']
    if uid in before:
        assert r[0]==uid and d['old']==before[uid]['box'] and d['was']==before[uid].get('stem')
    if status in ('删除','改类','合并'):
        assert uid not in after and match!=uid
    else:assert match==uid
    if match:
        assert after[match]['box']==d['box'] and after[match]['model']['count']>0
        assert after[match].get('stem')==d.get('stem')
        if status=='待辨':assert after[match]['model']['key'].startswith('budT')
        else:assert after[match]['confidence']=='可辨'
    else:assert status=='删除'
with zipfile.ZipFile('千里江山图-六类独立物件-3DGS-PLY.zip') as z:
    assert z.read('复核明细.csv')==Path('public/register/review.csv').read_bytes()
    ids={o['id'] for o in json.loads(z.read('positions.json'))}
    assert ids=={uid for uid,o in after.items() if o['type'] in 'THKBPQ' and o['scope']=='单件'}
for u in ('B-0203','Q-0802'):assert u not in ids
assert len([o for o in after.values() if o.get('parent')=='H-0880'])==4
assert len([o for o in after.values() if o.get('parent')=='B-0503'])==2
models=load('catalog.json')
active={m[0] for m in models}|{'draft'+m[0] for m in models if len(m)>4}
for file in Path('public/atlas').glob('*.gsp'):
    if file.stem.startswith(('penT','bud','penH','penB','penQ','draftpen','draftbud')):assert file.stem in active,file
assert len([s for s in active if s.startswith('budT')])==review['total']['待辨']
report=dict(before=len(before),reviewed=len(fixed),byDecision=review['total'],byTree=review['trees'],added=review['added'],matchedModels=len(ids),passed=True)
Path('checks/v6-proof.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
