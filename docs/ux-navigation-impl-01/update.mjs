import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [serial,variant,phase,apk,dir]=process.argv.slice(2);
assert.match(serial,/^emulator-[0-9]+$/);
assert.ok(['Redmi','FireOS5'].includes(variant));
assert.ok(['before','after'].includes(phase));
const pkg='com.alif.compagnie'+(variant==='FireOS5'?'.fireos5':'');
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
assert.match(adb('emu','avd','name').split(/\r?\n/)[0].trim(),/^alif_navigation_impl_01(_final|_release)?$/);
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

const store="JSON.parse(localStorage.getItem('alif_compagnie_progress_v2'))";
const stamp=()=>adb('shell','dumpsys','package',pkg).match(/firstInstallTime=(.*)/)?.[1];
const file=resolve(dir,variant+'-before.json');
adb('shell','svc','wifi','disable');
adb('shell','svc','data','disable');
console.log(serial,pkg,phase,adb('install','-r',apk));
let web;
const ev=code=>web.evalJs(code);
const visible=selector=>until(()=>ev('!!document.querySelector('+j(selector)+')'),selector);
const click=async s=>{await visible(s);await ev('document.querySelector('+j(s)+').click()')};
async function start(){
 web=await connect();
 await visible('[data-home-level]');
 await wait(700);
}
async function restart(){
 web.close();
 adb('shell','am','force-stop',pkg);
 await start();
}
const all=()=>ev('JSON.parse(JSON.stringify(localStorage))');
async function back(query){
 adb('shell','input','keyevent','KEYCODE_BACK');
 await wait(400);
 await visible(query);
}
try{
 await start();
 if(phase==='before'){
  await ev("(()=>{const s=document.querySelector('[data-home-level]');s.value='6P';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await until(()=>ev(store+"?.schoolLevelId==='6P'"),'switch');
  await click('[data-global-audio]');
  await wait(1000);
  await ev(`(()=>{
    const v=${store};
    v.stars=29;v.totalEarnedStars=42;v.streak=3;
    v.byLevel['1P']={...v.byLevel['1P'],masteredLetterIds:['alif','ba']};
    v.byLevel['6P']={...v.byLevel['6P'],annualLearning:{'coin-indice':{stepId:'indice'}},
      annualWriting:{'jardin-revision-texte':{draft:'كان الأصيص قرب الباب.',revision:'كان الأصيص قرب الباب، ثم نقلته ليلى.'}}};
    localStorage.setItem('alif_compagnie_progress_v2',JSON.stringify(v))
  })()`);
  await wait(900);
  await restart();
  const v=await ev(store);
  assert.equal(v.schoolLevelId,'6P');assert.equal(v.stars,29);assert.ok(v.byLevel['6P'].annualWriting);
  assert.equal(v.byLevel['1P'].masteredLetterIds.length,2);
  writeFileSync(file,JSON.stringify({stamp:stamp(),local:await all()},null,2));
  console.log('FIX-02 persisted fixture',stamp(),v.stars,v.schoolLevelId,v.soundEnabled);
 }else{
  const before=JSON.parse(readFileSync(file));
  assert.ok(before.stamp);assert.equal(stamp(),before.stamp);
  const actual=await all();
  for(const [k,v] of Object.entries(before.local)){
    if(k==='alif_compagnie_progress_v2')assert.deepEqual(JSON.parse(actual[k]),JSON.parse(v));
    else assert.equal(actual[k],v,k)
  }
  console.log('firstInstallTime and all previous localStorage keys identical',Object.keys(before.local).length);
  assert.equal(await ev("document.querySelector('[data-home-level]').value"),'6P');
  await click('[data-program-resume]');await visible('[data-learning-step=indice]');
  await back('[data-home-level]');
  await click('[data-annual-program-entry]');await click('[data-program-unit=projet-coin-lecture]');
  await click('[data-program-lesson=coin-indice]');await click('[data-global-menu]');
  await visible('[role=dialog][aria-modal=true]');await back('[data-learning-step=passage]');
  assert.equal(await ev("!!document.querySelector('[role=dialog][aria-modal=true]')"),false);
  await back('[data-program-lesson=coin-indice]');await back('[data-program-unit=projet-coin-lecture]');
  await back('[data-home-level]');await back('[role=dialog][aria-modal=true]');await back('[data-home-level]');
  await restart();
  assert.equal(await ev("document.querySelector('[data-home-level]').value"),'6P');
  await click('[data-program-resume]');await visible('[data-learning-step=passage]');
  console.log('PASS upgrade, overlay, Android Back, root confirmation, force-stop and resume');
 }
}finally{web?.close()}
