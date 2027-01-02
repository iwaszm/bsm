import {asset} from './data.js'
import {escapeHtml as h} from '../web/js/utils.js'
import {clock,running,renderRows} from '../web/js/displayRows.js'
import {style} from './displayStyle.js'
import {retainCancelled} from './displayCancel.js'

const options={
  mode:{auto:'Automatisch',modern:'Modern',lite:'Einfach (ohne JavaScript)'},
  theme:{auto:'Automatisch',bsm:'Standard',kindle:'Kindle'},
  sleep:{black:'Schwarz',clock:'Uhr (mit JavaScript)',system:'Ruhezustand erlauben'}
}
const select=(key,p,label)=>`<label>${label}<select name="${key}">${Object.entries(options[key]).map(([v,s])=>
  `<option value="${v}"${v===p[key]?' selected':''}>${s}</option>`).join('')}</select></label>`

export function preferences(q,cookie){
  const saved=new URLSearchParams(cookie.match(/(?:^|; *)bsm_display=([^;]+)/)?.[1]||'')
  const get=k=>q.get(k)??saved.get(k)??''
  const p={}
  const theme=get('theme')
  for(const [key,values] of Object.entries(options))
    p[key]=Object.hasOwn(values,get(key))?get(key):Object.keys(values)[0]
  if(theme==='kindle_vrr')p.theme='kindle'
  for(const key of ['from','to'])p[key]=/^([01]\d|2[0-3]):[0-5]\d$/.test(get(key))?get(key):''
  p.station=/^\d{8,9}$/.test(get('station'))?get('station'):''
  return p
}

function settings(p,name,url,filter){
  return `<div class="panel"><a href="${url({})}">← ${h(name)}</a>
    <h1>Anzeige</h1><a href="${url({search:1})}">Haltestelle wechseln</a>
    <form action="/display"><input type="hidden" name="station" value="${p.station}">
    ${filter?`<input type="hidden" name="filter" value="${h(filter)}">`:''}
    ${select('mode',p,'Modus')}${select('theme',p,'Stil')}
    <h1>Betriebszeit</h1><p>Berliner Zeit · Leer lassen für 24 Stunden.</p>
    <label>Von<input type="time" name="from" value="${p.from}"></label>
    <label>Bis<input type="time" name="to" value="${p.to}"></label>
    ${select('sleep',p,'In der Pause')}
    <p>Zum Beenden der Pause auf den Bildschirm tippen. Ohne JavaScript bleibt die Uhr aus. Automatisches Aufwecken hängt vom Gerät ab.</p>
    <button>Speichern</button></form></div>`
}

