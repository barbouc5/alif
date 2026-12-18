import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {validateCurriculum} from '../../src/curriculum/curriculumValidator.ts'
import {resolveCurriculumNavEntries,resolveActivityLaunchTarget,resolveHomePresentation} from '../../src/curriculum/navigationConfig.ts'
import {resolveAlphabetConfig} from '../../src/curriculum/activityConfig.ts'
import {annualPracticeTasks} from '../../src/curriculum/annualPlan.ts'
import {phaseForStep,learningPhaseLabels} from '../../src/curriculum/learningPresentation.ts'
import {renderToStaticMarkup} from 'react-dom/server'
import {createElement} from 'react'
import {FennecHead} from '../../src/components/ui/FennecHead.tsx'
import * as icons from 'lucide-react'
import {mkdirSync,copyFileSync} from 'node:fs'
import {resolveCurriculumResources} from '../../src/curriculum/curriculumResourceLoader.ts'
import {buildCommonPedagogicalLibrary,resolveResourceSet,resolveActivityResourceSetId} from '../../src/curriculum/pedagogicalResources.ts'
import {resolvePracticeConfig} from '../../src/curriculum/practiceConfig.ts'
import {annualAssessments,annualTasks,annualLessons} from '../../src/curriculum/annualPlan.ts'
import {getExplorerRank} from '../../src/data/arabicCurriculum.ts'
import {DEFAULT_GLOBAL_STARS} from '../../src/context/progressStorage.ts'
import {WordVisual} from '../../src/components/WordVisual.tsx'
import {build} from 'esbuild'
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const dir=process.cwd()
const base=read('../../public/audio/manifest.json')
const audios=Object.values({...base.entries,...read('../../public/audio/p1-manifest.json').entries})
const media={},audio={},artwork={},stats=[]
mkdirSync('prototype/media',{recursive:true})
function copy(file){
 if(!file)return
 assert(!file.includes('..'))
 const name=file.split('/').pop()
 if(media[name])assert.equal(media[name],file)
 media[name]=file
 copyFileSync('../../public/'+file,'prototype/media/'+name)
 return 'media/'+name
}
copy('assets/branding/alif-logo.png')
copyFileSync('../../src/components/ui/pedagogical-supervisor.css','prototype/fennec.css')
function include(id){
 const a=audios.find(x=>x.id===id||x.key===id||x.text===id||x.file===id)
 if(a)audio[a.id]=copy(a.file||a.path)
 return a?.id
}
function visual(v){
 if(!v)return
 if(v.type==='shared-svg')return copy(v.svgPath)
 if(v.path)return copy(v.path)
 const key=v.visualToken||v.type+':'+v.id
 const [type,id]=key.split(':')
 artwork[key]??=renderToStaticMarkup(createElement(WordVisual,{visual:{type,id},className:'drawing'}))
 return key
}
for(const key of 'story:book story:star story:house story:apple story:tree story:rose story:moon story:sun story:lion story:bird story:lantern story:crown story:mountain pictogram:pen pictogram:door pictogram:ball pictogram:clock pictogram:gift pictogram:glasses pictogram:sea pictogram:bread pictogram:boat pictogram:rain pictogram:chair pictogram:water pictogram:hand animal:cat animal:bee animal:horse'.split(' '))visual({visualToken:key})
const letters=read('../../src/curriculum/resources/ar/alphabet.json').letters.map(l=>({...l,sound:include(l.arabicName),wordSound:include(l.exampleWord)}))
const numbers=read('../../src/curriculum/resources/ar/numbers.json').numbers.filter(n=>n.value<=20).map(n=>{
 const sound='ar:number:'+n.value
 audio[sound]=copy(n.audioFile)
 return {...n,sound}
})
audios.filter(a=>a.lang==='fr').forEach(a=>include(a.id))
const profile={stars:DEFAULT_GLOBAL_STARS,rank:getExplorerRank(DEFAULT_GLOBAL_STARS).title}
const inventory=['# Index des tâches et des bilans','Chaque ligne renvoie aux identifiants du curriculum. Les tâches de leçon suivent la fiche ou sont portées par les étapes listées dans NAVIGATION-MAP-1P-8P.md.']

