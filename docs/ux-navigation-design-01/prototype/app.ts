import {editArabicInput} from '../../../src/components/ui/arabicInputEditing'
import {matchesAnnualAnswer} from '../../../src/curriculum/annualPlan'
import type {AnnualTask} from '../../../src/curriculum/annualPlan'
type Item={id:string,title:string}
type Step=Item & {phase:string,bodyFr?:string,textAr?:string,supportRef?:string,frames?:string[],taskId?:string,focusAr?:string,kind?:string}
type Lesson=Item & {steps:Step[],model:string,body:string,seq:string,check:string,transfer?:string,acts:string[],practice:string[],remedy:string,domains:string[]}
type Unit=Item & {lessons:Lesson[],check:string}
type Theme=Item & {icon:string,ids:string[],filter?:boolean,notions?:{titleFr:string,lessonId:string,stepId?:string,contextIds?:string[]}[]}
type Sample={ar:string,fr?:string,image?:string,sound?:string}
type Tool=Item & {route:string,items:Sample[],exercise?:string,gap?:{arabicWord:string,beforeGap:string,afterGap:string,sound:string,french:string,image:string}}
type Media={image?:string,sound?:string,textAr?:string,labelFr?:string,titleFr?:string}
type Support=Media & {id:string,cards?:Media[],words?:Media[],adultFr?:string}
type Level={title:string,themes:Theme[],units:Unit[],tools:Tool[],hub:boolean,tasks:Record<string,AnnualTask>,supports?:Support[],
 checks:{id:string,tasks:string[],minCorrect:number}[],contexts?:{id:string,labelFr:string}[],diag:string,final:string}
type Visit={route:string,filter:string,scroll:number,focus?:string,index:number,frame:number,answers:string[],free:boolean,review?:boolean}
type Card=[route:string,label:string,icon:string,hint?:string,ratio?:number,badge?:string]
type Letter={nameFr:string,letter:string,sound?:string,tipFr:string,exampleWord:string,exampleFr:string,wordSound?:string,vowels:Record<string,string>}
type NumberCard={value:number,arabicName:string,sound?:string}
const {data,glyphs,profile,artwork,audio,letters,numbers}=(window as any).alif as {data:Record<string,Level>,glyphs:Record<string,string>,profile:{stars:number,rank:string},artwork:Record<string,string>,audio:Record<string,string>,letters:Letter[],numbers:NumberCard[]}
const $=(selector:string)=>document.querySelector<HTMLElement>(selector)!
const main=$('main'),panel=$('dialog') as HTMLDialogElement,status=$('[role=status]')
const esc=(s='')=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')
const icon=(s:string)=>artwork[s]||glyphs[s]||((s?.startsWith('media/')||s?.startsWith('data:image/'))?'<img alt="" src="'+esc(s)+'">':glyphs.Sparkles)
const initial=new URLSearchParams(location.search).get('niveau')
const storageKey='alif.maquette.navigation.01'
type Resume={id:string,step:string,frame:number}
type Work={text?:string,first?:string,ink?:number[][][],pick?:number[],observed?:number[],listened?:boolean,done?:string,compare?:boolean,matched?:number[]}
const state={level:'3P',recent:{} as Record<string,Resume[]>,work:{} as Record<string,Work>,passed:{} as Record<string,boolean>,seen:{} as Record<string,boolean>,mute:false,animated:true}
try {Object.assign(state,JSON.parse(localStorage.getItem(storageKey)||'{}'))}catch{}
let level=initial&&data[initial]?initial:state.level
if(!data[level])level='3P'
let c=data[level],live=false,timer=0,player:HTMLAudioElement|undefined
let help='',currentTask:AnnualTask|undefined,work:Work={},keyGroup=0,wordTiles:string[]=[],requiredAudio=false
const visit=(route:string):Visit=>({route,filter:'',scroll:0,index:0,frame:0,answers:[],free:false})
let stack=[visit('home')]
const topPage=()=>stack[stack.length-1]
const unitFor=(id:string)=>c.units.find(u=>u.lessons.some(l=>l.id===id))!
const findLesson=(id:string)=>unitFor(id)?.lessons.find(l=>l.id===id)
const originRoute=()=>stack[stack.length-2]?.route||'home'
const key=(id:string)=>level+'/'+id
const passed=(l:Lesson)=>!!state.passed[key(l.check)]
function save(){
 state.level=level
 try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{toast('La sauvegarde reste ouverte dans cet onglet.')}
}
function toast(msg:string,mood='idle'){
 clearTimeout(timer)
 status.textContent=msg
 const f=$('.alif-supervisor')
 if(f)f.dataset.state=mood
 timer=window.setTimeout(()=>{status.textContent='';if(f)f.dataset.state='idle'},3000)
}
function steps(l:Lesson):Step[]{
 if(l.steps.length)return l.steps
 return [{id:'fiche',title:'Le modèle',bodyFr:l.body,textAr:l.model,phase:'understand'},
  ...l.practice.map(id=>({id,title:'À toi de jouer',phase:'practice',taskId:id}))]
}
function resume(){
 for(const r of state.recent[level]||[]){
  const l=findLesson(r.id)
  if(!l)continue
  const list=steps(l),index=list.findIndex(s=>s.id===r.step)
  if(index>=0)return {l,index,frame:Math.min(r.frame||0,Math.max(0,(list[index].frames?.length||1)-1))}
 }
 return {l:c.units[0]?.lessons[0],index:0,frame:0}
}
function remember(l:Lesson,s:Step){
 const v=topPage()
 state.seen[key(l.id)]=true
 if(!v.free&&!v.review&&!passed(l)){
  const rest=(state.recent[level]||[]).filter(r=>r.id!==l.id)
  state.recent[level]=[{id:l.id,step:s.id,frame:v.frame},...rest]
 }
 save()
}
const pictures:Record<string,string>={
 'book-open':'BookOpen','numbers-blocks':'Blocks',palette:'Paintbrush',mic:'Mic',sparkles:'Sparkles',
 puzzle:'Puzzle','pen-tool':'PencilLine',gem:'Gem',gamepad:'Gamepad2',alphabet:'BookOpen',numbers:'Blocks',
 draw:'animal:horse',vocal:'Mic','letter-hunt':'Search','word-builder':'Puzzle',calligraphy:'pictogram:pen',
 memory:'LayoutGrid','alphabet-order':'Blocks','treasure-chest':'pictogram:gift','draw-word':'NotebookPen'}
