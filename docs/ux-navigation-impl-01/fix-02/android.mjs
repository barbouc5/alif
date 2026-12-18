import assert from 'node:assert/strict';
import { get } from 'node:http';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

import { readFileSync } from 'node:fs';
const [serial,variant,previous,apk]=process.argv.slice(2);
assert.match(serial,/^emulator-[0-9]+$/);
assert.ok(['Redmi','FireOS5'].includes(variant));
assert.ok(previous && apk);
const pkg='com.alif.compagnie'+(variant==='FireOS5'?'.fireos5':'');
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', windowsHide: true }).trim();
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
assert.match(adb('emu','avd','name').split(/\r?\n/)[0].trim(),/^alif_voice_fix02$/);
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
    const evalJs = async (expression) => (await command('Runtime.evaluate',{expression, returnByValue:true, userGesture:true})).result.value;
    return { evalJs, command, close: () => { socket.close(); adb('forward', '--remove', `tcp:${port}`); } };
  } catch (error) {
    socket?.close();
    adb('forward', '--remove', `tcp:${port}`);
    throw error;
  }
}


adb('shell','svc','wifi','disable')
adb('shell','svc','data','disable')
const stamp=()=>adb('shell','dumpsys','package',pkg).match(/firstInstallTime=(.*)/)?.[1]
console.log(serial,pkg,'FIX-01',adb('install','-r',previous))
const initial=stamp()
assert.ok(initial)
let web=await connect()
try {
 await until(()=>web.evalJs('!!document.querySelector("[data-home-level]")'),'home')
 await wait(800)
 const v2='localStorage.alif_compagnie_progress_v2'
 const progress=await web.evalJs(v2)
 assert.ok(progress)
 web.close()
 adb('shell','am','force-stop',pkg)
 console.log('FIX-02',adb('install','-r',apk))
 assert.equal(stamp(),initial)
 web=await connect()
 await until(()=>web.evalJs('!!document.querySelector("[data-home-level]")'),'home')
 await wait(800)
 assert.deepEqual(JSON.parse(await web.evalJs(v2)),JSON.parse(progress))
 console.log('PASS install -r, unchanged first install time and V2')
 const test=readFileSync(new URL('./voice.mjs',import.meta.url),'utf8').replaceAll('\r','')
 const init=test.split('await p.addInitScript(()=>{')[1].split('\n  })\n  await p.setViewportSize')[0]
 await web.evalJs('(()=>{'+init+'})()')
 const events=[{kind:'success',audio:'enc_game_complete'},{kind:'failure',messageKey:'feedback.numberCountWrong',text:'Essaie encore ! Compte bien un par un.'}]
 for(const [id,fixture] of events.entries()){
   await web.evalJs('window.trace=[]; window.send('+JSON.stringify({id:String(id),...fixture})+')')
   await until(()=>web.evalJs('window.trace.some(x=>x[0]==="hide")'),'notice expiry',18000)
   const trace=await web.evalJs('window.trace')
   console.log(JSON.stringify(trace))
   const at=key=>trace.find(x=>x[0]===key)?.[1]
   assert.ok(at('ended')>at('playing'))
   assert.ok(at('hide')-at('ended')>=930&&at('hide')-at('ended')<1500)
   assert.ok(Math.abs(at('talk')-at('playing'))<300&&Math.abs(at('rest')-at('ended'))<300)
 }
 console.log('PASS long and short playback, animation, caption expiry')
}finally{
 web.close()
 adb('shell','am','force-stop',pkg)
}
