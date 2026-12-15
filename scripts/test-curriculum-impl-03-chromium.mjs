import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const fire = process.argv.includes('--fire');
const root = resolve(process.env.ALIF_BROWSER_BUNDLE ?? (fire?'android-fireos5/build/web/alif':'dist'));
const baseline = process.argv.includes('--baseline');
const uxOnly = process.argv.includes('--ux');
const navigationFix = process.argv.includes('--global-fix');
const fix02 = process.argv.includes('--fix-02');
const profileRoot = process.env.ALIF_BROWSER_WORK_DIR;
if (!profileRoot) throw Error('Set ALIF_BROWSER_WORK_DIR to a work directory on D:.');
const profile = mkdtempSync(join(profileRoot, 'chromium-'));
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.mp3':'audio/mpeg','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const missingFiles = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
  try {
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error('Not found');
    res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  } catch {
    missingFiles.push(url.pathname);
    res.writeHead(404).end();
  }
});
const wait = ms => new Promise(r => setTimeout(r,ms));
async function until(fn,label) {
  const end=Date.now()+8500;
  let lastError;
  while(Date.now()<end) {
    try { const val=await fn(); if(val) return val; } catch(e) { lastError=e; }
    await wait(60);
  }
  throw Error(label,{cause:lastError});
}
let page, chrome, id=0;
const pending = new Map();
const jsErrors = [];
const outgoing = [];
const externalResponses = [];
const staticAudioResponses = [];
function send(method,params={}) {
  return new Promise((resolve,reject) => {
    pending.set(++id,{resolve,reject});
    page.send(JSON.stringify({id,method,params}));
  });
}
async function js(expression) {
  const x=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if (x.exceptionDetails) throw Error(x.exceptionDetails.exception?.description ?? x.exceptionDetails.text);
  return x.result.value;
}
const j=JSON.stringify;
const node = selector => `document.querySelector(${j(selector)})`;
const modal = '[aria-labelledby="annual-program-title"]';
const title = () => js("(document.querySelector('[data-active-step-title]') ?? document.querySelector('#annual-program-title'))?.textContent");
const expectTitle = expected => until(async()=> (await title()) === expected, 'titre '+expected);
const expectClosed = () => until(()=>js('!'+node(modal)), 'fermeture');
const clickFound = async (lookup,label) => {
  await until(()=>js('Boolean('+lookup+')'), label);
  await js(`(()=>{const el=${lookup}; el.focus(); el.click();})()`);
};
const click = selector => clickFound(node(selector),selector);
const byText = (selector,text) => clickFound(`[...document.querySelectorAll(${j(selector)})].find(x =>
  !x.disabled && x.getAttribute('aria-disabled') !== 'true' &&
  (x.textContent.trim() === ${j(text)} || x.getAttribute('aria-label') === ${j(text)}))`, text);
