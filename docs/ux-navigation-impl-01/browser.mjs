import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import express from 'express'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const work=process.env.ALIF_BROWSER_WORK_DIR || 'D:/Temp/alif-nav01'
const {chromium}=createRequire(resolve(work,'runner.js'))('playwright-core')
export const formats={portrait:[360,640],paysage:[640,360],fire7:[600,1024],hd8:[800,1280],web:[1280,800]}
export async function run(callback){
 const app=express()
 app.use('/public',express.static('../../public'))
 app.use('/design',express.static('.'))
 app.use(express.static(process.env.ALIF_DIST || '../../dist'))
 const server=createServer(app).listen(0,'127.0.0.1')
 await new Promise(r=>server.once('listening',r))
 const baseURL='http://127.0.0.1:'+server.address().port
 const ctx=await chromium.launchPersistentContext(mkdtempSync(resolve(work,'nav-')),{
   executablePath:process.env.ALIF_CHROMIUM || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
   headless:true,args:['--mute-audio'],serviceWorkers:'block',baseURL,acceptDownloads:false
 })
 try{
 await ctx.route('**/*',r=>(r.request().url().startsWith(baseURL)||r.request().url().startsWith("file:"))?r.continue():r.abort())
 const page=ctx.pages()[0]
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>console.error(e.message))
 console.log(ctx.browser()?.version())
 await callback(page)
 } finally {await ctx.close();server.close()}
}
