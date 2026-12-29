import {chromium} from 'playwright'
import fs from 'node:fs'
import sharp from 'sharp'
import {gunzipSync} from 'node:zlib'
const items=JSON.parse(fs.readFileSync('public/register/items.json')).items
const hmap=new Uint16Array(new Uint8Array(gunzipSync(fs.readFileSync('public/atlas/ground.gsz'))).buffer)
function floor(x,z){
 const u=(x-576)*.25,v=(z+800)*.25,i=Math.floor(u),j=Math.floor(v),k=i+3456*j,a=u-i,b=v-j
 return ((hmap[k]*(1-a)+hmap[k+1]*a)*(1-b)+(hmap[k+3456]*(1-a)+hmap[k+3457]*a)*b)/32
}
const b=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist']})
try{
const p=await b.newPage({viewport:{width:480,height:300}})
await p.goto('http://127.0.0.1:4190/?review')
await p.waitForSelector('#loading',{state:'hidden'})
await p.keyboard.press('h')
await p.keyboard.press('m')
for(let id of process.argv.slice(2)){
const o=items.find(o=>o.id===id)
const [x,y,z]=o.world,[w,h,d]=o.model.size,thumbs=[]
for(let i=0;i<18;i++){
 const yaw=(i%9)*40-160,tilt=i<9?21:50
 const a=yaw*Math.PI/180,b=tilt*Math.PI/180
 const dep=d*Math.abs(Math.cos(a))+w*Math.abs(Math.sin(a))
 const span=Math.max((h+Math.sin(b)*dep*.76)*1.23,(w*Math.abs(Math.cos(a))+d*Math.abs(Math.sin(a)))/1.6*1.09)
 const dist=span*1.47+dep*.27
 const height=Math.max(Math.tan(b)*dist,floor(x+Math.sin(a)*dist,z+Math.cos(a)*dist)+Math.min(3.6,Math.max(1,h*.09))-y)
 const pitch=Math.atan2(height,dist), real=span*(1+.36*(pitch-b))
 await p.evaluate(args=>window.aim(args),[x,y,z,real,yaw,pitch*180/Math.PI,Math.hypot(height,dist)/real])
 await p.waitForFunction(a=>window.review().target[0]===a[0] && Math.abs(window.review().yaw-a[1])<.00001 && !window.review().missing,[x,a])
 await p.waitForTimeout(290)
 const img=await sharp(await p.screenshot()).resize(250,156).png().toBuffer()
 thumbs.push({left:(i%6)*250,top:Math.floor(i/6)*156,input:img})
}
await sharp({create:{width:1500,height:468,channels:3,background:'#eee'}}).composite(thumbs).jpeg().toFile('checks/v8/angles-'+id+'.jpg')
console.log(id)
}
}finally{await b.close()}
