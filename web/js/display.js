import {clock,running,renderRows} from './displayRows.js'

const el=id=>document.getElementById(id)
const {p,...initial}=JSON.parse(el('initial').textContent)
const list=el('list')
const body=document.body
const params=Object.fromEntries(new URL(el('reset').href).searchParams)
let filter=new URL(location.href).searchParams.get('filter')||''
const url=new URL('/display',location.href)
url.search=new URLSearchParams({...p,format:'json'})
let rows=initial.rows,last=initial.error?0:initial.now
let offset=initial.now-Date.now()
let failed=initial.error,active=initial.active
let next=Date.now()+(failed?15000:60000),failures=0,busy=false
let lock,requesting=false,lastPaint=''
const now=()=>Date.now()+offset

async function wake(){
  const needed=!document.hidden&&(active||p.sleep!=='system')
  if(!needed){
    if(lock)await lock.release().catch(()=>{})
    return
  }
  if(!navigator.wakeLock||lock||requesting)return
  requesting=true
  try{
    lock=await navigator.wakeLock.request('screen')
    lock.addEventListener('release',()=>{lock=null})
    if(document.hidden||(!active&&p.sleep==='system'))await lock.release()
  }catch{ /* Permission and battery policies remain with the browser. */ }
  finally{requesting=false}
}

function fit(){
  const items=Array.from(list.children)
  if(!items.length||!items[0].matches('.row,.bus-card'))return
  items[0].hidden=false
  const gap=parseFloat(getComputedStyle(items[0]).marginBottom)||0
  const count=Math.floor((list.clientHeight+gap)/(parseFloat(getComputedStyle(items[0]).height)+gap))
  items.forEach((item,i)=>{item.hidden=i>=Math.max(1,count)})
}

function paint(){
  const ms=now()
  body.classList.toggle('sleep',!active)
  if(!active){
    const text=p.sleep==='clock'?clock(ms):''
    if(el('pause').textContent!==text)el('pause').textContent=text
    return
  }
  const theme=body.classList.contains('bsm')?'bsm':'kindle'
  const markup=renderRows(rows,ms,!failed,theme,p.station,failed,{params,filter})||'<li>'+(failed?'Daten nicht verfügbar':!last?'Aktualisiere …':'Keine Abfahrten in den nächsten 60 Min.')+'</li>'
  if(markup!==lastPaint){
    list.innerHTML=markup
    lastPaint=markup
    fit()
  }
  const status=(failed?(navigator.onLine?'Aktualisierung fehlgeschlagen':'Offline')+' · ':'')+
    (last?'Stand '+clock(last):'Erneut versuchen')
  if(el('status').textContent!==status)el('status').textContent=status
}

async function refresh(){
  if(busy||!active||document.hidden)return
  busy=true
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try{
    const response=await fetch(url,{signal:controller.signal,cache:'no-store'})
    if(!response.ok)throw Error('board unavailable')
    const data=await response.json()
    if(!active||!data.active)return
    offset=data.now-Date.now()
    rows=data.rows
    last=data.now
    failed=false
    failures=0
  }catch{
    failed=true
    failures++
  }finally{
    clearTimeout(timeout)
    busy=false
    next=Date.now()+(failed?Math.min(300000,30000*2**Math.min(failures,4)):60000)
    paint()
  }
}

function tick(force=false){
  if(document.hidden)return
  const run=running(p,now())
  if(active!==run){
    active=run
    rows=[]
    last=0
    force=true
  }
  if(force)wake()
  if(active&&(force||Date.now()>=next))refresh()
  paint()
}
let resumeTimer
function resume(){
  clearTimeout(resumeTimer)
  if(document.hidden){wake();return}
  resumeTimer=setTimeout(()=>tick(true),200)
}
if(!window.fetch||!window.AbortController||!body.classList.contains('board'))throw Error('Use HTML refresh')
if(p.theme==='auto')body.classList.replace('kindle','bsm')
function toggleFilter(e){
  const a=e.target.closest('a[data-filter],#reset')
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  history.replaceState(null,'',a.href)
  filter=new URL(a.href).searchParams.get('filter')||''
  el('reset').hidden=!filter
  for(const link of document.querySelectorAll('#settings,#pause,#status,.rotate-btn')){
    const target=new URL(link.href)
    if(filter)target.searchParams.set('filter',filter)
    else target.searchParams.delete('filter')
    link.href=target.href
  }
  paint()
  if(e.detail===0)list.querySelector('[data-filter]')?.focus()
}
document.addEventListener('click',toggleFilter)
list.addEventListener('keydown',e=>{if(e.key===' ')toggleFilter(e)})
window.addEventListener('resize',fit)
document.fonts?.ready.then(fit)
window.addEventListener('online',resume)
window.addEventListener('offline',()=>{failed=true;paint()})
window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
document.addEventListener('visibilitychange',resume)
el('status').addEventListener('click',e=>{e.preventDefault();refresh()})
tick()
fit()
wake()
setInterval(()=>tick(),1000)
clearTimeout(window.reloadBoard)
