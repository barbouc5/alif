import fs from 'node:fs'
import {resolve} from 'node:path'
const root=process.cwd(), [target,mode]=process.argv.slice(2)
const file=resolve(process.env.ALIF_PROOFS,target+'-'+mode+'.jsonl')
const {run}=await import('file:///'+root.replaceAll('\\','/')+'/docs/ux-navigation-impl-01/browser.mjs')
fs.writeFileSync(file,'')
const log=(row)=>fs.appendFileSync(file,JSON.stringify(row)+'\n')
await run(async p=>{
 log({target,mode,browser:p.context().browser()?.version()})
 const init=fs.readFileSync('fix-02/voice.mjs','utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
 await p.addInitScript({content:'(()=>{'+init.replace("if(!this.src.includes('/audio/fr/'))return","").replace('Math.round(this.currentTime*1000)','Math.round(this.currentTime*1000),new URL(this.src).pathname')+'})()'})
 await p.goto('/')
 await p.waitForSelector('[data-alif-supervisor]')
 const click=s=>p.locator(s).first().click()
 const text=t=>p.getByText(t,{exact:true}).first().click()
 const status=p.locator('[data-learning-notification]')
 const reset=async()=>{await p.waitForTimeout(100);await p.evaluate(()=>{window.trace=[]})}
 const save=async id=>{log({id,trace:await p.evaluate(()=>window.trace)})}
 if(mode==='live'){
  await click('[data-global-mode]')
  await p.locator('[role=radio]').filter({hasText:'En ligne —'}).first().click()
  await p.waitForSelector('[data-global-mode=live]')
  await p.waitForTimeout(900);await p.keyboard.press('Escape')
  await p.waitForSelector('[data-mode-notice]',{state:'detached'})
 }
 await p.waitForSelector('[data-global-mode='+mode+']')
 async function test(id,fn){
   await reset(); await fn(); await status.waitFor()
   await status.waitFor({state:'detached',timeout:13000});await save(id)
 }
 await click('[data-category-id=numbers]');await text('Apprendre');await text('Compter')
 for(const correct of [false,true]){
 const n=await p.getByLabel('Collection à compter').locator('svg').count()
 const choices=p.locator('main button:visible').filter({hasText:/^\d+$/})
 const i=(await choices.allTextContents()).findIndex(t=>(Number(t)===n)===correct)
 await test('1P-compter-'+correct,()=>choices.nth(i).click())
 }
 await click('[data-visit-home]');await p.selectOption('[data-home-level]','3P')
 for(const s of ['[data-annual-program-entry]','[data-program-unit=vetements]','[data-program-lesson=tanwin]','[data-learning-phase=review]'])await click(s)
 await test('3P-tanwin-false',()=>text('قَلَمٍ'))
 await text('Revoir la correction');await p.getByText('Les deux dammas indiquent -un en lecture liée.').waitFor()
 await text('Réessayer')
 await test('3P-tanwin-true',()=>text('قَلَمٌ'))
 await click('[data-visit-home]');await p.waitForSelector('[data-home-level]')
 await reset();await p.evaluate(()=>window.send({id:'deferred',kind:'success',audio:'enc_bravo_1',caption:false}))
 await status.waitFor();await status.waitFor({state:'detached',timeout:11000});await save('deferred')
 await test('control',()=>p.evaluate(()=>window.send({id:'control',kind:'success',audio:'enc_bravo_1'})))
 for(const lang of ['fr','en']){
  if(lang==='en'){
   await p.evaluate(()=>{const k='alif_compagnie_progress_v2';localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),uiLocaleId:'en'}))})
   await p.reload();await p.waitForSelector('[data-alif-supervisor]')
  }
  await p.waitForSelector('[data-global-mode='+mode+']')
  const l=JSON.parse(fs.readFileSync(resolve(root,'src/curriculum/locales/'+lang+'/locale.json'),'utf8').replace(/^\uFEFF/,''))
  for(const [key,asset] of Object.entries(l.audio)){
   const caption=l.messages['audio.'+key]??l.messages[key]??l.heritage[key]??l.audioCaptions?.[key]
   await p.evaluate(({key,caption})=>{window.trace=[];window.send({id:'catalog:'+key,kind:'success',audio:key,text:caption})},{key,caption})
   await p.waitForFunction(()=>window.trace.some(t=>t[0]==='playing'),null,{timeout:1350}).catch(()=>{})
   await p.evaluate(()=>{if(window.player&&!window.player.paused)window.player.playbackRate=12})
   await p.waitForFunction(()=>window.trace.some(t=>t[0]==='ended'),null,{timeout:1550}).catch(()=>{})
   await p.waitForTimeout(75)
   const trace=await p.evaluate(()=>window.trace)
   for(const e of ['show','talk','playing','ended','rest']){
     if(!trace.some(t=>t[0]===e && (e!=='show'||t[2]===caption) && (!['playing','ended'].includes(e)||t[3]==='/'+asset)))throw Error(JSON.stringify({key,e,trace}))
   }
   log({lang,key,asset,caption,trace})
   await p.evaluate(()=>document.querySelector('[data-learning-notification] button')?.click())
   await status.waitFor({state:'detached',timeout:8500})
  }
 }
})
