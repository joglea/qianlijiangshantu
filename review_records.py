"""Permanent crosswalk from the fifth survey to the inspected scan.
All measurements are in original image pixels, not thumbnail or world units."""
from pathlib import Path
from collections import Counter,defaultdict
import csv,json,hashlib
import numpy as np
from measure import row,stem,bounds,lines,window,img
base=json.loads(Path('v5-pending.json').read_text(encoding='utf8'))
pending={o['id']:o for o in base['records']}
crew={
'P-1041':([6762,1344,9,12],'左侧船舷上方可见头部和浅衣'),
'P-1042':([6805,1343,11,12],'右端浅衣和深色头部与船缘分离'),
'P-1043':([6935,1220,10,12],'左端小人倚近船尾，原框向右偏'),
'P-1044':([6972,1215,11,11],'翘起的船头内有深色头部和白色上衣'),
'P-1045':([8029,1333,11,15],'左端人物紧邻岸石，白衣在原框左侧'),
'P-1046':([8067,1339,10,13],'右端立姿人物有清晰的头肩与浅衣'),
'P-1047':([9407,1357,10,12],'船左站立者头肩清楚'),
'P-1048':([9452,1357,10,12],'右端有弯身浅衣人，衣褶与船首分离')}
# parent, id, pixel box, deck height, deck z, scale, crouch
added_people=[
 ('B-1003','P-1049',[6783,1350,8,7],.98,231.54,.75,.63),
 ('B-1008','P-1050',[8200,1338,10,15],.66,223.55,.94,1),
 ('B-1101','P-1151',[6343,1487,9,13],2.06,362.55,.91,1),
 ('B-1101','P-1152',[6391,1490,8,10],2.04,363.4,.72,.70),
 ('B-1101','P-1153',[6382,1492,8,9],2.04,363.4,.72,.68),
 ('B-1101','P-1154',[6450,1480,11,15],1.98,361.85,.95,1),
 ('B-1102','P-1155',[6215,1485,9,13],1.59,350.68,.86,1),
 ('B-1102','P-1156',[6228,1485,9,13],1.59,350.72,.89,.92)]
notes={
'b':'枝杈或冠部短线，未见独立落地的主干',
'd':'与邻近树干上下连通或重复标记',
'f':'线条接在屋檐、围栏、柱脚或桥面上',
's':'竖纹随山石、坡面或岸水延续，未见独立树形',
'u':'局部墨线被遮断，树冠与根部无法可靠配对',
'k':'按下段主干与上部分枝的对应关系重定根部与树高'}
others={
 '0101-27':('u','卷端残墨与坡石相连，树形不完整'),
 '0105-23':('d','右端无新主干，与前一棵树冠重叠'),
 '0101-20':('u','远树轮廓可见，竖干与两侧墨点难拆分'),
 '0101-13':('u','树丛中有断续竖纹，未见清楚的树根'),
 '0101-01':('u','仅见稀疏冠点，未见落地树干'),
 '0105-01':('k','左侧细干在较粗主干旁独立落地',[38827,1436,61,1]),
 '0106-19':('u','峰顶树冠与岩线相接，株数难定'),
 '0106-11':('u','枝条跨过山脊，根部位置不清'),
 '0106-04':('d','与左侧枯干共享根部'),
 '0116-23':('b','右侧细线是伸出的侧枝'),
 '0115-15':('d','最右树梢经斜枝连到已标主干'),
 '0202-24':('u','斜坡竖纹可疑，上端被遮挡'),
 '0208-11':('b','树梢伸向坡壁，未见另一树干'),
 '0209-10':('d','对应前一棵树前方的同一主干'),
 '0201-25':('b','末端是斜树的分叉'),
 '0301-18':('u','浅色竖笔与小道、坡面叠合'),
 '0508-19':('u','冠状点染与底部隔开，株数不明'),
 '0603-01':('u','临水斜枝与山脚相连，树根不明'),
 '0705-02':('k','岭脚有两条相邻细干，补足上部树冠',[16783,1282,28,0]),
 '0705-01':('k','最左一根在岩坡上单独收笔',[16777,1280,23,-3])}

