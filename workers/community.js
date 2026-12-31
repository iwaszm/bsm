import {fresh,events} from './core.js'

// The HAFAS station groups are not always identical to the GTFS ones.
const ids={'900074701':'900074201'}
const hosts=['v6.vbb.transport.rest','v6.bvg.transport.rest']
const norm=s=>String(s||'').toLowerCase().replace(/^berlin,\s*/,'').split(/ via | über /)[0].replace(/[^a-z0-9äöüß]/g,'')
const seconds=s=>Date.parse(s)/1000

export async function departures(sid,duration,now,issues=[]){
  // Identical requests share the same short-lived edge cache.
  for(const host of hosts){
    try{
      const url='https://'+host+'/stops/'+(ids[sid]||sid)+'/departures?duration='+duration+'&results=100&remarks=false&pretty=false'
      const res=await fetch(url,{signal:AbortSignal.timeout(4500),redirect:'manual',headers:{'User-Agent':'BerlinStationMonitor/1 (+https://github.com/iwaszm/bsm)','Accept':'application/json'},
        cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':20,'400-599':0}}})
      if(!res.ok){issues.push(host+':'+res.status);continue}
      const body=await res.json()
      const at=Number(body.realtimeDataUpdatedAt)
      if(!Array.isArray(body.departures)||!body.departures.length){issues.push(host+':empty');continue}
      if(!fresh(at,now())){issues.push(host+':age='+String(now()-at));continue}
      return {at,items:body.departures,host}
    }catch(e){issues.push(host+':'+e.name)}
  }
  return null
}

export function match(rows,sid,source,refs){
  const updates={},ambiguous=new Set(),groups=new Map()
  const key=(line,product,planned)=>[norm(line),product,planned].join('|')
  for(const r of rows){
    const k=key(r.line,r.product,r.planned)
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(r)
  }
  if(!source)return updates
  for(const d of source.items){
    const t=seconds(d.plannedWhen)
    const group=groups.get(key(d.line?.name,d.line?.product,t))
    if(!group)continue
    const station=d.stop?.station?.id||d.stop?.ids?.ifopt?.split(':')[2]
    if(station&&station!==sid&&station!==ids[sid])continue
    const stop=d.stop?.ids?.ifopt
    const platform=group.filter(r=>stop&&r.stop===stop)
    const dest=group.filter(r=>norm(d.direction)&&norm(r.head)===norm(d.direction))
    const candidates=platform.length?platform:dest
    const hits=candidates.length>1?candidates.filter(r=>dest.includes(r)):candidates
    if(hits.length!==1)continue
    const r=hits[0], k=r.key+'_'+r.seq
    if(ambiguous.has(k))continue
    const cancel=d.cancelled===true
    const predicted=Number.isFinite(d.delay)||['calculated','prognosed'].includes(d.prognosisType)
    const when=seconds(d.when)
    if(!cancel&&(!predicted||!Number.isFinite(when)))continue
    if(updates[k]){delete updates[k];refs?.delete(k);ambiguous.add(k);continue}
    if(refs&&d.tripId)refs.set(k,{provider:source.host===hosts[0]?'vbb':'bvg',id:d.tripId})
    updates[k]=[source.at,cancel?null:when-t,cancel?null:when,cancel?1:0]
  }
  return updates
}

export function scheduleRows(board,days,routes,now,window){
  return events(board,days,routes,{},now,window+600,1800)
}

export async function stationFeed(pilot,days,routes,now,clock){
  const byStop={},times=[],issues=[]
  let requests=0,updates=0
  const queue=Object.entries(pilot)
  async function next(){
    while(queue.length){
      const [sid,board]=queue.shift()
      const rows=scheduleRows(board,days,routes,now,120)
      if(!rows.some(r=>r.planned>=now-600&&r.planned<=now+120))continue
      requests++
      const source=await departures(sid,60,clock,issues)
      if(!source)continue
      times.push(source.at)
      byStop[sid]=match(rows,sid,source)
      updates+=Object.keys(byStop[sid]).length
    }
  }
  await Promise.all(Array.from({length:4},next))
  return {issues:[...new Set(issues)].slice(0,4).join(','),byStop,cancelled:{},trips:requests,updates,at:times.length?Math.min(...times):null,failed:requests-times.length}
}
