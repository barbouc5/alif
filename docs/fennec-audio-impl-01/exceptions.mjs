import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {run} from '../ux-navigation-impl-01/browser.mjs'
const init=readFileSync('fix-02/voice.mjs','utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
const [alif]=JSON.parse(readFileSync('../../src/curriculum/resources/ar/alphabet.json')).letters
await run(async p=>{
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript({content:'(()=>{'+init.replace("if(!this.src.includes('/audio/fr/'))return","").replace('Math.round(this.currentTime*1000)','Math.round(this.currentTime*1000),new URL(this.src).pathname')+'})()'})
 const click=s=>p.locator(s).first().evaluate(b=>b.click())
 const wait=ms=>p.waitForTimeout(ms)
 const reset=()=>p.evaluate(()=>window.trace=[])
 const trace=()=>p.evaluate(()=>window.trace)
 await p.goto('/')
 for(const scenario of ['missing','change','muted']){
   await p.waitForSelector('[data-home-level]')
   await click('[data-category-id=games]');await click('[data-activity-id=calligraphy]')
   await p.waitForSelector('main canvas');await wait(350)
   if(scenario==='missing')await p.route('**/audio/ar/letters/*',route=>route.abort(),{times:1})
   if(scenario==='muted')await click('[data-global-audio]')
   await reset()
   const b=await p.locator('main canvas').boundingBox()
   for(const [i,o] of alif.tracePoints.entries()){
     await p.mouse.move(b.x+b.width*o.x/100,b.y+b.height*o.y/100)
     if(!i)await p.mouse.down()
     await wait(35)
   }
   await p.mouse.up()
   await p.waitForSelector('main [aria-label="Tracé réussi"]')
   if(scenario==='change')await click('[aria-label="Lettre suivante"]')
   if(scenario==='missing')await p.waitForFunction(()=>window.trace.some(e=>e[0]==='ended'&&e[3].includes('/fr/')),{},{timeout:8500})
   else await wait(2100)
   const events=await trace()
   console.log(scenario,JSON.stringify(events))
   assert.equal(events.filter(e=>e[0]==='talk').length,scenario==='missing'?1:0)
   if(scenario==='missing')assert.ok(events.some(e=>e[0]==='error'))
   if(scenario==='muted'){
     assert.ok(!events.some(e=>e[0]==='playing'))
     await click('[data-global-audio]')
   }
   await click('[data-visit-home]')
 }
 for(const lang of ['fr','en']){
   await p.evaluate(lang=>{
     const k='alif_compagnie_progress_v2'
     localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),uiLocaleId:lang}))
   },lang)
   await p.reload();await p.waitForSelector('[data-alif-supervisor]')
   const l=JSON.parse(readFileSync('../../src/curriculum/locales/'+lang+'/locale.json'))
   const samples=[
     ['success','feedback.vocalCorrect','enc_vocal_success'],['failure','feedback.vocalIncorrect','retry_1'],
     ['encouragement','feedback.spoken.encouragement.vocalRetry','retry_vocal_uncertain'],
     ['success','feedback.tracePassed','enc_bravo_3'],['reward','legacy.progressContext.message.3','enc_bravo_2']
   ]
   for(const [kind,key,spokenKey] of samples){
     const text=(l.messages[key]??l.heritage[key]).replace('{letter}','Bâ').replace('{count}','6').replace('{p0}','Fennec')
     await reset()
     await p.evaluate(event=>window.send(event),{id:key,kind,text,spokenKey})
     await p.waitForFunction(()=>window.trace.some(e=>e[0]==='playing'))
     await p.evaluate(()=>window.player.playbackRate=6)
     await p.waitForFunction(()=>window.trace.some(e=>e[0]==='ended'))
     const events=await trace()
     assert.equal(events.find(e=>e[0]==='show')[2],text)
     assert.deepEqual(events.filter(e=>e[0]==='ended').map(e=>e[3]),['/'+l.audio[spokenKey]])
     const caption=l.messages['audio.'+spokenKey]
     assert.equal(await p.locator('[data-spoken-caption]').innerText(),caption)
     console.log('PASS',lang,key,spokenKey,caption)
     await click('[data-learning-notification] button');await wait(90)
   }
 }
 assert.deepEqual(errors,[])
})