const from = (placement,id) => `${placement==='home'?'main nav':'#root > div nav'}[aria-label="Navigation pédagogique"] [data-category-id="${id}"]`;
const dock = id => `[data-category-id="${id}"][title]`;
const globalMenu = 'header button[aria-label="Menu global"]';
const levelPicker = 'header button[aria-label^="Changer de niveau"]';
const notice = '[data-learning-notification] [role=status]';
async function openGlobal() {
  if (!await js(`Boolean(${node(globalMenu)})`)) {
    await clickFound(`${node('main [data-annual-program-entry]')} ??
      ${node('main nav [data-category-id]:not([data-category-id="home"])')}`, 'ouvrir un parcours depuis l’accueil');
  }
  await click(globalMenu);
}
const openMenu = async (placement,id) => {
  if (placement === 'home') return click(from('home',id));
  if (id === 'home' && await js(`Boolean(${node('header button[aria-label="Accueil"]')})`)) {
    return click('header button[aria-label="Accueil"]');
  }
  if (id === 'home' && await js(`Boolean(${node('[data-home-level]')})`)) return;
  await openGlobal();
  return click(id === 'home' ? '[data-global-home]' : dock(id));
};
const chooseStep = (lesson, step) => click(modal+' button[data-lesson-id='+j(lesson)+']'+(step ? '[data-step-id='+j(step)+']' : ''));
const lessonDock = modal+' [aria-label="Navigation de la leçon"]';
const showSteps = () => click(globalMenu);
const stepList = '#alif-global-navigation';
const launchLesson = async (id) => {
  await chooseStep(id);
  await showSteps();
  await click(stepList+' [data-program-lesson="'+id+'"]');
};
const monProgramme = () => click('main [data-annual-program-entry]');
const openProgramLesson = async id => {
  await openGlobal();
  await click(stepList+' [data-program-lesson="'+id+'"]');
};
const openProgramUnit = async id => {
  await openGlobal();
  await click(stepList+' [data-program-unit="'+id+'"]');
};
const defaultLesson = {
  '3p-syllabes':'courtes-longues','3p-dictee':'ecriture',
  '6p-lire':'documentaire','6p-transformer':'temps','6p-reviser':'paragraphe',
};
async function menu(placement,id,lesson=defaultLesson[id]) {
  await openMenu(placement,id);
  if (lesson) await launchLesson(lesson);
}
const back = () => click(modal+' button[aria-label="Retour"]');
async function close() {
  for (let level = 0; level < 4 && await js(`Boolean(${node(modal)})`); level++) await back();
  await expectClosed();
}
const settings = 'header button[aria-label="Réglages et mode hors ligne"]';
const readySelector = settings+','+levelPicker;
const stored = "JSON.parse(localStorage.getItem('alif_compagnie_progress_v2'))";
const annualSteps = () => js(`${stored}?.byLevel?.['6P']?.pedagogical?.byPath?.['annual-assessments']?.completedStepIds ?? []`);
const entry = (phase, text) => console.log('PASS', phase, text);
async function level(code) {
  if (!await js(`Boolean(${node('[data-home-level]')})`) &&
      await js(`Boolean(${node('header[data-alif-shell="global"]')})`)) await openMenu('dock','home');
  if (await js(`Boolean(${node('[data-home-level]')})`)) {
    await js(`(() => {
      const select = ${node('[data-home-level]')};
      if (select.value === ${j(code)}) return;
      select.value = ${j(code)};
      select.dispatchEvent(new Event('change', {bubbles:true}));
    })()`);
  } else {
    await click(await js(`Boolean(${node(levelPicker)})`) ? levelPicker : settings);
    await clickFound(`[...document.querySelectorAll("button[aria-pressed]")].find(n=>n.firstElementChild?.textContent===${j(code)}&&!n.disabled)`,code);
  }
  await until(()=>js(`${stored}?.schoolLevelId === ${j(code)}`), 'niveau '+code);
}
async function backFromWorkshop() {
  const backButton=await js("[...document.querySelectorAll('main button')].filter(x=>x.getAttribute('aria-label')?.includes('Retour')).map(x=>x.getAttribute('aria-label'))");
  assert.ok(backButton.length>0,JSON.stringify(backButton));
  await click('main button[aria-label='+j(backButton[0])+']');
}
async function observeSuccess() {
  await byText(modal+' summary','Observation par un adulte');
  await js(`[...document.querySelectorAll(${j(modal+' input[type=checkbox]')})].forEach(el=>el.click())`);
  await byText(modal+' button','Confirmer l’observation');
  await byText(modal+' button','Continuer');
  await until(()=>js(`${node(modal+' [data-learning-bilan]')}?.textContent.includes('1 / 1')`),'bilan réussi');
}
try {
  await new Promise(res=>server.listen(0,'127.0.0.1',res));
  chrome=spawn(process.env.ALIF_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--autoplay-policy=no-user-gesture-required','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check',
    '--disable-component-update','--disable-sync','--disable-breakpad','--proxy-server=http://127.0.0.1:9',
    '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank',
  ],{windowsHide:true,stdio:'ignore',env:{...process.env,TEMP:profile,TMP:profile,TMPDIR:profile}});
  const port=await until(()=>readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0],'Chrome');
  const target=await until(async()=>(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.type==='page'),'cible Chrome');
  page=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{page.addEventListener('open',res,{once:true});page.addEventListener('error',rej,{once:true});});
  page.addEventListener('message',({data})=>{
    const msg=JSON.parse(data);
    if(msg.method==='Runtime.exceptionThrown') jsErrors.push(msg.params.exceptionDetails);
    if(msg.method==='Network.requestWillBeSent' && /^https?:/.test(msg.params.request.url) && !msg.params.request.url.startsWith('http://127.0.0.1:')) outgoing.push(msg.params.request.url);
    if(msg.method==='Network.responseReceived' && /^https?:/.test(msg.params.response.url) && !msg.params.response.url.startsWith('http://127.0.0.1:')) externalResponses.push(msg.params.response.url);
    if(msg.method==='Network.responseReceived' && msg.params.response.url.includes('/audio/') && msg.params.response.status<400) staticAudioResponses.push(msg.params.response.url);
    const command=pending.get(msg.id);
    if(command) { pending.delete(msg.id); if(msg.error) command.reject(Error(JSON.stringify(msg.error))); else command.resolve(msg.result); }
  });
  console.log((await send('Browser.getVersion')).product, fire?'assets Fire OS 5, 600 × 1024':'build Web, 390 × 844');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['https://*','http://*/api/*']});
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:fire?600:390,height:fire?1024:844,deviceScaleFactor:1,mobile:true});
  await send('Page.enable');
  if (fire && navigationFix && !baseline) {
    await send('Page.addScriptToEvaluateOnNewDocument',{
      source:'Object.defineProperty(Navigator.prototype, "locks", {get:()=>undefined, configurable:true})',
    });
  }
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  async function start(label = 'S’entraîner') {
    await byText(modal+' button',label);
  }
  const arabicKeys = '[aria-label="Clavier arabe Alif"]';
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  const marks = 'ًٌٍَُِّْٰ';
  const variants = 'أإآءؤئةىٱ';
  async function textValue(value, selector = modal+' input[type=text]') {
    await until(()=>js(`Boolean(${node(selector)})`),selector);
    assert.equal(await js(`${node(selector)}.inputMode`), 'none');
    assert.equal(await js(`${node(selector)}.readOnly`), true);
    const before = await js(`${node(selector)}.value`);
    for (const _ of [...before]) await click(arabicKeys+' [aria-label="Effacer avant le curseur"]');
    let group = await js(`${node(arabicKeys+' [aria-pressed=true]')}?.textContent`);
    for (const char of value) {
      if (char===' ') {
        await click(arabicKeys+' [aria-label="Espace"]');
        continue;
      }
      const target = letters.includes(char) ? 'Lettres' : marks.includes(char) ? 'Signes' : variants.includes(char) ? 'Variantes' : 'Ponctuation';
      if (target!==group) {
        await byText(arabicKeys+' button',target);
        group=target;
      }
      await click(arabicKeys+' button[data-arabic-key='+j(char)+']');
    }
    assert.equal(await js(`${node(selector)}.value`),value);
  }
  async function written(value, expected = 'Bravo !') {
    assert.equal(await js(`${node(modal+' input[type=text]')}?.dir`),'rtl');
    await textValue(value);
    await byText(modal+' button','Vérifier ma réponse');
    await until(()=>js(`${node(notice)}?.textContent.includes(${j(expected)})`),expected);
  }
  async function confirm() {
    await byText(modal+' button','Continuer');
  }
  async function reloadApp() {
    await js('window.__alifBeforeReload = true');
    await send('Page.reload');
    await until(()=>js('window.__alifBeforeReload !== true && Boolean('+node(readySelector)+')'),'application rechargée');
  }
  async function listen(waitFor = modal+' input[type=text]') {
    await byText(modal+' button','Écouter');
    await until(()=>js(`Boolean(${node(waitFor)})`),'audio statique entendu');
  }
  async function arrange(tokens) {
    assert.equal(await js("document.querySelector('[aria-label=\"Ton ordre\"]')?.dir"),'rtl');
    for(const token of tokens) await byText(modal+' button',token);
    if (await js("Boolean(document.querySelector('[aria-label=\"Mot assemblé\"]'))")) {
      assert.equal(await js("document.querySelector('[aria-label=\"Mot assemblé\"] p').textContent"), tokens.join(''));
    }
    await byText(modal+' button','Vérifier l’ordre');
    await until(()=>js(`${node(notice)}?.textContent==='Bravo !'`),'ordre correct');
    await confirm();
  }
  const taskEvidence = (level,id)=>js(`${stored}?.byLevel?.[${j(level)}]?.pedagogical?.byAnnualTask?.[${j(id)}]`);
  const ready = () => until(()=>js(`Boolean(${node(readySelector)})`),'Alif');
  const actualStep = id => until(()=>js(`Boolean(${node(modal+' [data-learning-step='+j(id)+']')})`),'étape '+id);
  const capture = async name => {
    if (!process.env.ALIF_CAPTURES_DIR) return;
    const { data } = await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    writeFileSync(join(process.env.ALIF_CAPTURES_DIR, (fire?'fire-':'redmi-')+name+'.png'),Buffer.from(data,'base64'));
  };
  const cards = {
    '3P': [['3p-syllabes','biblio-voyelles','contraste','Un son court, un son long'],['3p-mots','classe-consignes','autonome','Écoute et montre'],['3p-dictee','biblio-ecrire','geste','Comment tracer la porte']],
    '6P': [['6p-lire','coin-indice','indice','Un lieu et une raison'],['6p-transformer','coin-sujet','accord','Qui change ?'],['6p-reviser','coin-expliquer','oral','Trois idées à dire']],
  };

  await ready();
  if (fix02) {
    const levels = ['1P','2P','3P','4P','5P','6P','7P','8P'];
    for (const code of levels) {
      await level(code);
      const home = await js(`(() => {
        const label=document.querySelector('[data-supervisor-home-label]');
        const name=label?.querySelector(':scope > span');
        const rank=label?.children[1]?.children[1];
        const selector=label?.querySelector('[data-home-level]');
        const hero=document.querySelector('main section');
        const card=document.querySelector('main [data-annual-program-entry]');
        const nav=document.querySelector('main nav[aria-label="Navigation pédagogique"]');
        return {level:selector?.value, profile:label?.textContent, oneLine:!!name&&!!rank&&Math.abs(name.getBoundingClientRect().top-rank.getBoundingClientRect().top)<4,
          selectorInProfile:!!selector&&selector.closest('[data-supervisor-home-label]')===label,
          heroButtons:hero?.querySelectorAll('button').length,heroHeight:hero?.getBoundingClientRect().height,gridTop:nav?.getBoundingClientRect().top,programCards:document.querySelectorAll('main [data-annual-program-entry]').length,
          cardInGrid:!!card&&card.parentElement===nav?.firstElementChild,
          distinctLabels:[...nav?.querySelectorAll('button')??[]].map(b=>b.textContent.trim()).length===new Set([...nav?.querySelectorAll('button')??[]].map(b=>b.textContent.trim())).size};
      })()`);
      assert.equal(home.level,code);
      assert.ok(home.oneLine,`${code}: profil non présenté sur une ligne`);
      assert.ok(home.selectorInProfile,`${code}: sélecteur hors profil`);
      assert.equal(home.heroButtons,0,`${code}: action encore présente dans le bloc principal`);
      assert.ok(home.heroHeight<=440,`${code}: bloc principal trop haut (${home.heroHeight}px)`);
      assert.ok(home.gridTop<500,`${code}: grille de menus trop éloignée de l’accueil (${home.gridTop}px)`);
      assert.equal(home.programCards,1,`${code}: carte de programme absente ou dupliquée`);
      assert.ok(home.cardInGrid,`${code}: carte de programme hors de la grille`);
      assert.ok(home.distinctLabels,`${code}: action en doublon dans la grille`);
      await capture('fix02-accueil-'+code);
    }

    await level('3P');
    await js(`(()=>{const key='alif_compagnie_progress_v2';const p=JSON.parse(localStorage.getItem(key));p.byLevel={...p.byLevel,'3P':{...p.byLevel['3P'],annualLearning:{...p.byLevel['3P']?.annualLearning,'biblio-voyelles':{stepId:'contraste'}}}};localStorage.setItem(key,JSON.stringify(p));})()`);
    await send('Page.reload');
    await until(()=>js(`${node('[data-home-level]')}?.value==='3P'`),'retour accueil 3P pour reprise');
    await monProgramme();
    await until(()=>js(`${node('main [data-learning-step]')}?.getAttribute('data-learning-step')==='contraste'`),'reprise de l’étape enregistrée via Continuer mon programme');
    await openGlobal();
    await click('#alif-global-navigation [data-global-program]');
    await until(()=>js(`${node('main [data-learning-step]')}?.getAttribute('data-learning-step')==='decouverte'`),'entrée normale Mon programme au début du parcours');
    entry('accueil','profil Fennec sur une ligne et grille unifiée sur les huit niveaux');
    entry('reprise','Continuer mon programme restaure la leçon et l’étape persistées');
    entry('entrée-programme','Mon programme ouvre le premier apprentissage sans reprendre implicitement une étape sauvegardée');

    await openGlobal();
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-navigation]'))"));
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-diagnostic]'))"));
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-final-assessment]'))"));
    assert.ok(await js("document.querySelectorAll('#alif-global-navigation [data-program-unit]').length===5"));
    assert.ok(await js("document.querySelectorAll('#alif-global-navigation [data-program-lesson]').length===13"));
    assert.ok(await js("!document.querySelector('main [data-local-nav]')"));
    await capture('fix02-menu-programme-3P');
    await click('#alif-global-navigation [data-program-lesson="biblio-voyelles"]');
    assert.ok(await js("document.querySelector('main [data-learning-step]')?.getAttribute('data-learning-step')==='decouverte'"));
    await openGlobal();
    await click('#alif-global-navigation [data-program-lesson="biblio-ecrire"]');
    await until(()=>js(`${node('main [data-learning-step]')}?.getAttribute('data-learning-step')`),'accès direct à une leçon depuis le menu du programme');
    await openGlobal();
    await click('#alif-global-navigation [data-program-diagnostic]');
    await until(()=>js("document.querySelector('main')?.innerText.includes('Dans quel groupe retrouve-t-on le son bref')"),'évaluation initiale depuis le menu unique');
    await openGlobal();
    await click('#alif-global-navigation [data-program-final-assessment]');
    await until(()=>js("document.querySelector('main')?.innerText.includes('Lis la phrase. Où est le livre ?')"),'bilan du niveau depuis le menu unique');

    await level('6P');
    await monProgramme();
    await until(()=>js("Boolean(document.querySelector('main [data-learning-step]'))"),'accès direct au premier apprentissage 6P');
    await openGlobal();
    assert.ok(await js("document.querySelector('#alif-global-navigation [data-program-navigation] h2')?.textContent==='Programme 6P'"));
    assert.ok(await js("document.querySelectorAll('#alif-global-navigation [data-program-unit]').length===6"));
    assert.ok(await js("document.querySelectorAll('#alif-global-navigation [data-program-lesson]').length===16"));
    assert.ok(await js("document.querySelectorAll('#alif-global-navigation [data-category-id]').length>0"));
    await capture('fix02-menu-programme-6P');
    await click('#alif-global-navigation [data-program-lesson="coin-indice"]');
    await until(()=>js(`${node('main [data-learning-step]')}?.getAttribute('data-learning-step')`),'accès direct leçon 6P');
    await openGlobal();
    await click('#alif-global-navigation [data-program-assessment="coin-indice-bilan"]');
    await until(()=>js("document.querySelector('main')?.innerText.includes('Recopie les deux mots qui disent comment les élèves avaient du mal à entrer.')"),'évaluation de leçon 6P');

    for (const [width,height,label] of [[360,640,'redmi'],[600,1024,'fire7'],[800,1280,'firehd8'],[1280,800,'web']]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<900});
      await until(()=>js(`innerWidth===${width}&&innerHeight===${height}`),'viewport '+label);
      const dimensions=await js('({width:innerWidth,scroll:document.documentElement.scrollWidth})');
      assert.ok(dimensions.scroll<=dimensions.width,`${label}: débordement horizontal ${JSON.stringify(dimensions)}`);
      await capture('fix02-'+label);
    }
    assert.deepEqual(jsErrors,[]);
    assert.deepEqual(externalResponses,[]);
    entry('programme','menu Alif unique : évaluations, unités, leçons et menus globaux en 3P/6P');
    entry('responsive','Redmi, Fire 7, Fire HD 8 et Web sans débordement horizontal');
  } else if (navigationFix) {
    const banner = 'header[data-alif-shell="global"]';
    const avatar = '[data-alif-supervisor]:not([hidden]) svg.alif-fennec';
    const globalControls = ['stars','audio','mode','settings','exit'];
    const verifyBanner = async (isHome = false) => {
      const info = await js(`(() => {
        const bar = ${node(banner)};
        if (!bar) return null;
        return {
          bars: document.querySelectorAll(${j(banner)}).length,
          menu: Boolean(bar.querySelector('[data-global-menu]')),
          select: Boolean(bar.querySelector('select,[aria-label^="Changer de niveau"]')),
          home: Boolean(bar.querySelector('[aria-label="Accueil"]')),
          buttons: ${j(globalControls)}.map(name => Boolean(bar.querySelector('[data-global-'+name+']'))),
          overflow: [...bar.querySelectorAll('[data-global-menu], [data-supervisor-brand], [data-global-audio], [data-global-mode], [data-global-settings], [data-global-exit]')].flatMap(b => {
            const {left,right,width,height} = b.getBoundingClientRect();
            return left >= 0 && right <= innerWidth && width >= 44 && height >= 44
              ? [] : [{name:b.getAttribute('aria-label'),left,right,width,height,viewport:innerWidth}];
          }),
        };
      })()`);
      assert.deepEqual(info,{bars:1,menu:!isHome,select:false,home:false,buttons:Array(5).fill(true),overflow:[]});
      await until(()=>js(`Number(${node('[data-global-stars]')}.textContent.trim())===${stored}?.stars`),'solde réel en haut');
    };
    const verifyHomeLogo = () => until(() => js(`(() => {
      const brand = document.querySelector('header [data-supervisor-brand]');
      const logo = brand?.querySelector('img[src="/assets/branding/alif-logo.png"]');
      return logo?.naturalWidth > 0 && logo.getBoundingClientRect().width === 36 &&
        logo.getBoundingClientRect().height === 36 && brand.textContent.trim() === '' &&
        brand.parentElement.querySelectorAll(':scope > button').length === 1;
    })()`),'icône Alif historique seule à gauche');
    const verifyAvatar = async (home = false) => {
      await until(() => js(`(() => {
        const svg = ${node(avatar)};
        if (!svg || !svg.getClientRects().length) return false;
        if (!${j(home)}) return true;
        const r = svg.getBoundingClientRect();
        const slot = document.querySelector('[data-supervisor-home-anchor]')?.getBoundingClientRect();
        const label = document.querySelector('[data-supervisor-home-label]')?.getBoundingClientRect();
        return slot && label && Math.abs(r.x-slot.x)<4 && Math.abs(r.y-slot.y)<4 && r.right<label.left;
      })()`), home ? 'Fennec dans son emplacement sur l’accueil' : 'Fennec visible dans l’outil');
    };
    const verifyPage = async () => {
      const count = await js("document.querySelectorAll('main h1').length");
      assert.equal(count,1);
      await verifyBanner();
      await verifyAvatar();
    };
    const cases = ['1P','2P','3P','4P','5P','6P','7P','8P'];
    if (fire && !baseline) assert.equal(await js("typeof navigator.locks"),'undefined');
    for (const code of cases) {
      if (code!=='1P') await level(code);
      if (!baseline) {
        assert.equal(await js("document.querySelector('[data-home-level]').value"),code);
        assert.deepEqual(await js("[...document.querySelector('[data-home-level]').options].map(x=>[x.value,x.disabled])"),cases.map(id=>[id,false]));
        await verifyBanner(true);
        await verifyHomeLogo();
        await verifyAvatar(true);
      }
      if (!baseline || ['1P','2P','3P','6P','8P'].includes(code)) await capture('accueil-'+code);
      if (!baseline) {
        await openGlobal();
        assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-global-home]'))"));
        await click('[data-global-home]');
        await verifyHomeLogo();
        entry('navigation-'+code,'icône seule à l’accueil, menu dans le parcours, huit options et Fennec');
      }
    }
    if (!baseline) {
      await click('[data-alif-supervisor]:not([hidden])');
      await until(()=>js("Boolean(document.querySelector('#alif-supervisor-panel[aria-modal=true]'))"),'assistance du Fennec');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      await verifyAvatar(true);
      await click('[data-global-mode]');
      const live = "[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.includes('En ligne — Enrichissement dynamique'))";
      const local = "[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.includes('Local — Hors connexion'))";
      await clickFound(live,'Mode en ligne');
      await until(()=>js("Boolean(document.querySelector('[data-global-mode=live]'))"),'mode Live sélectionné');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      for (const code of cases) {
        await level(code);
        await verifyAvatar(true);
        assert.ok(await js("Boolean(document.querySelector('[data-global-mode=live]'))"));
      }
      await capture('avatar-live-8P');
      await click('[data-global-mode]');
      await clickFound(local,'Mode Local');
      await until(()=>js("Boolean(document.querySelector('[data-global-mode=local]'))"),'mode Local sélectionné');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      entry('mode','Fennec dans les huit niveaux avec préférence Live simulée puis retour en Local');
    }

    await level('2P');
    await openGlobal();
    await capture('menu-global');
    if (!baseline) {
      assert.equal(await js("document.querySelectorAll('#alif-global-navigation [data-global-home]').length"),1);
      assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-global-program]'))"));
      assert.ok(await js("!document.querySelector('#alif-global-navigation [data-global-audio],#alif-global-navigation [data-global-mode],#alif-global-navigation [data-global-settings],#alif-global-navigation [data-global-exit]')"));
    }
    await click('[aria-label="Fermer Menu global"]');
    if (!baseline) await openMenu('dock','home');
    if (baseline) {
      await click(levelPicker);
      await capture('selecteur');
      await click('[aria-label="Fermer Choisir un niveau"]');
    } else {
      await capture('selecteur');
    }
    const workshops = [
      ['theme-2p-everyday-words','word-builder','memory'],
      ['theme-2p-forms-syllables','letter-hunt','alphabet','alphabet-order'],
      ['theme-2p-writing-context','draw-missing-letter','calligraphy'],
      ['theme-2p-thematic-vocab','treasure-chest','draw-animals'],
      ['theme-2p-numbers-20','numbers'],
      ['theme-2p-workshops','vocal'],
    ];
    for (const [id,...tools] of workshops) {
      if (baseline && id!=='theme-2p-everyday-words') continue;
      await openMenu('dock',id);
      if (!baseline) await verifyPage();
      if (id==='theme-2p-everyday-words') {
        const actual = await js("[...document.querySelectorAll('main h1')].filter(x=>x.textContent.trim()==='Atelier des mots du quotidien').length");
        assert.equal(actual,baseline ? 2 : 1);
        assert.match(await js("document.querySelector('main').innerText"),/Mot 1\/6\s*·\s*Guidé/u);
        await capture('mots-du-quotidien');
        if (!baseline) {
          assert.match(await js("document.querySelector('[data-learning-tool-detail]').textContent"),/Mot 1\/6\s*·\s*Guidé/u);
          const audio = () => js("document.querySelector('[data-global-audio]').getAttribute('aria-label')");
          const previousSound = await audio();
          await click('[data-global-audio]');
          assert.notEqual(await audio(),previousSound);
          await click('[data-global-audio]');
          assert.equal(await audio(),previousSound);
          await click(settings);
          await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
          await verifyPage();
        }
      }
      if (!baseline) {
        for (const tool of tools.slice(1)) {
          await click('[data-local-nav]');
          await click(`#learning-local-navigation button[data-activity-id="${tool}"]`);
          await verifyPage();
        }
        entry('atelier-'+tools.join('+'),'une barre, un titre et Fennec');
      }
      await openMenu('dock','home');
    }

    await level('3P');
    await monProgramme();
    if (!baseline) await verifyPage();
    assert.ok(await js("Boolean(document.querySelector('main [data-learning-step]'))"));
    await openGlobal();
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-navigation]'))"));
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-diagnostic]'))"));
    assert.ok(await js("Boolean(document.querySelector('#alif-global-navigation [data-program-final-assessment]'))"));
    await click('#alif-global-navigation [data-program-lesson="biblio-voyelles"]');
    assert.ok(await js("document.querySelector('main [data-learning-step]')?.getAttribute('data-learning-step')==='decouverte'"));
    if (!baseline) await verifyPage();
    assert.ok(await js("document.querySelectorAll('[data-learning-phase]').length>=3"));
    if (!baseline) await verifyPage();
    await capture('lecon-phases');
    await confirm();
    await confirm();
    await start('Voir la suite de l’exemple');
    await start('Voir la suite de l’exemple');
    await confirm();
    await actualStep('observer-comparer');
    await confirm();
    await arrange(['بَا','بْ']);
    await byText(modal+' button','Dans تَا'); await confirm();
    await listen(modal+' button[dir=auto]');
    await byText(modal+' button','بِ'); await confirm();
    await arrange(['كِ','تَا','ب']);
    await until(()=>js("Boolean(document.querySelector('[data-learning-bilan]'))"),'bilan');
    if (!baseline) await verifyPage();
    await capture('bilan');
    await openMenu('dock','home');

    await monProgramme();
    await openProgramLesson('biblio-ecrire');
    for (let step=0;step<4;step++) await confirm();
    await until(()=>js("Boolean(document.querySelector('main canvas'))"),'ardoise');
    if (!baseline) await verifyPage();
    await capture('ardoise');
    await openMenu('dock','home');

    await level('6P');
    await openMenu('home','6p-lire');
    await chooseStep('coin-indice','autonome');
    await until(()=>js(`Boolean(${node(arabicKeys)})`),'clavier arabe');
    if (!baseline) await verifyPage();
    await capture('clavier-arabe');
    if (!baseline) {
      for (const [width,height] of [[320,640],[360,640],[800,1280],[844,390],[1280,800]]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<850});
        await until(()=>js(`innerWidth===${width} && innerHeight===${height}`),'redimensionnement');
        await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
        await verifyBanner();
        assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"));
      }
      await reloadApp();
      assert.equal(await js("document.querySelector('[data-home-level]').value"),'6P');
      await verifyAvatar(true);
      assert.deepEqual(jsErrors,[]);
      assert.deepEqual(externalResponses,[]);
      entry('reprise','accueil direct du dernier niveau et contrôles à cinq dimensions');
    }
  } else if (baseline || uxOnly) {
    const sizing = {};
    const geometry = () => js(`(()=>{const box = s => document.querySelector(s)?.getBoundingClientRect();
      return {height:innerHeight,top:box('[data-learning-region]')?.top ?? box(${j(modal+' [data-learning-step]')})?.top,
      bottom:box('[data-learning-region]')?.bottom ?? box(${j(modal+' [aria-label="Navigation de la leçon"]')})?.top,
      width:innerWidth,scroll:document.documentElement.scrollWidth};})()`);
    assert.ok(await js("document.body.innerText.includes('Jouer maintenant')"));
    await wait(250);
    await capture('1P-accueil');
    await openMenu('home','alphabet');
    await byText('main button','Tracer');
    await until(()=>js('Boolean(document.querySelector("main canvas"))'),'tracé 1P');
    await wait(250);
    await capture('1P-trace');
    await level('3P');
    await monProgramme();
    await openProgramLesson('biblio-voyelles');
    await actualStep('decouverte');
    await capture('3P-decouverte');
    sizing.discovery=await geometry();
    if (!baseline) assert.ok(await js('Boolean(document.querySelector("[data-learning-illustration]"))'));
    await confirm();
    await actualStep('contraste');
    await confirm();
    await actualStep('fusion');
    await start('Voir la suite de l’exemple');
    await start('Voir la suite de l’exemple');
    await capture('3P-demonstration');
    sizing.example=await geometry();
    if (!baseline) {
      assert.ok((sizing.example.bottom-sizing.example.top)/sizing.example.height >= 0.7, JSON.stringify(sizing));
      await click(globalMenu);
      await capture('menu-global');
      await click('[aria-label="Fermer Menu global"]');
      await actualStep('fusion');
      await showSteps();
      await capture('liste-lecons');
      assert.ok(await js(`Boolean(${node(stepList+' [data-local-lesson="biblio-voyelles"][aria-current=page]')})`));
      await click('[aria-label="Fermer Menu global"]');
    }
    await confirm();
    await actualStep('observer-comparer');
    await capture('3P-cartes');
    if (!baseline) {
      await confirm();
      await actualStep('ensemble');
      const area = await geometry();
      await start('Un indice');
      await until(()=>js(`Boolean(${node('[data-learning-notification=hint]')})`),'indice flottant');
      await capture('notification-aide');
      assert.deepEqual(await geometry(),area);
      await click('[aria-label="Fermer la notification"]');
      await byText(modal+' button','بْ');
      await byText(modal+' button','بَا');
      await start('Vérifier l’ordre');
      await until(()=>js(`Boolean(${node('[data-learning-notification=failure]')})`),'erreur flottante');
      await capture('notification-erreur');
      assert.deepEqual(await geometry(),area);
      assert.ok(await js(`Boolean(${node('[data-learning-feedback] details:not([open])')})`));
      await byText(modal+' summary','Revoir la correction');
      assert.ok(await js(`Boolean(${node('[data-learning-feedback] details[open]')})`));
      await start('Réessayer');
      await byText(modal+' button','بَا'); await byText(modal+' button','بْ');
      await start('Vérifier l’ordre');
      await until(()=>js(`Boolean(${node('[data-learning-notification=success]')})`),'réussite flottante');
      await capture('notification-reussite');
      await until(()=>js(`!${node('[data-learning-notification]')}`),'disparition sans interaction');
      assert.deepEqual(await geometry(),area);
      await confirm();
      await byText(modal+' button','Dans تَا'); await confirm();
      await listen(modal+' button[dir=auto]');
      await capture('3P-ecoute');
      await byText(modal+' button','بِ'); await confirm();
      await arrange(['كِ','تَا','ب']);
      await until(()=>js(`Boolean(${node('[data-learning-bilan]')})`),'bilan centré');
      await capture('bilan');
      await send('Emulation.setDeviceMetricsOverride',{width:750,height:590,deviceScaleFactor:1,mobile:true});
      await capture('bilan-format-reference');
      await send('Emulation.setDeviceMetricsOverride',{width:fire?600:390,height:fire?1024:844,deviceScaleFactor:1,mobile:true});
      assert.equal(await js(`${node('[data-learning-phase=review]')}.getAttribute("aria-current")`),'step');
      await start('Revoir l’explication');
      await actualStep('contraste');
      await start('Retour au bilan');
      assert.ok(await js(`Boolean(${node('[data-learning-bilan]')})`));
      await start('Leçon suivante');
      await expectTitle('J’assemble et je lis l’étiquette');
      await showSteps();
      await click(stepList+' [data-local-lesson="biblio-ecrire"]');
      await until(()=>js(`${node('main [data-learning-step]')}?.getAttribute('data-learning-step')`),'ouverture directe de la leçon d’écriture');
      await confirm();
      await confirm();
      await confirm();
      await confirm();
      await until(()=>js('Boolean(document.querySelector("main canvas"))'),'ardoise 3P');
      await capture('3P-ardoise');
      await openMenu('dock','home');
      await capture('accueil-selection');
      await monProgramme();
      await capture('menu-principal');
      await close();
    }
    await level('6P');
    await openMenu('home','6p-transformer');
    await chooseStep('coin-sujet','accord');
    await capture('6P-grammaire');
    await close();
    await openMenu('home','6p-lire');
    await chooseStep('coin-indice','autonome');
    await capture('6P-lecture-clavier');
    if (uxOnly) {
      for (const [width,height,label] of [[360,640,'fire7'],[800,1280,'firehd8'],[844,390,'paysage'],[1280,800,'web']]) {
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
        sizing[label]=await until(async()=>{
          const region=await geometry();
          return region.width===width && region.height===height && region.bottom<=height &&
            region.bottom>=height-70 && region.top<region.bottom ? region : false;
        },'dimensions et géométrie '+label);
        assert.equal(sizing[label].scroll,width);
      }
      await send('Emulation.setDeviceMetricsOverride',{width:fire?600:390,height:fire?1024:844,deviceScaleFactor:1,mobile:true});
    }
    await close();
    if (uxOnly) {
      for (const code of ['2p','3p','4p','5p','6p','7p','8p']) {
        const raw=JSON.parse(readFileSync(`src/curriculum/levels/${code}/curriculum.json`,'utf8'));
        const testUnit=raw.annualPlan.units.find(u=>u.sequences.flatMap(s=>s.lessons).some(l=>
          l.practice.kind==='choice'&&!l.practice.listening&&!l.practice.listenToSupport));
        const selected=testUnit.sequences.flatMap(s=>s.lessons).find(l=>
          l.practice.kind==='choice'&&!l.practice.listening&&!l.practice.listenToSupport);
        await level(code.toUpperCase());
        await openGlobal();
        const choices=await js(`[...document.querySelectorAll('[aria-label="Menu global"] [data-category-id]')].map(b=>b.dataset.categoryId)`);
        assert.ok(choices.length>=3,code);
        await click('[aria-label="Fermer Menu global"]');
        for(const category of choices) {
          await openMenu('dock',category);
          await until(()=>js(`Boolean(${node('[data-learning-page]')}) && Boolean(${node('[data-alif-supervisor]:not([hidden]) svg.alif-fennec')})`),'menu libre et Fennec '+code+' '+category);
          assert.equal(await js("document.querySelectorAll('main h1').length"),1);
          assert.equal(await js("document.querySelectorAll('header[data-alif-shell=global]').length"),1);
          await openMenu('dock','home');
        }
        await monProgramme();
        await showSteps();
        await click(stepList+' [data-program-unit='+j(testUnit.id)+']');
        await click('main [data-guided-lesson='+j(selected.id)+']');
        await expectTitle(selected.titleFr);
        const guided = new Set(selected.learningSteps?.filter(step=>step.kind==='guided').map(step=>step.taskId));
        const tasks=[selected.practice,...(selected.practiceFollowUps??[])].filter(t=>!guided.has(t.id));
        if (!selected.learningSteps) {
          assert.deepEqual(await js('[...document.querySelectorAll("[data-learning-phase]")].map(b=>b.dataset.learningPhase)'),
            ['understand','practice','review']);
        }
        await start('S’entraîner');
        for(const item of tasks) {
          if(item.listening || item.listenToSupport) {
            if(item.listening?.audioId || item.listenToSupport) await listen(modal+' button[dir=auto]');
            else {
              await byText(modal+' summary','Pour l’adulte qui lit');
              await start(item.listening?.allowNeutralReading?'Consigne lue sans indice':'Le texte a été lu');
            }
          }
          if(item.kind==='ordering') { await arrange(item.tokens); continue; }
          if(item.kind==='short-answer') await written(item.answersAr[0]);
          else if(item.kind==='choice') {
            await byText(modal+' button',item.options[item.correctIndex]);
            await until(()=>js(`Boolean(${node('[data-learning-notification=success]')})`),'réponse '+code);
          } else await start('Passer pour le moment');
          await confirm();
        }
        await until(async()=> Boolean((await taskEvidence(code.toUpperCase(),selected.practice.id))?.correct),'preuve '+code);
        await until(()=>js(`Boolean(${node('[data-learning-bilan]')}) && Boolean(${node('[data-alif-supervisor]:not([hidden]) svg.alif-fennec')})`),'bilan et Fennec '+code);
        await capture(code+'-parcours');
        await close();
        await level('1P');
        assert.ok(await js('!document.querySelector("[data-learning-page]") && Boolean(document.querySelector("[data-home-level]"))'));
        await level(code.toUpperCase());
        assert.ok((await taskEvidence(code.toUpperCase(),selected.practice.id)).correct);
        console.log('PASS niveau',code, choices.length,'menus libres, liste, phases, exercice et acquis');
      }
      assert.deepEqual(jsErrors,[]);
      assert.deepEqual(externalResponses,[]);
    }
    if (process.env.ALIF_CAPTURES_DIR) writeFileSync(join(process.env.ALIF_CAPTURES_DIR,'geometrie.json'),JSON.stringify(sizing,null,2));
  } else {
  assert.ok(await js("document.body.innerText.includes('Jouer maintenant')"));
  assert.notEqual(await js("localStorage.getItem('alif_audio_mode_v1')"),'gemini-live');
  for(const code of ['2P','4P','5P','7P','8P','1P']) await level(code);
  assert.ok(await js("document.body.innerText.includes('Jouer maintenant')"));
  entry('01','huit niveaux disponibles en incluant les transitions 3P/6P du scénario suivant, accueil 1P intact');

  for (const code of ['3P','6P']) {
    await level(code);
    await capture('accueil-'+code);
    for(const [id, lesson, step, heading] of cards[code]){
      await openMenu('home',id);
      await chooseStep(lesson,step);
      await expectTitle(heading);
      assert.equal(await js(`Boolean(document.querySelector('main ${modal}'))`),true);
      assert.equal(await js(`${node(modal)}.closest('[role=dialog]') === null`),true);
      assert.equal(await js(`Boolean(${node(lessonDock)}) && !${node(dock(id))} && !${node(stepList)}`),true);
      assert.ok(await js(`${node(modal+' [aria-label="Contexte pédagogique"]')}?.textContent.trim()`));
      assert.ok(await js('document.documentElement.scrollWidth <= window.innerWidth'));
      await capture(step+'-'+code);
      await back();
      await until(()=>js(`document.querySelectorAll(${j(modal+' [data-lesson-id]')}).length>=2`), 'liste de notions');
      await click(globalMenu);
      assert.equal(await js(`${node(dock(id))}.getAttribute('aria-current')`),'page');
      await click('[aria-label="Fermer Menu global"]');
      await back(); await expectClosed();
      await until(()=>js(`document.activeElement===${node(from('home',id))}`),'focus carte d’origine');
      await byText('main button','Les ateliers');
      await openMenu('dock',id);
      await chooseStep(lesson,step);
      await expectTitle(heading);
      await close(); await expectClosed();
      await menu('dock','home');
    }
  }
  entry('02','six collections depuis accueil et dock, notions dans main, chemin visible et retour du focus');

  await level('3P');
  await openProgramLesson('biblio-voyelles');
  await actualStep('decouverte');
  await confirm();
  await actualStep('contraste');
  assert.equal(await taskEvidence('3P','biblio-voyelles-guide'),undefined);
  await reloadApp();
  await monProgramme();
  await actualStep('contraste');
  await confirm();
  await actualStep('fusion');
  await start('Voir la suite de l’exemple');
  await start('Voir la suite de l’exemple');
  await capture('demonstration-3P');
  await confirm();
  await actualStep('observer-comparer');
  assert.equal(await js(`document.querySelectorAll(${j(modal+' [role=img]')}).length`),1);
  await byText(modal+' button','Écouter · Son bref');
  await until(()=>staticAudioResponses.some(url=>url.includes('ar_vowel_02_ba_fatha')), 'lecture audio statique de la carte');
  const compact = await js(`${node(lessonDock)}.getBoundingClientRect().height`);
  assert.ok(compact<=56,compact);
  await showSteps();
  assert.ok(await js(`${node(stepList)}.getBoundingClientRect().height>44`));
  assert.ok(await js(`Boolean(${node(stepList+' [data-local-lesson="biblio-voyelles"][aria-current=page]')})`));
  assert.ok(await js(`${node('[data-learning-phase="practice"]')}?.disabled`));
  await capture('dock-ouvert-3P');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(()=>js(`!${node(stepList)}`),'fermeture du dock au clavier');
  await capture('comparaison-son-3P');
  await byText(modal+' button','Étape précédente');
  await actualStep('fusion');
  await start('Voir la suite de l’exemple');
  await start('Voir la suite de l’exemple');
  await confirm();
  await actualStep('observer-comparer');
  await confirm();
  assert.equal(await js(`${node(lessonDock+' button[disabled]')}?.textContent`),'Suivant');
  await arrange(['بَا','بْ']);
  await until(async()=> (await taskEvidence('3P','biblio-voyelles-guide'))?.correctWithHelp===1,'réussite accompagnée');
  await byText(modal+' button','Dans كِ');
  await start('Revoir l’exemple');
  await actualStep('contraste');
  await start('Réessayer avec l’exemple');
  await byText(modal+' button','Dans تَا');
  await confirm();
  await until(async()=> (await taskEvidence('3P','biblio-voyelles-essai'))?.correctWithHelp===1,'aide mémorisée');
  await listen(modal+' button[dir=auto]');
  await byText(modal+' button','بِ');
  await confirm();
  await actualStep('je-verifie');
  await arrange(['كِ','تَا','ب']);
  await expectTitle('J’entends la voyelle qui dure');
  assert.ok(await js(`${stored}?.byLevel?.['3P']?.annualLearning?.['biblio-voyelles']?.finished`));
  await close();
  entry('13','démonstration, reprise, correction contextualisée, consolidation, carte audio et dock 3P');

  await level('6P');
  await openMenu('home','6p-lire');
  await byText(modal+' [aria-label="Thématiques"] button','Le coin lecture');
  await chooseStep('coin-indice','indice');
  assert.ok(await js(`${node(modal+' mark')}?.textContent.includes('الدُّخُولَ')`));
  await start('Voir la suite de l’exemple');
  await start('Voir la suite de l’exemple');
  await start('Voir la suite de l’exemple');
  await capture('indice-6P');
  await start('Retour aux idées');
  await chooseStep('coin-indice','autonome');
  await written('بجانب النافذة');
  await confirm();
  await until(async()=> (await taskEvidence('6P','coin-indice-lieu'))?.correct===1,'preuve issue du menu libre');
  await close();
  await monProgramme();
  await byText(modal+' button','Le coin lecture');
  await byText(modal+' button','J’écris et je relis la note');
  await start('Commencer la leçon');
  await actualStep('plan');
  await start('Voir la suite de l’exemple');
  await start('Voir la suite de l’exemple');
  await confirm();
  await actualStep('observer-comparer');
  await capture('note-avant-apres-6P');
  await confirm();
  await byText(modal+' button','Ajouter le lieu actuel.');
  await confirm();
  await byText(modal+' button','Ajouter le motif.');
  await confirm();
  await actualStep('autonome');
  await textValue('الصندوق عند النافذة',modal+' textarea');
  await start('Passer à la relecture');
  await textValue('الصندوق عند النافذة لأن الممر ضيق',modal+' textarea');
  await capture('revision-6P');
  await start('Enregistrer la révision');
  await confirm();
  await until(async()=> (await taskEvidence('6P','coin-note-versions'))?.participations===1,'révision sans verdict');
  await close();
  entry('14','indice sur support partagé, chemin libre, projet guidé et révision de la note 6P');

  await level('3P');
  await menu('home','3p-syllabes');
  await start();
  assert.equal(await js(`Boolean(${node(modal+' button[dir=auto]')})`),false);
  await listen(modal+' button[dir=auto]');
  await byText(modal+' button','بَ');
  await confirm();
  await arrange(['بَا','بْ']);
  assert.ok(await js(`${node(modal)}.innerText.includes('Lis le mot d’une seule fois.')`));
  await byText(modal+' button','Passer pour le moment');
  await confirm();
  await listen(modal+' [aria-label="Ton ordre"]');
  await arrange(['أَ','سَدْ']);
  await close();
  entry('03','son Kore lu, discrimination et fusion par remise en ordre, observation laissée ouverte');

  await menu('home','3p-syllabes','liaison');
  await start();
  await arrange(['جَ','زَ','ر']);
  await close();
  await monProgramme();
  await byText(modal+' button','Préparer la liste du marché');
  await byText(modal+' button','Assembler et lire des mots');
  await byText(modal+' button','Assembler les mots');
  await expectClosed();
  await until(()=>js("document.querySelector('main')?.innerText.includes('Assembler les mots')"),'atelier assemblage');
  await backFromWorkshop();
  await expectTitle('Assembler et lire des mots');
  await close();
  entry('04','assemblage de mot et aller-retour guidé par le même atelier historique');

  await menu('home','3p-dictee');
  await start();
  assert.ok(!(await js(`${node(modal)}.innerText.includes('بَاب')`)));
  await listen();
  await written('بار','Tu peux t’entraîner encore.');
  await byText(modal+' button','Réessayer');
  await written('باب');
  await confirm();
  await listen();
  await written('قط','Tu peux t’entraîner encore.');
  await byText(modal+' button','Réessayer');
  await written('قِطّ');
  await confirm();
  await until(async()=> (await taskEvidence('3P','ecriture-pratique'))?.correctWithHelp===1,'trace de dictée');
  assert.equal((await taskEvidence('3P','ecriture-pratique')).attempts,2);
  await close();
  entry('05','dictée masquée, deux sons statiques, graphie et signes corrigés, reprise aidée persistée');

  await menu('home','3p-dictee');
  await start();
  await listen();
  await textValue('با');
  await click(arabicKeys+' [aria-label="Caractère précédent"]');
  await byText(arabicKeys+' button','ت');
  assert.equal(await js(`${node(modal+' input[type=text]')}.value`),'بتا');
  await click(arabicKeys+' [aria-label="Effacer avant le curseur"]');
  assert.equal(await js(`${node(modal+' input[type=text]')}.value`),'با');
  await byText(arabicKeys+' button','Clavier système');
  assert.equal(await js(`${node(modal+' input[type=text]')}.readOnly`),false);
  await byText(modal+' button','Revenir au clavier Alif');
  assert.equal(await js(`${node(modal+' input[type=text]')}.readOnly`),true);
  await byText(modal+' button','Ardoise');
  const slate = modal+' canvas';
  const stroke = async () => {
    const {x,y,w,h} = await js(`(()=>{ const c=${node(slate)}; c.scrollIntoView({block:'center'});
      const r=c.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height}; })()`);
    assert.ok(w>=220 && h>=105, JSON.stringify({x,y,w,h}));
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:x+w*.25,y:y+h*.3,button:'left',buttons:1,clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+w*.6,y:y+h*.55,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+w*.6,y:y+h*.55,button:'left',buttons:0,clickCount:1});
  };
  const hasInk = () => js(`(()=>{const c=${node(slate)}; return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0);})()`);
  await stroke();
  await until(hasInk,'encre sur ardoise');
  const widthBefore = await js(`${node(slate)}.width`);
  await send('Emulation.setDeviceMetricsOverride',{width:730,height:820,deviceScaleFactor:1,mobile:true});
  await until(async()=> (await js(`${node(slate)}.width`)) !== widthBefore && await hasInk(), 'ardoise redimensionnée, encre conservée');
  await click(modal+' button[aria-label="Annuler le dernier tracé"]');
  assert.equal(await hasInk(),false);
  await stroke();
  await byText(modal+' button','Effacer');
  assert.equal(await hasInk(),false);
  await stroke();
  await byText(modal+' button','Comparer au modèle');
  await byText(modal+' button','Terminer sans évaluation');
  await confirm();
  await until(async()=> (await taskEvidence('3P','ecriture-pratique'))?.participations===1,'participation manuscrite enregistrée');
  const manuscript = await taskEvidence('3P','ecriture-pratique');
  assert.equal(manuscript.attempts,2);
  assert.equal(manuscript.participations,1);
  await close();
  await send('Emulation.setDeviceMetricsOverride',{width:fire?600:390,height:fire?1024:844,deviceScaleFactor:1,mobile:true});
  entry('05b','clavier intégré et édition du curseur, ardoise redimensionnée, annulation, effacement et preuve de participation');

  await level('6P');
  await menu('home','6p-lire');
  await start();
  assert.ok(await js(`${node(modal)}.innerText.includes('زَرَعَتْ لَيْلَى البُذُورَ')`));
  await written('قرب الباب');
  await confirm();
  assert.ok(await js(`${node(modal)}.innerText.includes('زَرَعَتْ لَيْلَى البُذُورَ')`));
  await written('المكان قليل الضوء');
  await confirm();
  await byText(modal+' button','غَيَّرَتْ لَيْلَى مَكَانَ الأَصِيصِ لِيَصِلَ إِلَيْهِ الضَّوْءُ.');
  await confirm();
  await byText(modal+' summary','Observation par un adulte');
  assert.ok(await js(`[...document.querySelectorAll(${j(modal+' button')})].find(b=>b.textContent==='Confirmer l’observation').disabled`));
  await byText(modal+' button','Passer pour le moment');
  await confirm();
  assert.equal(await taskEvidence('6P','jardin-justification-ouverte'),undefined);
  await back();
  for (const route of ['direct','guidé']) {
    if(route==='guidé'){
      await close();
      await openProgramLesson('documentaire');
      await openGlobal();
      await click(stepList+' [data-program-assessment="documentaire-formatif-v2"]');
    }
    await start('À toi de jouer');
    await written('خلف الباب'); await confirm();
    await written('لم تكن اللوحة ظاهرة'); await confirm();
    await until(async()=> (await annualSteps()).includes('documentaire-formatif-v2'),'bilan de lecture');
  }
  assert.deepEqual(await annualSteps(),['documentaire-formatif-v2']);
  await until(async()=> (await taskEvidence('6P','affiche-lieu-transfert'))?.attempts===2,'deux réponses distinctes persistées');
  await close();
  await click(settings);
  await clickFound("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Suivi pédagogique & compétences'))",'suivi');
  await until(()=>js("Boolean(document.querySelector('#progression-overview-title')) && document.body.innerText.includes('Maîtrise confirmée sur une nouvelle situation.')"),'maîtrise visible');
  await click('button[aria-label="Fermer le suivi pédagogique"]');
  entry('06','support partagé, preuve citée, observation vide non comptée et repère unique par les deux accès');

  await menu('home','6p-transformer');
  await start();
  await arrange(['تَزْرَعُ','لَيْلَى','البُذُورَ.']);
  await written('يعلق');
  await confirm();
  await arrange(['اللَّوْحَتَانِ','صَغِيرَتَانِ.']);
  await back();
  await start('À toi de jouer');
  await written('تقرأ'); await confirm();
  await written('الحقيبتان ثقيلتان'); await confirm();
  await until(async()=> (await annualSteps()).includes('temps-formatif-v2'),'bilan de transformation');
  await close();
  entry('07','ordre RTL, temps et accord distincts, transformations écrites en situation inédite');

  await byText('main button','Les ateliers');
  await menu('dock','6p-reviser');
  await byText(modal+' button','Copier les phrases');
  await expectClosed();
  await until(()=>js("Boolean(document.querySelector('main canvas'))"),'ardoise');
  await backFromWorkshop();
  await expectTitle('Préparer et améliorer un compte rendu');
  await close();
  await until(()=>js("document.querySelector('main')?.innerText.includes('Salle de jeux')"),'retour au hub');
  await menu('dock','home');
  await menu('home','6p-reviser');
  await start();
  await arrange(['أَذْكُرُ المَكَانَ.','أَشْرَحُ السَّبَبَ.','أَذْكُرُ مَا تَغَيَّرَ.']);
  const draft = 'كان الأصيص قرب الباب. نقلته ليلى إلى جانب النافذة.';
  const revision = 'كان الأصيص قرب الباب. نقلته ليلى إلى جانب النافذة لأن الضوء قرب الباب قليل.';
  await textValue(draft,modal+' textarea');
  await byText(modal+' button','Passer à la relecture');
  await textValue(revision,modal+' textarea');
  const savedVersions=()=>js(`${stored}?.byLevel?.['6P']?.annualWriting?.['jardin-revision-texte']`);
  await until(async()=> (await savedVersions())?.revision===revision,'révision enregistrée');
  await reloadApp();
  await menu('home','6p-reviser');
  await start('Reprendre');
  assert.equal(await js(`${node(modal+' textarea')}?.value`),revision);
  assert.deepEqual(await savedVersions(),{draft,revision});
  await byText(modal+' button','Enregistrer la révision');
  await confirm();
  const practice = await until(()=>taskEvidence('6P','jardin-revision-texte'),'participation rédaction');
  assert.equal(practice.attempts,0);
  assert.equal(practice.participations,1);
  await close();
  entry('08','atelier lié, brouillon et révision distincts après rechargement, participation sans validation');

  if (!fire) {
    await send('Network.setBypassServiceWorker',{bypass:false});
    await reloadApp();
    await until(()=>js("Boolean(navigator.serviceWorker?.controller)"),'PWA contrôlée');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await reloadApp();
    await menu('home','6p-transformer');
    await start();
    await arrange(['تَزْرَعُ','لَيْلَى','البُذُورَ.']);
    await close();
    await level('3P');
    await openMenu('home','3p-syllabes');
    await chooseStep('biblio-voyelles','contraste');
    await showSteps();
    await byText(modal+' button','Voir la suite de la leçon');
    await actualStep('fusion');
    await start('Voir la suite de l’exemple');
    await start('Voir la suite de l’exemple');
    await start('Retour aux idées');
    await close();
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    entry('09','rechargement PWA sans réseau et exercice RTL corrigé hors réseau');
  }

  await level('3P');
  await menu('home','3p-syllabes','soukoune');
  await start();
  await byText(modal+' button','بَتْ');
  await confirm();
  await back();
  await start('Nouvel exemple');
  await written('يَكْ');
  await confirm();
  await back(); await back();
  const sameLesson = modal+' [data-lesson-id="soukoune"]';
  await until(()=>js(`${node(sameLesson)}?.textContent.includes('Compétence maîtrisée')`),'maîtrise visible dans Lire les syllabes');
  await openMenu('dock','3p-dictee');
  await until(()=>js(`${node(sameLesson)}?.textContent.includes('Nouvel exemple réussi')`),'preuve visible dans Fabriquer des mots');
  assert.equal((await taskEvidence('3P','soukoune-nouvel-exemple')).attempts,1);
  await close();
  await monProgramme();
  await byText(modal+' button','Retrouver un objet à la maison');
  await byText(modal+' button','Fermer une syllabe');
  assert.ok(await js(`${node(modal)}.innerText.includes('Aussi dans Je lis les mots · J’écris les mots')`));
  assert.equal((await taskEvidence('3P','soukoune-nouvel-exemple')).attempts,1);
  await close();
  entry('11','nouvel exemple 3P, maîtrise, même résultat et même repère depuis les deux menus et Mon programme');

  await level('6P');
  await openMenu('home','6p-lire');
  await byText(modal+' [aria-label="Thématiques"] button','Le jardin de l’école');
  assert.equal(await js(`document.querySelectorAll(${j(modal+' [data-lesson-id]')}).length`),1);
  await launchLesson('documentaire');
  await byText(modal+' button','Lire les phrases à voix haute');
  await expectClosed();
  await backFromWorkshop();
  await expectTitle('Trouver un indice dans le passage');
  await back();
  assert.equal(await js(`${node(modal+' [aria-label="Thématiques"] [aria-pressed="true"]')}?.textContent`),'Le jardin de l’école');
  assert.equal(await js(`document.querySelectorAll(${j(modal+' [data-lesson-id]')}).length`),1);
  await byText(modal+' [aria-label="Thématiques"] button','Tous');
  assert.equal(await js(`document.querySelectorAll(${j(modal+' [data-lesson-id]')}).length`),6);
  await close();
  await monProgramme();
  await byText(modal+' button','Organiser un jeu collectif');
  await byText(modal+' button','Identifier la règle entendue');
  await start();
  await byText(modal+' summary','Pour l’adulte qui lit');
  await byText(modal+' button','Consigne lue sans indice');
  await byText(modal+' button','خَلْفَ الْخَطِّ');
  await confirm(); await back();
  await start('Nouvel exemple');
  await byText(modal+' summary','Pour l’adulte qui lit');
  await byText(modal+' button','Consigne lue avec aide');
  await byText(modal+' button','عِنْدَمَا يَرْفَعُ زَمِيلُهُ يَدَهُ');
  await confirm(); await back();
  await until(async()=> (await taskEvidence('6P','regle-nouvel-exemple'))?.correctWithHelp===1,'transfert aidé');
  await start('Nouvel exemple');
  await byText(modal+' summary','Pour l’adulte qui lit');
  await byText(modal+' button','Consigne lue sans indice');
  await byText(modal+' button','عِنْدَمَا يَرْفَعُ زَمِيلُهُ يَدَهُ');
  await confirm();
  await until(async()=> (await taskEvidence('6P','regle-nouvel-exemple'))?.attempts===2,'transfert autonome et tentative séparée');
  assert.equal((await taskEvidence('6P','regle-nouvel-exemple')).correctWithHelp,1);
  await close();
  entry('12','filtre et contexte conservés au retour de l’atelier, lecture neutre et aide distinguées en 6P');

  for (const [width,height,label] of [[360,640,'fire7-portrait'],[800,1280,'firehd8-portrait'],[844,390,'redmi-paysage'],[1280,800,'web']]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await openMenu('home','6p-reviser');
    await chooseStep('coin-note','autonome');
    const dims = await js(`(()=>{
      const stage=${node(modal)}, arabic=stage.querySelector('textarea');
      const active=stage.querySelector('[aria-label="Clavier arabe Alif"] button:not([disabled])');
      return {w:document.documentElement.scrollWidth,view:innerWidth,rtl:arabic.dir,button:active.getBoundingClientRect().height};
    })()`);
    assert.equal(dims.rtl,'rtl',label);
    assert.ok(dims.w<=dims.view && dims.button>=44, JSON.stringify({label,...dims}));
    await capture(label+'-clavier');
    await close();
  }
  entry('15','dimensions Fire 7, Fire HD 8, Redmi paysage et Web, sans débordement horizontal et clavier RTL');

  await level('1P');
  assert.ok(await js("document.body.innerText.includes('Jouer maintenant')"));
  assert.equal(await js(`${stored}?.byLevel?.['1P']?.byAnnualTask`),undefined);
  assert.deepEqual(jsErrors,[]);
  assert.deepEqual(externalResponses,[]);
  entry('10','retour au 1P, preuves isolées, aucune réponse HTTP externe ni exception JavaScript');
  }
} catch(error) {
  console.error('Fichiers non servis', [...new Set(missingFiles)]);
  console.error('Service worker', await js("(async()=> (await navigator.serviceWorker?.getRegistrations())?.map(r=>({scope:r.scope,active:r.active?.state,waiting:r.waiting?.state,installing:r.installing?.state})))()").catch(()=>null));
  console.error('État écran', await js("document.body.innerText").catch(()=> 'invisible'));
  throw error;
} finally {
  page?.close();
  chrome?.kill();
  server.close();
}
