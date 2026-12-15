import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const [serial, previousApk, finalApk, mode] = process.argv.slice(2);
const navigationFix = mode === '--ux01-fix01';
const unified = mode === '--ux01' || navigationFix;
const enrichment = mode === '--pedagogy-fix01' || unified;
const pedagogy = mode === '--pedagogy' || enrichment;
const collections = mode === '--collections' || pedagogy;
if (!/^emulator-[0-9]+$/.test(serial ?? '') || !previousApk || !finalApk || (mode !== undefined && !collections)) {
  throw new Error('Usage: node scripts/test-curriculum-android-update.mjs emulator-PORT PREVIOUS_APK FINAL_APK [--collections|--pedagogy|--pedagogy-fix01|--ux01|--ux01-fix01]');
}
const pkg = 'com.alif.compagnie';
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
const testAvd = unified ? 'alif_ux_architecture_01_update' : enrichment ? 'alif_pedagogical_fix01_update'
  : pedagogy ? 'alif_pedagogical_impl_01' : collections ? 'alif_fix02_update' : 'alif_fix01_update';
assert.equal(adb('emu', 'avd', 'name').split(/\r?\n/)[0].trim(), testAvd, 'Dedicated test AVD only');

async function until(fn, label, timeout = 15000) {
  const end = Date.now() + timeout;
  let problem;
  do {
    try {
      const result = await fn();
      if (result) return result;
    } catch (err) { problem = err; }
    await wait(100);
  } while (Date.now() < end);
  throw new Error(label, { cause: problem });
}

function readTargets(port) {
  return new Promise((resolve,reject) => {
    const request = get({ host:'127.0.0.1', port, path:'/json/list', agent:false, timeout:2000 }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data',(chunk) => { text += chunk; });
      response.on('error',reject);
      response.on('end',() => {
        try { resolve(JSON.parse(text)); }
        catch (error) { reject(error); }
      });
    });
    request.on('error',reject);
    request.on('timeout',() => request.destroy(Error('Délai de réponse de la WebView')));
  });
}

async function connect() {
  adb('shell', 'am', 'start', '-W', '-n', `${pkg}/.MainActivity`);
  const pid = await until(() => adb('shell', 'pidof', pkg), 'Alif startup');
  const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  let socket;
  try {
    socket = await until(async () => {
      const target = (await readTargets(port)).find(item => item.url.startsWith('https://localhost'));
      if (!target) return null;
      const attempt = new WebSocket(target.webSocketDebuggerUrl);
      return await new Promise((resolve,reject) => {
        const timer = setTimeout(() => fail(),2500);
        function fail() {
          clearTimeout(timer);
          attempt.close();
          reject(Error('Connexion CDP Android interrompue'));
        }
        attempt.addEventListener('open', () => { clearTimeout(timer); resolve(attempt); }, { once: true });
        attempt.addEventListener('error', fail, { once: true });
        attempt.addEventListener('close', fail, { once: true });
      });
    }, 'Local Android WebView');
    let id = 0;
    const pending = new Map();
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      const callback = pending.get(message.id);
      if (!callback) return;
      pending.delete(message.id);
      callback(message);
    });
    async function command(method, params) {
      const commandId = ++id;
      const message = await new Promise((resolve,reject) => {
        const timer = setTimeout(() => {
          pending.delete(commandId);
          reject(Error('Commande CDP expirée : '+method));
        },12000);
        pending.set(commandId,(value)=>{ clearTimeout(timer); resolve(value); });
        socket.send(JSON.stringify({ id:commandId, method, params }));
      });
      if (message.error || message.result?.exceptionDetails) throw Error(JSON.stringify(message));
      return message.result;
    }
    const evalJs = async (expression) => (await command('Runtime.evaluate',{expression, returnByValue:true})).result.value;
    return { evalJs, command, close: () => { socket.close(); adb('forward', '--remove', `tcp:${port}`); } };
  } catch (error) {
    socket?.close();
    adb('forward', '--remove', `tcp:${port}`);
    throw error;
  }
}

const j = JSON.stringify;
const page = '[aria-labelledby="annual-program-title"]';
const stored = "JSON.parse(localStorage.getItem('alif_compagnie_progress_v2'))";
const settings = 'header button[aria-label="Réglages et mode hors ligne"]';
const readySettings = settings+',header[data-alif-shell]';

