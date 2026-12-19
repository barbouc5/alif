import {run} from '../ux-navigation-impl-01/browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const rows=[],errors=[],overflow=[]
const mode=process.argv[2]
await run(async p=>{
 p.on('pageerror',e=>errors.push(e.message))
 await p.setViewportSize({width:320,height:568})
 await p.addInitScript(()=>{
 window.media=[]
 const Native=window.Audio
 window.Audio=class extends Native{constructor(...args){super(...args);for(const e of ['playing','ended','error'])this.addEventListener(e,()=>{window.media.push([e,new URL(this.src).pathname]);if(e==='playing')this.playbackRate=12})}}
 })
 await p.goto('/')
 await p.waitForSelector('[data-home-level]')
 const levels=await p.locator('[data-home-level] option:enabled').evaluateAll(els=>els.map(el=>el.value))
 assert.ok(levels.length>0)
 for(const n of levels){
  const plan=JSON.parse(readFileSync('../../src/curriculum/levels/'+n.toLowerCase()+'/curriculum.json')).annualPlan
  if(!plan)continue
  await p.selectOption('[data-home-level]',n)
  await p.waitForFunction(n=>JSON.parse(localStorage.alif_compagnie_progress_v2).schoolLevelId===n,n)
  const result=await p.evaluate(async plan=>{
    const tasks=[],steps=[],checks=[],issues=[]
    const q=s=>document.querySelector(s)
    const tick=()=>new Promise(r=>setTimeout(r,6))
    function check(){
      const bad=[...document.querySelectorAll('main button, main input,main canvas,main textarea, main [lang=ar]')].some(b=>{
        const r=b.getBoundingClientRect();return r.width>0 && (r.left < -1||r.right>innerWidth+1)
      })
      if(bad||q('[data-visit-scroll]')?.scrollWidth>innerWidth+1)issues.push(q('[data-task]')?.dataset.task||q('[data-learning-step]')?.dataset.learningStep)
    }
    async function click(s){
      const b=typeof s==='string'?q(s):s
      if(!b||b.disabled)throw Error('Unavailable '+s+' '+q('main').innerText.slice(0,260))
      b.click();await tick()
    }
    const btn=t=>[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===t)
    const advance=()=>click('[data-learning-actions] button:last-of-type:not([aria-label="Étape précédente"])')
    let lastSkip = -Infinity
    async function answer(t){
      if(q('[data-task]')?.dataset.task!==t.id)throw Error(t.id+' vs '+q('[data-task]')?.dataset.task)
      check()
      const row={task:t.id,events:[]}
      tasks.push(row)
      async function capture(action,quiet=false){
        const until=performance.now()+2500
        while(performance.now()<until && !window.media.some(e=>e[0]==='ended')){
          // Only consecutive skips may be silent. Cold-start playback can take over 280 ms.
          if(quiet && performance.now()>until-2000 && !window.media.length)break
          await tick()
        }
        const current=q('[data-learning-notification]')
        row.events.push({action,shown:current?.querySelector('strong').innerText,media:window.media.splice(0)})
        if(current)await click(current.querySelector('button'))
      }
      window.media=[]
      if(t.hintFr&&btn('Un indice')){await click(btn('Un indice'));await capture('hint')}
      row.answerAt=Math.round(performance.now())
      if(btn('Passer pour le moment'))await click(btn('Passer pour le moment'))
      else if(t.kind==='choice')await click(btn(t.options[t.correctIndex]))
      else if(t.kind==='ordering'){
        for(let i=0;i<t.tokens.length;i++)await click(q('[aria-label="Ton ordre"]').parentNode.querySelector('[dir].flex.flex-wrap:not([aria-label]) button'))
        await click(btn('Vérifier l’ordre'))
      }else if(t.kind==='short-answer'){
        await click(q('[data-arabic-key]'))
        await click(q('main button[type=submit]'))
      }else throw Error(t.kind)
      const skipped=q('[data-learning-notification] strong')?.innerText==='Tu pourras y revenir.'
      await capture('response',skipped && row.answerAt-lastSkip<5000)
      lastSkip=skipped?row.answerAt:-Infinity
      await advance()
    }
    const back=()=>click('[data-visit-back]')
    async function assess(a,phase=false){
      await click(phase?'[data-learning-phase=review]':'[data-program-assessment="'+a.id+'"]')
      checks.push(a.id)
      for(const t of a.tasks)await answer(t)
      if(!q('[data-learning-bilan]'))throw Error('No result '+a.id)
      await back()
    }
    await click('[data-annual-program-entry]')
    await assess(plan.diagnostic);await assess(plan.finalAssessment)
    for(const u of plan.units){
      await click('[data-program-unit="'+u.id+'"]')
      await assess(u.assessment)
      for(const l of u.sequences.flatMap(s=>s.lessons)){
        const enter=()=>click('[data-program-lesson="'+l.id+'"]')
        const practice=[l.practice,...l.practiceFollowUps||[]]
        await enter()
        if(l.learningSteps?.length){
          for(const s of l.learningSteps){
            if(q('[data-learning-step]')?.dataset.learningStep!==s.id)throw Error(l.id+'/'+s.id)
            steps.push(l.id+'/'+s.id)
            check()
            if(s.taskId)await answer(practice.find(t=>t.id===s.taskId))
            else for(let i=0;i<(s.frames?.length||1);i++)await advance()
          }
        }else{
          await click('[data-learning-phase=practice]')
          for(const t of practice)await answer(t)
        }
        if(!q('[data-learning-bilan]'))throw Error('No recap '+l.id)
        await back();await enter()
        await assess(l.assessment,true)
        if(l.transfer){await enter();await assess(l.transfer)}
      }
      await back()
    }
    await click('[data-visit-home]')
    return {tasks,steps,checks,issues}
  },plan)
  console.log(n,result.tasks.length,result.steps.length,result.checks.length,result.issues)
  rows.push({n,...result})
  overflow.push(...result.issues)
  writeFileSync(process.env.ALIF_PROOFS+'/tasks-'+mode+'.json',JSON.stringify({rows,errors},null,1))
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(overflow,[])
})
