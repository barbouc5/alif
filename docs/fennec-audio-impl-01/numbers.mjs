import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {run} from '../ux-navigation-impl-01/browser.mjs'
const init=readFileSync('fix-02/voice.mjs','utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
const fr=JSON.parse(readFileSync('../../src/curriculum/locales/fr/locale.json'))
const {numbers}=JSON.parse(readFileSync('../../src/curriculum/resources/ar/numbers.json'))
const live=process.argv.includes('--live')
await run(async p=>{
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript({content:'(()=>{'+init.replace("if(!this.src.includes('/audio/fr/'))return","").replace('Math.round(this.currentTime*1000)','Math.round(this.currentTime*1000),new URL(this.src).pathname')+'})()'})
 await p.setViewportSize({width:390,height:844})
 const click=s=>p.locator(s).first().click()
 const wait=ms=>p.waitForTimeout(ms)
 const reset=()=>p.evaluate(()=>window.trace=[])
 const trace=()=>p.evaluate(()=>window.trace)
 const ended=async (count=1)=>p.waitForFunction(n=>window.trace.filter(e=>e[0]==='ended').length>=n,count,{timeout:11000})
 const notice=p.locator('[data-learning-notification]')
 const choices=p.locator('main button:visible').filter({hasText:/^\d+$/})
 async function open(level,kind,prefs={}){
   await p.goto('/')
   await p.waitForSelector('[data-home-level]')
   await p.evaluate(prefs=>{
     const k='alif_compagnie_progress_v2'
     localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),supervisor:prefs}))
   },prefs)
   await p.reload()
   await p.waitForSelector('[data-home-level]')
   if(live&&!await p.locator('[data-global-mode=live]').count()){
     await click('[data-global-mode]')
     await p.locator('[role=radio]').filter({hasText:'En ligne —'}).first().click()
     await p.waitForSelector('[data-global-mode=live]')
     await wait(800);await p.keyboard.press('Escape')
   }
   await p.waitForSelector('[data-global-mode='+(live?'live':'local')+']')
   await p.selectOption('[data-home-level]',level)
   await click(level==='1P'?'[data-category-id=numbers]':'[data-category-id=theme-2p-numbers-20]')
   if(await p.locator('[data-activity-id=numbers]').count())await click('[data-activity-id=numbers]')
   await p.getByText('Apprendre',{exact:true}).first().click()
   await reset()
   await p.locator('[aria-modal=true]').getByText(kind==='count'?/^Compter$/:/^Écouter( et choisir)?$/).first().click()
   await choices.first().waitFor()
   if(kind==='count')return p.getByLabel('Collection à compter').locator('svg').count()
   await ended()
   const lastTarget=(await trace()).find(e=>e[0]==='ended')[3]
   return numbers.find(it=>'/'+it.audioFile===lastTarget).value
 }
 async function answer(n,correct){
   const index=(await choices.allTextContents()).findIndex(t=>(Number(t)===n)===correct)
   assert.ok(index>=0)
   await reset();await choices.nth(index).click()
 }
 try{
 for(const level of ['1P','2P'])for(const kind of ['count','listen']){
   const n=await open(level,kind)
   for(const correct of [false,true]){
     await answer(n,correct)
     await notice.waitFor()
     await ended(correct?2:1)
     await notice.waitFor({state:'detached'})
     const events=await trace()
     const ends=events.filter(e=>e[0]==='ended')
     const key='feedback.number'+(kind==='count'?'Count':'Listen')+(correct?'Correct':'Wrong')
     assert.equal(ends[0][3],'/'+fr.audio[key])
     assert.equal(events.find(e=>e[0]==='show')[2],fr.messages[key])
     assert.equal(events.filter(e=>e[0]==='talk').length,1)
     const grace=events.find(e=>e[0]==='hide')[1]-ends[0][1]
     assert.ok(grace>=930&&grace<1450)
     if(correct){
       assert.equal(ends[1][3],'/'+numbers[n].audioFile)
       assert.ok(ends[0][1]<=events.find(e=>e[0]==='playing'&&e[3]===ends[1][3])[1])
     }
     console.log('PASS',level,kind,correct,n,JSON.stringify(events))
   }
 }
 if(live)return
 for(const option of ['audio','congratulations','enabled','error','next','fast','closed']){
   const n=await open('1P','count',{[option]:false})
   if(option==='error')await p.route('**/audio/fr/**',r=>r.abort(),{times:1})
   if(option==='fast'){
     await answer(n,false)
     await p.waitForFunction(()=>window.trace.some(e=>e[0]==='playing'))
   }
   await answer(n,true)
   if(option==='next'||option==='closed'){
     await p.waitForFunction(()=>window.trace.some(e=>e[0]==='playing'))
     await (option==='next'?p.getByText('Exercice suivant',{exact:true}).click():notice.locator('button').click())
   }
   if(option==='next')await wait(3000)
   else await p.waitForFunction(src=>window.trace.some(e=>e[0]==='ended'&&e[3]===src),'/'+numbers[n].audioFile,{timeout:11000})
   const events=await trace()
   assert.equal(events.filter(e=>e[0]==='playing'&&e[3].includes('audio/ar/')).length,option==='next'?0:1)
   assert.equal(events.filter(e=>e[0]==='ended'&&e[3]==='/'+fr.audio['feedback.numberCountCorrect']).length,['closed','fast'].includes(option)?1:0)
   if(option==='error')assert.ok(events.some(e=>e[0]==='error'))
   console.log('PASS',option,JSON.stringify(events))
 }
 assert.deepEqual(errors,[])
 }catch(e){console.error(await p.locator('main').innerText(),JSON.stringify(await trace()));throw e}
})
