import assert from 'node:assert/strict'
import {run} from '../browser.mjs'
const bundle=process.env.ALIF_DIST?'fire':'web'
await run(async p=>{
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const click=s=>p.locator(s).first().click()
 const shot=async name=>p.screenshot({path:'fix-01/captures/'+bundle+'-'+name+'.png'})
 const wait=s=>p.waitForSelector(s)
 const notice=p.locator('[data-mode-notice]')
 const modeButton=p.locator('[data-global-mode]')
 const menu=p.locator('[data-global-menu]')
 let count=0
 async function check(mode,home){
  const local=mode==='local'
  assert.equal(await modeButton.getAttribute('data-global-mode'),mode)
  assert.match(await modeButton.getAttribute('aria-label'),local?/Mode Local/:/Mode En ligne/)
  assert.equal(await menu.count(),home?0:1)
  if(home)await wait('header [data-supervisor-brand] img[src="/assets/branding/alif-logo.png"]')
  else assert.equal(await menu.getAttribute('aria-label'),'Menu global')
  for(const b of home?[modeButton]:[modeButton,menu]){
   assert.equal(await b.textContent(),'')
   const box=await b.boundingBox()
   assert.ok(box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=p.viewportSize().width,JSON.stringify(box))
   const svg=b.locator('svg')
   assert.equal(await svg.count(),1)
   assert.ok(await svg.isVisible())
   assert.equal(await svg.getAttribute('aria-hidden'),'true')
   const classes=await svg.getAttribute('class')
   if(b===modeButton){
    assert.match(classes,local?/\blucide-wifi-off\b/:/\blucide-wifi(\s|$)/)
    assert.equal(await svg.evaluate(el=>getComputedStyle(el).color),local?'rgb(100, 116, 139)':'rgb(4, 120, 87)')
   }else assert.match(classes,/lucide-menu/)
  }
  count++
 }
 const choose=mode=>p.locator('[role=radio]').filter({hasText:mode==='live'?'En ligne —':'Local —'}).first().click()
 const switchTo=async mode=>{
  await modeButton.click()
  await choose(mode)
  await notice.waitFor()
  assert.equal(await notice.innerText(),mode==='live'?'Mode En ligne sélectionné':'Mode Local sélectionné')
  assert.equal(await notice.evaluate(el=>getComputedStyle(el).pointerEvents),'none')
 }
 await p.setViewportSize({width:360,height:640})
 await p.goto('/');await wait('[data-home-level]')
 assert.equal(await notice.count(),0)
 for(const mode of ['local','live']){
  if(mode==='live'){
   await switchTo(mode);await shot('confirmation-live')
   await p.keyboard.press('Escape')
   await notice.waitFor({state:'detached'})
   await p.context().setOffline(true)
   await p.waitForFunction(()=>!navigator.onLine)
   await check(mode,true)
   assert.equal(await notice.count(),0)
   await p.context().setOffline(false)
   await p.reload();await wait('[data-home-level]')
   assert.equal(await notice.count(),0)
  }
  for(let i=1;i<=8;i++){
   await p.selectOption('[data-home-level]',i+'P')
   await p.waitForFunction(n=>JSON.parse(localStorage.alif_compagnie_progress_v2).schoolLevelId===n+'P',i)
   await check(mode,true)
   if(i===3)await shot('accueil-'+mode)
   await click(i===1?'[data-category-id=games]':'[data-annual-program-entry]')
   await wait('[data-global-menu]')
   await check(mode,false)
   await menu.click()
   await wait('[data-global-home]')
   assert.equal(await p.locator('[data-global-program]').count(),i===1?0:1)
   await p.keyboard.press('Escape')
   if(i===3){
    await click('[data-program-unit=notre-bibliotheque]')
    await check(mode,false)
    await click('[data-program-lesson=biblio-voyelles]')
    await wait('[data-learning-step=decouverte]')
    for(const [width,height] of [[320,568],[360,640],[393,873],[873,393],[600,1024],[1024,600],[800,1280],[1280,800]]){
     await p.setViewportSize({width,height})
     await check(mode,false)
     if([360,800].includes(width))await shot('lecon-'+mode+'-'+width)
    }
    await p.setViewportSize({width:360,height:640})
   }
   await click('[data-visit-home]')
  }
  console.log('PASS',mode,'8 levels, home logo, menu, lesson, sizes, icons and accessible names')
 }
 await modeButton.click();await choose('live')
 assert.equal(await notice.count(),0)
 await choose('local');await notice.waitFor()
 await choose('live');await choose('local')
 assert.equal(await notice.count(),1)
 assert.equal(await notice.innerText(),'Mode Local sélectionné')
 await shot('confirmation-local')
 await p.keyboard.press('Escape')
 await notice.waitFor({state:'detached'})
 await check('local',true)
 assert.deepEqual(errors,[])
 console.log('PASS',count,'checks, offline transition, reload, no-op, rapid switches, confirmation and dismissal')
})