const unitsArt:Record<string,string>={
 bonjour:'story:sun',classe:'pictogram:chair',jouets:'pictogram:ball',animaux:'story:lion',
 vetements:'media/vis_p1_haqiba.svg','notre-bibliotheque':'story:book',maison:'story:house',marche:'story:apple',quartier:'story:tree',
 corps:'pictogram:hand',meteo:'pictogram:rain',trajet:'pictogram:boat',loisirs:'pictogram:ball',jardin:'story:rose',repas:'pictogram:bread',amis:'HeartHandshake',journee:'pictogram:clock',sante:'HeartHandshake',bibliotheque:'story:book',
 metiers:'School','projet-coin-lecture':'story:book',sport:'pictogram:ball',nature:'animal:bee',ville:'MapPin',journal:'Newspaper',entraide:'Users',eau:'pictogram:water',recit:'story:lantern',sources:'Newspaper','jardin-projet':'story:tree',revision:'pictogram:pen',
 'atelier-lecture':'story:book',media:'Newspaper','atelier-langue':'pictogram:pen',rencontre:'MessageCircle','revision-ecrite':'Search','projet-final':'story:star'}
function art(s:string){
 const rules:[RegExp,string][]=[[/écri|révis|transfor|copie|dessin/i,'pictogram:pen'],[/écout|voyelle|son |entend/i,'Headphones'],[/étiquette|objet/i,'pictogram:gift'],[/biblioth|livre|lecture|li[rs] /i,'story:book'],[/jardin|nature/i,'story:tree'],[/classe|école/i,'School'],[/trajet|chemin/i,'MapPin'],[/repas|marché/i,'ShoppingBasket'],[/eau/i,'pictogram:water'],[/jeu/i,'pictogram:ball'],[/journa|publ/i,'Newspaper'],[/ami|famille|entraide/i,'Users'],[/parl|demande|oral|dialogue/i,'MessageCircle'],[/temps|ciel/i,'pictogram:clock'],[/indice|vérifi|trouv/i,'Search'],[/phrase|mot/i,'BookOpen']]
 return rules.find(([r])=>r.test(s))?.[1]||'BookMarked'
}
function toolCard(id:string):Card{
 const t=c.tools.find(a=>a.id===id)!
 return ['tool/'+id,t.title,t.exercise==='dictation'?'Headphones':id==='copier-phrases'?'NotebookPen':pictures[t.route]]
}
function roots():Card[]{
 const a:Card[]=[]
 if(c.units.length)a.push(['program','Mon programme','story:book',c.units.length+' unités'])
 if(c.hub)a.push(['hub','Les ateliers','Puzzle',c.tools.length+' activités'])
 for(const t of c.themes){
  const size=t.notions?.length||t.ids.length
  const glyph=({'games':'Gamepad2','3p-syllabes':'BookOpen','3p-mots':'Headphones','6p-transformer':'Blocks','6p-reviser':'NotebookPen','theme-2p-everyday-words':'story:house','theme-2p-thematic-vocab':'story:apple'} as Record<string,string>)[t.id]||pictures[t.icon]
  a.push([size===1 && t.ids.length?'tool/'+t.ids[0]:'group/'+t.id,t.title,glyph,
    size>1?size+(t.notions?' idées':' activités'):'Commencer'])
 }
 return a
}
function btn(action:string,label:string,glyph='',cls='',compact=false){
 return `<button class="${cls}" data-go="${esc(action)}" aria-label="${esc(label)}" title="${esc(label)}">${glyph?icon(glyph):''}${compact?'':esc(label)}</button>`
}
function cards(list:Card[]){
 return '<div class="cards">'+list.map(([route,label,glyph,hint,ratio,badge],i)=>
  `<button data-go="${esc(route)}" class="card tone${i%6}">${badge?'<b>'+esc(badge)+'</b>':''}<span class="symbol">${icon(glyph)}</span>
  <span>${esc(label)}</span>${hint?'<small>'+esc(hint)+'</small>':''}
  ${ratio===undefined?'':'<span class="progress"><span><i style="width:'+ratio+'%"></i></span>'+ratio+'%</span>'}</button>`).join('')+'</div>'
}
function fox(){
 return `<button class="alif-supervisor" data-go="help" data-state="idle" data-animated="${state.animated}" aria-label="Aide du Fennec">${icon('fox')}</button>`
}
const heading=(context:string,title:string,sub='')=>`<div class="heading"><div><small>${esc(context)}</small><h1 tabindex="-1">${esc(title)}</h1>${sub?'<p>'+esc(sub)+'</p>':''}</div>${fox()}</div>`
const wrap=(s:string)=>'<section class="scroll"><div class="wrap">'+s+'</div></section>'
function levels(){
 return '<select aria-label="Niveau scolaire">'+Object.keys(data).map(k=>'<option '+(level===k?'selected':'')+'>'+k+'</option>').join('')+'</select>'
}
function home(){
 const r=resume(),l=r.l
 const start=l?`<button class="resume" data-go="resume">${icon('Play')}<span>Continuer mon programme<small>${esc(l.title)}</small></span>${icon('ChevronRight')}</button>`:
 '<div class="note">1P · Proposition de navigation à valider</div><button class="resume" data-go="tool/letter-hunt">'+icon('Play')+'Jouer maintenant'+icon('ChevronRight')+'</button>'
 return wrap(`<div class="hero">${fox()}<div><div class="rank">${esc(profile.rank)} ${levels()}</div><h1 tabindex="-1">Bonjour !</h1><p>Qu’as-tu envie d’apprendre ?</p></div></div>`+start+cards(roots()))
}
function program(){
 const units=c.units.map((u,i):Card=>{
  const count=u.lessons.filter(passed).length
  return ['unit/'+u.id,u.title,unitsArt[u.id]||art(u.title),u.lessons.length+' leçons',Math.round(count*100/u.lessons.length)]
 })
 return wrap(heading(level,'Mon programme','Choisis ton aventure !')+cards(units)+
  '<h2>Mes repères</h2>'+cards([['check/'+c.diag,'Évaluation de départ','Flag'],['check/'+c.final,'Bilan du niveau','Trophy']]))
}
function unit(id:string){
 const u=c.units.find(x=>x.id===id)!
 return wrap(heading(level+' · Mon programme',u.title,'Choisis ta leçon !')+cards([
 ...u.lessons.map((l,i):Card=>['lesson/'+l.id,l.title,art(l.title),passed(l)?'Bilan réussi':state.seen[key(l.id)]?'Déjà ouverte':'À découvrir',undefined,'Leçon '+(i+1)]),
 ['check/'+u.check,'Bilan de l’unité','Trophy']]))
}
function group(id:string){
 if(!id)return wrap(heading(level,'Les ateliers','Choisis ton activité !')+cards(c.tools.map(a=>toolCard(a.id))))
 const t=c.themes.find(x=>x.id===id)!,f=topPage().filter
 const contexts=t.filter?c.contexts?.filter(x=>t.notions?.some(n=>n.contextIds?.includes(x.id))):[]
 const filters=contexts && contexts.length>1?'<div class="filters" role="group" aria-label="Thématiques">'+
  [{id:'',labelFr:'Tous'},...contexts].map(x=>`<button data-go="filter/${x.id}" aria-pressed="${x.id===f}">${esc(x.labelFr)}</button>`).join('')+'</div>':''
 const list:Card[]=t.notions?t.notions.filter(n=>!f||n.contextIds?.includes(f)).map(n=>
  ['lesson/'+n.lessonId+'/'+(n.stepId||''),n.titleFr,art(n.titleFr),unitFor(n.lessonId).title+(passed(findLesson(n.lessonId)!)?' · Bilan réussi':'')]):t.ids.map(toolCard)
 return wrap(heading(level,t.title,t.notions?'Choisis une idée !':'Choisis une activité !')+filters+cards(list))
}

