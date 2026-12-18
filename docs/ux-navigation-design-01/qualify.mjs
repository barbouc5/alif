import {run,formats} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const metrics=[],errors=[]
await run(async p=>{
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 const click=a=>p.locator(`[data-go="${a}"]:visible`).first().click()
 const level=n=>p.goto('/design/prototype/?niveau='+n+'P')
 const kind=async name=>assert.equal(await p.locator('main').getAttribute('class'),name)
 const scroll=()=>p.locator('.scroll').evaluate(x=>x.scrollTop)
 for(const [name,[width,height]] of Object.entries(formats)){
  await p.setViewportSize({width,height})
  async function shot(label){
   await p.mouse.move(0,0)
   await p.evaluate(async()=>{await Promise.all([...document.images].map(x=>x.decode()))})
   const m=await p.evaluate(()=>{
    const rect=x=>x.getBoundingClientRect()
    const buttons=[...document.querySelectorAll('button,select')].filter(b=>b.offsetWidth)
    const cards=buttons.filter(b=>b.classList.contains('card'))
    return {
     h:document.querySelector('.scroll').clientHeight,
     overflow:[...document.querySelectorAll('body,header,main,.scroll,button,footer,nav')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.className||b.tagName),
     menus:document.querySelectorAll('[data-go=menu]').length,
     title:document.querySelectorAll('h1').length,
     minTouch:Math.min(...buttons.map(b=>Math.min(rect(b).width,rect(b).height))),
     cards:cards.length,visible:cards.filter(b=>rect(b).bottom<=innerHeight && rect(b).top>=0).length,
     cardHeight:cards.length?Math.min(...cards.map(b=>rect(b).height)):null
    }
   })
   metrics.push({name,label,...m})
   assert.equal(m.menus,await p.locator('main.home').count()?0:1)
   assert.equal(m.title,1)
   if(m.overflow.length||m.minTouch<44)console.log(name,label,m)
   await p.screenshot({path:`captures/${name}-${label}.png`})
  }
  await level(3);await shot('A1')
  await click('program');await shot('A2')
  await click('unit/notre-bibliotheque');await shot('A3')
  await click('lesson/biblio-voyelles');await shot('A4')
  await click('result/biblio-voyelles');await shot('A5')
  await click('choice');await kind('unit');await shot('A6')
  await click('home');await kind('home');await shot('A7')
  await click('resume');await kind('lesson');await click('step/1');await click('home');await click('resume')
  assert.match(await p.innerText('article h2'),/son court/)
  await click('back');await kind('home')
  await level(6);await shot('B1');await click('program');await shot('B2')
  await click('unit/projet-coin-lecture');await shot('B3')
  await click('lesson/coin-indice');await shot('B4')
  await click('back');await kind('unit');await shot('B5')
  await click('back');await kind('program');await shot('B6')
  await level(2);await shot('C1');await click('group/theme-2p-everyday-words');await shot('C2')
  await click('tool/word-builder');await shot('C3');await click('back');await kind('group');await shot('C4')
  await level(6);await shot('D1');await click('group/6p-lire');await shot('D2')
  await click('filter/contexte-coin-lecture');await shot('D3')
  await click('lesson/coin-indice/indice');await shot('D4')
  assert.equal(await p.innerText('article h2'),'Un lieu et une raison')
  await click('back');await kind('group');await shot('D5')
  assert.equal(await p.innerText('.filters [aria-pressed=true]'),'Le coin lecture')
  await click('menu');await shot('menu');await p.keyboard.press('Escape');await kind('group')
  await click('menu');await click('program');await click('back');await kind('group')
  await level(1);await shot('E1');await click('group/games');await shot('E2')
  await click('tool/letter-hunt');await shot('E3');await click('back');await shot('E4')
  await click('home');await click('tool/alphabet');await shot('E5')
  await p.keyboard.press('Escape');await kind('home');await shot('E6')
  await level(8);await click('program')
  await p.locator('.scroll').evaluate(x=>x.scrollTop=x.scrollHeight)
  const y=await scroll()
  await click('check/bilan-annuel');await click('back');assert.equal(await scroll(),y)
  if(name==='paysage')assert(y>0)
  console.log(name,'ok',y)
 }
 await p.setViewportSize({width:360,height:640})
 await level(1)
 const totals=await p.evaluate(()=>{
  const totals={units:0,lessons:0,tools:0,notions:0,checks:0,steps:0}
  const tap=a=>{
   const b=document.querySelector(`[data-go="${a}"]`)
   if(!b)throw Error(a)
   b.click()
   if(document.querySelectorAll('main h1').length!==1)throw Error(a)
  }
  const check=id=>{tap('check/'+id);tap('back');totals.checks++}
  for(const [k,c] of Object.entries(window.alif.data)){
   const select=document.querySelector('select')
   select.value=k;select.dispatchEvent(new Event('change',{bubbles:true}))
   const tools=new Set()
   if(c.units.length){
    tap('program');check(c.diag);check(c.final)
    for(const u of c.units){
     tap('unit/'+u.id);check(u.check);totals.units++
     for(const l of u.lessons){
      tap('lesson/'+l.id);totals.lessons++
      for(let i=0;i<l.steps.length;i++){
       if(i)tap('next')
       if(document.querySelector('article h2').textContent!==l.steps[i].title)throw Error(l.id+'/'+i)
       for(let j=1;j<(l.steps[i].frames?.length||0);j++)tap('next')
      }
      if(!l.steps.length)for(const id of l.practice)tap('next')
      totals.steps+=l.steps.length
      tap('result/'+l.id);check(l.check);if(l.transfer)check(l.transfer)
      tap('choice')
     }
     tap('back')
    }
    tap('home')
   }
   for(const t of c.themes){
    if(t.ids.length!==1)tap('group/'+t.id)
    for(const a of t.notions??[]){tap('lesson/'+a.lessonId+'/'+a.stepId);tap('back');totals.notions++}
    for(const id of t.ids){tap('tool/'+id);tools.add(id);tap('back')}
    if(t.ids.length!==1)tap('home')
   }
   if(c.hub){
    tap('hub')
    for(const a of c.tools){tap('tool/'+a.id);tools.add(a.id);tap('back')}
    tap('home')
   }
   if(tools.size!==c.tools.length)throw Error(k)
   totals.tools+=tools.size
  }
  return totals
 })
 console.log(totals)
 assert.deepEqual(errors,[])
 assert(!metrics.some(x=>x.overflow.length||x.minTouch<44))
 writeFileSync('metrics.json',JSON.stringify({totals,metrics},null,2))
})


