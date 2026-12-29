import sharp from 'sharp'
import fs from 'node:fs'
const ids=Object.keys(JSON.parse(fs.readFileSync("peaks.json"))).sort()
const before=process.argv[2]==='before'
const list=process.argv[3]?.split(',')||ids
const prefix='public/register/'
const groups=before?['v8-side']:['v9-back','peaks']
const width=process.argv[3]?284:136,height=Math.round(width*.741)
const cols=before?8:process.argv[3]?2:4
const n=before?64:process.argv[3]?12:32
for(let i=0;i<list.length;i+=n){
 const part=list.slice(i,i+n),frames=[]
 for(let [j,id] of part.entries()){
   let x=(j%cols)*(width*groups.length+2), y=Math.floor(j/cols)*(height+2)
   for(const [k,dir] of groups.entries()){
    const f=prefix+dir+'/M-'+id+'-back.webp'
    if(!fs.existsSync(f))continue
    const tile=await sharp(f).resize(width,height).png().toBuffer()
    frames.push({input:tile,left:x+k*width,top:y})
   }
   const text=Buffer.from('<svg width="54" height="21"><text x="2" y="15" fill="#613a23" font-family="Arial" font-size="14">'+id+'</text></svg>')
   frames.push({input:text,left:x+2,top:y+1})
 }
 await sharp({create:{width:cols*(width*groups.length+2),height:Math.ceil(part.length/cols)*(height+2),background:'#f5f1e4',channels:3}}).composite(frames).jpeg({quality:90}).toFile('checks/v10/'+process.argv[2]+i+'.jpg')
}
