import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {run} from '../browser.mjs'

// Use the same instance of soundEngine as the app. Supply an existing clip as a Blob
// instead of sending learner data or changing the persistent Gemini cache.
const root=resolve('../..')
const server=await createServer({root,server:{host:'127.0.0.1',port:0,hmr:false},
  cacheDir:'D:/dev/IA/alif-curriculum-work/ux-navigation-impl-01-fix-02/vite-cache',logLevel:'error'})
try {
 await server.listen()
 const url='http://127.0.0.1:'+server.httpServer.address().port
 await run(async p=>{
   await p.context().route(url+'/**',r=>r.continue())
   const init=readFileSync(new URL('./voice.mjs',import.meta.url),'utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
   await p.addInitScript({content:'(()=>{'+init+'})()'})
   p.setDefaultTimeout(20000)
   await p.goto(url)
   await p.waitForSelector('[data-alif-supervisor]')
   await p.locator('[data-global-mode]').click()
   await p.locator('[role=radio]').filter({hasText:'En ligne —'}).first().click()
   await p.keyboard.press('Escape')
   await p.waitForSelector('[data-global-mode=live]')
   await p.waitForTimeout(500)
   const fr=JSON.parse(readFileSync(resolve(root,'src/curriculum/locales/fr/locale.json'),'utf8'))
   for(const key of ['feedback.numberCountWrong','enc_game_complete']){
     const result=await p.evaluate(async ({key,path})=>{
       const {playAudioMediaUrl}=await import('/src/utils/soundEngine.ts')
       const url=URL.createObjectURL(await (await fetch('/'+path)).blob())
       const time=()=>Math.round(performance.now())
       const times={}
       window.trace=[]
       try{
         await playAudioMediaUrl(url,'fixture',{
           onStart:()=>{
             times.start=time()
             window.send({id:key,kind:'success',audio:'enc_bravo_1'})
           },
           onEnd:()=>{times.end=time()},
           onError:()=>{times.failed=true}
         })
         return times
       }finally{URL.revokeObjectURL(url)}
     },{key,path:fr.audio[key]})
     await p.waitForFunction(()=>window.trace.some(row=>row[0]==='hide'))
     const events=await p.evaluate(()=>window.trace)
     console.log(key,result,JSON.stringify(events))
     assert.ok(result.end>result.start && !result.failed)
     assert.ok(!events.some(x=>x[0]==='talk'||x[0]==='playing'))
     const hide=events.find(x=>x[0]==='hide')[1]
     const show=events.find(x=>x[0]==='show')[1]
     assert.ok(hide-show>2800&&hide-show<3400)
     if(key==='enc_game_complete')assert.ok(result.end>hide+1500)
   }
   console.log('PASS dynamic player kept priority through silent notice expiry')
 })
}finally{await server.close()}
