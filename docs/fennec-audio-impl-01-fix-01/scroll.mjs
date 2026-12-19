import {run} from '../ux-navigation-impl-01/browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const [version,target]=process.argv.slice(2)
await run(async p=>{
 const rows=[],errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('/')
 await p.waitForSelector('[data-home-level]')
 await p.selectOption('[data-home-level]','3P')
 const click=s=>p.locator(s).first().evaluate(b=>b.click())
 const sizes=[[320,568],[360,640],[393,873],[430,932],[600,1024],[800,1280],[1024,600],[873,393],[640,360]]
 async function measure(screen){
   for(const [width,height] of sizes){
     await p.setViewportSize({width,height})
     await p.waitForTimeout(80)
     for(const scroll of [0,1]){
       await p.evaluate(scroll=>{const v=document.querySelector('[data-visit-scroll]');if(v)v.scrollTop=v.scrollHeight*scroll},scroll)
       await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))))
       const sample=await p.evaluate(()=>{
         const q=s=>document.querySelector(s)
         const b=q('[data-alif-supervisor]'),svg=b?.querySelector('svg'),r=svg?.getBoundingClientRect()
         const slot=q('.fox-slot')?.getBoundingClientRect()
         const pos=b?.getBoundingClientRect()
         const visible=!!(r&&r.width>=30&&r.height>=30&&r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-alif-supervisor]'))
         const collisions=[...document.querySelectorAll('main button, main input, main canvas, header button, header [data-global-stars], .visit-footer button')].filter(el=>{
            const s=el.getBoundingClientRect()
            return s.width&&s.height&&s.left<pos.right&&s.right>pos.left&&s.top<pos.bottom&&s.bottom>pos.top&&document.elementsFromPoint((Math.max(pos.left,s.left)+Math.min(pos.right,s.right))/2,(Math.max(pos.top,s.top)+Math.min(pos.bottom,s.bottom))/2).includes(el)
         }).map(el=>el.getAttribute('aria-label')||el.tagName)
         return {visible,collisions,slotY:Math.round(slot?.top),x:Math.round(pos.x),y:Math.round(pos.y),scrollTop:q('[data-visit-scroll]')?.scrollTop,free:[q('header button')?.getBoundingClientRect().right,q('[data-global-stars]')?.getBoundingClientRect().left]}
       })
       const row={screen,width,height,scroll,...sample}
       if(!sample.visible||sample.collisions.length)console.log(row)
       rows.push(row)
     }
   }
 }
 await measure('accueil')
 await click('[data-annual-program-entry]');await measure('programme')
 // Stress only the rendered counter, without modifying stored progress.
 await p.evaluate(()=>{const e=document.querySelector('[data-global-stars]').lastChild;window.initialScore=e.textContent;e.textContent='99999'})
 await measure('programme-score-long')
 await p.evaluate(()=>document.querySelector('[data-global-stars]').lastChild.textContent=window.initialScore)
 await click('[data-program-unit=notre-bibliotheque]');await measure('unite')
 await click('[data-program-lesson=biblio-voyelles]');await measure('lecon')
 await click('[data-visit-home]');await click('[data-workshops]');await measure('ateliers')
 await click('[data-activity-id=copier-mots]');await measure('ardoise')
 writeFileSync(process.env.ALIF_PROOFS+'/'+version+'-'+target+'-scroll.json',JSON.stringify(rows,null,1))
 console.log(rows.length,rows.filter(r=>!r.visible||r.collisions.length).length)
 assert.deepEqual(errors,[])
 assert.ok(rows.every(r=>r.visible&&!r.collisions.length))
})
