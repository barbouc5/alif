import {run} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
const out='comparaison'
mkdirSync(out,{recursive:true})
await run(async p=>{
 await p.setViewportSize({width:430,height:932})
 await p.goto(pathToFileURL(resolve(process.argv[2],'ALIF-UX-NAVIGATION-MOCKUP.html')).href)
 const log=[]
 if(!await p.locator('h1').count()){
  await p.screenshot({path:out+'/original.png'})
  log.push(['Conflit window.top', 'Isolation du script dans une fonction en mémoire'])
  await p.evaluate(()=>{const s=document.createElement('script');s.textContent="(function(){"+document.scripts[0].textContent+"})();";document.body.append(s)})
 }
 const click=async a=>{await p.locator('[data-action="'+a+'"]:visible').first().click();log.push([a,await p.innerText('h1')])}
 const shot=async n=>p.screenshot({path:out+'/pilote-'+n+'.png'})
 await shot(1)
 await click('tile:home:0'); await shot(2)
 await click('tile:unit:0'); await shot(3)
 await click('tile:lesson:0');await shot(4)
 for(const a of ['phase:1','phase:2','choice:0','verify','back','home','resume','menu','ateliers','tile:unit:1','back','home','tile:home:2','home','tile:home:3','home'])await click(a)
 await p.selectOption('#level','6P');await p.reload();  await p.evaluate(()=>{const s=document.createElement('script');s.textContent="(function(){"+document.scripts[0].textContent+"})();";document.body.append(s)})
 log.push(['niveau après rechargement',await p.inputValue('#level')])
 console.log(log)
 writeFileSync(out+'/parcours-pilote.json',JSON.stringify(log,null,2))
})