const ar=(s?:string,cls='')=>s?'<div lang="ar" dir="rtl" class="arabic '+cls+'">'+esc(s)+'</div>':''
const picture=(s?:string,label='')=>s?'<div class="picture" role="img" aria-label="'+esc(label)+'">'+icon(s)+'</div>':''
const listen=(sound?:string,label='Écouter')=>sound&&audio[sound]?btn('sound/'+sound,label,'Volume2'):''
const supportFor=(ref?:string)=>c.supports?.find(x=>x.id===ref)
function support(s?:Support,focus?:string){
 if(!s)return ''
 const present=(x:Media)=>picture(x.image,x.labelFr||x.titleFr||x.textAr)+(focus&&x.textAr?.includes(focus)?ar(x.textAr,'passage').replace(esc(focus),'<mark>'+esc(focus)+'</mark>'):ar(x.textAr,x.textAr&&x.textAr.length>28?'passage':''))+
 (x.labelFr||x.titleFr?'<strong>'+esc(x.labelFr||x.titleFr)+'</strong>':'')+listen(x.sound)
 const group=s.cards||s.words
 return present(s)+(group?'<div class="examples">'+group.map(x=>'<section>'+present(x)+'</section>').join('')+'</div>':'')+
  (focus&&!s.textAr?.includes(focus)&&!group?.some(x=>x.textAr?.includes(focus))?ar(focus,'passage'):'')
}
function slate(model=''){
 return '<div class="slate"><canvas width="960" height="500" aria-label="Ardoise pour le doigt ou le stylet"></canvas></div>'+
 '<div class="row">'+btn('undo','Annuler','Undo2')+btn('clear','Effacer','Eraser')+(model?btn('compare','Comparer','Eye'):'')+'</div>'+
 (model&&work.compare?ar(model):'')
}
const signs=['Fatha','Damma','Kasra','Soukoun','Chadda','Tanwin fatha','Tanwin damma','Tanwin kasra','Alif suscrit']
const groups=['ابتثجحخدذرزسشصضطظعغفقكلمنهوي','أإآءؤئةىٱ','ًٌٍَُِّْٰ','،؛؟.!«»…:ـ']
function keys(){
 return '<div class="keysets">'+['Lettres','Variantes','Signes','Ponct.'].map((s,i)=>'<button data-go="keys/'+i+'" aria-pressed="'+(keyGroup===i)+'">'+s+'</button>').join('')+'</div>'+
 '<div dir="rtl" lang="ar" class="keys">'+Array.from(groups[keyGroup]).map((k,i)=>keyGroup===2?'<button data-go="type/'+i+'" aria-label="'+signs[i]+'">◌'+k+'</button>':btn('type/'+i,k)).join('')+'</div>'+
 '<div class="row">'+btn('right','Vers la droite','ChevronRight','',true)+btn('space','Espace')+btn('left','Vers la gauche','ChevronLeft','',true)+btn('delete','Effacer un signe','Delete','',true)+'</div>'
}
function keyboard(long=false){
 return '<section class="keyboard">'+(work.first?'<small>Premier jet</small>'+ar(work.first,'passage'):'')+
 '<label>'+(work.first?'Ma révision':long?'Mon brouillon':'Ma réponse')+'<textarea lang="ar" dir="rtl" inputmode="none" rows="'+(long?3:1)+'" maxlength="'+(long?1800:180)+'">'+esc(work.text)+'</textarea></label><div class="pad">'+keys()+'</div></section>'
}
function assembly(tokens:string[],join=false){
 wordTiles=tokens
 const picked=work.pick||[]
 return ar(picked.map(i=>tokens[i]).join(join?'':' ')||'…','assembled')+
 '<div class="row tokens" dir="rtl">'+tokens.map((s,i)=>'<button dir="auto" lang="ar" data-go="tile/'+i+'" '+(picked.includes(i)?'disabled':'')+'>'+esc(s)+'</button>').reverse().join('')+'</div>'+
 btn('remove','Enlever','Undo2')
}
function choices(list:readonly string[]){
 return '<div class="answers">'+list.map((s,i)=>'<button data-go="pick/'+i+'" aria-pressed="'+(i===work.pick?.[0])+'"><span '+(/^[\u0600-\u06ff]/.test(s)?'dir="rtl" lang="ar"':'dir="auto"')+'>'+esc(s)+'</span></button>').join('')+'</div>'
}
function useWork(id:string){
 work=state.work[key(id)]??={}
}
function taskBody(t:AnnualTask,ref?:string,writing=false){
 currentTask=t
 useWork(t.id)
 help=t.hintFr||help||t.promptFr
 const media=supportFor(t.supportRef||ref)
 const hearing=t.listening||t.listenToSupport
 const sound=t.listening?.audioId||media?.sound
 requiredAudio=!!hearing
 let out='<p class="prompt">'+esc(t.promptFr)+'</p>'+ar(t.promptAr,'passage')+ar(t.textAr)
 if(hearing){
  out+=listen(sound)
  if(!sound||!audio[sound]||state.mute){
   const script=t.listening?.scriptAr||media?.textAr||media?.adultFr
   if(script)out+='<details><summary>Pour l’adulte · lire à voix haute</summary>'+ar(script,'passage')+btn('heard','Lecture faite')+'</details>'
   else out+='<p>Un adulte peut lire la consigne avec toi.</p>'+btn('heard','Lecture faite')
  }
 }else out+=support(media)
 if(t.kind==='choice')out+=choices(t.options)
 if(t.kind==='ordering')out+=assembly([...t.tokens],t.joinTokens)
 if(t.kind==='short-answer')out+=keyboard()+(t.allowHandwriting?'<details><summary>Essayer sur l’ardoise</summary>'+slate(t.answersAr[0])+'</details>':'')
 if(t.kind==='revision'||t.kind==='observation'){
  if(t.kind==='revision')out+=keyboard(true)+(!work.first?btn('revise','Passer à la relecture','PencilLine'):'')
  else if(t.manuscript)out+=slate()
  else if(writing||/écris|rédige|brouillon|rédaction/i.test(t.promptFr))out+=keyboard(true)
  out+='<details class="criteria"><summary>Observation par un adulte</summary>'+t.criteriaFr.map((s,i)=>'<label><input type="checkbox" data-criterion="'+i+'" '+(work.observed?.includes(i)?'checked':'')+'>'+esc(s)+'</label>').join('')+
   btn('verify','Confirmer l’observation','Check','primary')+'</details>'+btn('practice','Terminer sans évaluation')
 }else out+=btn('verify','Vérifier','Check','primary')
 if(t.hintFr)out+=btn('hint','Un indice','Lightbulb')

 return out
}
const phaseLabels:Record<string,string>={discover:'Découvre',understand:'Comprends',practice:'Entraîne-toi',review:'Bilan'}
const phaseIcons:Record<string,string>={discover:'Eye',understand:'Lightbulb',practice:'PencilLine',review:'Trophy'}
function lesson(id:string){
 const l=findLesson(id)!,u=unitFor(id),v=topPage(),i=v.index
 const t=c.themes.find(t=>'group/'+t.id===originRoute())
 const list=steps(l),s=list[i],media=supportFor(s.supportRef)
 remember(l,s)
 help=l.remedy
 const phases=[...new Set([...list.map(s=>s.phase),'review'])]
 const tabs=phases.map(ph=>`<button data-go="${ph==='review'?'result/'+id:'step/'+list.findIndex(s=>s.phase===ph)}" aria-current="${ph===s.phase?'step':'false'}">${icon(phaseIcons[ph])}${phaseLabels[ph]}</button>`).join('')
 let content='<h2>'+esc(s.title)+'</h2>'
 if(s.taskId)content+=(s.bodyFr?'<p>'+esc(s.bodyFr)+'</p>':'')+ar(s.textAr)+taskBody(c.tasks[s.taskId],s.supportRef,l.domains.includes('writing')&&level!=='3P')
 else {
  content+=support(media,s.focusAr)+ar(s.textAr,s.textAr&&s.textAr.length>28?'passage':'')+(s.bodyFr?'<p>'+esc(s.bodyFr)+'</p>':'')
  if(s.frames){
   const [part,...rest]=s.frames[v.frame].split(' · ')
   content+='<div class="example"><small>Exemple '+(v.frame+1)+' / '+s.frames.length+'</small>'+(/^[\u0600-\u06ff]/.test(part)?ar(part,'passage'):'<p>'+esc(part)+'</p>')+'<p>'+esc(rest.join(' · '))+'</p></div>'
  }
 }
 if(l.acts.length)content+='<div class="tools">'+l.acts.map(a=>btn('tool/'+a,toolCard(a)[1],toolCard(a)[2])).join('')+'</div>'
 const more=i+1<list.length||v.frame+1<(s.frames?.length||0)
 const context=level+' · '+(t?.title||u.title)+' · '+(u.lessons.indexOf(l)+1)+'/'+u.lessons.length
 return wrap(heading(context,l.title)+'<nav class="tabs" aria-label="Phases">'+tabs+'</nav>'+
  '<article>'+content+'</article><div class="stepbar">'+(i||v.frame?btn('prev','Précédent','ChevronLeft'):'<button disabled>Précédent</button>')+
  '<small>Étape '+(i+1)+'/'+list.length+'</small>'+btn('next',more?'Suivant':'Bilan','ChevronRight','primary')+'</div>')
}
function result(id:string){
 const l=findLesson(id)!
 help=l.remedy
 const actions:Card[]=[['check/'+l.check,'Évaluation','ClipboardCheck',passed(l)?'Réussie':'À toi de jouer']]
 if(l.transfer)actions.push(['check/'+l.transfer,'Nouvel exemple','Sparkles'])
 const count=l.practice.filter(a=>state.work[key(a)]?.done==='ok').length
 const done=l.practice.filter(a=>state.work[key(a)]?.done).length
 return wrap(heading(level+' · '+l.title,'Mon bilan')+'<article>'+picture('story:star','Bilan')+
 '<h2>'+count+' réussite'+(count===1?'':'s')+'</h2><p>'+done+' sur '+l.practice.length+' exercices essayés</p>'+
 btn('back','Revoir','RotateCcw')+btn('choice',topPage().free?'Retour aux idées':'Voir les leçons','LayoutGrid')+'</article><h2 class="test-title">Pour me tester</h2>'+cards(actions))
}
function check(id:string){
 const v=topPage(),u=c.units.find(u=>u.check===id),l=c.units.flatMap(u=>u.lessons).find(l=>[l.check,l.transfer].includes(id))
 const a=c.checks.find(x=>x.id===id)!,task=c.tasks[a.tasks[v.index]]
 const head=heading(u?.title||l?.title||level,id===c.diag?'Évaluation de départ':id===c.final?'Bilan du niveau':u?'Bilan de l’unité':l?.transfer===id?'Nouvel exemple':'Évaluation')
 if(!task){
  const n=v.answers.filter(x=>x==='ok').length,other=v.answers.filter(x=>x==='practice').length
  const ok=n>=a.minCorrect&&!other
  if(ok&&id!==c.diag){
   state.passed[key(id)]=true
   if(l&&id===l.check){
    state.recent[level]=(state.recent[level]||[]).filter(x=>x.id!==l.id)
    for(const item of stack)if(item.route.split('/')[1]===l.id)item.review=true
   }
   save()
  }
  return wrap(head+'<article>'+picture(ok?'story:crown':'story:star','Résultat')+'<h2>'+(other?'Essai sans note':ok?'Bravo !':'Encore un effort !')+'</h2><p>'+n+' sur '+a.tasks.length+' réussis · Objectif '+a.minCorrect+'</p>'+btn('retry','Réessayer','RotateCcw')+btn('back','Terminer','Check','primary')+'</article>')
 }
 help=l?.remedy||task.hintFr||task.promptFr
 return wrap(head+'<article><small>Question '+(v.index+1)+' sur '+a.tasks.length+'</small>'+taskBody(task,undefined,!!l?.domains.includes('writing'))+
 (work.done?btn('advance',v.index+1===a.tasks.length?'Voir mon résultat':'Question suivante','ChevronRight','primary'):'')+'</article>')
}

