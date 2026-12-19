import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdtempSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import express from 'express'

const work=process.env.ALIF_BROWSER_WORK_DIR
const {chromium}=createRequire(resolve(work,'runner.js'))('playwright-core')
const rows=JSON.parse(readFileSync(new URL('./proofs/new.json',import.meta.url),'utf8'))
const server=express().use(express.static(process.env.ALIF_DIST)).listen(0,'127.0.0.1')
await new Promise(resolve=>server.once('listening',resolve))
const baseURL='http://127.0.0.1:'+server.address().port
let context
try {
  context=await chromium.launchPersistentContext(mkdtempSync(resolve(work,'fennec-')),{
    executablePath:process.env.ALIF_CHROMIUM||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    baseURL,headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required',
      '--proxy-server=http://127.0.0.1:9','--disable-background-networking']
  })
  const p=context.pages()[0]
  await p.goto('/')
  await p.waitForSelector('[data-global-mode=local]')
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await p.selectOption('[data-home-level]','3P')
  await p.waitForFunction(()=>JSON.parse(localStorage.alif_compagnie_progress_v2).schoolLevelId==='3P')
  await context.setOffline(true)
  await p.reload()
  await p.waitForSelector('[data-global-mode=local]')
  assert.equal(await p.inputValue('[data-home-level]'),'3P')
  assert.equal(await p.evaluate(()=>navigator.onLine),false)
  console.log('Offline, niveau 3P conservé après rechargement')
  for(const {asset,key} of rows){
    const result=await p.evaluate(async asset=>{
      const cached=await caches.match(asset,{ignoreSearch:true})
      if(!cached)return 'missing'
      const a=new Audio(asset)
      a.playbackRate=5
      return new Promise(resolve=>{
        a.onended=()=>resolve('ended')
        a.onerror=()=>resolve('error')
        a.play().catch(e=>resolve(e.name))
        setTimeout(()=>resolve('timeout'),5000)
      })
    },asset)
    assert.equal(result,'ended',key)
    console.log(key,result)
  }
  assert.equal(rows.length,14)
} finally {
  await context?.close()
  server.close()
}
