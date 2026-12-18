import {run} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
const folder='preuves'
mkdirSync(folder,{recursive:true})
const audit=[]
await run(async p=>{
 await p.setViewportSize({width:390,height:844})
 const open=async n=>{
  await p.goto('/')
  await p.selectOption('[data-home-level]',n+'P')
  await p.waitForTimeout(350)
 }
 const click=async s=>{await p.locator(s+':visible').first().click();await p.waitForTimeout(320)}
 const inspect=async (id,shot=true)=>{
  if(shot)await p.screenshot({path:folder+'/'+id+'.png'})
  const item=await p.evaluate(()=>({
   titles:[...document.querySelectorAll('main h1,main h2,[role=dialog]:not([aria-hidden=true]) h2')].map(x=>x.innerText),
   context:document.querySelector('[data-learning-context]')?.innerText,
   commands:[...document.querySelectorAll('button,summary,select')].filter(x=>x.offsetWidth && !x.closest('[aria-hidden=true],[inert]')).map(x=>x.getAttribute('aria-label')||x.innerText||x.title),
   menus:document.querySelectorAll('[data-global-menu]').length,
   local:document.querySelectorAll('[data-local-nav]').length,
   nav:[...document.querySelectorAll('nav')].map(x=>x.getAttribute('aria-label')),
   links:[...document.querySelectorAll('[data-program-lesson]')].map(x=>x.dataset.programLesson)
  }))
  audit.push({id,...item});writeFileSync(folder+'/inventaire.json',JSON.stringify(audit,null,2))
  console.log(id,item.links.length,item.menus,item.local,item.titles[0])
 }
 for(const n of [1,2,3,4,5,6,7,8]){
  await open(n);await inspect('accueil-'+n)
  if(n===1){await click('[data-category-id=games]');await click('[data-global-menu]');await inspect('global-1');continue}
  await click('[data-annual-program-entry]');await inspect('entree-'+n)
  await click('[data-global-menu]')
  await inspect('arbre-'+n)
  if(n===3){
   await p.locator('[data-global-home]').scrollIntoViewIfNeeded()
   await inspect('jonction')
   await click('[data-program-unit]');await inspect('unite')
   await click('[data-learning-actions] button');await inspect('index')
  }
 }
 for(const [id,s] of Object.entries({reglages:'[data-global-settings]',audio:'[data-global-mode]',sortie:'[data-global-exit]',apropos:'[data-supervisor-brand]'})){
  await open(3);await click(s);await inspect(id)
 }
 await open(6);await click('[data-category-id="6p-lire"]');await inspect('collection')
 await click('[data-lesson-id]');await inspect('notion');await click('[data-global-menu]');await inspect('global-notion')
  for(const n of [3,6]){
  await open(n);await p.getByText('Les ateliers',{exact:true}).first().click();await p.waitForTimeout(350)
  const titles=await p.locator("main h2").allTextContents()
  for(const [index,title] of titles.entries()){
    if(index){await open(n);await p.getByText('Les ateliers',{exact:true}).first().click();await p.waitForTimeout(350)}
    await p.getByRole('button',{name:title,exact:true}).first().click()
    await p.waitForTimeout(400)
    await inspect('atelier-'+n+'-'+index)
  }
 }
 for(const n of [3,4,6,8]){
  await open(n);await p.getByText('Les ateliers',{exact:true}).first().click();await p.waitForTimeout(350)
  await inspect('ateliers-'+n);await p.getByRole('button',{name:'Assembler les mots',exact:true}).first().click();await p.waitForTimeout(450)
  await inspect('outil-'+n)
 }
})


