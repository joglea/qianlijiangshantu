"""22 remaining tree candidates, read against the wider scan and neighbouring roots.
Numbers for adjusted stems are (native x, root y, visible height, lean)."""
decisions={
'0101-01':('待辨','山脊最左的墨点未与可见树干接通，可能是低矮枝叶。'),
'0101-13':('待辨','前后两棵之间有短竖笔，上端与整排树冠相连，无法确定是否独立。'),
'0101-20':('待辨','斜坡边缘与上排树根重合，浅墨只留下断续的枝影。'),
'0101-27':('合并','卷边右倾的长枝向左回接第 26 株，末端墨点下没有第二个落点。','T-0101-26'),
'0106-11':('删除','山脊弯枝下方露出连续的浅青坡线，旧点落在两树之间的空隙。'),
'0106-19':('待辨','最后一团密叶与蓝色岩脊相接，独立主干不可分。'),
'0142-08':('删除','纵向深色边界随两片山色延伸至屋旁，缺少树干分叉。'),
'0147-04':('校正','蓝岩上缘露出独立深色细干，右侧一干的根部明显更高。',[38129,1294,42,0]),
'0202-24':('校正','斜坡上端的竖干接入上方树冠，旧框向下落在青色坡面。',[36522,1381,51,-3]),
'0301-18':('待辨','村舍下方有细竖笔，但上半段与田埂相交，缺少独立树冠。'),
'0343-01':('待辨','最后一排树后有断续墨点，山壁遮住下段，无法与第 2 株分开。'),
'0352-13':('待辨','远林内部竖纹与淡蓝色底纹相叠，未见清楚的下端。'),
'0352-18':('删除','旧框落在高低两排密林之间的草坡，上排树干止于框上方。'),
'0352-19':('待辨','右侧屋舍前有许多并行细纹，无法稳定判断竹木根数。'),
'0352-23':('合并','沿斜向细干向上追踪，与第 22 株标记在同一条墨线上。','T-0352-22'),
'0508-19':('待辨','树冠位于绿色坡脊之后，下段受坡面遮挡，无法确定主干位置。'),
'0603-01':('删除','水上悬枝向右接回青色崖壁，旧落点在水面上，未见竖直主干。'),
'0742-04':('校正','靠岸一排中可辨细干止于岸线，前排较粗树干继续向下延伸。',[17109,1312,37,1]),
'0843-06':('待辨','河岸上只有一片连冠，与后排树影无法逐干对应。'),
'0847-03':('校正','沿山脊可见向下伸出的细干，和右侧较高处的小树分离。',[14347,830,23,-2]),
'0847-05':('合并','旧根与补录 A06 仅差约 3 像素，放宽视野后可见二者共用一根主干。','T-0847-A06'),
'0853-03':('待辨','山坳转角的点叶与岩纹交叠，向两侧均未找到可靠根部。')
}
def apply(items,groups,audit,stem,bounds,row):
    ids={'T-'+key for key in decisions}
    assert ids=={uid for uid,r in audit.items() if r['status']=='待辨'}
    index={o['id']:o for o in items}
    for code,(status,why,*payload) in decisions.items():
        uid='T-'+code
        r=audit[uid]
        r.update(status=status,reason=why,previous='待辨')
        if status=='待辨':continue
        old=index[uid]
        items.remove(old);del groups[uid]
        if status=='校正':
            parent=uid[:6]
            family=groups.get(parent)
            assert family and index[parent]['scope']=='群组',uid
            o=stem(uid,index[parent]['name']+' · '+uid[-2:],*payload[0],parent)
            o['basis']='原卷复核'
            family.append(o);items.append(o)
            group=index[parent]
            group.update(row(parent,group['name'],bounds(family),'逐株复核'));group['scope']='群组'
        if status=='合并':
            assert index[payload[0]]['confidence']=='可辨'
            r['match']=payload[0]
