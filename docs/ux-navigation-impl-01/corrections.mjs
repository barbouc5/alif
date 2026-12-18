import {run} from './browser.mjs'
import assert from 'node:assert/strict'
await run(async p=>{
 const click=s=>p.locator(s).first().click()
 const text=t=>p.getByText(t,{exact:true}).first().click()
 await p.setViewportSize({width:393,height:873})
 await p.goto('/')
 await p.selectOption('[data-home-level]','3P')
 for(const s of ['[data-annual-program-entry]','[data-program-unit=vetements]','[data-program-lesson=tanwin]','[data-learning-phase=review]'])await click(s)
 await text('قَلَمٍ')
 const status=p.locator('[data-learning-notification]')
 await status.waitFor()
 const actions=p.locator('[data-learning-actions]')
 const pos=await actions.boundingBox()
 await status.waitFor({state:'hidden',timeout:9000})
 assert.deepEqual(await actions.boundingBox(),pos)
 await text('Revoir la correction')
 await p.getByText('Les deux dammas indiquent -un en lecture liée.').waitFor()
 if(!process.env.ALIF_DIST)await p.screenshot({path:'captures/correction.png'})
 await text('Réessayer')
 await text('قَلَمٌ')
 await status.waitFor()
 console.log('PASS failure, stable actions, correction and retry')
 if(!process.env.ALIF_DIST){
  await p.goto('/design/comparatif.html')
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
   await p.selectOption('#format',{index:i})
   await p.selectOption('#scene',{index:j})
   await p.waitForFunction(()=>document.images.length===3&&[...document.images].every(x=>x.complete&&x.naturalWidth>0))
  }
  console.log('PASS 25 comparison triplets')
 }
})
