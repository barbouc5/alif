import {run} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=resolve(process.argv[2]||'.')
const report={gallery:0,slides:0,links:0,errors:[]}
const url=s=>pathToFileURL(resolve(base,s)).href
for(const name of readdirSync(base).filter(s=>s.endsWith('.md'))){
 for(const [,link] of readFileSync(resolve(base,name),'utf8').matchAll(/\]\(([^)]+)\)/g)){
  if(link.startsWith('http'))continue
  assert(existsSync(resolve(base,link.split(/[?#]/)[0])),name+' → '+link)
  report.links++
 }
}
await run(async p=>{
 p.on('pageerror',e=>report.errors.push(e.message))
 p.on('request',r=>{if(!/^(data:|file:)/.test(r.url()))report.errors.push(r.url())})
 const decoded=async()=>p.evaluate(async()=>{
  await Promise.all([...document.images].map(img=>img.decode()))
  if(document.documentElement.scrollWidth>innerWidth+1)throw Error('horizontal')
 })
 await p.setViewportSize({width:1366,height:900})
 await p.goto(url('index.html'));await decoded()
 await p.screenshot({path:'comparaison/revue.png'})
 for(const view of ['ref','before','demo','sizes']){
  await p.click('[data-view='+view+']')
  for(let j=0;j<(view==='sizes'?11:1);j++){
   if(view==='sizes')await p.selectOption('#sizes',{index:j})
   const n=await p.locator('#route option').count()
   for(let i=0;i<n;i++){
    await p.selectOption('#route',{index:i});await decoded();report.gallery++
   }
  }
 }
 await p.setViewportSize({width:320,height:568})
 await p.click('[data-view=ref]');await decoded()
 await p.goto(url('demonstrations.html'))
 for(let j=0;j<5;j++){
  await p.selectOption('#format',{index:j})
  for(let i=0;i<6;i++){
   await p.selectOption('#route',{index:i})
   const n=Number((await p.innerText('#count')).split('/')[1])
   for(let k=0;k<n;k++){await decoded();report.slides++;await p.locator('#next').evaluate(x=>x.click())}
  }
 }
 await p.goto(url('ALIF-NAVIGATION.html')+'?niveau=3P')
 const tap=a=>p.locator('[data-go="'+a+'"]:visible').first().click()
 await decoded()
 await tap('program');await decoded()
 await tap('unit/notre-bibliotheque');await tap('lesson/biblio-voyelles');await tap('step/1');await tap('home')
 await tap('program');await tap('unit/vetements');await tap('lesson/demonstratifs');await tap('home')
 await tap('group/3p-syllabes');await tap('lesson/biblio-voyelles/contraste');await tap('home')
 await p.reload();await tap('resume')
 assert.equal(await p.innerText('h1'),'Montrer et nommer')
 await tap('back')
 const key='alif.maquette.navigation.01'
 await p.evaluate(key=>{
  const s=JSON.parse(localStorage.getItem(key))
  s.recent['3P'][0].step='retire'
  localStorage.setItem(key,JSON.stringify(s))
 },key)
 await p.reload();await tap('resume');assert.match(await p.innerText('article h2'),/son court/)
 await tap('home')
 await p.selectOption('select','2P')
 await tap('group/theme-2p-everyday-words');await tap('tool/word-builder')
 for(const n of [0,1,2])await tap('tile/'+n)
 await tap('assemble');assert.match(await p.innerText('[role=status]'),/Bravo/)
 await tap('back');assert.equal(await p.innerText('h1'),'Mots du quotidien')
 await tap('home')
 await p.selectOption('select','8P')
 await tap('program');await tap('unit/projet-final');await tap('lesson/proposition');await tap('step/1')
 await tap('type/1');await tap('keys/2');await tap('type/0')
 assert.equal(await p.inputValue('textarea'),'بَ')
 await tap('home');await p.goto('about:blank');await p.goto(url('ALIF-NAVIGATION.html'))
 await tap('resume');assert.equal(await p.inputValue('textarea'),'بَ')
 assert.deepEqual(report.errors,[])
 console.log(report)
})
if(!process.argv[2])writeFileSync('controle.json',JSON.stringify(report,null,2))
