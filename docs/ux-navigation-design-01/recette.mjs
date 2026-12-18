import {run} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const output='essais'
mkdirSync(output,{recursive:true})
const formats={pilote:[430,932],petit:[320,568],redmi:[393,873],rotation:[873,393],fire7p:[600,1024],fire7l:[1024,600],hd8p:[800,1280],hd8l:[1280,800],tablette:[768,1024],compact:[360,640],court:[640,360]}
const results=[],issues=[],requests=new Set()
const entry=pathToFileURL(resolve(process.argv[2]||'prototype/index.html')).href
await run(async p=>{
 p.on('pageerror',e=>issues.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith('data:'))requests.add(r.url())})
 p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))issues.push('failed '+r.url().slice(0,90))})
 const cdp=await p.context().newCDPSession(p)
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
 const click=async a=>p.locator('[data-go="'+a+'"]:visible').first().click()
 const seq=async(...list)=>{for(const a of list)await click(a)}
 const pick=async n=>p.selectOption('.hero select',n+'P')
 const check=async name=>assert.equal(await p.locator('main').getAttribute('class'),name)
 await p.goto(entry)
 const decode=await p.evaluate(async()=>{
  const paths=[...new Set(Object.values(alif.audio))]
  for(const path of paths)await new Promise((ok,no)=>{
   const a=new Audio()
   a.onloadedmetadata=()=>a.duration>0?ok():no('duration')
   a.onerror=()=>no('error '+path.slice(0,80))
   a.src=path
  })
  return paths.length
 })
 console.log('MP3',decode)
 for(const [name,[width,height]] of Object.entries(formats)){
  await p.setViewportSize({width,height})
  const shot=async(label,force=false)=>{
   await p.evaluate(async()=>{await Promise.all([...document.images].map(x=>x.decode()))})
   const m=await p.evaluate(()=>{
    const body=document.querySelector('.scroll')
    const buttons=[...document.querySelectorAll('button,select,summary,textarea')].filter(x=>x.offsetWidth)
    const rect=x=>x.getBoundingClientRect()
    const art=document.querySelector('article')
    const overflow=[...document.querySelectorAll('header,main,.wrap,.scroll,.card,button,.tabs,.keys,.arabic,article,footer,dialog')].filter(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+1).map(x=>x.className||x.dataset.go||x.tagName)
    return {min:Math.floor(Math.min(...buttons.map(x=>Math.min(rect(x).width,rect(x).height)))),overflow,scroll:body.clientHeight,extra:body.scrollHeight-body.clientHeight,
     article:art?Math.round(Math.min(rect(art).bottom,rect(body).bottom)-Math.max(rect(art).top,rect(body).top)):null,
     h1:document.querySelectorAll('h1').length,menu:document.querySelectorAll('[data-go=menu]').length,home:!!document.querySelector('.home')}
   })
   results.push({name,label,...m})
   if(m.overflow.length||m.min<44||m.h1!==1||m.menu!==(m.home?0:1)){console.log(name,label,m);issues.push([name,label,m])}
   if(name==='pilote'||force)await p.screenshot({path:output+'/'+name+'-'+label+'.png'})
  }
  await pick(3);await shot('01-accueil',true)
  await click('program');await shot('02-programme')
  await click('unit/notre-bibliotheque');await shot('03-unite')
  await click('lesson/biblio-voyelles');await shot('04-decouverte',true)
  await click('step/1');await shot('05-comprends')
  await click('step/4');if(name==='pilote')await seq('tile/0','tile/1');await shot('06-ordre')
  await click('verify')
  await seq('next','pick/0','verify')
  assert.match(await p.innerText('[role=status]'),/Essaie/)
  await shot('07-erreur')
  await seq('pick/1','verify')
  assert.match(await p.innerText('[role=status]'),/Bravo/)
  await shot('08-bravo',name==='redmi')
  if(name==='pilote'){
   const pos=await p.locator('article').boundingBox()
   await p.waitForTimeout(3250)
   assert.equal(await p.innerText('[role=status]'),'')
   assert.deepEqual(await p.locator('article').boundingBox(),pos)
   await click('help');await shot('09-aide');await click('close')
  }
  await click('result/biblio-voyelles');await shot('10-bilan')
  await seq('choice','lesson/biblio-ecrire','step/2')
  await p.locator('canvas').scrollIntoViewIfNeeded()
  if(name==='pilote'){
   const r=await p.locator('canvas').boundingBox()
   const draw=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:r.x+x*r.width,y:r.y+y*r.height}]})
   await draw('touchStart',.78,.40)
   for(const [x,y] of [[.76,.50],[.7,.56],[.5,.59],[.32,.57],[.24,.52],[.23,.42]])await draw('touchMove',x,y)
   await draw('touchEnd')
   await draw('touchStart',.50,.75);await draw('touchEnd')
   await p.waitForTimeout(150)
  }
  await shot('11-ardoise',true)
  await click('next')
  if(name==='pilote'){
   await click('sound/ar_word_sl_sw_qaf_3')
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('alif.maquette.navigation.01')).work['3P/biblio-dictee-crayon']?.listened)
   for(const k of 'قلم')await p.locator('.keys button').filter({hasText:k}).first().click()
   assert.equal(await p.inputValue('textarea'),'قلم')
   await click('verify')
   assert.match(await p.innerText('[role=status]'),/Bravo/)
  }
  if(name==='pilote')await p.waitForTimeout(3100)
  if(height<750)await p.locator('.keyboard').evaluate(el=>el.scrollIntoView({block:'start'}))
  else await p.locator('textarea').scrollIntoViewIfNeeded()
  await shot('12-clavier',true)
  await click('home')
  if(name==='pilote'){await p.reload();await check('home')}
  await click('resume')
  assert.equal(await p.inputValue('textarea'),'قلم')
  await shot('13-reprise')
  await click('prev')
  assert(await p.locator('canvas').evaluate(x=>x.getContext('2d').getImageData(0,0,x.width,x.height).data.some(c=>c)))
  await seq('next','home','hub');await shot('14-ateliers')
  await click('tool/construire');await shot('15-atelier')
  await seq('back','menu');await shot('16-menu')
  await seq('close','home')
  await pick(8)
  await seq('program','unit/projet-final','lesson/proposition','step/1')
  if(name==='pilote'){
   for(const k of 'أكتب'){
    if(k==='أ')await click('keys/1')
    if(k==='ك')await click('keys/0')
    await p.locator('.keys button').filter({hasText:k}).first().click()
   }
  }
  if(height<750)await p.locator('.keyboard').evaluate(el=>el.scrollIntoView({block:'start'}))
  await shot('17-redaction',true)
  await click('home')
  await pick(6)
  await seq('group/6p-lire','filter/contexte-coin-lecture','lesson/coin-indice/indice')
  await shot('18-lecture',true)
  await click('back')
  assert.equal(await p.innerText('.filters [aria-pressed=true]'),'Le coin lecture')
  await shot('19-retour')
  await click('home')
  await pick(1);await click('group/games');await shot('20-jeux')
  await seq('tool/letter-hunt','pick/1','hunt')
  await shot('21-chasse')
  await click('home')
  if(name==='pilote'){
   await pick(3)
   await seq('program','unit/vetements','lesson/tanwin','result/tanwin','check/tanwin-formatif','pick/0','verify','advance')
   await shot('22-evaluation')
   await seq('home','program')
   assert.match(await p.innerText('[data-go="unit/vetements"]'),/33%/)
   await shot('23-progres')
   await click('home')
   await click('settings');await shot('24-reglages');await click('close')
   await seq('mode','live');await shot('25-mode');await seq('mode','local')
   await pick(6)
   await p.reload()
   assert.equal(await p.inputValue('select'),'6P')
   await seq('group/6p-lire','filter/contexte-coin-lecture','lesson/coin-indice/indice','menu')
   await p.evaluate(()=>history.back())
   await p.waitForSelector('dialog',{state:'hidden'})
   await check('lesson')
   await p.evaluate(()=>history.back())
   await p.waitForSelector('main.group')
   assert.equal(await p.innerText('.filters [aria-pressed=true]'),'Le coin lecture')
   assert.equal(await p.evaluate(()=>document.activeElement.dataset.go),'lesson/coin-indice/indice')
   await click('home');await pick(3)
   await click('resume');assert.equal(await p.inputValue('textarea'),'قلم');await click('home')
  }
  console.log(name,'ok')
 }
 assert([...requests].every(x=>x.startsWith('file:')))
 writeFileSync(output+'/qualification.json',JSON.stringify({engine:p.context().browser()?.version(),formats,decode,results,issues},null,2))
 assert.deepEqual(issues,[])
})




