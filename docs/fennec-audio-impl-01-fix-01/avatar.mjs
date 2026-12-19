import {foxPixels} from './pixels.mjs'
import {run} from '../ux-navigation-impl-01/browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const [version,target]=process.argv.slice(2)
const out=(process.env.ALIF_VISUALS??process.env.ALIF_PROOFS+'/../deliverables/visuels/')+version+'-'+target
mkdirSync(out,{recursive:true})
const strict=version==='FIX-01'
await run(async p=>{
 const errors=[], shots=[], failures=[]
 p.on('pageerror',e=>errors.push(e.message))
 const wait=ms=>p.waitForTimeout(ms)
 const click=async s=>p.locator(s).first().evaluate(b=>b.click())
 const label=async t=>p.getByText(t,{exact:true}).first().evaluate(b=>b.click())
 const canvas=p.locator('main canvas:visible').first()
 const words='main div[role=button][aria-pressed]',boxes='main div[role=button]:not([aria-pressed])'
 const byKey=s=>p.locator(s).evaluateAll(els=>els.map(el=>{
   let f=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
   while(f&&f.key===null)f=f.return
   return f?.key
 }))
 const mobile=target==='Redmi'?{width:393,height:873}:{width:600,height:1024}
 await p.setViewportSize(mobile)
 await p.addInitScript(()=>{
   const q=s=>document.querySelector(s)
   const center=el=>{
     if(!el)return null
     const b=el.getBoundingClientRect()
     return [Math.round(b.left+b.width/2),Math.round(b.top+b.height/2)]
   }
   let first,prev
   window.timeline=[]
   window.sample=()=>{
     const b=q('[data-alif-supervisor]'),svg=b?.querySelector('svg.alif-fennec')
     const anchor=q('[data-supervisor-home-anchor],[data-supervisor-learning-anchor]')
     if(!first&&svg)first=svg
     const slot=center(anchor), fox=center(svg), r=svg?.getBoundingClientRect()
     const visible=!!(r&&r.width>=29&&r.height>=29&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&getComputedStyle(svg).visibility==='visible'&&getComputedStyle(svg).opacity!=='0')
     const node=fox&&document.elementFromPoint(...fox)
     const mouth=b?.querySelector('.alif-fennec-mouth')
     const notice=q('[data-learning-notification]')
     return {state:b?.dataset.state,hidden:b?.hidden,visible,slot,fox,remount:!!first&&svg!==first,hit:node?.closest('[data-alif-supervisor]')?'avatar':node?.tagName,
       anim:svg&&getComputedStyle(svg).animationName,mouth:mouth&&getComputedStyle(mouth).animationName,notice:notice?.dataset.learningNotification,screen:q('main h1')?.textContent}
   }
   const scan=()=>{
     const data=window.sample(),key=JSON.stringify(data)
     if(key!==prev){window.timeline.push({ms:Math.round(performance.now()),...data});prev=key}
     requestAnimationFrame(scan)
   }
   requestAnimationFrame(scan)
   const Native=window.Audio
   window.media=[]
   window.Audio=class extends Native{constructor(...args){super(...args);for(const e of ['playing','ended','error','pause'])this.addEventListener(e,()=>{
     if(this.src.includes('/audio/'))window.media.push([e,Math.round(performance.now()),new URL(this.src).pathname])
   })}}
 })
 async function snap(name,delay=90){
   await wait(delay)
   const data=await p.evaluate(()=>window.sample())
   const buf=await p.screenshot({path:out+'/'+name+'.png'})
   const pixels=await foxPixels(p,buf,data.slot??data.fox)
   if(!data.visible||data.remount||pixels<100)failures.push(name)
   shots.push({name,pixels,...data})
   console.log(name,pixels,data.state,data.anim,data.mouth,data.slot,data.fox,data.hit)
 }
 const home=async level=>{
   if(!await p.locator('[data-home-level]').count())await click('[data-visit-home]')
   await p.waitForSelector('[data-home-level]')
   await p.selectOption('[data-home-level]',level)
   await p.waitForFunction(n=>JSON.parse(localStorage.alif_compagnie_progress_v2).schoolLevelId===n,level)
   await wait(120)
 }
 async function draw(held){
   const b=await canvas.boundingBox()
   await p.mouse.move(b.x+b.width*.25,b.y+b.height*.25);await p.mouse.down()
   await p.mouse.move(b.x+b.width*.65,b.y+b.height*.65,{steps:4})
   if(held)await snap(held)
   await p.mouse.up()
 }
 async function match(correct){
   const [key]=await byKey(words), index=(await byKey(boxes)).findIndex(k=>(k===key)===correct)
   assert.ok(index>=0&&key)
   await p.locator(words).first().press('Enter')
   await p.waitForSelector(words+'[aria-pressed=true]')
   await p.locator(boxes).nth(index).evaluate(b=>b.click())
 }
 try{
   await p.goto('/');await p.waitForSelector('[data-global-mode=local]')
   await home('3P')
   await click('[data-workshops]');await click('[data-activity-id=copier-mots]')
   await canvas.waitFor()
   await snap('01-ardoise')
   await draw('02-trait')
   await snap('03-apres')
   await label('Effacer');await snap('04-effacer')
   await draw();await label('Comparer');await snap('05-comparer')
   await home('2P');await click('[data-category-id=theme-2p-thematic-vocab]')
   await click('[data-activity-id=treasure-chest]');await p.locator(words).first().waitFor()
   await snap('06-coffre')
   await match(false);await snap('07-erreur',220)
   await wait(3000)
   await match(true);await snap('08-score',150)
   await snap('09-repos',1300)
   for(const n of [4,8,6,4]){
     await label(n+' mots');await wait(150)
     await snap('10-tresors-'+n+'-'+shots.length)
   }
   await click('[aria-label="Nouvelle partie"]');await snap('11-reinitialiser')
   if(strict){
     const state=async expected=>p.waitForFunction(s=>window.sample().state===s,expected,{timeout:9000})
     const fire=async event=>p.evaluate(event=>{
       const b=document.querySelector('[data-alif-supervisor]')
       let fiber=b[Object.keys(b).find(k=>k.startsWith('__reactFiber$'))]
       while(fiber&&!fiber.memoizedProps?.value?.publish)fiber=fiber.return
       fiber.memoizedProps.value.publish({context:null,...event})
     },event)
     const close=async()=>{
       const notice=p.locator('[data-learning-notification]')
       if(await notice.count())await notice.locator('button').click()
       await notice.waitFor({state:'detached'})
     }
     const shotState=async (name,expected,anim)=>{
       await state(expected)
       await snap(name,75)
       const shot=shots.at(-1)
       assert.equal(shot.state,expected)
       if(anim)assert.equal(shot[expected==='speaking'?'mouth':'anim'],anim)
     }
     const canvasInk=()=>canvas.evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x))
     await close()
     for(const n of [8,6,4,6,4]){
       await label(n+' mots')
       await p.waitForFunction(([s,n])=>document.querySelectorAll(s).length===n,[words,n])
     }
     await snap('12-rapide')
     await p.evaluate(()=>window.media=[])
     await fire({kind:'success',id:'success',audio:'enc_game_complete',silent:true})
     await shotState('13-felicitations-silence','success','alif-fennec-happy')
     await shotState('14-repos-silence','compact')
     assert.deepEqual(await p.evaluate(()=>window.media),[])
     await close()
     await fire({kind:'encouragement',id:'encouragement',text:'Tu peux t’entraîner encore.',silent:true})
     await shotState('15-encouragement','encouragement','alif-fennec-nod')
     await state('compact');await close()
     await fire({kind:'success',id:'spoken',audio:'enc_game_complete'})
     await shotState('16-voix','speaking','alif-fennec-speaking')
     await close()
     await shotState('17-voix-sans-texte','speaking','alif-fennec-speaking')
     await shotState('18-fin-voix','compact')
     assert.ok(await p.evaluate(()=>window.media.some(e=>e[0]==='ended')))
     await fire({kind:'success',id:'cancel',audio:'enc_game_complete'})
     await state('speaking')
     await click('[data-global-audio]')
     await shotState('19-annulation','compact')
     await click('[data-global-audio]');await close()
     await p.route('**/audio/fr/**',r=>r.abort(),{times:1})
     await fire({kind:'failure',id:'missing',audio:'retry_1'})
     await p.waitForFunction(()=>window.media.some(e=>e[0]==='error'))
     await shotState('20-absent','encouragement','alif-fennec-nod')
     await state('compact');await close()
     for(const level of ['3P','4P','5P','6P','7P','8P']){
       await home(level)
       await state('idle')
       await click('[data-workshops]');await click('[data-activity-id=copier-mots]')
       await canvas.waitFor();await wait(140)
       await draw('21-trait-'+level)
       assert.ok(await canvasInk())
       await click('[aria-label="Annuler le dernier tracé"]')
       assert.ok(!await canvasInk())
       await draw();await label('Effacer')
       assert.ok(!await canvasInk())
       await draw();await label('Comparer')
       await click('button[aria-label*="Compare avec le modèle"]')
       await state('speaking')
       await state('compact')
       await label('Suivant');await wait(80)
       assert.ok(!await canvasInk())
       await snap('22-nouveau-'+level)
     }
     await home('2P');await snap('23-accueil')
     assert.equal(shots.at(-1).state,'idle')
     assert.equal(shots.find(s=>s.name==='07-erreur').anim,'alif-fennec-nod')
     assert.equal(shots.find(s=>s.name==='08-score').anim,'alif-fennec-happy')
     assert.equal(shots.find(s=>s.name==='09-repos').state,'compact')
   }
 }finally{
   const trace=await p.evaluate(()=>({timeline:window.timeline,media:window.media}))
   writeFileSync(out+'/trace.json',JSON.stringify({version,target,shots,failures,errors,...trace},null,2))
   console.log('failures',failures)
   if(strict){
     assert.deepEqual(errors,[])
     assert.deepEqual(failures,[])
     assert.deepEqual(trace.timeline.filter(s=>s.state&&(!s.visible||s.hidden||s.remount)),[])
     assert.deepEqual(trace.timeline.filter(s=>s.slot&&s.state&&s.slot.some((x,i)=>Math.abs(x-s.fox[i])>5)),[])
   }
 }
})