export async function display(request,env,q,board,locations,time=Date.now){
  const p=preferences(q,request.headers.get('cookie')||'')
  const rotation=['left','right'].includes(q.get('rotate'))?q.get('rotate'):''
  const filter=q.get('filter')?.slice(0,512)||''
  const params=rotation?{...p,rotate:rotation}:p
  const url=extra=>h('/display?'+new URLSearchParams({...params,...(filter&&!extra.station&&!extra.search?{filter}:{}),...extra}))
  const headers=new Headers({'cache-control':'private, no-store','content-type':'text/html; charset=utf-8'})
  const json=q.get('format')==='json'
  const lite=p.mode==='lite'
  const theme=p.theme==='auto'?'kindle':p.theme
  // Only HTML needs the station name. Each refresh already checks the schedule shard.
  const name=p.station && (json?p.station:(await asset(env,'stations'))[p.station]?.[0])
  const page=(body,boardPage=false,interval=60)=>new Response(`<!doctype html>
    <html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${h(name||'Haltestelle')} · BSM</title>
    ${boardPage&&(theme==='bsm'||(!lite&&p.theme==='auto'))?`<link rel="stylesheet" href="/cards.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Red+Hat+Mono:wght@400;700&display=swap">`:''}
    <style>${style}</style>
    ${boardPage?(lite?refresh:`<noscript>${refresh}</noscript>
    <script>window.reloadBoard=setTimeout(function(){location.reload()},${interval*1000})</script>
    <script type="module" src="/js/display.js"></script>`):''}
    </head><body class="${theme} ${boardPage?'board':''} ${boardPage&&!active?'sleep':''} ${rotation?'rotate-'+rotation:''}">${body}</body></html>`,{headers})
  if(!name||q.has('search')){
    if(json)return Response.json({error:'station'},{status:404})
    const term=(q.get('query')||'').trim().slice(0,100)
    const hits=term?await (await locations(env,'/locations',new URLSearchParams({query:term}))).json():[]
    return page(`<div class="panel"><a href="${name?url({}):'/'}">← ${h(name||'BerlinStationMonitor')}</a>
      <h1>Haltestelle suchen</h1>${!name&&q.get('station')?'<p>Unbekannte Haltestelle</p>':''}
      <form action="/display">${Object.entries({...p,search:1}).map(([k,v])=>`<input type="hidden" name="${k}" value="${v}">`).join('')}
      <input type="search" aria-label="Haltestelle" name="query" placeholder="Poststadion" value="${h(term)}" required>
      <button>Suchen</button></form>${term&&!hits.length?'<p>Keine Treffer</p>':''}
      ${hits.map(s=>`<a class="choice" href="${url({station:s.id})}">${h(s.name)}</a>`).join('')}</div>`)
  }
  if(q.has('settings'))return page(settings(p,name,url,filter))
  if(!json)headers.set('set-cookie',`bsm_display=${new URLSearchParams(p)}; Path=/display; Max-Age=31536000; SameSite=Lax; HttpOnly`)
  const active=running(p,time())
  let rows=[],error=false
  if(active){
    try{
      rows=await board(env,p.station,Math.floor(time()/1000),60,[],true)
      await retainCancelled(env.DB,p.station,rows,Math.floor(time()/1000))
    }catch(e){console.error('display',e.message);error=true;rows=[]}
  }
  const now=time()
  const data={rows,now,p,active,error}
  if(json)return Response.json(data,{headers:{'cache-control':'private, no-store'},status:error?503:200})
  let seconds=60
  if(!active){
    // Find the next local start, including DST changes.
    while(seconds<90000&&!running(p,now+seconds*1000))seconds+=60
    seconds-=Math.floor(now/1000)%60
  }
  const refresh=`<meta http-equiv="refresh" content="${seconds}">`
  const markup=renderRows(rows,now,true,theme,p.station,false,{filter,params})
  const valid=rows.filter(d=>d.measured&&(d.cancelled||d.delay!=null)).map(d=>(d.measured+90)*1000)
  return page(`<div class="top"><a id="settings" href="${url({settings:1})}">Anzeige</a>
    <a id="reset" href="/display?${h(new URLSearchParams(params).toString())}" ${filter?'':'hidden'}>Alle Linien</a>
    <a id="station" href="${url({search:1})}">${h(name)}</a></div>
    <ul id="list">${markup||`<li>${error?'Daten nicht verfügbar':'Keine Abfahrten in den nächsten 60 Min.'}</li>`}</ul>
    <div class="bottom">
    <a class="rotate-btn rotate-left-btn" aria-label="Links drehen" href="${url({rotate:rotation==='left'?'':'left'})}">L</a>
    <a class="rotate-btn rotate-right-btn" aria-label="Rechts drehen" href="${url({rotate:rotation==='right'?'':'right'})}">R</a>
    <a id="status" href="${url({rotate:rotation})}">${error?'Erneut versuchen':'Stand '+clock(now)+(valid.length?' · Live bis '+clock(Math.min(...valid)):' · Nur Fahrplan')}</a></div>
    <a id="pause" aria-label="Anzeige einstellen" href="${url({settings:1})}"></a>
    ${lite?'':`<script type="application/json" id="initial">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>`}`,true,seconds)
}