async function click(web, expression) {
  await until(() => web.evalJs(`(()=>{const el=${expression}; if (!el || el.disabled) return false; el.click(); return true;})()`), expression);
}
const query = selector => `document.querySelector(${j(selector)})`;
const button = text => `[...document.querySelectorAll(${j(page+' button')})].find(el=>
  !el.disabled && !el.hasAttribute('data-learning-phase') && el.textContent.trim()===${j(text)})`;
const menu = (key) => query(`main nav [data-category-id="${key}"]`);
async function enterText(web, value, tag) {
  const target = query(page+' '+tag);
  await until(() => web.evalJs(`Boolean(${target})`), tag);
  if (await web.evalJs(`${target}.readOnly`)) await click(web, button('Clavier système'));
  await web.evalJs(`(()=>{const el=${target}; const proto=Object.getPrototypeOf(el);
    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${j(value)});
    el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
}

let draft = 'كان الأصيص قرب الباب.';
const revision = 'كان الأصيص قرب الباب، ثم نقلته ليلى.';
const versions = `${stored}?.byLevel?.['6P']?.annualWriting?.['jardin-revision-texte']`;
const reading = `${stored}?.byLevel?.['6P']?.pedagogical?.byAnnualTask`;
const position = `${stored}?.byLevel?.['6P']?.annualLearning?.['coin-indice']?.stepId`;
const lessonDock = page+' [aria-label="Navigation de la leçon"]';
const installStamp = () => adb('shell', 'dumpsys', 'package', pkg).match(/firstInstallTime=(.*)/)?.[1];
adb('shell', 'svc', 'wifi', 'disable');
adb('shell', 'svc', 'data', 'disable');
const noDefaultNetwork = () => /^Active default network: none$/m.test(adb('shell','dumpsys','connectivity'));
if (navigationFix) await until(noDefaultNetwork,'Émulateur hors réseau');

console.log('APK précédent', adb('install', '-r', previousApk));
const firstInstall = installStamp();
assert.ok(firstInstall);
let web = await connect();
let before;
try {
  await until(() => web.evalJs(`Boolean(${query(readySettings)})`), 'Accueil de l’ancien APK');
  if (navigationFix) {
    // The dedicated AVD can be reused. Start with only data the previous APK could have created.
    await web.command('Runtime.evaluate',{expression:`new Promise((resolve,reject)=>{
      const request=indexedDB.deleteDatabase('alif-native-school-preference');
      request.onsuccess=()=>resolve(true);
      request.onerror=()=>reject(request.error);
    })`,awaitPromise:true,returnByValue:true});
  }
  if (await web.evalJs(`${stored}?.schoolLevelId`) !== '6P') {
    const levelFromTop = await web.evalJs(`Boolean(${query('header [aria-label^="Changer de niveau"]')})`);
    await click(web, query(levelFromTop ? 'header [aria-label^="Changer de niveau"]' : settings));
    await click(web, `[...document.querySelectorAll("button[aria-pressed]")].find(el=>el.firstElementChild?.textContent==='6P')`);
  }
  const previousCorrect = await web.evalJs(`${reading}?.['documentaire-pratique']?.correct ?? 0`);
  await click(web, menu('6p-lire'));
  if (pedagogy) await click(web, query(page+' [data-lesson-id="documentaire"]'));
  if (unified) await click(web, query(navigationFix ? page+' [data-local-nav]' : lessonDock+' button[aria-expanded=false]'));
  if (enrichment) await click(web, button('Voir la leçon entière'));
  await click(web, button('S’entraîner'));
  await enterText(web, 'قرب الباب', 'input[type=text]');
  await click(web, button('Vérifier ma réponse'));
  await until(() => web.evalJs(`(${reading}?.['documentaire-pratique']?.correct ?? 0) > ${previousCorrect}`), 'Preuve de lecture enregistrée dans l’ancien APK');
  if (collections) {
    const back = query(page+' button[aria-label="Retour"]');
    await click(web, back);
    await click(web, back);
    if (pedagogy) await click(web, back);
  } else {
    await click(web, query(page+' button[aria-label="Fermer"]'));
  }
  await click(web, menu('6p-reviser'));
  if (pedagogy) await click(web, query(page+' [data-lesson-id="paragraphe"]'));
  if (unified) await click(web, query(navigationFix ? page+' [data-local-nav]' : lessonDock+' button[aria-expanded=false]'));
  if (enrichment) await click(web, button('Voir la leçon entière'));
  await click(web, button('S’entraîner'));
  for (const text of ['أَذْكُرُ المَكَانَ.','أَشْرَحُ السَّبَبَ.','أَذْكُرُ مَا تَغَيَّرَ.','Vérifier l’ordre','Continuer']) await click(web, button(text));
  const existingVersions = await web.evalJs(versions);
  if (existingVersions?.revision === undefined) {
    await enterText(web, draft, 'textarea');
    await click(web, button('Passer à la relecture'));
  } else {
    draft = existingVersions.draft;
  }
  await enterText(web, revision, 'textarea');
  await until(() => web.evalJs(`${versions}?.revision===${j(revision)}`), 'Brouillon et version révisée dans l’ancien APK');
  assert.deepEqual(await web.evalJs(versions), { draft, revision });
  if (enrichment && await web.evalJs(position) !== 'indice') {
    for (let i=0; i<3; i++) await click(web, query(page+' button[aria-label="Retour"]'));
    await click(web, query('main [data-annual-program-entry]'));
    await click(web, button('Le coin lecture'));
    await click(web, button('Je trouve ce qui explique la décision'));
    await click(web, button('Commencer la leçon'));
    await click(web, button('Continuer'));
    await until(() => web.evalJs(`${position}==='indice'`), 'Curseur pédagogique de référence préservé');
  }
  before = await web.evalJs(stored);
} finally { web.close(); }

// A normal background transition gives WebView time to flush its on-disk store.
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
await wait(8000);
adb('shell', 'am', 'force-stop', pkg);
web = await connect();
try {
  await until(() => web.evalJs(`Boolean(${query(readySettings)})`), 'Redémarrage de l’ancien APK avant mise à jour');
  assert.deepEqual((await web.evalJs(stored)).byLevel, before.byLevel, 'Données durablement présentes dans l’ancien APK');
} finally { web.close(); }

adb('shell', 'am', 'force-stop', pkg);
console.log('Mise à jour APK', adb('install', '-r', finalApk));
assert.equal(installStamp(), firstInstall, 'Date de la première installation conservée');
web = await connect();
try {
  await until(() => web.evalJs(`Boolean(${query(readySettings)})`), 'Accueil après mise à jour');
  const after = await web.evalJs(stored);
  assert.equal(after.schoolLevelId, '6P');
  if (navigationFix) assert.equal(await web.evalJs(`${query('[data-home-level]')}?.value`), '6P');
  assert.deepEqual(after.byLevel, before.byLevel);
  if (enrichment) {
    assert.equal(await web.evalJs(position), 'indice');
    await click(web, query('main [data-annual-program-entry]'));
    await click(web, button('Reprendre'));
    await click(web, button('Reprendre la leçon'));
    assert.ok(await web.evalJs(`Boolean(${query(page+' [data-learning-step="indice"]')})`));
    await click(web, query(unified ? page+' [data-local-nav]' : lessonDock+' button[aria-expanded=false]'));
    assert.ok(await web.evalJs(`Boolean(${query(unified ? '#learning-local-navigation' : lessonDock+' [data-lesson-dock-list]')})`));
    if (unified) await click(web, query('#learning-local-navigation button[aria-label="Fermer Liste des leçons"]'));
    for (let i=0; i<2; i++) await click(web, query(page+' button[aria-label="Retour"]'));
    await click(web, query(page+' button[aria-label="Retour"]'));
  }
  await click(web, menu('6p-reviser'));
  assert.equal(await web.evalJs(`Boolean(${query('main '+page)})`), true);
  assert.equal(await web.evalJs(`${query(page)}.closest('[role=dialog]') === null`), true);
  if (pedagogy) {
    await click(web, query(page+' [data-lesson-id="paragraphe"][data-step-id="autonome"]'));
    if (enrichment) await click(web, query(unified ? page+' [data-local-nav]' : lessonDock+' button[aria-expanded=false]'));
    await click(web, button('Voir la leçon entière'));
  } else if (collections) assert.equal(await web.evalJs(`document.querySelectorAll(${j(page+' [data-lesson-id]')}).length`), 3);
  await click(web, button('Reprendre'));
  assert.equal(await web.evalJs(`${query(page+' textarea')}.value`), revision);
  assert.equal(await web.evalJs(`${query(page+' textarea')}.inputMode`), 'none');
  assert.equal(await web.evalJs(`${query(page+' textarea')}.readOnly`), true);
  await click(web, query(page+' [aria-label="Clavier arabe Alif"] [data-arabic-key="ب"]'));
  await until(() => web.evalJs(`${versions}?.revision===${j(revision+'ب')}`), 'Saisie intégrée enregistrée par le nouvel APK');
  console.log('PASS données par niveau, preuve, brouillon, reprise et clavier intégré dans Android WebView hors réseau');
  if (enrichment) console.log('PASS curseur pédagogique historique, retour dans la leçon et ouverture du dock après mise à jour');
} finally { web.close(); }

if (navigationFix) {
  const selector = '[data-home-level]';
  const home = async (client, level) =>
    until(() => client.evalJs(`${query(selector)}?.value===${j(level)}`), 'Accueil direct '+level);
  const select = async (client, level) => {
    await client.evalJs(`(() => {
      const el=${query(selector)};
      el.value=${j(level)};
      el.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await home(client,level);
    await until(() => client.evalJs(`${stored}?.schoolLevelId===${j(level)}`),'Préférence écrite '+level);
  };

  web = await connect();
  try {
    await click(web, query('[data-global-menu]'));
    await click(web, query('[data-global-home]'));
    await home(web,'6P');
    if (process.env.ALIF_CAPTURES_DIR) {
      const { x, y } = await web.evalJs(`(() => {
        const r=${query(selector)}.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2};
      })()`);
      await web.command('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
      await web.command('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
      adb('shell','uiautomator','dump','/sdcard/alif-ux-fix-selection.xml');
      const nativeList = adb('shell','cat','/sdcard/alif-ux-fix-selection.xml');
      assert.match(nativeList,/text="8P"/);
      const capture = execFileSync('adb',['-s',serial,'exec-out','screencap','-p'],{windowsHide:true,maxBuffer:16*1024*1024});
      writeFileSync(join(process.env.ALIF_CAPTURES_DIR,'android-selecteur-ouvert.png'),capture);
      adb('shell','input','keyevent','KEYCODE_BACK');
    }
    await select(web,'3P');
    await click(web, query('[data-global-exit]'));
    await click(web, query('[aria-labelledby="exit-confirm-title"] button:last-child'));
    await until(() => {
      try { return !adb('shell','pidof',pkg); }
      catch (error) { if (error.status === 1) return true; throw error; }
    },'Fermeture native après Quitter');
  } finally { web.close(); }
  web = await connect();
  try {
    await home(web,'3P');
    await select(web,'6P');
  } finally { web.close(); }

  adb('shell','am','force-stop',pkg);
  web = await connect();
  try {
    await home(web,'6P');
    assert.ok(noDefaultNetwork(), 'Aucune route Android après arrêt forcé');
  } finally { web.close(); }

  adb('reboot');
  adb('wait-for-device');
  await until(() => adb('shell','getprop','sys.boot_completed')==='1','Redémarrage de l’émulateur',45000);
  web = await connect();
  try {
    await home(web,'6P');
    assert.ok(noDefaultNetwork(), 'Aucune route Android après redémarrage');
    await select(web,'1P');
    assert.ok(await web.evalJs("document.body.innerText.includes('Jouer maintenant') && !document.querySelector('[data-learning-page]')"));
    assert.ok(await web.evalJs("Boolean(document.querySelector('[data-alif-supervisor]:not([hidden]) svg.alif-fennec'))"));
  } finally { web.close(); }
  console.log('PASS choix 3P, Quitter et relance native, choix 6P, arrêt forcé, redémarrage hors ligne et retour au 1P');
}