def trace_root(x,y,h,lean):
    # Align within three native pixels of the visually marked point only if
    # the flank contrast persists up the lower bole.
    x,y,h,lean=map(round,(x,y,h,lean))
    offs=np.arange(-3,4)
    t=np.arange(1,max(6,int(h*.33)))
    a=x+np.rint(t*lean/h).astype(int)[:,None]+offs
    b=np.maximum(0,y-t)[:,None]
    def Y(u):return img[b,a+u].astype(float)@np.array([.37,.53,.10])
    k=max(3,min(round(h*.06),6))
    score=np.minimum(Y(-k),Y(k))-Y(0)
    merit=np.mean(np.clip(score,-15,34),0)-abs(offs)*1.9
    j=np.argmax(merit)
    dx=int(offs[j]) if merit[j]>5 else 0
    return x+dx,y,h,lean-dx

def inspect_set(items,groups):
    by={o['id']:o for o in items}
    audit={};pool=[];areas={}
    def mark(uid,status,reason,repl=None):
        assert uid not in audit and uid in pending,uid
        old=pending[uid]
        audit[uid]=dict(id=uid,status=status,reason=reason,old=old['box'],was=old.get('stem'),match=repl)
    def add(o):
        assert o['id'] not in by
        by[o['id']]=o;items.append(o)
        return o
    def discard(uid):
        o=by.pop(uid);items.remove(o)
        return o
    for i,*regions in lines('banks'):
        offset,k=window(int(i))
        for j,s in enumerate(regions,41):
            x,y,w,h=map(int,s.split(','))
            areas[i+str(j)]=(round(offset+x*k),round(y*k))
    scanned=set()
    for code,*tokens in lines('trunk-review'):
        assert code not in scanned
        scanned.add(code)
        split=tokens.index('|') if '|' in tokens else len(tokens)
        verdict=''.join(tokens[:split])
        prefix='T-'+code
        originals=sorted(uid for uid in pending if uid.startswith(prefix))
        assert len(verdict)==len(originals),(code,verdict,len(originals))
        coords={};missing=[]
        for token in tokens[split+1:]:
            i,p=token.split(':')
            u,v,h,l=(list(map(int,p.split('/')))+[0])[:4]
            X,Y=areas[code]
            xyz=trace_root(X+u,Y+v,h,l)
            if i=='+':missing.append(xyz)
            else:coords[int(i)]=xyz
        assert sorted(coords)==[n for n,c in enumerate(verdict,1) if c=='k'],code
        for j,(uid,c) in enumerate(zip(originals,verdict),1):
            if c=='k':pool.append((0,prefix,uid,coords[j]))
            elif c=='u':
                a=pending[uid];x,y,l=a['stem']
                pool.append((2,prefix,uid,(x,y,a['box'][3],l)))
            else:mark(uid,'删除',notes[c])
        for j,p in enumerate(missing,1):pool.append((1,prefix,prefix+f'-A{j:02}',p))
    assert scanned==set(areas)
    for code,(v,reason,*pos) in others.items():
        uid='T-'+code
        original=discard(uid)
        group=original['parent']
        groups[group].remove(original)
        if v=='k':
            o=add(stem(uid,original['name'],*pos[0],group))
            o['basis']='原卷复核'
            groups[group].append(o);mark(uid,'校正',reason)
        elif v=='u':
            original.pop('parent')
            original['basis']='遮挡待辨'
            groups[uid]=[add(original)]
            mark(uid,'待辨',reason)
        else:mark(uid,'删除',reason)
    # Preserve reviewed ids on overlap. No automatically proposed trunk can
    # overwrite a confidently measured one in a neighbouring review strip.
    fixed=[];crowns=defaultdict(list)
    for o in items:
        if o['type']!='T' or o['scope']!='单件' or o['confidence']=='待辨':continue
        x,y,w,h=o['box']
        u,v,l=o.get('stem',[x+w/2,y+h,0])
        fixed.append((u,v,h,o['id']))
    skip=[]
    for priority,prefix,uid,(x,y,h,lean) in sorted(pool,key=lambda p:p[0]):
        near=next((n for u,v,H,n in fixed if abs(x-u)<=max(2,min(6,min(h,H)*.056)) and abs(y-v)<=max(5,min(h,H)*.17)),None)
        if near:
            if not priority==1:mark(uid,'合并','根部与相邻标记重合，保留同一棵树',near)
            skip.append((uid,near))
            continue
        unresolved=priority==2
        label={'0':'林木复核','1':'补录树木','2':'林木待辨'}[str(priority)]
        o=stem(uid,label+' · '+uid.split('-')[-1],x,y,h,lean,None,unresolved)
        o['basis']=['原卷复核','原卷补录','遮挡待辨'][priority]
        if priority==0:mark(uid,'校正',notes['k'])
        if unresolved:
            mark(uid,'待辨',notes['u'])
            groups[uid]=[add(o)]
        else:
            fixed.append((x,y,h,uid));crowns[prefix].append(add(o))
    for prefix,kids in crowns.items():
        if len(kids)>1 and prefix not in by and prefix not in pending:
            a=add(row(prefix,'林木复核 · '+prefix[-2:],bounds(kids),'逐株复核'))
            a['scope']='群组'
            for o in kids:o['parent']=prefix
            groups[prefix]=kids
        else:
            for o in kids:groups[o['id']]=[o]
    print('Merged overlaps',skip)
    for uid in ('Q-0802','B-0203'):
        discard(uid);del groups[uid]
    mark('B-0203','删除','墨点沿远岸延伸，缺少船舷、首尾及独立水线')
    mark('Q-0802','改类','屋脊与立柱位于连续陆岸，未见跨水桥面','H-0880')
    houses=[]
    for j,box in enumerate([[13991,1170,27,16],[14011,1171,33,16],[14038,1168,23,17],[14060,1160,29,17]],1):
        o=add(row(f'H-0880-{j:02}','岸上村舍 · '+str(j),box,'分檐补录',False,'H-0880'))
        o['yaw']=[9,-5,12,7][j-1]
        houses.append(o)
    a=add(row('H-0880','溪口村舍',bounds(houses),'分檐补录'))
    a['scope']='群组';groups[a['id']]=houses
    for uid,box,reason in [('B-0503',[24463,1447,80,23],'两端上翘，船中有两个人影及连续舷线'),('B-0607',[20777,1012,63,15],'细长水线与中段篷顶清楚，改为带篷小舟')]:
        o=by[uid];o.update(row(uid,'双人小舟' if uid=='B-0503' else '远岸篷舟',box,'原卷复核'))
        mark(uid,'校正',reason)
    for uid,(box,reason) in crew.items():mark(uid,'校正',reason)
    assert len(audit)==len(pending)==1241
    return audit

