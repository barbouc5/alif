import {run} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const mode=process.env.ALIF_DIST?'fire':'web'
const rows=[], activities=[], errors=[]
await run(async p=>{
 p.on('pageerror',e=>errors.push(e.message))
 await p.setViewportSize({width:320,height:568})
 await p.goto('/')
 const click=async s=>p.locator(s).first().evaluate(b=>{b.focus();b.click()})
 const back=()=>click('[data-visit-back]')
 const home=()=>click('[data-visit-home]')
 const shot=async name=>{if(mode==='web'){await p.waitForTimeout(130);await p.screenshot({path:'captures/'+name+'.png'})}}
 async function check(n,type,id){
   const info=await p.evaluate(()=>{
     const count=s=>document.querySelectorAll(s).length
     const bar=['audio','mode','stars','settings','exit'].every(key=>count('[data-global-'+key+']')===1)
     const controls=Array.from(document.querySelectorAll('header button,main button,.visit-footer button,main select'))
       .filter(el=>el.offsetHeight && !el.closest('[role=dialog]'))
     const outside=controls.filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+1||r.left < -1})
     return {bar, title:document.querySelector('main h1')?.textContent, headings:count('main h1'),menu:count('[data-global-menu]'),local:count('[data-local-nav],[data-program-navigation],main nav button[aria-haspopup=dialog]'),
       foot:count('[data-visit-back]'),width:document.documentElement.scrollWidth,off:outside.map(el=>el.textContent.slice(0,22)),min:Math.min(...controls.map(el=>el.offsetHeight))}
   })
   rows.push({n,type,id,...info})
   assert.ok(info.bar&&info.title&&info.headings===1&&info.menu===(type==='home'?0:1)&&info.foot===info.menu&&!info.local,JSON.stringify(rows.at(-1)))
 }
 await p.waitForSelector('[data-home-level]')
 const levels=await p.locator('[data-home-level] option:enabled').evaluateAll(els=>els.map(el=>el.value))
 assert.ok(levels.length>0)
 for(const n of levels){
   const c=JSON.parse(readFileSync('../../src/curriculum/levels/'+n.toLowerCase()+'/curriculum.json'))
   await p.selectOption('[data-home-level]',n)
   await p.waitForFunction(n=>JSON.parse(localStorage.alif_compagnie_progress_v2).schoolLevelId===n,n)
   await p.reload()
   await p.waitForSelector('[data-home-level]')
   assert.equal(await p.inputValue('[data-home-level]'),n)
   await check(n,'home',n)
   await shot(n+'-accueil')
   const groups=await p.locator('main [data-category-id],main [data-workshops]').evaluateAll(els=>els.map(el=>el.dataset.categoryId??'hub'))
   for(const g of groups){
     await click(g==='hub'?'[data-workshops]':'main [data-category-id="'+g+'"]')
     const ids=await p.locator('main [data-activity-id]').evaluateAll(els=>els.map(el=>el.dataset.activityId))
     const notions=await p.locator('main [data-lesson-id]').evaluateAll(els=>els.map(el=>el.dataset.visit))
     if(ids.length||notions.length) await check(n,'group',g)
     if(notions.length){
       for(const id of notions){
         await click('[data-visit="'+id+'"]')
         await check(n,'notion',id)
         assert.equal(await p.locator('[data-lesson]').getAttribute('data-lesson'),id.split('/')[0])
         await back()
         assert.equal(await p.evaluate(()=>document.activeElement.dataset.visit),id)
       }
     }else{
       for(const id of ids.length?ids:c.themes.find(t=>t.id===g).activityIds){
         if(ids.length) await click('[data-activity-id="'+id+'"]')
         await p.waitForSelector('main h1')
         await check(n,'activity',id)
         activities.push({n,g,id,title:rows.at(-1).title})
         if(!c.annualPlan||g==='hub'&&n==='3P') await shot(n+'-'+id)
         if(ids.length){await back();assert.equal(await p.evaluate(()=>document.activeElement.dataset.visit),id)}
       }
     }
     await back()
     await p.waitForSelector('[data-home-level]')
   }
   assert.deepEqual([...new Set(activities.filter(a=>a.n===n).map(a=>a.id))].sort(),c.activities.filter(a=>a.enabled).map(a=>a.id).sort())
   const plan=c.annualPlan
   if(plan){
     await click('[data-annual-program-entry]')
     await check(n,'program',n)
     await shot(n+'-programme')
     async function assess(a){
       await click('[data-program-assessment="'+a.id+'"]')
       await p.waitForSelector('[data-task="'+a.tasks[0].id+'"]')
       await check(n,'assessment',a.id)
       await back()
     }
     await assess(plan.diagnostic); await assess(plan.finalAssessment)
     for(const u of plan.units){
       await click('[data-program-unit="'+u.id+'"]')
       await check(n,'unit',u.id)
       await assess(u.assessment)
       for(const l of u.sequences.flatMap(s=>s.lessons)){
         await click('[data-program-lesson="'+l.id+'"]')
         await check(n,'lesson',l.id)
         if(l.transfer){
           await click('[data-program-assessment="'+l.transfer.id+'"]')
           await p.waitForSelector('[data-task="'+l.transfer.tasks[0].id+'"]')
           await check(n,'assessment',l.transfer.id)
           await back()
           await click('[data-program-lesson="'+l.id+'"]')
         }
         await click('[data-learning-phase=review]')
         await p.waitForSelector('[data-task="'+l.assessment.tasks[0].id+'"]')
         await check(n,'assessment',l.assessment.id)
         await back()
         assert.equal(await p.evaluate(()=>document.activeElement.dataset.visit),l.id)
       }
       await back()
     }
     await home()
   }
   console.log(n,rows.length,'states',activities.length,'launches')
   writeFileSync('routes-'+mode+'.json',JSON.stringify({rows,activities,errors},null,1))
 }
 console.log('outside',rows.filter(x=>x.off.length||x.width>320||x.min<44).map(x=>[x.n,x.type,x.id,x.off]).slice(0,15))
 assert.deepEqual(rows.filter(x=>x.off.length||x.width>320||x.min<44),[])
 assert.deepEqual(errors,[])
})