const observations=read('observations.json'),panels=read('preuves/inventaire.json')
const data={}, table=[], detail=[]
for(let n=1;n<=8;n++){
 const checked=validateCurriculum(read(`../../src/curriculum/levels/${n}p/curriculum.json`))
 assert(checked.valid,JSON.stringify(checked.issues))
 const c=checked.curriculum,p=c.annualPlan,k=c.metadata.id
 process.chdir('../..')
 const res=resolveCurriculumResources(c,base)
 const lib=buildCommonPedagogicalLibrary(res)
 process.chdir(dir)
 function sample(w){
  const a=w.audioKeys.map(key=>audios.find(a=>a.key===key)).find(Boolean)
  return {id:w.id,ar:w.vocalizedText||w.text,fr:w.translationFr,image:visual(w.visual),sound:a&&include(a.id)}
 }
 const supports=p?.supports?.map(s=>{
  const ref=a=>{
   const img=a.illustration||res.lexicalCatalog.getVisualsForEntry(a.textAr||'')[0]?.visual
   return {...a,image:visual(img),sound:a.audioId?include(a.audioId):undefined}
  }
  return {...ref(s),cards:s.cards?.map(ref),words:s.wordsAr?.map(textAr=>ref({textAr,audioId:include(textAr)}))}
 })
 const checks=p?annualAssessments(p):[]
 const taskMap={}
 const tasks=p?annualTasks(p):[]
 for(const task of tasks){
  if(task.listening?.audioId){
   const id=task.listening.audioId
   if(!audio[id]){const a=include(id);if(a)audio[id]=audio[a]}
   assert(audio[id],id)
  }
  assert(!taskMap[task.id],task.id)
  taskMap[task.id]=task
 }
 if(p){
  inventory.push('## '+k,'| Source | Seuil | Tâche · type · support |','|---|---|---|')
  const row=(id,list,min='—')=>inventory.push('| '+id+' | '+min+' | '+list.map(t=>[t.id,t.kind,t.supportRef,t.listening?.audioId,t.manuscript?'ardoise':null].filter(Boolean).join(' · ')).join('<br>')+' |')
  for(const l of annualLessons(p))row(l.id,annualPracticeTasks(l))
  for(const a of checks)row(a.id,a.tasks,a.minCorrect+'/'+a.tasks.length)
 }
 const entries=resolveCurriculumNavEntries(c,resolveAlphabetConfig(c).letters.length,'home')
 const home=resolveHomePresentation(c)
 const hub=home.secondaryCtaAvailable && home.secondaryCtaTarget.section==='games'
 const tools=c.activities.flatMap(a=>{
  const route=resolveActivityLaunchTarget(c,a.id)
  if(!route.ok) return []
  const img=`${k.toLowerCase()}-${a.id}.png`
  const def=c.resourceSets?.find(x=>x.id===resolveActivityResourceSetId(a))
  const set=def?resolveResourceSet(def,res):null
  const conf=route.mode==='practice'?resolvePracticeConfig(a,set,res):null
  const pool=conf?conf.difficulties.find(x=>x.id===conf.defaultDifficultyId).items:(set?.items??lib.words)
  const allowed=a.params?.allowedLexicalIds?.split(',')
  const items=pool.filter(w=>!allowed||allowed.includes(w.id)).slice(0,6).map(sample)
  const gap=route.routeTargetId==='draw-word'?res.completeSlateBank.find(i=>n===1||i.position==='medial'||i.position==='final'):undefined
  return [{items,exercise:a.exerciseType,gap:gap&&{...gap,image:visual(gap.visual),sound:include(gap.arabicWord)},id:a.id,title:a.labelFr,route:route.routeTargetId,tool:route.toolId,mode:route.mode,
   options:a.difficulties.map(d=>d.id),image:existsSync('prototype/'+img)?img:undefined}]
 })
 const themes=entries.filter(e=>e.targetSection!=='home').map(e=>({
  id:e.id,title:e.label,icon:e.iconId,ids:e.activityIds,target:e.targetActivityId,
  chapter:e.targetChapter,difficulty:e.targetDifficultyId,filter:e.showContextFilter,
  notions:e.annualCollection?.map(({lesson,unit,...rest})=>rest)
 }))
 const units=(p?.units??[]).map(u=>({id:u.id,title:u.titleFr,check:u.assessment.id,
  lessons:u.sequences.flatMap(s=>s.lessons.map(l=>{
   const tasks=annualPracticeTasks(l)
   const steps=l.learningSteps?.map(st=>{
    return {...st,title:st.titleFr,phase:phaseForStep(st)}
   })
   return {remedy:l.remediationFr,domains:l.domains,id:l.id,title:l.titleFr,seq:s.titleFr,seqId:s.id,model:l.modelAr,body:l.instructionFr,
    steps:steps??[],practice:tasks.map(t=>t.id),acts:l.activityIds??[],check:l.assessment.id,transfer:l.transfer?.id}
  }))
 }))
 const lessons=units.flatMap(u=>u.lessons)
 const obs=observations.filter(x=>x.n===n)
 const double=obs.filter(x=>x.local||x.picker)
 const notions=themes.flatMap(t=>t.notions??[])
 const flat=themes.flatMap(t=>t.ids)
 assert.equal(obs.filter(x=>x.id).length,flat.length)
 for(const id of flat)assert(tools.some(a=>a.id===id))
 if(p)assert.deepEqual(panels.find(x=>x.id==='arbre-'+n).links,lessons.map(l=>l.id))
 if(n===3||n===6)tools.forEach((a,i)=>{
  const x=panels.find(x=>x.id==='atelier-'+n+'-'+i)
  assert.equal(x.global??x.menus,1);assert.equal(x.local,0)
  assert.equal(x.titles[0],a.title)
 })
 if(hub)assert.deepEqual(obs[0].hub,tools.map(t=>t.title))
 stats.push({level:k,instances:tools.length,groups:themes.length,units:units.length,lessons:lessons.length,steps:lessons.flatMap(l=>l.steps).length,notions:notions.length,checks:checks.length,tasks:tasks.length,supports:supports?.length||0,concurrent:double.length})
 data[k]={supports,tasks:taskMap,checks:checks.map(a=>({...a,tasks:a.tasks.map(t=>t.id)})),title:home.heroTitleFr,themes,tools,units,hub,contexts:p?.contexts,diag:p?.diagnostic.id,final:p?.finalAssessment.id}
 const totals=[units.length,lessons.length,lessons.flatMap(l=>l.steps).length,notions.length,tools.length,double.length]
 table.push('| '+[k,...totals].join(' | ')+' |')
 detail.push(`## ${k} · ${home.heroTitleFr}`,
 `Sur l’accueil observé, **${home.primaryCtaLabelFr}**${p?' ouvre la leçon initiale'+(home.primaryCtaLabelFr.startsWith('Continuer')?' ou la reprise valide':''):' lance letter-hunt'}. ${hub?'**Les ateliers** ouvre toutes les instances du tableau dans cet ordre.':'Action secondaire absorbée par la grille.'} ${p?'Diagnostic '+p.diagnostic.id+' · bilan '+p.finalAssessment.id:'Accueil figure aussi dans la grille. Aucun plan annuel.'}`,
 '### Entrées de niveau')
 for(const t of themes){
  detail.push(`**${t.title}** (${t.id}) · ${t.notions?'collection'+(t.filter?' avec filtres':''):t.ids.join(' / ')+' · ouverture actuelle '+t.target+(t.chapter?' · chapitre '+t.chapter:'')+(t.difficulty?' · '+t.difficulty:'')}`)
  if(t.notions)detail.push(t.notions.map(a=>`- ${a.titleFr} → ${a.lessonId} / ${a.stepId??'début'} · ${a.contextIds?.join(', ')??'tous'}`).join('\n'))
 }
 if(p?.contexts)detail.push('Filtres selon les entrées · '+p.contexts.map(x=>x.id+' = '+x.labelFr).join(' · '))
 detail.push('### Instances et commandes concurrentes',
 ['| Instance | Libellé | Moteur / mode → écran | Difficultés | En plus du menu Alif |','|---|---|---|---|---|',
 ...tools.map(a=>{
  const x=obs.find(x=>x.id===a.id)
  return `| ${a.id} | ${a.title} | ${a.tool} / ${a.mode} → ${a.route} | ${a.options.join(', ')} | ${x?.local?'Activités de ce parcours':x?.picker?'Activités + dock':!p?'dock':'—'} |`
 })].join('\n'))
 for(const u of units){
  detail.push(`### ${u.title} · ${u.id} · bilan ${u.check}`)
  let seq
  for(const l of u.lessons){
   if(seq!==l.seqId)detail.push(`**${l.seq}** (${seq=l.seqId})`)
   detail.push(`- ${l.title} (${l.id})\n  - ${l.steps.length?l.steps.map(a=>a.id).join(' → '):'Fiche et entraînement'}\n  - Évaluation ${l.check}${l.transfer?' · transfert '+l.transfer:''}${l.acts.length?' · outils '+l.acts.join(', '):''}`)
  }
 }
}
const glyphs={}
for(const name of 'Lightbulb Eye CircleHelp VolumeX SlidersHorizontal Power Undo2 Delete Eraser ChevronLeft RotateCcw Library MessageSquareText PenLine Ear Music Smile Menu House ArrowLeft ChevronRight Play BookOpen LibraryBig PencilLine Mic Puzzle Gamepad2 Gem Sparkles Blocks Paintbrush Volume2 Star Trophy Check CircleCheck Flag ClipboardCheck Trees School ShoppingBasket Bus Users Flower2 CloudSun NotebookPen X LayoutGrid Compass RotateCcw Headphones MessageCircle HeartHandshake Search MapPin BookMarked ListChecks Newspaper Apple Bike Waves CalendarDays AudioLines'.split(' ')){
 glyphs[name]=renderToStaticMarkup(createElement(icons[name],{'aria-hidden':true}))
}
glyphs.fox=renderToStaticMarkup(createElement(FennecHead))
writeFileSync('prototype/data.js','// Généré par generate.mjs\nwindow.alif='+JSON.stringify({data,glyphs,letters,numbers,profile,artwork,audio},null,1)+';\n')
writeFileSync('NAVIGATION-MAP-1P-8P.md',[readFileSync('map-intro.txt','utf8').trim(),['| Niveau | Unités | Leçons | Étapes explicites | Notions | Instances | Double accès local et global à 360 px |','|---|---:|---:|---:|---:|---:|---:|',...table].join('\n'),...detail].join('\n\n')+'\n')
writeFileSync('TASKS-MAP.md',inventory.join('\n')+'\n')
writeFileSync('ressources.json',JSON.stringify({stats,media},null,2))
console.table(stats)
console.log(table.join('\n'))
await build({entryPoints:['prototype/app.ts'],bundle:true,outfile:'prototype/app.js',target:'chrome84',charset:'utf8'})



