import {run} from '../browser.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
await run(async p=>{
 const init=readFileSync(new URL('./voice.mjs',import.meta.url),'utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
 await p.addInitScript({content:'(()=>{'+init+'})()'})
 await p.goto('/')
 await p.locator('[data-category-id=numbers]').click()
 await p.getByText('Apprendre',{exact:true}).first().click()
 await p.getByText('Compter',{exact:true}).first().click()
 const n=await p.getByLabel('Collection à compter').locator('svg').count()
 const choices=p.locator('main button:visible').filter({hasText:/^\d+$/})
 const index=(await choices.allTextContents()).findIndex(t=>Number(t)!==n)
 assert.ok(index>=0)
 await choices.nth(index).click()
 async function check(label){
   const status=p.locator('[data-learning-notification]')
   await status.waitFor()
   await status.waitFor({state:'detached',timeout:10000})
   const trace=await p.evaluate(()=>window.trace)
   console.log(label,JSON.stringify(trace))
   const at=key=>trace.find(x=>x[0]===key)?.[1]
   assert.ok(at('ended')>at('playing'))
   assert.ok(at('hide')-at('ended')>=930&&at('hide')-at('ended')<1450)
   assert.ok(Math.abs(at('talk')-at('playing'))<250&&Math.abs(at('rest')-at('ended'))<250)
 }
 await check('1P numbers wrong answer')
 await p.evaluate(()=>{window.trace=[];window.send({id:'hint1',kind:'hint',text:'Compte les éléments un par un. Pars d’un côté pour ne pas en oublier.'})})
 await check('1P companion hint')
 await p.locator('[data-visit-home]').click()
 await p.waitForSelector('[data-home-level]')
})
