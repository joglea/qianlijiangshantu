import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
const b=await chromium.launch({channel:"chromium",args:['--enable-gpu','--ignore-gpu-blocklist']})
const report={}
try{
 const p=await b.newPage({viewport:{width:1100,height:870}})
 await p.goto(pathToFileURL('近观对照.html').href)
 for(const btn of await p.locator("button").all()){
   await btn.click()
   await p.evaluate(async()=>Promise.all([...document.querySelectorAll('img')].map(i=>i.decode())))
   assert(await p.evaluate(()=>[...document.images].every(i=>i.naturalWidth===1152&&i.naturalHeight===720)))
 }
 await p.locator('button').first().click()
 await p.locator('input').focus()
 await p.keyboard.press('ArrowRight')
 assert.equal(await p.locator('input').inputValue(),'43')
 await p.screenshot({path:'checks/comparison.jpg',quality:93})
 report.cameras=await p.locator('button').count()
 await p.goto('http://127.0.0.1:4190/?review&focus=peak')
 await p.waitForSelector('#loading',{state:'hidden',timeout:20000})
 await p.evaluate(()=>window.aim([5800,300,-238,48,0,23]))
 await p.waitForTimeout(480)
 await p.keyboard.press('f')
 await p.waitForTimeout(260)
 await p.keyboard.down('Shift')
 await p.keyboard.down('q')
 await p.waitForTimeout(1200)
 await p.keyboard.up('q')
 await p.keyboard.up('Shift')
 const s=await p.evaluate(()=>window.review())
 report.eyeY=s.eye[1];report.landY=s.surface;report.gap=s.eye[1]-s.surface
 console.log(report)
 assert(report.landY>45&&Math.abs(report.gap-3.6)<.05)
 report.passed=true
}finally{
 writeFileSync('checks/proof.json',JSON.stringify(report,null,2))
 await b.close()
}
