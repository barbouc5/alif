import {run, formats} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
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
  if(format==='portrait'){
   await p.locator('[data-learning-region]').screenshot({path:'prototype/2p-word-builder.png'})
   await click('[data-local-nav]')
   await shot('liste-locale')
  }
 }
 await p.setViewportSize({width:360,height:640})
 for(let n=1;n<=8;n++){
  const c=JSON.parse(readFileSync('../../src/curriculum/levels/'+n+'p/curriculum.json'))
  await level(n)
  const home=await p.locator('main nav button').allTextContents()
  let hub=[]
  if(await p.getByText('Les ateliers',{exact:true}).count()){
   await p.getByText('Les ateliers',{exact:true}).first().click()
   await settle()
   hub=await p.locator('main h2').allTextContents()
  }
  console.log(n,home,hub)
  results.push({n,home,hub})
  for(const t of c.themes.filter(t=>t.activityIds.length)){
   await level(n)
   await click('[data-category-id="'+t.id+'"]')
   await settle()
   for(const [i,id] of t.activityIds.entries()){
    if(t.activityIds.length>1){
     await click(n===1?'main nav button[aria-haspopup=dialog]':'[data-local-nav]')
     await click('[role=dialog] [data-activity-id="'+id+'"]')
     await settle()
    }
    const result=await p.evaluate(()=>({
      global:document.querySelectorAll('[data-global-menu]').length,
      local:document.querySelectorAll('[data-local-nav]').length,
      picker:document.querySelectorAll('main nav button[aria-haspopup=dialog]').length,
      titles:Array.from(document.querySelectorAll('main h1'),x=>x.innerText)
    }))
    results.push({n,theme:t.titleFr,id,...result})
    console.log(n,id,JSON.stringify(result))
    if(n===1){
     await p.locator('main > section > div:nth-child(2)').first().screenshot({path:'prototype/1p-'+id+'.png'})
     if(id==='letter-hunt')await shot('jeu-1p')
    }
    assert.equal(result.global,1)
   }
  }
  writeFileSync('observations.json',JSON.stringify(results,null,2))
 }
})

