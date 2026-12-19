import {run} from '../ux-navigation-impl-01/browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const mode=process.argv[2]
const activities=[], errors=[]
await run(async p=>{
 p.on('pageerror',e=>errors.push(e.message))
 await p.setViewportSize({width:320,height:568})
 await p.addInitScript(()=>{
 window.media=[]
 const Native=window.Audio
 window.Audio=class extends Native{constructor(...args){super(...args);for(const e of ['playing','ended','error'])this.addEventListener(e,()=>{if(!this.src.includes('audio/fr/'))return;window.media.push([e,new URL(this.src).pathname]);if(e==='playing')this.playbackRate=12})}}
 })
 await p.goto('/')
 const click=async s=>p.locator(s).first().evaluate(b=>{b.focus();b.click()})
 const back=()=>click('[data-visit-back]')
 const home=()=>click('[data-visit-home]')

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
   const groups=await p.locator('main [data-category-id],main [data-workshops]').evaluateAll(els=>els.map(el=>el.dataset.categoryId??'hub'))
   for(const g of groups){
     await click(g==='hub'?'[data-workshops]':'main [data-category-id="'+g+'"]')
     const ids=await p.locator('main [data-activity-id]').evaluateAll(els=>els.map(el=>el.dataset.activityId))
     const notions=await p.locator('main [data-lesson-id]').evaluateAll(els=>els.map(el=>el.dataset.visit))
     if(!notions.length){       for(const id of ids.length?ids:c.themes.find(t=>t.id===g).activityIds){
         if(ids.length) await click('[data-activity-id="'+id+'"]')
         await p.waitForSelector('main h1')
         if(!activities.some(a=>a.n===n&&a.id===id)){
          await p.waitForTimeout(155)
          const avatar = await p.evaluate(()=>{
            const face=document.querySelector('[data-alif-supervisor] svg.alif-fennec')
            const slot=document.querySelector('[data-supervisor-learning-anchor]')?.getBoundingClientRect()
            if(!face)return false
            const rect=face.getBoundingClientRect(), x=rect.x+rect.width/2, y=rect.y+rect.height/2
            return rect.width>=30 && rect.height>=30 && getComputedStyle(face).opacity!=='0' &&
              !!document.elementFromPoint(x,y)?.closest('[data-alif-supervisor]') &&
              (!slot || (x>=slot.left && x<=slot.right && y>=slot.top && y<=slot.bottom))
          })
          assert.ok(avatar,n+' / '+id+' : avatar masqué ou hors de son emplacement')
          await click('[data-alif-supervisor]')
          const panel=p.locator('[role=dialog][aria-modal=true]').last()
          await panel.waitFor()
          const hint=panel.locator('button[aria-expanded]')
          await hint.evaluate(b=>b.click())
          await p.waitForTimeout(90)
          const captions=await panel.locator('p').allTextContents()
          const media=[]
          for(const b of await panel.locator('button').all()){
           if(!(await b.innerText()).includes('Écouter'))continue
           await p.evaluate(()=>window.media=[]);await b.evaluate(b=>b.click())
           await p.waitForFunction(()=>window.media.some(e=>e[0]==='ended'),null,{timeout:1950}).catch(()=>{})
           media.push(await p.evaluate(()=>window.media))
          }
          activities.push({n,g,id,avatar,captions,media})
          writeFileSync(process.env.ALIF_PROOFS+'/panels-'+mode+'.json',JSON.stringify({activities,errors},null,1))
          await p.keyboard.press('Escape')
          await p.waitForSelector('[role=dialog][aria-modal=true]',{state:'detached'})
         }
         if(ids.length)await back()
       }
     }
     await back()
     await p.waitForSelector('[data-home-level]')
   }
   assert.deepEqual([...new Set(activities.filter(a=>a.n===n).map(a=>a.id))].sort(),c.activities.filter(a=>a.enabled).map(a=>a.id).sort())
  console.log(n,activities.length)
 }
})
