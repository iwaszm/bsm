import {favorites} from './favorites.js'
import {display} from './display.js'
import {displaySchedule} from './displaySchedule.js'
import {stopTimes} from './stopTimes.js'
import {departures,match,scheduleRows} from './community.js'
import {asset,collect,live,histories,sites,community,table} from './data.js'
import {calendarDays,events,start,today,shift} from './core.js'
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'cache-control':'no-store','access-control-allow-origin':'*'}})
const iso=sec=>new Date(sec*1000).toISOString()
const stop=(id,[name,latitude,longitude,modes])=>({id,name,type:'stop',location:{latitude,longitude},products:Object.fromEntries((modes||[]).map(x=>[x,true]))})
const fold=s=>s.toLowerCase().replaceAll('ß','ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')
async function locations(env,path,q){
  const stations=await asset(env,'stations')
  if(path==='/pilot')return json(Object.entries(sites).map(([id,s])=>({...stop(id,stations[id]),...s})))
  const list=Object.entries(stations).map(([id,data])=>stop(id,data))
  if(path==='/locations/nearby'){
    const a=Number(q.get('latitude')),b=Number(q.get('longitude'))
    for(const s of list)s.distance=Math.hypot((s.location.latitude-a)*111195,(s.location.longitude-b)*111195*Math.cos(a*Math.PI/180))
    return json(list.filter(s=>s.distance<=1000).sort((a,b)=>a.distance-b.distance).slice(0,80))
  }
  const key=fold(q.get('query')||'')
  return json(list.filter(s=>fold(s.name).includes(key)||s.id===key)
    .sort((a,b)=>Number(b.id===key)-Number(a.id===key)||Object.keys(b.products).length-Object.keys(a.products).length||fold(a.name).indexOf(key)-fold(b.name).indexOf(key)||a.name.length-b.name.length).slice(0,10))
}
export async function board(env,sid,now,duration,issues=[],forDisplay=false){
  let schedule,days,routes
  if(forDisplay){
    const data=await displaySchedule(env,sid,now)
    schedule=data.schedule
    days=data.days
    routes=data.routes
  }else{
    const [shard,cal,lines]=await Promise.all([asset(env,'board'+(Number(sid)%512)),asset(env,'calendar'),asset(env,'routes')])
    schedule=shard[sid]
    days=calendarDays(cal,now)
    routes=lines
  }
  if(!schedule)return []
  const refs=new Map()
  let rt,source
  if(community(env)){
    const clock=()=>Math.floor(Date.now()/1000)
    source=await departures(sid,Math.max(60,Math.ceil(duration/60)*60),clock,issues)
    now=clock()
    rt=match(scheduleRows(schedule,days,routes,now,duration*60),sid,source,refs)
  }else rt=await live(env,sid,now)
  const rows=events(schedule,days,routes,rt,now,duration*60)
  try{await histories(env,sid,rows)}catch(e){console.error('history',e.message)}
  return rows.map(r=>({tripId:r.key,liveTrip:forDisplay?undefined:refs.get(r.key+'_'+r.seq),plannedWhen:iso(r.planned),when:iso(r.when),direction:r.head,platform:r.platform,
    ...(forDisplay?{seq:r.seq}:{}),
    line:{name:r.line,product:r.product},delay:r.delay,cancelled:r.status==='cancelled',measured:r.measured,source:r.measured?(source?.host||"gtfs-rt"):"schedule",
    poststadionHistory:r.history?{...r.history,expiresAt:(now+300)*1000}:null}))
}
async function trip(env,day,tid){
  const row=(await asset(env,'trip'+(Number(tid)%128)))[tid]
  if(!row)return json({error:'trip'},404)
  const [shape,items]=row,base=start(day)
  const stopovers=items.map(([seq,s,dep,arr,name,lat,lon])=>({stop:stop(s.split(':')[2],[name,lat,lon]),plannedDeparture:iso(base+dep),plannedArrival:iso(base+arr)}))
  let coords
  if(shape)coords=(await asset(env,'shape'+(Number(shape)%128)))[shape]
  const response=json({trip:{stopovers,polyline:coords?{type:'LineString',coordinates:coords}:null}})
  response.headers.set('cache-control','public, max-age=300')
  return response
}
// BVG sends the time offsets and predicted positions in parallel arrays.
// Avoid forwarding full stop objects repeated for every frame.
export function compactMovement({tripId,line,direction,location,frames,polyline}){
  const points=polyline?.features
  const timed=Array.isArray(frames)&&frames.length===points?.length
    ? frames.map(({t},i)=>{
        const geometry=points[i]?.geometry
        if(geometry?.type!=='Point'||!Array.isArray(geometry.coordinates))return null
        const [longitude,latitude]=geometry.coordinates
        return {t,latitude,longitude}
      }).filter(Boolean)
    : []
  return {tripId,line,direction,location,frames:timed}
}
async function radar(path,q){
  const upstream=new URL('https://v6.bvg.transport.rest/')
  if(path==='/radar'){
    upstream.pathname='/radar'
    for(const key of ['north','south','east','west']){
      const n=Number(q.get(key))
      if(!Number.isFinite(n)||(['north','south'].includes(key)?n<52.2||n>52.8:n<12.9||n>13.95))return json({},400)
      upstream.searchParams.set(key,String(n))
    }
    for(const [k,v] of Object.entries({results:256,duration:60,frames:6,polylines:true}))upstream.searchParams.set(k,v)
  }else{
    upstream.pathname='/trips/'+encodeURIComponent(decodeURIComponent(path.slice('/radar-trip/'.length)))
    upstream.search='?polyline=true&stopovers=true'
  }
  const res=await fetch(upstream,{signal:AbortSignal.timeout(18000),redirect:'manual',cf:{cacheTtl:15,cacheEverything:true}})
  if(!res.ok)return json({error:'Radar unavailable'},502)
  const data=await res.json()
  if(path!=='/radar')return json(data)
  const age=Math.max(0,Number(res.headers.get('age'))||0)*1000
  return json({movements:data.movements.map(compactMovement),age,realtimeDataUpdatedAt:data.realtimeDataUpdatedAt})
}
async function handle(request,env){
  const url=new URL(request.url),q=url.searchParams,path=url.pathname.replace(/^\/api\//,'/')
  if(path==='/favorites'||path==='/favorites/config')return favorites(request,env,()=>asset(env,'stations'))
  if(request.method!=='GET')return json({},405)
  if(path==='/display')return display(request,env,q,board,locations)
  const now=Math.floor(Date.now()/1000)
  if(path==='/stop-times')return json(await stopTimes(q.get('provider'),q.get('id')))
  if(path==='/version')return env.ASSETS.fetch('https://static.local/version.json')
  if(path==='/health'){
    const h=await env.DB.prepare(`SELECT day,polls,errors,last_ok,feed_at,trips,updates,last_error FROM ${table(env,"health")} ORDER BY day DESC LIMIT 1`).first()
    return json({time:now,source:community(env)?"transport.rest":"gtfs-rt",collector:h,sites:Object.keys(sites).length})
  }
  if(path==='/quality'){
    const day=q.get('day')||today(now)
    const rows=(await env.DB.prepare(`SELECT q.*,COUNT(o.trip) observed,SUM(CASE WHEN o.status='live' THEN 1 ELSE 0 END) live,
      SUM(CASE WHEN o.status='stale' THEN 1 ELSE 0 END) stale,SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END) cancelled
      FROM quality q LEFT JOIN ${table(env,"observation")} o ON q.day=o.day AND q.station=o.station AND q.line=o.line AND q.direction=o.direction
      WHERE q.day=? GROUP BY q.station,q.line,q.direction`).bind(day).all()).results
    return json(q.has("day")?rows:rows.filter(r=>sites[r.station]?.lines.includes(r.line)))
  }
  if(['/pilot','/locations','/locations/nearby'].includes(path))return locations(env,path,q)
  const s=path.match(/^\/stops\/(\d{9})\/departures$/)
  if(s){
    const issues=[]
    const departures=await board(env,s[1],now,Math.min(180,Math.max(1,Number(q.get('duration'))||60)),issues)
    return json({departures,issues})
  }
  const t=path.match(/^\/trips\/(\d{8})_(\d{1,15})$/)
  if(t)return trip(env,t[1],t[2])
  if(path==='/radar'||path.startsWith('/radar-trip/'))return radar(path,q)
  return json({error:'Not found'},404)
}
export default {
  async fetch(req,env){try{return await handle(req,env)}catch(e){console.error(e.message);return json({error:'Service unavailable'},503)}},
  scheduled(event,env,ctx){
    ctx.waitUntil(collect(env))
    if(new Date(event.scheduledTime).getUTCMinutes()===0)
      ctx.waitUntil(env.DB.prepare('DELETE FROM display_cancel WHERE expires<?').bind(Math.floor(event.scheduledTime/1000)).run())
  }
}
