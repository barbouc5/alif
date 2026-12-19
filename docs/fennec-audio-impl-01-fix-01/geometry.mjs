import assert from 'node:assert/strict'
import {run} from '../ux-navigation-impl-01/browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const [version,target]=process.argv.slice(2)
const selector=readFileSync('../../src/components/ui/useSupervisorPlacement.ts','utf8').split('const protectedZones = [')[1].split('].join')[0].match(/'[^']+'/g).map(v=>v.slice(1,-1)).join(',')
await run(async p=>{
 const results=[]
 const click=async s=>p.locator(s).first().evaluate(b=>b.click())
 const wait=ms=>p.waitForTimeout(ms)
 await p.setViewportSize({width:393,height:873})
 await p.goto('/')
 await p.selectOption('[data-home-level]','2P')
 await click('[data-category-id=theme-2p-thematic-vocab]')
 await click('[data-activity-id=treasure-chest]')
 await p.waitForSelector('main div[role=button][aria-pressed]')
 await wait(350)
 async function measure(phase){
  await wait(120)
  const data=await p.evaluate(({selector,phase})=>{
    const q=s=>document.querySelector(s), button=q('[data-alif-supervisor]')
    const rect=el=>el.getBoundingClientRect()
    const print=b=>[b.left,b.top,b.right,b.bottom].map(Math.round)
    const slot=rect(q('.fox-slot')), x=Math.round(slot.left+slot.width/2), y=Math.round(slot.top+slot.height/2)
    const blocks=[...document.querySelectorAll(selector)].filter(e=>{
      const b=rect(e)
      return b.width&&b.height&&b.top<y+24&&b.bottom>y-24&&b.left<x+24&&b.right>x-24&&!e.closest('[aria-hidden=true]')
    }).map(e=>{
      let a=e.parentElement
      while(a&&getComputedStyle(a).overflowY==='visible')a=a.parentElement
      return [e.tagName,e.getAttribute('role'),print(rect(e)),a?.className,a&&print(rect(a)),a?.scrollTop]
    })
    return {phase,slot:print(slot),hit:document.elementsFromPoint(x,y).slice(0,4).map(e=>e.getAttribute('class')?.slice(0,32)),hidden:button.hidden,button:print(rect(button)),blocks}
  },{selector,phase})
  results.push(data);console.log(JSON.stringify(data))
 }
 await measure('initial')
 for(const size of [8,4,6]){
   await p.getByText(size+' mots',{exact:true}).first().evaluate(b=>b.click())
   await wait(170)
   await measure('size-'+size)
 }
 await p.evaluate(()=>{const e=document.querySelector('main div[role=button][aria-pressed]');e.closest('section[aria-label]')?.scrollTo(0,1000);e.focus()})
 await measure('focus')
 await p.evaluate(()=>document.querySelectorAll('main .overflow-y-auto').forEach(e=>e.scrollTop=e.scrollHeight))
 await measure('scroll-bottom')
 await p.evaluate(()=>document.querySelectorAll('main .overflow-y-auto').forEach(e=>e.scrollTop=0))
 await measure('scroll-top')
 writeFileSync(process.env.ALIF_PROOFS+'/'+version+'-'+target+'-geometry.json',JSON.stringify(results,null,2))
 if(version==='FIX-01'){
   assert.ok(results.find(r=>r.phase==='focus').blocks.length,'Missing collision fixture')
   for(const row of results){
     assert.equal(row.hidden,false,row.phase)
     assert.ok(row.hit.includes('alif-fennec'),row.phase)
   }
 }
})
