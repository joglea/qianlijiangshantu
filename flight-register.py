"""Export measured sightline and root checks with links back to the actual scene."""
from pathlib import Path
from collections import Counter
import csv,json
def read(path):return json.loads(Path(path).read_text(encoding='utf8'))
items={o['id']:o for o in read('public/register/items.json')['items']}
s=read('checks/v8/sight.json')
old=read('checks/v7/sight.json')
batch=read('v7-blocked.json')
view=read('sightlines.json')
contacts=read('checks/v7/contacts.json')
assert set(s)=={id for id,o in items.items() if o['scope']=='单件' and o['type'] in 'HTK'}
assert all(pair[i][1]<=.52 for pair in s.values() for i in (0,1))
assert all(s[uid][i][1]<old[uid][i][1] for uid in batch for i in (0,1))
root='http://127.0.0.1:4190/'
def key(id):return max(q[1] for q in s[id])
def risk(id):
    return ('横竖屏' if min(q[1] for q in s[id])>.52 else '横屏' if s[id][0][1]>.52 else '竖屏') if key(id)>.52 else ''
counts=Counter(map(risk,s))
with open('近飞复查清单.csv','w',encoding='utf-8-sig',newline='') as f:
    out=csv.writer(f)
    out.writerow(['物件编号','类别','原画判读','遮挡评分高于0.52的视角','第七版横屏','本版横屏','第七版竖屏','本版竖屏','使用定制机位','原画框X','原画框Y','框宽','框高','基础地表编号','原落点到地表中心距离','调整后中心距离','追加连接结构','近飞入口','单独环看','原卷定位','104件对照页'])
    for id in sorted(s,key=lambda id:(0 if id in batch else 1,-key(id),id)):
        o=items[id];a=o.get('seat',{});extra=id in contacts['supportSigma']
        out.writerow([id,dict(T='树木',H='房屋',K='石头')[o['type']],o['confidence'],risk(id),old[id][0][1],s[id][0][1],old[id][1][1],s[id][1][1],'是' if id in view else '',*o['box'],a.get('source',''),a.get('before',''),a.get('after',''),'是' if extra else '',root+'?item='+id+'&view=fly&angle=close',root+'folio.html?solo#'+id,root+'folio.html#'+id,root+'passages.html#'+id if id in batch else ''])
print(len(s),len(view),counts)
