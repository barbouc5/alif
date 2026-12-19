import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {run} from '../ux-navigation-impl-01/browser.mjs'

// Existing FIX-02 instrumentation on real HTML audio, extended to the Arabic model.
const init=readFileSync('fix-02/voice.mjs','utf8').replaceAll('\r','').split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
const fr=JSON.parse(readFileSync('../../src/curriculum/locales/fr/locale.json'))
const letters=JSON.parse(readFileSync('../../src/curriculum/resources/ar/alphabet.json')).letters
const tests=process.argv.slice(2)
await run(async p=>{
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript({content:'(()=>{'+init.replace("if(!this.src.includes(\'/audio/fr/\'))return","").replace('Math.round(this.currentTime*1000)','Math.round(this.currentTime*1000),new URL(this.src).pathname')+'})()'})
 await p.setViewportSize({width:800,height:1024})
 const click=async s=>p.locator(s).first().evaluate(b=>b.click())
 const button=t=>p.locator('main button').filter({hasText:t}).first().evaluate(b=>b.click())
 const wait=ms=>p.waitForTimeout(ms)
 const reset=()=>p.evaluate(()=>window.trace=[])
 const trace=()=>p.evaluate(()=>window.trace)
 const ended=async (count=1)=>p.waitForFunction(n=>window.trace.filter(e=>e[0]==='ended').length>=n,count,{timeout:13000})
 const home=async (level='1P',preferences={})=>{
   await p.goto('/')
   await p.waitForSelector('[data-home-level]')
   await p.evaluate(prefs=>{
     const k='alif_compagnie_progress_v2'
     localStorage.setItem(k,JSON.stringify({...JSON.parse(localStorage.getItem(k)),schoolLevelId:'1P',supervisor:prefs}))
   },preferences)
   await p.reload()
   await p.waitForSelector('[data-global-mode=local]')
   await p.selectOption('[data-home-level]',level)
   await wait(150)
 }
 const game=async id=>{
   await home()
   await click('[data-category-id=games]')
   await click('[data-activity-id="'+id+'"]')
   await wait(250)
 }
 const check=async (name,expected,model=true)=>{
   await ended(model?2:1)
   await wait(180)
   const events=await trace()
   console.log(name,JSON.stringify(events))
   const finished=events.filter(e=>e[0]==='ended')
   assert.equal(finished.length,model?2:1)
   const asset=finished.at(-1)[3]
   if(model){
     assert.match(finished[0][3],/^\/audio\/ar\//)
     assert.ok(finished[0][1]<=events.find(e=>e[0]==='playing'&&e[3]===asset)[1])
   }
   assert.equal(events.filter(e=>e[0]==='talk').length,1)
   assert.equal(events.filter(e=>e[0]==='rest').length,1)
   const key=expected.find(k=>'/'+fr.audio[k]===asset)
   assert.ok(key,asset)
   if(name!=='compare'){
     const caption=fr.messages['audio.'+key]??fr.messages[key]??fr.heritage[key]??fr.audioCaptions[key]
     const notice=await p.locator('[data-learning-notification]').innerText()
     assert.ok(notice.includes(caption),JSON.stringify({caption,notice}))
   }
 }
 const bravo=['enc_bravo_1','enc_bravo_2','enc_bravo_3']
 const stroke=async points=>{
   const b=await p.locator('main canvas:visible').first().boundingBox()
   const move=([x,y])=>p.mouse.move(b.x+b.width*x/100,b.y+b.height*y/100)
   await move(points[0]);await p.mouse.down()
   for(const xy of points.slice(1)){await move(xy);await wait(25)}
   await p.mouse.up()
 }
 // React keys identify shuffled pairs without revealing any card to the app.
 const byKey=selector=>p.locator(selector).evaluateAll(els=>els.map(el=>{
   let f=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
   while(f&&f.key===null)f=f.return
   return f?.key
 }))
 const cases={
   async mastery(){
     await home();await click('[data-category-id=alphabet]');await click('[aria-label="Chapitre suivant"]');await wait(3800)
     await reset();await button(/Valider/)
     await check('mastery',['legacy.progressContext.message.2'],false)
   },
   async hunt(){
     await game('letter-hunt')
     await wait(1800);await reset()
     // Inspect only the shuffled answer order. All answers use the actual buttons.
     const keys=await p.evaluate(()=>{
       const el=document.querySelector('main button span[dir=rtl]')
       let f=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
       for(;f;f=f.return){
         for(let h=f.memoizedState;h;h=h.next){
           const deck=h.memoizedState
           if(Array.isArray(deck)&&deck[0]?.options?.[0]?.displayGlyph)
             return deck.map(q=>q.options.find(o=>o.isCorrect).id)
         }
       }
     })
     assert.ok(keys?.length)
     const selector='main button:has(span[dir=rtl])'
     for(const [i,key] of keys.entries()){
       const pos=(await byKey(selector)).indexOf(key)
       assert.ok(pos>=0,key)
       await reset()
       await p.locator(selector).nth(pos).evaluate(b=>b.click())
       if(i<keys.length-1){
         await ended(2)
         const ends=(await trace()).filter(e=>e[0]==='ended')
         assert.equal(ends[0][3],'/'+fr.audio['annual.correct.fr'])
         assert.match(ends[1][3],/^\/audio\/ar\//)
         console.log('hunt',i,JSON.stringify(ends))
       }
     }
     await check('hunt-end',['feedback.spoken.success.letterHunt'],false)
   },
   async trace(){
     await game('calligraphy')
     await reset();await stroke(letters[0].tracePoints.map(o=>[o.x,o.y]))
     await check('trace',bravo)
   },
   async gap(){
     await game('draw-missing-letter')
     await button(/28 lettres/);await p.locator('[role=dialog] button').filter({hasText:'Bâ'}).first().click()
     await wait(3400)
     const {points,dots}=await p.evaluate(()=>{
       const path=[...document.querySelectorAll('main svg polyline')].find(x=>x.getAttribute('points')?.split(' ').length>=3)
       const points=path.getAttribute('points').split(' ').map(p=>p.split(',').map(Number))
       return {points,dots:[...path.parentElement.querySelectorAll('circle')].slice(points.length).map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')])}
     })
     await reset();await stroke(points)
     for(const dot of dots)await stroke([dot])
     await check('gap',bravo)
   },
   async order(){
     await game('alphabet-order')
     await button(/Mélanger/)
     for(let i=0;i<28;i++){
       await wait(100)
       if(!await p.locator('main button').filter({hasText:'Indice'}).count())break
       await reset();await button(/Indice/)
     }
     await check('order',['enc_game_complete'])
   },
   async drawing(){
     await home();await click('[data-category-id=draw]');await wait(400)
     await stroke([[20,20],[50,50],[65,85]])
     await reset();await button(/J’ai fini/)
     await check('drawing',['enc_draw_success'])
   },
   async memory(){
     await game('memory')
     const selector='main button:has(span[aria-label])'
     const keys=await byKey(selector)
     const pairs=keys.filter(k=>k?.endsWith('_fr'))
     assert.ok(pairs.length)
     for(const id of pairs){
       for(const k of [id,id.replace(/_fr$/,'_ar')]){
         const pos=(await byKey(selector)).indexOf(k)
         assert.ok(pos>=0,k)
         await reset();await p.locator(selector).nth(pos).evaluate(b=>b.click());await wait(100)
       }
     }
     await check('memory',['feedback.spoken.success.memory'])
   },
   async chest(){
     await game('treasure-chest')
     const words='main div[role=button][aria-pressed]',targets='main div[role=button]:not([aria-pressed])'
     const keys=await byKey(words)
     assert.ok(keys.length)
     for(const k of keys){
       const pos=(await byKey(targets)).indexOf(k)
       assert.ok(pos>=0,k)
       await p.locator(words).first().press('Enter');await wait(180)
       await reset();await p.locator(targets).nth(pos).evaluate(b=>b.click());await wait(100)
     }
     await check('chest',bravo)
   },
   async words(){
     await game('word-builder')
     for(let i=0;i<120;i++){
       await wait(80)
       if(await p.getByText('Récompense',{exact:true}).count()){await button(/Récompense/);break}
       if(await p.getByText('Mot suivant',{exact:true}).count())await button(/Mot suivant/)
       else {await reset();await button(/Indice/)}
     }
     await check('words',['feedback.spoken.success.wordBuilder'])
   },
   async compare(){
     await home('3P');await click('[data-workshops]');await click('[data-activity-id=copier-mots]');await wait(400)
     await stroke([[20,20],[50,50],[65,85]])
     await reset();await button(/Comparer/);await wait(650)
     assert.deepEqual(await trace(),[])
     await click('button[aria-label*="Compare avec le modèle"]')
     await check('compare',['essential.compare.fr'],false)
   }
 }
 for(const name of tests.length?tests:Object.keys(cases)){
   try {await cases[name]();console.log('PASS',name)}
   catch(e){console.error('FAIL',name,e.message,(await p.locator('main').innerText()).slice(0,380),JSON.stringify(await trace()).slice(-900));process.exitCode=1}
 }
 assert.deepEqual(errors,[])
})
