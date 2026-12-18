import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const dist = resolve(process.argv[2] ?? 'dist');
const annualOnly = process.argv.includes('--annual');
const chrome = process.env.ALIF_CHROMIUM ?? (process.platform === 'win32'
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'chromium');
const cacheDir = resolve(process.env.ALIF_BROWSER_WORK_DIR ?? 'node_modules/.cache/alif-trace-chromium');
mkdirSync(cacheDir, { recursive: true });
const profile = mkdtempSync(join(cacheDir, 'profile-'));
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
const server = createServer((req,res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = resolve(dist, '.' + (path === '/' ? '/index.html' : path));
  try {
    if (!file.startsWith(dist + sep) || !statSync(file).isFile()) throw new Error('404');
    res.setHeader('Content-Type',types[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(run, label, timeout = 8000) {
  const due=Date.now()+timeout;
  while(Date.now()<due) {
    try { const result=await run(); if(result) return result; } catch {}
    await delay(45);
  }
  throw Error('Délai : '+label);
}
const wsPending = new Map();
let child, ws, counter = 0;
function send(method,params={}) {
  const id=++counter;
  return new Promise((resolve,reject)=>{
    wsPending.set(id,{resolve,reject});
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function js(expression) {
  const res=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(res.exceptionDetails) throw Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
  return res.result.value;
}
const nav = 'nav[aria-label="Navigation pédagogique"]';
const homeIllustration = 'main [data-home-level]';
const homeVisible = () => js(`Boolean(document.querySelector(${JSON.stringify(homeIllustration)}))`);
const finder = (selector, expected, attr = 'aria-label') =>
  'Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).find(node=>node.getAttribute('+JSON.stringify(attr)+')==='+JSON.stringify(expected)+')';
async function click(selector,label) {
  const code=finder(selector,label);
  await until(()=>js('Boolean('+code+')'),selector+' '+label);
  await js(code+'.click()');
}
const cardLabels = () => js("Array.from(document.querySelectorAll("+JSON.stringify(nav+' button')+")).map(n=>n.getAttribute('aria-label').split(' — ')[0]).filter(s=>s!=='Accueil')");
const openCard = async (label) => {
  const code = 'Array.from(document.querySelectorAll('+JSON.stringify(nav+' button')+')).find(n=>(n.getAttribute("aria-label")??n.textContent).trim().split(" — ")[0]==='+JSON.stringify(label)+')';
  if (!await js('Boolean('+code+')') && await js('Boolean(document.querySelector("[data-alif-shell]"))')) await click('header button','Menu global');
  await until(()=>js('Boolean('+code+')'),label);
  await js(code+'.click()');
};
const selectLevel = async (code) => {
  if (!await homeVisible() && await js('Boolean(document.querySelector("[data-global-menu]"))')) {
    await click('header button','Menu global');
    await js('document.querySelector("[data-global-home]").click()');
  }
  if (await js('Boolean(document.querySelector("[data-home-level]"))')) {
    await js(`(() => {
      const select = document.querySelector('[data-home-level]');
      select.value = ${JSON.stringify(code)};
      select.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await until(()=>js(`document.querySelector('[data-home-level]')?.value===${JSON.stringify(code)}`),'niveau '+code);
    return;
  }
  const picker=await js('document.querySelector(\'header [aria-label^="Changer de niveau"]\')?.getAttribute("aria-label")');
  await click('header button',picker ?? 'Réglages et mode hors ligne');
  const find='Array.from(document.querySelectorAll("button[aria-pressed]")).find(n=>n.firstElementChild?.textContent==='+JSON.stringify(code)+'&&!n.disabled)';
  await until(()=>js('Boolean('+find+')'),'niveau '+code);
  await js(find+'.click()');
  await until(homeVisible,'accueil '+code);
};
async function clickText(selector, snippet) {
  const lookup="Array.from(document.querySelectorAll("+JSON.stringify(selector)+")).find(n=>n.textContent.includes("+JSON.stringify(snippet)+"))";
  await until(()=>js('Boolean('+lookup+')'),snippet);
  await js(lookup+'.click()');
}
const stored=()=>"JSON.parse(localStorage.getItem('alif_compagnie_progress_v2'))";
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  child=spawn(chrome,[
    '--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-component-update','--disable-sync','--disable-breakpad','--autoplay-policy=no-user-gesture-required','--proxy-server=http://127.0.0.1:9','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank',
  ],{ windowsHide: true, stdio: 'ignore', env: { ...process.env, TEMP: profile, TMP: profile, TMPDIR: profile } });
  let launchError;
  child.once('error', (error) => { launchError = error; });
  const debuggerPort = await until(() => readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0], 'Chromium').catch((error) => { throw launchError ?? error; });
  const page = await until(async () =>
    (await (await fetch(`http://127.0.0.1:${debuggerPort}/json/list`)).json()).find((target) => target.type === 'page'),
    'page Chromium');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',({data})=>{
    const msg=JSON.parse(data);
    const w=wsPending.get(msg.id);
    if(!w) return;
    wsPending.delete(msg.id);
    if(msg.error) w.reject(Error(JSON.stringify(msg.error)));
    else w.resolve(msg.result);
  });
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['https://*']});
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  await until(homeVisible,'accueil');
  if (!annualOnly) {
  await openCard('Abécédaire');
  await clickText('main button','Tracer');
  await until(()=>js('Boolean(document.querySelector("main canvas"))'),'ardoise');
  const bounds=()=>js('(()=>{const a=document.querySelector("main canvas").getBoundingClientRect();return [a.x,a.y,a.width,a.height];})()');
  async function stroke(samples) {
    const b=await bounds();
    const points=samples.map(([x,y])=>({x:b[0]+b[2]*x/100,y:b[1]+b[3]*y/100}));
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});
    for(const pt of points.slice(1)) await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt]});
  }
  // The coach can dismiss its transient message before CDP polls. The trace itself
  // exposes a durable success indicator, verified separately against persisted rewards.
  const win=()=>js('Boolean(document.querySelector(\'main [aria-label="Tracé réussi"]\'))');
  const guide = JSON.parse(readFileSync('src/curriculum/resources/ar/alphabet.json')).letters;
  const points = letter => letter.tracePoints.map(({x,y})=>[x,y]);
  const end = () => send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const touch = async (samples) => { await stroke(samples); await end(); };
  const clear = () => clickText('main button','Effacer');
  const next = () => click('main button','Lettre suivante');
  const expectNo = async label => { await delay(90); assert.equal(await win(),false,label); console.log('PASS '+label); };
  const expectYes = async label => { await until(win,label); console.log('PASS '+label); };
  const completed = () => js(stored()+"?.byLevel['1P']?.pedagogical?.byActivity?.calligraphy?.exercisesCompleted ?? 0");
  const stars = () => js(stored()+'?.stars ?? 0');
  const [alif,ba,ta]=guide;
  const initialStars=await stars();
  await touch([[50,22]]);
  await expectNo('contact simple');
  await clear();
  await touch([[50,22],[50,38]]);
  await expectNo('début de tracé');
  await clear();
  await stroke([[50,22],[50,38],[50,54],[50,58]]);
  await expectNo('tracé partiel avec le doigt encore posé');
  await end();
  await expectNo('tracé partiel après avoir levé le doigt');
  await clear();
  await touch([[8,54],[30,50],[66,55],[92,54]]);
  await expectNo('geste aléatoire');
  await clear();
  await stroke(points(alif).slice(0,3));
  await send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await touch(points(alif).slice(2));
  await expectNo('pointercancel invalide le geste interrompu');
  assert.equal(await completed(),0);
  assert.equal(await stars(),initialStars);
  await clear();
  const imperfect = points(alif).map(([x,y], i)=>[x+4+(i%2 ? 2 : -1),y-3]);
  await touch(imperfect.slice(2).reverse());
  await expectNo('Alif décalé et encore incomplet');
  await send('Emulation.setDeviceMetricsOverride',{width:600,height:1024,deviceScaleFactor:1,mobile:true});
  await delay(280);
  await touch(imperfect.slice(0,3).reverse());
  await expectYes('Alif décalé, irrégulier et inversé, en deux gestes avec redimensionnement');
  await until(async()=>await stars()>initialStars,'première attribution persistée');
  const firstStars=await stars();
  assert.ok(firstStars>initialStars);
  await touch(points(alif));
  assert.equal(await completed(),1);
  assert.equal(await stars(),firstStars);
  await openCard('Abécédaire');
  await clickText('main button','Tracer');
  await until(()=>js('Boolean(document.querySelector("main canvas"))'),'retour au tracé');
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await js('new Promise(requestAnimationFrame)');
  const [x,y,w,h]=await bounds();
  const mouse=(type,[px,py],extra={})=>send('Input.dispatchMouseEvent',{type,x:x+w*px/100,y:y+h*py/100,...extra});
  await mouse('mousePressed',points(alif)[0],{button:'left',buttons:1,clickCount:1});
  for(const point of points(alif).slice(1)) {
    await mouse('mouseMoved',point,{button:'left',buttons:1});
    await js('new Promise(requestAnimationFrame)');
  }
  // Chromium may batch pointermove until the next frame. Let the last point reach the canvas before releasing.
  await js('new Promise(requestAnimationFrame)');
  await mouse('mouseReleased',points(alif).at(-1),{button:'left',clickCount:1});
  await expectYes('tracé complet à la souris après navigation');
  await until(async()=>await completed()===2,'deux réalisations persistées');
  assert.equal(await stars()-firstStars,firstStars-initialStars);
  console.log('PASS deux réalisations et exactement deux récompenses');
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await next();
  await delay(200);
  await touch(points(ba));
  await expectNo('Bāʾ sans son point');
  await touch([[ba.traceDots[0].x,ba.traceDots[0].y]]);
  await expectYes('Bāʾ avec point tracé séparément');
  await next();
  await delay(200);
  await touch(points(ta));
  await expectNo('Tāʾ sans ses points');
  await touch([[ta.traceDots[0].x,ta.traceDots[0].y]]);
  await expectNo('Tāʾ avec un seul point');
  await touch([[ta.traceDots[1].x,ta.traceDots[1].y]]);
  await expectYes('Tāʾ avec deux gestes de points séparés');
  await next();
  await delay(200);
  await stroke(points(guide[3]).slice(0,3));
  await next();
  await end();
  await expectNo('aucune réussite après changement de lettre pendant le geste');
  await stroke(points(guide[4]).slice(0,3));
  await openCard('Abécédaire');
  await end();
  await clickText('main button','Tracer');
  await until(()=>js('Boolean(document.querySelector("main canvas"))'),'nouvelle ardoise');
  await expectNo('aucun tracé transféré après changement d’activité');
  assert.equal(await completed(),4);

  await selectLevel('2P');
  console.log('2P navigation : '+JSON.stringify(await cardLabels()));
  await openCard('Écriture en contexte');
  await until(()=>js('Boolean(document.querySelector("[data-activity-id=draw-missing-letter]"))'),'carte de tracé');
  await js('document.querySelector("[data-activity-id=draw-missing-letter]").click()');
  await until(()=>js('Boolean(document.querySelector("main canvas"))'),'ardoise contextuelle');
  await js("Array.from(document.querySelectorAll('main button')).find(button=>button.textContent.trim()==='28 lettres').click()");
  await clickText('[role="dialog"][aria-modal="true"] button','Bâ');
  const gapPosition=()=>js(`(()=>{const gap=document.querySelector('main [aria-label^="Dessiner la lettre manquante"]');
    return gap?.previousElementSibling ? (gap.nextElementSibling ? 'médiane' : 'finale') : null;
  })()`);
  await until(gapPosition,'position contextuelle du Bâ');
  const contextWon=()=>js('Boolean(document.querySelector(\'main [aria-label="Tracé réussi"]\'))');
  const contextPoints=await js(`Array.from(document.querySelectorAll('main svg polyline')).map(x=>x.getAttribute('points')).find(x=>x?.split(' ').length>=3)?.split(' ').map(p=>p.split(',').map(Number))`);
  assert.ok(contextPoints?.length>=3);
  const firstPosition=await gapPosition();
  await touch(contextPoints.slice(0,2));
  await clickText('main button','Valider');
  assert.equal(await contextWon(),false,'validation explicite partielle');
  await clear();
  await touch(contextPoints.slice(0,2));
  await clear();
  await touch(contextPoints.slice(1));
  assert.equal(await contextWon(),false,'effacement de la première partie');
  await clear();
  await touch(contextPoints);
  const contextualDots=await js(`(()=>{const p=Array.from(document.querySelectorAll('main svg polyline')).find(x=>x.getAttribute('points')?.split(' ').length>=3);return Array.from(p.parentElement.querySelectorAll('circle')).slice(${contextPoints.length}).map(c=>[+c.getAttribute('cx'),+c.getAttribute('cy')]);})()`);
  for(const dot of contextualDots) await touch([dot]);
  await until(contextWon,'complément de mot réussi');
  console.log('PASS 2P position '+firstPosition+' : tracé partiel, Valider et Effacer contrôlés, modèle complet validé.');
  await clickText('main button','Nouveau mot');
  await until(async()=>{const position=await gapPosition();return position && position!==firstPosition;},'autre position du Bâ');
  const secondPosition=await gapPosition();
  await touch(contextPoints.map(([x,y],index)=>[x+3+(index%2),y-2]).reverse());
  assert.equal(await contextWon(),false,'la lettre contextuelle reste incomplète sans son point');
  for(const [x,y] of contextualDots) await touch([[x+3,y-2]]);
  await until(contextWon,'complément de mot imparfait réussi');
  console.log('PASS 2P position '+secondPosition+' : corps décalé et inversé, puis point distinct.');

  if (existsSync('src/curriculum/levels/3p/curriculum.json')) {
    await selectLevel('3P');
    const categories = await cardLabels();
    assert.ok(categories.length > 0 && categories.length <= 6);
    for (const label of categories) {
      await openCard(label);
      await until(() => js('Boolean(document.querySelector("main h1"))'), label);
    }
    console.log('PASS 3P local : ouverture directe des catégories et isolation après changement de niveau.');
  }
  }

  const annual = '[aria-labelledby="annual-program-title"]';
  const annualButton = (text) => clickText('main button',text);
  const openAnnual = () => js('document.querySelector("main [data-annual-program-entry]").click()');
  async function closeAnnual() {
    await js('document.querySelector("[data-visit-home]").click()');
    await until(homeVisible, 'retour au niveau');
    assert.equal(await js(`Boolean(document.querySelector('${annual}'))`),false);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:600,height:1024,deviceScaleFactor:1,mobile:true});
  await selectLevel('2P');
  await clickText('main button','Mon programme');
  await annualButton('Bonjour et la famille');
  await annualButton('Écouter les mots de la famille');
  await annualButton('À toi de jouer');
  assert.equal(await js(`Array.from(document.querySelectorAll('${annual} button')).some(b=>b.textContent==='frère')`), false);
  await annualButton('Écouter');
  await annualButton('frère');
  await annualButton('Continuer');
  await until(() => js(stored()+"?.byLevel['2P']?.pedagogical?.byPath['annual-assessments']?.completedStepIds.includes('famille-formatif')"), 'réussite du contrôle oral 2P enregistrée');
  await closeAnnual();
  console.log('PASS programme 2P : écoute Kore locale, réponse après lecture et bilan persisté.');

  await selectLevel('4P');
  await clickText('main button','Mon programme');
  await annualButton('Un petit récit au jardin');
  await annualButton('Suivre trois actions');
  await annualButton('Entraîne-toi');
  await annualButton('زَرَعَتْ نُورٌ بَذْرَةً.');
  await annualButton('سَقَتْهَا.');
  await annualButton('نَبَتَتْ.');
  await annualButton('Vérifier l’ordre');
  await until(() => js(`document.querySelector('[data-learning-notification] [role=status]')?.textContent.includes('Bravo')`), 'ordre du récit');
  await closeAnnual();
  console.log('PASS programme 4P : scénario interactif d’ordre des actions en RTL.');

  for (const level of ['3P','5P','6P','7P','8P']) {
    if (level === '8P') await send('Emulation.setDeviceMetricsOverride',{width:800,height:1280,deviceScaleFactor:1,mobile:true});
    await selectLevel(level);
    await openAnnual();
    await annualButton('Évaluation de départ');
    await js('document.querySelector("[data-visit-back]").click()');
    await annualButton('Bilan du niveau');
    await closeAnnual();
    console.log(`PASS programme ${level} : sélection, diagnostic et bilan accessibles.`);
  }

  await clickText('main button','Mon programme');
  await annualButton('Préparer un débat');
  await annualButton('Entendre deux points de vue');
  await annualButton('Entraîne-toi');
  assert.equal(await js(`Array.from(document.querySelectorAll('${annual} button')).some(b=>b.textContent==='Écouter')`), false);
  await clickText(`${annual} summary`, 'Pour l’adulte qui lit');
  await annualButton('Le texte a été lu');
  await annualButton('سلمى');
  await until(() => js(`document.querySelector('[data-learning-notification] [role=status]')?.textContent.includes('Bravo')`), 'écoute accompagnée 8P');
  await closeAnnual();
  console.log('PASS programme 8P : lecture accompagnée en Local lorsque l’audio est absent.');

  if (annualOnly && existsSync(join(dist, 'sw.js'))) {
    await until(() => js('Boolean(navigator.serviceWorker.controller)'), 'service worker hors ligne');
    await send('Network.setBypassServiceWorker',{bypass:false});
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send('Page.reload');
    await until(homeVisible,'rechargement PWA sans réseau');
    await clickText('main button','Mon programme');
    await annualButton('Bilan du niveau');
    await closeAnnual();
    console.log('PASS PWA : parcours actif et bilan accessibles après rechargement complètement hors réseau.');
  }

  await selectLevel('1P');
  assert.equal(await js(`document.querySelector('${annual}')`), null);
  assert.equal(await js("Array.from(document.querySelectorAll('main button')).some(b=>b.textContent.includes('Jouer maintenant'))"), true);
  console.log('PASS retour 1P : accueil historique et progression 2P isolée.');

} catch(error) {
  if(ws?.readyState===1) console.error(await js("document.body.innerText.slice(0,1600)"));
  throw error;
} finally {
  if(ws?.readyState===1){ws.send(JSON.stringify({id:999999,method:'Browser.close'}));ws.close();}
  if(child&&child.exitCode===null) await delay(500);
  if(child&&child.exitCode===null) child.kill();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
