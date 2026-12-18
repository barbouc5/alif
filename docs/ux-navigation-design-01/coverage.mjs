import {run} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const errors=[]
await run(async p=>{
 p.on('pageerror',e=>errors.push(e.message))
 await p.setViewportSize({width:320,height:568})
 await p.goto(pathToFileURL(resolve('prototype/index.html')).href)
 const coverage=await p.evaluate(()=>{
 const screens=[],bad=[],ids=new Set()
 function tap(s){
  const el=document.querySelector('[data-go="'+s+'"]')
  if(!el)throw Error(s+'/'+document.querySelector('main').innerText)
  el.click()
 }
 function inspect(k,code,t){
  const row=k+'/'+code
  if(t){
   ids.add(k+'/'+t.id)
   if(!document.querySelector('article').textContent.includes(t.promptFr))throw Error(row+' prompt')
  }
  const wide=[...document.querySelectorAll('header,button,footer,.wrap,article,.tabs,.scroll,.keys,.answers,.arabic')].filter(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+1)
  const small=[...document.querySelectorAll('button,select,summary')].filter(x=>x.offsetWidth&&Math.min(x.offsetWidth,x.offsetHeight)<44)
  if(wide.length||small.length)bad.push([row,wide.map(x=>x.className||x.tagName),small.map(x=>x.dataset.go)])
  screens.push([row,t?.id||'',t?.kind||''])
 }
 for(const [k,c] of Object.entries(alif.data)){
  const select=document.querySelector('select')
  select.value=k;select.dispatchEvent(new Event('change',{bubbles:true}))
  inspect(k,'home')
  const check=id=>{
   tap('check/'+id)
   for(const task of c.checks.find(a=>a.id===id).tasks){
    const t=c.tasks[task]
    inspect(k,'check/'+id,t)
    if(t.listening||t.listenToSupport){
     if(document.querySelector('[data-go=heard]'))tap('heard')
     else{tap('audio');tap('heard');tap('audio')}
    }
    if(t.kind==='choice')tap('pick/'+t.correctIndex)
    if(t.kind==='ordering')t.tokens.forEach((_,i)=>tap('tile/'+i))
    if(t.kind==='short-answer'){
     const el=document.querySelector('textarea')
     el.value=t.answersAr[0];el.dispatchEvent(new Event('input',{bubbles:true}))
    }
    tap(['observation','revision'].includes(t.kind)?'practice':'verify')
    tap('advance')
   }
   inspect(k,'score/'+id);tap('back')
  }
  if(c.units.length){
   tap('program');inspect(k,'program');check(c.diag);check(c.final)
   for(const u of c.units){
    tap('unit/'+u.id);inspect(k,'unit/'+u.id);check(u.check)
    for(const l of u.lessons){
     tap('lesson/'+l.id)
     const steps=l.steps.length?l.steps:[{id:'fiche'},...l.practice.map(id=>({id,taskId:id}))]
     for(const [i,s] of steps.entries()){
      if(i)tap('next')
      inspect(k,l.id+'/'+s.id,c.tasks[s.taskId])
      for(let j=1;j<(s.frames?.length||0);j++){tap('next');inspect(k,l.id+'/'+s.id+'/'+j)}
     }
     tap('result/'+l.id);inspect(k,'result/'+l.id);check(l.check);if(l.transfer)check(l.transfer)
     tap('choice')
    }
    tap('back')
   }
   tap('home')
  }
  for(const t of c.themes){
   if(t.ids.length!==1){tap('group/'+t.id);inspect(k,'group/'+t.id)}
   for(const id of t.ids){tap('tool/'+id);inspect(k,'tool/'+id);tap('back')}
   if(t.ids.length!==1)tap('home')
  }
  if(c.hub){
   tap('hub');inspect(k,'hub')
   for(const t of c.tools){tap('tool/'+t.id);inspect(k,'hub/'+t.id);tap('back')}
   tap('home')
  }
 }
 return {tasks:ids.size,views:screens.length,bad,screens}
 })
 console.log(coverage.tasks,coverage.views,coverage.bad.slice(0,10),errors.slice(0,3))
 writeFileSync('coverage.json',JSON.stringify({...coverage,errors},null,1))
 assert.equal(coverage.tasks,387);assert.deepEqual(errors,[]);assert.deepEqual(coverage.bad,[])
})
