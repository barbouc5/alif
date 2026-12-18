import {run,formats} from './browser.mjs'
import assert from 'node:assert/strict'
await run(async p=>{
 if(process.env.ALIF_DIST)await p.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}))
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('/')
 const c=s=>p.locator(s).first().click()
 const back=()=>c('[data-visit-back]')
 const home=()=>c('[data-visit-home]')
 const at=s=>p.waitForSelector(s)
 const level=n=>p.selectOption('[data-home-level]',n+'P')
 for(const [name,[width,height]] of Object.entries(formats)){
  await p.setViewportSize({width,height})
  for(let n=1;n<=8;n++){
   await level(n)
   await at('[data-alif-supervisor]:not([hidden])')
   await p.waitForFunction(()=>document.querySelector('header [data-supervisor-brand] img[src="/assets/branding/alif-logo.png"]')?.naturalWidth>0)
   const values=await p.evaluate(()=>{
    const el=document.querySelector('.rank')
    const range=document.createRange()
    range.selectNodeContents(el.firstChild)
    const a=range.getBoundingClientRect(), b=el.querySelector('select').getBoundingClientRect()
    return [Math.abs(a.top+a.height/2-b.top-b.height/2),document.querySelectorAll('header [data-global-menu]').length]
   })
   assert.ok(values[0]<6&&values[1]===0,JSON.stringify({name,n,values}))
  }
  await c('[data-annual-program-entry]')
  const scroll=()=>p.locator('[data-visit-scroll]').evaluate(el=>el.scrollTop)
  await p.locator('[data-visit-scroll]').evaluate(el=>el.scrollTop=el.scrollHeight)
  const y=await scroll()
  await c('[data-program-assessment=bilan-annuel]')
  await at('[data-task]');await back()
  assert.equal(await scroll(),y);await home()
  await level(6)
  await c('[data-category-id="6p-lire"]')
  await p.locator('.filters').getByText('Le coin lecture',{exact:true}).click()
  await c('[data-step-id=indice]')
  await at('[data-learning-step=indice]');await back()
  await c('[data-global-menu]');await c('[data-global-program]')
  await at('[data-program-unit=projet-coin-lecture]');await back()
  assert.equal(await p.locator('.filters [aria-pressed=true]').innerText(),'Le coin lecture')
  await home();await level(1);await c('[data-category-id=alphabet]')
  await at('.embedded');await p.keyboard.press('Escape');await at('[data-home-level]')
  console.log(name,'PASS logo, Fennec, rank ×8, 8P scroll',y,'6P filter, global menu and 1P Escape')
 }
 assert.deepEqual(errors,[])
})