function tool(id:string){
 const a=c.tools.find(t=>t.id===id)!,v=topPage(),route=a.route,i=v.index
 const origin=c.themes.find(t=>'group/'+t.id===originRoute())
 useWork('tool/'+id+'/'+i)
 const w=a.items[i%a.items.length],l=letters[i%letters.length],num=numbers[i%numbers.length]
 const instructions:Record<string,string>={alphabet:'alphabet_explorer','word-builder':'word_builder','letter-hunt':'letter_hunt','draw-word':'draw_word',calligraphy:'calligraphy',memory:'memory',draw:'draw_animals',vocal:'vocal_test','alphabet-order':'alphabet_order'}
 const fr=instructions[route]
 let body='',count=a.items.length
 help='Touche une carte pour essayer. Tu peux recommencer autant de fois que tu veux.'
 if(route==='alphabet'||route==='vocal'){
  const model=a.exercise?w.ar:l.letter
  count=a.exercise?count:letters.length
  body='<h2>'+(a.exercise?'À voix haute':esc(l.nameFr))+'</h2>'+ar(model,model.length>20?'passage':'')+listen(a.exercise?w.sound:l.sound)
  if(route==='alphabet')body+='<p>'+esc(l.tipFr)+'</p>'+ar(Object.values(l.vowels).join('   '))+ar(l.exampleWord)+listen(l.wordSound,l.exampleFr)
  else body+='<p>Lis à voix haute avec un adulte.</p>'+btn('speak','Micro','Mic')
 }else if(route==='numbers'){
  count=21;body=picture('story:star','Nombre')+'<h2>'+num.value+'</h2>'+ar(num.arabicName)+listen(num.sound)
 }else if(route==='calligraphy'||route==='draw-word'||route==='draw'){
  const gap=a.gap,model=gap?.arabicWord||(a.exercise?w.ar:l.letter)
  count=gap||route==='draw'?1:a.exercise?count:letters.length
  body=(route==='draw'?picture('animal:horse','Cheval')+'<p>Dessine le cheval.</p>':
    gap?ar(gap.beforeGap+'□'+gap.afterGap)+listen(gap.sound,'Écouter · '+gap.french):
    (a.exercise==='dictation'?'<p>Écoute et écris le mot.</p>':ar(model,model.length>12?'passage':''))+listen(a.exercise?w.sound:l.sound))+
    slate(route==='draw'?'':model)
  help=route==='draw'?'Regarde les oreilles et les pattes.':gap?'Retrouve la lettre qui manque.':a.exercise?'Écris de droite à gauche, puis compare avec le modèle.':l.tipFr
 }else if(route==='letter-hunt'){
  count=letters.length
  const syllable=level==='2P',target=syllable?l.vowels.fatha:l.letter
  body='<h2>Trouve « '+esc(l.nameFr)+(syllable?' avec fatha':'')+' »</h2>'+listen(l.sound)+choices([4,0,7,9].map(d=>{const x=letters[(i+d)%letters.length];return syllable?x.vowels.fatha:x.letter}))+btn('hunt','Vérifier','Check','primary')
  help=l.tipFr
 }else if(route==='memory'){
  count=1
  body='<h2>Retrouve les paires</h2><div class="pairs">'+[0,1,2,1,0,2].map((n,j)=>{
   const show=work.matched?.includes(j)||work.pick?.includes(j)
   return '<button data-go="pair/'+j+'" aria-label="'+(show?esc(a.items[n].fr):'Carte '+(j+1))+'" '+(work.matched?.includes(j)?'disabled':'')+'>'+(show?(j<3?icon(a.items[n].image!):ar(a.items[n].ar)):'?')+'</button>'
  }).join('')+'</div>'+btn('repeat','Rejouer','RotateCcw')
  help='Associe chaque image à son mot arabe.'
 }else if(route==='treasure-chest'){
  body=picture(w.image,w.fr)+listen(w.sound)+choices([2,1,0].map(d=>a.items[(i+d)%count].ar))+btn('treasure','Vérifier','Check','primary')
  help=w.fr||help
 }else{
  count=route==='alphabet-order'?1:count
  body=(route==='alphabet-order'?'<h2>Les premières lettres</h2>':picture(w.image,w.fr)+'<h2>'+esc(w.fr)+'</h2>'+listen(w.sound))+
   '<p>Touche les lettres dans l’ordre.</p>'+assembly(route==='alphabet-order'?letters.slice(0,5).map(x=>x.letter):Array.from(w.ar.replace(/[\u064b-\u0652\u0670]/g,'')),true)+btn('assemble','Vérifier','Check','primary')
  help=route==='alphabet-order'?'Commence par Alif.':'Commence à droite. La première lettre est '+wordTiles[0]+'.'
 }
 const section=origin?.title||'Atelier'
 const context=a.title.toLocaleLowerCase('fr').includes(section.toLocaleLowerCase('fr'))?level:level+' · '+section
 return wrap(heading(context,a.title)+'<article>'+body+
  (fr&&!a.exercise?'<div>'+listen('fr_inst_'+fr,'Consigne')+'</div>':'')+'</article>'+
  (count>1?'<div class="stepbar">'+btn('item/'+((i+count-1)%count),'Précédent','ChevronLeft')+'<small>'+(i+1)+' / '+count+'</small>'+btn('item/'+((i+1)%count),'Suivant','ChevronRight','primary')+'</div>':''))
}
function mountSlate(){
 const el=document.querySelector('canvas')
 if(!el)return
 const g=el.getContext('2d')!
 const lines=work.ink??=[]
 function repaint(){
  g.clearRect(0,0,el!.width,el!.height)
  g.strokeStyle='#194f88';g.lineWidth=10;g.lineCap='round';g.lineJoin='round'
  for(const line of lines){
   g.beginPath()
   line.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
   if(line.length===1)g.lineTo(line[0][0]+1,line[0][1])
   g.stroke()
  }
 }
 let down:number|undefined
 function draw(e:PointerEvent){
  if(e.pointerId!==down)return
  const r=el!.getBoundingClientRect()
  lines[lines.length-1].push([Math.round((e.clientX-r.left)*960/r.width),Math.round((e.clientY-r.top)*500/r.height)])
  work.done=undefined
  repaint()
 }
 el.onpointerdown=e=>{if(down!==undefined)return;el.setPointerCapture(e.pointerId);down=e.pointerId;lines.push([]);draw(e)}
 el.onpointermove=draw
 el.onlostpointercapture=()=>{down=undefined;save()}
 repaint()
}
function feedback(ok:boolean){
 save()
 toast(ok?'Bravo ! Bonne réponse.':'Essaie encore. Le Fennec peut t’aider.',ok?'success':'encouragement')
 play(ok?'fr_enc_bravo_1':'fr_retry_1',false)
}
function play(id:string,record=true){
 if(state.mute){if(record)toast('Active le son dans la barre.');return}
 player?.pause()
 const sound=player=new Audio(audio[id])
 const f=$('.alif-supervisor')
 const source=work
 sound.onended=()=>{if(f)f.dataset.state='idle';if(record&&requiredAudio){source.listened=true;save()}}
 sound.onplaying=()=>{if(f&&record)f.dataset.state='speaking'}
 sound.play().catch(()=>{if(player===sound)toast('Son indisponible. Demande de l’aide.')})
}
function verify(practice=false){
 const t=currentTask!
 if(!practice&&requiredAudio&&!work.listened)return toast('Écoute d’abord toute la consigne.')
 let ok=false
 if(t.kind==='choice')ok=t.correctIndex===work.pick?.[0]
 if(t.kind==='ordering')ok=assembled()
 if(t.kind==='short-answer')ok=matchesAnnualAnswer(work.text||'',t)
 if(t.kind==='observation'||t.kind==='revision'){
  if(!practice&&t.kind==='revision'&&(!work.first||work.first.trim()===work.text?.trim()))return toast('Relis et modifie ta première version.')
  ok=t.criteriaFr.length===work.observed?.length
 }
 work.done=practice?'practice':ok?'ok':'review'
 save();refresh()
 if(practice)toast('Essai enregistré sans note.')
 else feedback(ok)
}
const assembled=()=>wordTiles.length===work.pick?.length&&work.pick.every((j,i)=>wordTiles[j]===wordTiles[i])
function edit(action:string,id:string){
 const el=$('textarea') as HTMLTextAreaElement
 const cmd=action==='delete'?'delete':action==='left'?'next':action==='right'?'previous':'insert'
 const change=editArabicInput(el.value,el.selectionStart,el.selectionEnd,cmd==='insert'?{type:cmd,text:action==='space'?' ':groups[keyGroup][Number(id)]}:{type:cmd},el.maxLength)
 el.value=work.text=change.value
 el.setSelectionRange(change.caret,change.caret)
 el.focus({preventScroll:true})
 work.done=undefined
 $('[data-go=advance]')?.remove()
 save()
}
function refresh(){
 const v=topPage()
 v.scroll=$('.scroll').scrollTop
 const a=document.activeElement as HTMLElement
 v.focus=a?.dataset.go
 const opened=[...main.querySelectorAll('details')].map(x=>x.open)
 render()
 main.querySelectorAll('details').forEach((x,i)=>x.open=opened[i]||false)
 $('.scroll').scrollTop=v.scroll
}
function menu(kind:string){
 let body='',title='Alif · '+level
 if(kind==='menu')body=[['home','Accueil','House'],...roots(),['progress','Ma progression','Star']].map(([a,l,g])=>btn(a!,l!,g,'link')).join('')
 if(kind==='help'){
  title='Aide du Fennec'
  body='<p>'+esc(help||'Choisis une carte. Retour retrouve la page précédente. Accueil te ramène au niveau '+level+'.')+'</p>'
  if(work.done&&currentTask&&'feedbackFr' in currentTask)body+='<p>'+esc(currentTask.feedbackFr)+'</p>'
 }
 if(kind==='settings'){
  title='Réglages'
  body='<label>Niveau scolaire '+levels()+'</label>'+btn('animate',state.animated?'Désactiver les animations':'Activer les animations','Sparkles','link')+btn('about','À propos d’Alif','BookOpen','link')
 }
 if(kind==='mode'){
  title='Mode audio'
  body='<p>Maquette hors ligne. Aucun service distant ni microphone.</p>'+btn('local','Local','Volume2','link')+btn('live','En ligne · Gemini Live simulé','Mic','link')
 }
 if(kind==='about'){
  title='À propos d’Alif'
  body='<p>Maquette de navigation · '+esc(c.title)+'</p><p>Les brouillons et les résultats restent dans ce navigateur. Aucun acquis scolaire ne change.</p>'
 }
 if(kind==='quit'){title='Quitter Alif ?';body='<p>Les essais restent dans ce navigateur.</p>'+btn('close','Rester')+btn('exit','Quitter','Power','primary')}
 panel.innerHTML='<div class="row"><h2 id="shortcuts">'+title+'</h2>'+btn('close','Fermer','X','',true)+'</div>'+body
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
 guard()
}
function bar(start:boolean){
 $('header').innerHTML=(start?'<button class="logo" data-go="about"><img alt="Alif" src="media/alif-logo.png"></button>':btn('menu','Alif','Menu','brand'))+
 '<button class="stars" data-go="progress" aria-label="Progression · '+profile.stars+' étoiles">'+icon('Star')+profile.stars+'</button>'+
 btn('audio',state.mute?'Activer le son':'Couper le son',state.mute?'VolumeX':'Volume2','',true)+btn('mode',live?'En ligne':'Local','','mode')+
 btn('settings','Réglages','SlidersHorizontal','',true)+btn('quit','Quitter','Power','',true)
}
function progress(){
 const units=c.units.flatMap(x=>x.lessons)
 const points=Object.entries(state.work).filter(([id,w])=>id.startsWith(level+'/')&&w.done==='ok').length
 return wrap(heading(level,'Ma progression')+'<article>'+picture('story:crown',profile.rank)+'<h2>'+profile.rank+'</h2><p>'+profile.stars+' étoiles · '+points+' point'+(points===1?'':'s')+' d’exercice</p>'+
 (units.length?'<p>'+units.filter(passed).length+' / '+units.length+' bilans de leçon réussis</p>':'')+
 '<p>Un point par réponse réussie dans cette maquette. Les étoiles de départ et les acquis d’Alif ne changent pas.</p></article>')
}
function render(){
 status.textContent=''
 player?.pause();player=undefined;currentTask=undefined;help='';work={};requiredAudio=false;keyGroup=0
 const v=topPage(),[kind,id]=v.route.split('/'),start=kind==='home'
 bar(start)
 const screens:Record<string,(id:string)=>string>={home,program,group,hub:group,unit,lesson,check,result,tool,progress}
 main.className=kind
 main.innerHTML=screens[kind](id)
 $('footer').innerHTML=start?'':btn('back','Retour','ArrowLeft')+btn('home','Accueil','House')
 mountSlate()
 const opener=[...main.querySelectorAll<HTMLElement>('button')].find(b=>b.dataset.go===v.focus)
 ;(opener||$('h1')).focus({preventScroll:true})
 $('.scroll').scrollTop=v.scroll
 document.title='Alif · '+level+' · '+$('h1').textContent
 guard()
}

