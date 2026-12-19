import {foxPixels} from '../fennec-audio-impl-01-fix-01/pixels.mjs'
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
  // Keep the network down after reload while opening and using the slate.
  const checkFace=async disabled=>{
    await p.waitForFunction(disabled=>{
      const b=document.querySelector('[data-alif-supervisor]')
      const svg=b?.querySelector('svg.alif-fennec')
      const slot=document.querySelector('[data-supervisor-learning-anchor]')?.getBoundingClientRect()
      if(!slot||!svg||b.disabled!==disabled)return false
      const r=svg.getBoundingClientRect()
      return r.width>=30&&r.height>=30&&getComputedStyle(svg).opacity!=='0'&&
        (disabled||b.contains(document.elementFromPoint(slot.left+slot.width/2,slot.top+slot.height/2)))
    },disabled,{timeout:5000})
    // The disabled launcher deliberately ignores pointer hits while drawing.
    const slot=await p.locator('[data-supervisor-learning-anchor]').boundingBox()
    const pixels=await foxPixels(p,await p.screenshot(),[slot.x+slot.width/2,slot.y+slot.height/2])
    console.log({disabled,pixels})
    assert.ok(pixels>=100)
  }
  await p.locator('[data-workshops]').click()
  await p.locator('[data-activity-id=copier-mots]').click()
  const canvas=p.locator('main canvas:visible').first()
  await canvas.waitFor()
  await checkFace(false)
  const b=await canvas.boundingBox()
  await p.mouse.move(b.x+b.width/3,b.y+b.height/3)
  await p.mouse.down()
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2)
  await checkFace(true)
  await p.mouse.up()
  await checkFace(false)
  assert.equal(await p.evaluate(()=>navigator.onLine),false)
  console.log('Ardoise 3P hors ligne, Fennec visible avant, pendant et après le trait')
} finally {
  await context?.close()
  server.close()
}
