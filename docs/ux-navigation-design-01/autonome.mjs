import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=name=>readFileSync('prototype/'+name,'utf8')
const media=JSON.parse(readFileSync('ressources.json','utf8')).media
const mime={png:'image/png',svg:'image/svg+xml',mp3:'audio/mpeg'}
let html=read('index.html')
 .replace(/<link rel="stylesheet".*\n/,'<style>'+read('fennec.css')+read('style.css')+'</style>\n')
 .replace(/<script defer.*\n/,'\n')
 .replace('</body>',()=>'<script>'+read('data.js')+'\n'+read('app.js')+'</script></body>')
html=html.replace(/media\/([a-zA-Z0-9._-]+\.(png|mp3|svg))/g,(s,k,ext)=>{
 assert(media[k],k)
 return 'data:'+mime[ext]+';base64,'+readFileSync('prototype/'+s).toString('base64')
})
assert(!/<script[^>]* src=|href="media\/|src="media\//.test(html))
writeFileSync('ALIF-NAVIGATION.html',html)
console.log(html.length)