function go(action:string){
 const v=topPage(),[kind,id,stepId]=action.split('/'),[page,source]=v.route.split('/')
 if(panel.open){panel.close();if(['back','close'].includes(kind))return}
 if(['menu','settings','mode','about','quit','help'].includes(kind))return menu(kind)
 if(kind==='exit')return toast('Sortie simulée. La maquette reste ouverte.')
 if(kind==='animate'){state.animated=!state.animated;save();refresh();return}
 if(['local','live','audio'].includes(kind)){
  if(kind==='audio'){player?.pause();state.mute=!state.mute;save()}
  else live=kind==='live'
  refresh();toast(kind==='audio'?state.mute?'Son coupé':'Son activé':live?'Gemini Live simulé':'Mode Local');return
 }
 if(kind==='sound')return play(id)
 if(kind==='hint')return toast(currentTask?.hintFr||'Regarde le modèle avec le Fennec.')
 if(kind==='heard'){work.listened=true;save();toast('Lecture confirmée.');return}
 if(kind==='speak')return toast('Micro simulé. Aucun enregistrement.')
 if(kind==='verify'||kind==='practice')return verify(kind==='practice')
 if(kind==='keys'){keyGroup=+id;$('.pad').innerHTML=keys();$('[data-go="keys/'+id+'"]').focus({preventScroll:true});return}
 if(['space','type','left','right','delete'].includes(kind))return edit(kind,id)
 if(kind==='revise'){
  if(!work.text?.trim())return toast('Écris ton premier brouillon.')
  work.first=work.text;save();refresh();return
 }
 if(['pick','tile','remove','repeat','pair','clear','undo','compare'].includes(kind)){
  let match:boolean|undefined
  work.done=undefined
  if(kind==='pick')work.pick=[+id]
  if(kind==='tile')(work.pick??=[]).push(+id)
  if(kind==='remove')work.pick?.pop()
  if(kind==='repeat'){work.matched=[];work.pick=[]}
  if(kind==='pair'){
   const pair=work.pick??=[]
   if(pair.includes(+id))return
   if(pair.length===2)pair.length=0
   pair.push(+id)
   if(pair.length===2){
    const ids=[0,1,2,1,0,2]
    match=ids[pair[0]]===ids[pair[1]]
    if(match){(work.matched??=[]).push(...pair);work.pick=[]}
   }
  }
  if(kind==='undo')work.ink?.pop()
  if(kind==='clear')work.ink=[]
  if(kind==='compare')work.compare=!work.compare
  save();refresh();if(match!==undefined)feedback(match);return
 }
 if(['assemble','hunt','treasure'].includes(kind))return feedback(kind==='assemble'?assembled():work.pick?.[0]===(kind==='hunt'?1:2))
 if(kind==='home')stack=[visit('home')]
 else if(kind==='back'){if(stack.length>1)stack.pop();else return}
 else if(kind==='choice'){
  const lv=[...stack].reverse().find(x=>x.route.startsWith('lesson/'))!
  stack.length=stack.indexOf(lv)
  if(topPage().route==='home')stack.push(visit('program'),visit('unit/'+unitFor(lv.route.split('/')[1]).id))
 }else if(kind==='filter'){v.filter=id;v.focus=action;v.scroll=0}
 else if(['step','item','retry','advance','next','prev'].includes(kind)){
  if(kind==='advance'){v.answers.push(work.done!);v.index++}
  if(kind==='retry'){v.answers=[];v.index=0;for(const a of c.checks.find(a=>a.id===source)!.tasks){const w=state.work[key(a)];if(w){w.done=undefined;w.pick=[];w.listened=false;w.observed=[]}}save()}
  if(kind==='step'||kind==='item'){v.index=Number(id);v.frame=0}
  if(kind==='prev'||kind==='next'){
   const list=steps(findLesson(source)!)
   if(kind==='next'){
    if(v.frame+1<(list[v.index].frames?.length||0))v.frame++
    else if(v.index+1<list.length){v.index++;v.frame=0}
    else return go('result/'+source)
   }else if(v.frame)v.frame--
   else if(v.index){v.index--;v.frame=Math.max(0,(list[v.index].frames?.length||1)-1)}
  }
  v.scroll=0;v.focus=undefined
 }else{
  v.scroll=$('.scroll').scrollTop
  const origin=document.activeElement as HTMLElement
  if(main.contains(origin))v.focus=origin.dataset.go
  const r=resume()
  const dest=visit(action==='resume'?'lesson/'+r.l.id:action)
  dest.free=kind==='lesson'?page==='group':v.free&&['result','check'].includes(kind)
  if(kind==='lesson'&&stepId)dest.index=Math.max(0,steps(findLesson(id)!).findIndex(s=>s.id===stepId))
  if(kind==='result')dest.index=v.index
  if(action==='resume'){dest.index=r.index;dest.frame=r.frame}
  if(dest.route===v.route)return
  stack.push(dest)
 }
 render()
}
function guard(){
 if((panel.open||stack.length>1)&&!history.state?.prototype){
  try{history.pushState({prototype:true},'')}catch{}
 }
}
window.addEventListener('popstate',()=>{go('back');guard()})
document.addEventListener('click',e=>{
 const button=(e.target as Element).closest('button')
 if(button?.dataset.go&&!button.disabled)go(button.dataset.go)
})
document.addEventListener('input',e=>{
 if(e.target instanceof HTMLTextAreaElement){work.text=e.target.value;work.done=undefined;$('[data-go=advance]')?.remove();save()}
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el instanceof HTMLInputElement&&el.dataset.criterion){
  const i=Number(el.dataset.criterion)
  work.observed=(work.observed||[]).filter(j=>j!==i)
  if(el.checked)work.observed.push(i)
  work.done=undefined;save()
 }
 if(!(el instanceof HTMLSelectElement))return
 level=el.value;c=data[level]
 try{history.replaceState(history.state,'',location.pathname)}catch{}
 save();go('home')
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!panel.open)go('back')
})
if(initial){save();try{history.replaceState(history.state,'',location.pathname)}catch{}}
render()




