"""Refresh the mountain inventory without changing any neighbouring object."""
from register import write_register
from contact import read
from pathlib import Path
import json
def update():
    peaks=read('peaks.json')
    books=[(Path('public/register/items.json'),Path('components.json'))]
    if Path('checks/base4/items.json').is_file():
        books.append((Path('checks/base4/items.json'),Path('checks/base4/components.json')))
    for book,parts in books:
        data=read(book);idx=read(parts)
        count=0
        for o in data['items']:
            if o['type']!='M':continue
            m=peaks[o['id'][2:]]
            assert o['ref']==m['key']+'.M1'
            idx[o['ref']]=o['model']=m
            o['world']=m['center']
            w,h,d=m['size']
            o['field']=round(max(12,w*.99,h*1.48,d*1.18),2)
            count+=1
        assert count==128
        if book.parts[0]=='public':write_register(data)
        else:book.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
        parts.write_text(json.dumps(idx,indent=1))
    print(count,'mountain bindings')
if __name__=='__main__':update()