def publish_review(audit,data):
    assert data['sha256']==base['sha256']
    by={o['id']:o for o in data['items']}
    for uid,h in audit.items():
        retained=h['status'] in ('校正','待辨')
        assert retained==(uid in by),uid
        if retained:h.update(match=uid)
        target=by.get(h.get('match'))
        if target:
            h['box']=target['box'];h['stem']=target.get('stem')
        if h['status']=='合并':assert target is not None
    new=[dict(id=o['id'],status='补录',match=o['id'],old=None,box=o['box'],stem=o.get('stem'),reason=o.get('evidence') or
              {'T':'逐干补读，按原画根部和可见分枝定位','H':'据屋脊、檐口与柱列分栋','P':'原船舷上另见独立人物轮廓'}[o['type']])
         for o in data['items'] if o['scope']=='单件' and o.get('basis') in ('原卷补录','分檐补录','舟中补录')]
    report=dict(sha256=data['sha256'],reviewed=len(audit),total=Counter(o['status'] for o in audit.values()),
                trees=Counter(o['status'] for k,o in audit.items() if pending[k]['basis']=='墨线候选'),added=Counter(o['id'][0] for o in new))
    rows=sorted(audit.values(),key=lambda a:a['id'])+new
    dest=Path('public/register')
    (dest/'review.json').write_text(json.dumps(dict(**report,rows=rows),ensure_ascii=False,separators=(',',':')),encoding='utf8')
    with (dest/'review.csv').open('w',encoding='utf-8-sig',newline='') as file:
        w=csv.writer(file)
        w.writerow('原编号 原类别 处理 现编号 依据 旧框左 旧框上 旧宽 旧高 新框左 新框上 新宽 新高 旧根X 旧根Y 旧冠偏移 新根X 新根Y 新冠偏移 上轮结论'.split())
        for o in rows:
            old=pending.get(o['id'],{})
            w.writerow([old.get('id',''),old.get('name',''),o['status'],o.get('match'),o['reason'],*(o.get('old') or ['']*4),
                        *(o.get('box') or ['']*4),*(o.get('was') or ['']*3),*(o.get('stem') or ['']*3),o.get('previous','')])
    Path('checks/v6-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(report)
