import assert from 'node:assert/strict'
import {run} from '../browser.mjs'

// Publish controlled fixtures through the mounted provider, without a test API in the app.
async function prepare(p) {
  await p.addInitScript(()=>{
    const now=()=>Math.round(performance.now())
    window.trace=[]
    const NativeAudio=window.Audio
    window.Audio=class extends NativeAudio {
      constructor(...args){
        super(...args)
        for(const e of ['playing','ended','pause','error','waiting'])this.addEventListener(e,()=>{
          if(!this.src.includes('/audio/fr/'))return
          window.player=this
          window.trace.push([e,now(),Math.round(this.currentTime*1000)])
        })
      }
    }
    let old='',speaking=false
    new MutationObserver(()=>{
      const text=document.querySelector('[data-learning-notification] strong')?.innerText||''
      const active=!!document.querySelector('[data-alif-supervisor][data-state=speaking]')
      if(old!==text)window.trace.push([text?'show':'hide',now(),text])
      if(active!==speaking)window.trace.push([active?'talk':'rest',now()])
      old=text
      speaking=active
    }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state']})
    window.send=event=>{
      const el=document.querySelector('[data-alif-supervisor]')
      let node=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
      while(node&&!node.memoizedProps?.value?.publish)node=node.return
      if(!node)throw Error('Supervisor provider unavailable')
      node.memoizedProps.value.publish({context:null,...event})
    }
  })
  await p.setViewportSize({width:393,height:873})
  await p.goto('/')
  await p.waitForSelector('[data-alif-supervisor]')
  await p.locator('[data-home-level]').focus()
}
const long={kind:'success',audio:'enc_game_complete'}
const short={kind:'failure',messageKey:'feedback.numberCountWrong',text:'Essaie encore ! Compte bien un par un.'}
await run(async p=>{
 const errors=[]
 p.on("pageerror",e=>errors.push(e.message))
 await prepare(p)
 const send=(id,event)=>p.evaluate(e=>window.send(e),{id,...event})
 const trace=()=>p.evaluate(()=>window.trace)
 const until=(e,n=1)=>p.waitForFunction(([e,n])=>window.trace.filter(x=>x[0]===e).length>=n,[e,n],{timeout:25000})
 const reset=async()=>{await p.waitForTimeout(100);await p.evaluate(()=>{window.trace=[]})}
 const eventTime=(events,e,n=0)=>events.filter(x=>x[0]===e)[n]?.[1]
 const verify=(events,offset=0)=>{
   const at=e=>eventTime(events,e,offset)
   assert.ok(at('show')<=at('playing')+70)
   assert.ok(Math.abs(at('talk')-at('playing'))<250)
   assert.ok(Math.abs(at('rest')-at('ended'))<250)
   const grace=eventTime(events,'hide')-at('ended')
   assert.ok(grace>=950&&grace<1450,'ended to hide '+grace)
 }
 const silent=async(id,event)=>{
   await reset();await send(id,event);await until('hide')
   const events=await trace()
   console.log(id,JSON.stringify(events))
   const duration=eventTime(events,'hide')-eventTime(events,'show')
   assert.ok(duration>2850&&duration<3400)
   assert.ok(!events.some(x=>x[0]==='talk'||x[0]==='playing'))
 }
 if(process.argv.includes('--live')){
   // The upstream browser harness blocks external traffic by default.
   // Enable the application's normal readiness probe for this isolated profile only.
   if(process.argv.includes('--network'))await p.context().unroute('**/*')
   await p.locator('[data-global-mode]').click()
   await p.locator('[role=radio]').filter({hasText:'En ligne —'}).first().click()
   await p.waitForSelector('[data-global-mode=live]')
   await p.waitForTimeout(process.argv.includes('--network')?3500:600)
   const readiness=await p.locator('[aria-modal=true]').first().innerText()
   console.log('Live preference selected, network enabled',process.argv.includes('--network'),readiness.split('\n').filter(x=>/App Check|non configur|indisponible|en pause|Connexion impossible/.test(x)).map(x=>x.slice(0,80)))
   await p.keyboard.press('Escape')
   await p.waitForSelector('[data-mode-notice]',{state:'detached'})
 }else await p.waitForSelector('[data-global-mode=local]')
 await send('long',long)
 await until('hide')
 await p.waitForTimeout(200)
 const rows=await trace()
 console.log(JSON.stringify(rows))
 if(process.argv.includes('--baseline')){
   assert.ok(rows.some(x=>x[0]==='pause')&&!rows.some(x=>x[0]==='ended'))
   return
 }
 verify(rows)
 await reset();await send('short',short)
 await until('hide')
 const sample=await trace()
 console.log('short',JSON.stringify(sample))
 verify(sample)
 if(process.argv.includes('--network'))return
 await silent('no-asset',{kind:'hint',text:'Aide sans fichier correspondant.'})
 await silent('silent',{...long,silent:true})
 await reset();await send('dismiss',long)
 await until('talk')
 await p.locator('[data-learning-notification] button').click()
 await until('hide')
 assert.ok(await p.evaluate(()=>!window.player.paused&&document.querySelector('[data-state=speaking]')))
 await until('ended');await until('rest')
 console.log('dismiss',JSON.stringify(await trace()))
 await reset()
 await send('sequence1',{kind:'encouragement',audio:'retry_1'})
 await until('talk')
 await send('sequence2',short)
 await until('ended',2);await until('hide')
 const sequence=await trace()
 console.log('sequence',JSON.stringify(sequence))
 assert.ok(eventTime(sequence,'show',1)-eventTime(sequence,'ended')>=950)
 verify(sequence,1)
 assert.deepEqual(errors,[])
 if(process.argv.includes('--live'))return
 await reset()
 await send('pause',long);await until('talk')
 await p.evaluate(()=>window.player.pause());await until('rest')
 await p.waitForTimeout(350)
 assert.ok(await p.locator('[data-learning-notification]').isVisible())
 await p.evaluate(()=>window.player.play());await until('talk',2)
 await until('ended');await until('hide')
 const pause=await trace()
 console.log('pause/resume',JSON.stringify(pause))
 assert.ok(eventTime(pause,'hide')-eventTime(pause,'ended')>=950)
 await reset()
 await send('muted',long);await until('talk')
 await p.locator('[data-global-audio]').click()
 await until('rest');await until('hide')
 const mute=await trace()
 console.log('manual mute',JSON.stringify(mute))
 assert.ok(!mute.some(e=>e[0]==='ended'))
 await p.locator('[data-global-audio]').click()
 await p.route('**/audio/fr/**',r=>r.abort(),{times:1})
 await silent('missing-file',{kind:'encouragement',audio:'retry_vocal_uncertain'})
 assert.ok((await trace()).some(e=>e[0]==='error'))
 await reset()
 await send('slow',long)
 await until('talk')
 await p.evaluate(()=>{window.player.playbackRate=0.4})
 await until('hide')
 const slow=await trace()
 console.log('slow',JSON.stringify(slow))
 assert.ok(eventTime(slow,'ended')-eventTime(slow,'playing')>12000)
 verify(slow)
 assert.deepEqual(errors,[])
})
