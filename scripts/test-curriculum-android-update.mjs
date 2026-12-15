import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const [serial, previousApk, finalApk, mode] = process.argv.slice(2);
const unified = mode === '--ux01';
const enrichment = mode === '--pedagogy-fix01' || unified;
const pedagogy = mode === '--pedagogy' || enrichment;
const collections = mode === '--collections' || pedagogy;
if (!/^emulator-[0-9]+$/.test(serial ?? '') || !previousApk || !finalApk || (mode !== undefined && !collections)) {
  throw new Error('Usage: node scripts/test-curriculum-android-update.mjs emulator-PORT PREVIOUS_APK FINAL_APK [--collections|--pedagogy|--pedagogy-fix01|--ux01]');
}
const pkg = 'com.alif.compagnie';
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
const testAvd = unified ? 'alif_ux_architecture_01_update' : enrichment ? 'alif_pedagogical_fix01_update'
  : pedagogy ? 'alif_pedagogical_impl_01' : collections ? 'alif_fix02_update' : 'alif_fix01_update';
assert.equal(adb('emu', 'avd', 'name').split(/\r?\n/)[0].trim(), testAvd, 'Dedicated test AVD only');

async function until(fn, label) {
  const end = Date.now() + 15000;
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

async function connect() {
  adb('shell', 'am', 'start', '-n', `${pkg}/.MainActivity`);
  const pid = await until(() => adb('shell', 'pidof', pkg), 'Alif startup');
  const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  let socket;
  try {
    const target = await until(async () => {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      return (await response.json()).find(item => item.url.startsWith('https://localhost'));
    }, 'Local Android WebView');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let id = 0;
    const pending = new Map();
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      const callback = pending.get(message.id);
      if (!callback) return;
      pending.delete(message.id);
      callback(message);
    });
    async function evalJs(expression) {
      const message = await new Promise(resolve => {
        pending.set(++id, resolve);
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
      });
      if (message.error || message.result?.exceptionDetails) throw Error(JSON.stringify(message));
      return message.result.result.value;
    }
    return { evalJs, close: () => { socket.close(); adb('forward', '--remove', `tcp:${port}`); } };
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
const button = text => `[...document.querySelectorAll(${j(page+' button')})].find(el=>el.textContent.trim()===${j(text)})`;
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

console.log('APK précédent', adb('install', '-r', previousApk));
const firstInstall = installStamp();
assert.ok(firstInstall);
let web = await connect();
let before;
try {
  await until(() => web.evalJs(`Boolean(${query(settings)})`), 'Accueil de l’ancien APK');
  if (await web.evalJs(`${stored}?.schoolLevelId`) !== '6P') {
    await click(web, query(settings));
    await click(web, `[...document.querySelectorAll("button[aria-pressed]")].find(el=>el.firstElementChild?.textContent==='6P')`);
  }
  const previousCorrect = await web.evalJs(`${reading}?.['documentaire-pratique']?.correct ?? 0`);
  await click(web, menu('6p-lire'));
  if (pedagogy) await click(web, query(page+' [data-lesson-id="documentaire"]'));
  if (unified) await click(web, query(lessonDock+' button[aria-expanded=false]'));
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
  if (unified) await click(web, query(lessonDock+' button[aria-expanded=false]'));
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
  await until(() => web.evalJs(`Boolean(${query(settings)})`), 'Redémarrage de l’ancien APK avant mise à jour');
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
