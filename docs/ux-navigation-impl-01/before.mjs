import {run, formats} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
assert.ok(process.env.ALIF_DIST,'Set ALIF_DIST to FIX-02 extracted assets/public')
const results=[]
await run(async p=>{
 const click=s=>p.locator(s).first().click()
 const settle=()=>p.waitForTimeout(350)
 const shot=async name=>{await settle();await p.screenshot({path:'captures/'+name+'.png'})}
 async function level(n){
  await p.goto('/')
  await p.selectOption('[data-home-level]',n+'P')
  await p.waitForFunction(n=>document.querySelector('[data-home-level]')?.value===n+'P',n)
  await settle()
 }
 for(const [format,[width,height]] of Object.entries(formats)){
  await p.setViewportSize({width,height})
  await level(3)
  await shot(format+'-avant-accueil')
  await click('[data-annual-program-entry]')
  await click('[data-global-menu]')
  const lesson=p.locator('[data-program-lesson=biblio-voyelles]')
  for(const ancestor of ['ancestor::details[2]','ancestor::details[1]']){
   const details=lesson.locator('xpath='+ancestor)
   if(!await details.evaluate(x=>x.open)) await details.locator(':scope > summary').click()
  }
  await lesson.scrollIntoViewIfNeeded()
  await shot(format+'-avant-menu')
  await lesson.click()
  await p.waitForSelector('main [data-learning-step=decouverte]')
  await shot(format+'-avant-lecon')
  const h=await p.locator('[data-learning-region]').evaluate(x=>x.clientHeight)
  results.push({format,h})
  console.log(format,h)
  await level(2)
  await click('[data-category-id=theme-2p-everyday-words]')
  await p.waitForSelector('[data-local-nav]')
  await shot(format+'-avant-atelier')
  } })
