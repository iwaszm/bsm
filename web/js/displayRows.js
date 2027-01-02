import {shouldShowHistory,formatHistory} from './poststadionHistory.mjs'
import {escapeHtml as html,boardRows,cleanName} from './utils.js'
import {boardTime} from './stopTimes.js'

const berlin=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export const clock=ms=>berlin.format(ms)
export function running({from,to},ms){
  if(!from||!to||from===to)return true
  const t=clock(ms)
  return from<to ? t>=from&&t<to : t>=from||t<to
}
export function displayRows(rows,ms){
  const now=Math.floor(ms/1000)
  return boardRows(rows).map(d=>{
    const fresh=d.measured>0 && now>=d.measured && now-d.measured<=90
    const live=fresh && d.delay!=null && !d.cancelled
    const state=d.cancelled?(fresh?'cancel':'pending'):live?'live':'plan'
    const at=Date.parse(live?d.when:d.plannedWhen)
    return {...d,state,at}
  }).filter(d=>d.at>=(now-30)*1000).sort((a,b)=>a.at-b.at)
}


function dotClass(d,offline){
  if(d.cancelled)return 'status-cancel'
  if(d.state!=='live'||offline)return 'status-static'
  const longDistance=['national','nationalExpress','express'].includes(d.line.product)
  if(d.delay>=(longDistance?900:300))return 'status-red'
  return d.delay>0?'status-orange':'status-green'
}

// Match the homepage quick filter before abbreviating Kindle destinations.
export function filterKey(d){
  return JSON.stringify([d.line.product==='regionalExp'?'regional':d.line.product,d.line.name,cleanName(d.direction).trim()])
}

function badge(d,css,content,{params,filter}){
  const q=new URLSearchParams(params)
  const title=filter?'Filter aufheben':'Filtern: '+d.line.name+' → '+cleanName(d.direction)
  if(!filter)q.set('filter',filterKey(d))
  return `<a class="${css}${filter?' line-active':''}" data-filter href="/display?${html(q.toString())}" title="${html(title)}" aria-label="${html(title)}" role="button" aria-pressed="${!!filter}">${content}</a>`
}

function card(d,ms,countdown,value,cancel,offline,options){
  const product=({national:'express',nationalExpress:'express',regionalExp:'regional'})[d.line.product]||d.line.product
  const dot=dotClass(d,offline)
  const label=cancel||(dot==='status-static'?'Keine Echtzeitdaten':(d.delay>0?'+':'')+Math.round(d.delay/60)+' min')
  const history=shouldShowHistory(d,ms)?`<span class="prediction-chip"><i class="fas fa-clock-rotate-left"></i>${formatHistory(d)}</span>`:''
  const platform=['suburban','subway','regional','express'].includes(product)&&d.platform?'Gl. '+html(d.platform):''
  const state=cancel?'cancelled':d.at<=ms?'departed':''
  const time=cancel?`<span class="cancel-text">${cancel}</span>`:
    `<span class="time-large">${value}${countdown?'<span class="time-unit"> min</span>':''}</span>`
  return `<li class="bus-card product-${html(product)} ${state}"><div class="card-header">
    ${badge(d,'line-badge'+(d.line.name.length>3?' long-line':''),html(d.line.name),options)}
    <div class="card-info-left"><div class="dest-text" title="${html(cleanName(d.direction))}">${html(cleanName(d.direction))}</div>
    <div class="card-sub-info">${history}${d.endsHere?'Fahrt endet hier':''}${platform}</div></div>
    <div class="card-time-right">${time}<span class="status-dot ${dot}" role="img" aria-label="${label}" title="${label}"></span></div>
  </div></li>`
}

function kindle(d,ms,countdown,value,cancel,station,offline,options){
  const dest=cleanName(d.direction).replace(/\s+via\s+.*/i,'').trim().slice(0,16)
  const line=d.line.name
  const second=station==='900002256'&&((line==='123'&&/saatwinkler/i.test(dest))||(line==='142'&&/leopoldplatz/i.test(dest)))
  const delay=!offline&&d.state==='live'?Math.round(d.delay/60):0
  const delta=delay?`<span class="delay">(${delay>0?'+':''}${delay})</span>`:''
  const history=shouldShowHistory(d,ms)?`<span class="history-badge">[avg. ${formatHistory(d).replace('min','')}]</span>`:''
  const time=cancel?`<span class="cancel-text">${cancel}</span>`:delta+(countdown?
    `<span class="time-number">${value}</span> <span class="time-small">Min</span>`:
    `<span class="time-clock">${value}</span>`)
  const number=badge(d,'line',html(line)+(second?'<sup class="platform-two">2</sup>':''),options)
  return `<li class="row">${number}<div class="time">${time}</div><div class="dest">${html(dest)}${history}</div></li>`
}

export function renderRows(rows,ms,dynamic=false,theme='bsm',station='',offline=false,options={}){
  return displayRows(rows,ms).filter(d=>(theme==='bsm'||d.at>=ms)&&(!options.filter||filterKey(d)===options.filter)).map(d=>{
    const time=boardTime(new Date(d.at).toISOString(),ms)
    const countdown=dynamic&&time.countdown
    const value=countdown?time.value:clock(d.at)
    const cancel=d.state==='pending'?'Ausfall unbestätigt':d.cancelled?'Fällt aus':''
    return theme==='kindle'?kindle(d,ms,countdown,value,cancel,station,offline,options):card(d,ms,countdown,value,cancel,offline,options)
  }).join('')
}
