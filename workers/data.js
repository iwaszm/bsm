import {stationFeed} from './community.js'
export const community=env=>env.REALTIME_SOURCE==='community'
export const table=(env,name)=>community(env)?'community_'+name:name
import {calendarDays,events,estimate,today,shift,weekday,near} from './core.js'
import {decodeFeed} from './feed.js'
import sites from '../config/stations.json' with {type:'json'}
export {sites}
export async function asset(env,name){
  const res=await env.ASSETS.fetch('https://static.local/'+name+'.bin')
  if(!res.ok)throw Error('schedule unavailable: '+name)
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
export const bucket=sid=>Number(sid)%8
async function publish(env,feed){
  for(let i=0;i<8;i++){
    const slice=Object.fromEntries(Object.entries(feed.byStop).filter(([id])=>bucket(id)===i))
    const body=JSON.stringify({at:feed.at,stops:slice,cancelled:feed.cancelled})
    await env.LIVE.put('rt/'+(Math.floor(feed.at/60)%4)+'/'+i,body)
  }
  await env.LIVE.put('latest',String(feed.at))
}
export async function live(env,sid,now){
  try{
    const at=Number(await (await env.LIVE.get('latest'))?.text())
    if(!at||now-at>150||at>now+15)return {}
    const shard=await (await env.LIVE.get('rt/'+(Math.floor(at/60)%4)+'/'+bucket(sid)))?.json()
    if(shard?.at!==at)return {}
    return {...shard?.cancelled,...shard?.stops[sid]}
  }catch{return {}}
}
export const upsert=`INSERT INTO observation(station,day,trip,seq,line,direction,minute,planned,measured,seen,delay,status)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(station,day,trip,seq) DO UPDATE SET
 measured=excluded.measured,seen=excluded.seen,delay=excluded.delay,status=excluded.status
 WHERE excluded.status='cancelled' OR
 (excluded.status='live' AND excluded.measured>COALESCE(observation.measured,0) AND observation.status!='cancelled')
 OR (observation.status='missing' AND excluded.status='stale')`
export async function sample(env,feed,now){
  const [pilot,cal,routes]=await Promise.all(['pilot','calendar','routes'].map(k=>asset(env,k)))
  const days=calendarDays(cal,now),writes=[]
  const insert=upsert.replaceAll("observation",table(env,"observation"))
  for(const [sid,board] of Object.entries(pilot)){
    const data={...feed.cancelled,...feed.byStop[sid]}
    for(const r of events(board,days,routes,data,now,120,120)){
      if(!near(r.when,now))continue
      writes.push(env.DB.prepare(insert).bind(sid,r.day,r.trip,r.seq,r.line,r.direction,r.minute,r.planned,r.measured,now,r.delay,r.status))
    }
    const daily={}
    for(const [sec,svc,,,,route,,dir] of board){
      if(days[1].services.has(svc)){
        const key=routes[route][0]+'|'+dir
        daily[key]=(daily[key]||0)+1
      }
    }
    const day=days[1].day
    if(!await env.DB.prepare('SELECT 1 FROM quality WHERE day=? AND station=? LIMIT 1').bind(day,sid).first()){
      for(const [key,n] of Object.entries(daily)){
        writes.push(env.DB.prepare('INSERT OR IGNORE INTO quality VALUES (?,?,?,?,?)').bind(day,sid,...key.split('|'),n))
      }
    }
  }
  if(writes.length)await env.DB.batch(writes)
}
export async function collect(env,now=Math.floor(Date.now()/1000),clock=()=>Math.floor(Date.now()/1000)){
  const day=today(now)
  let feed,error
  try{
    if(community(env)){
      const [pilot,cal,routes]=await Promise.all(['pilot','calendar','routes'].map(k=>asset(env,k)))
      feed=await stationFeed(pilot,calendarDays(cal,now),routes,now,clock)
      now=clock()
      await sample(env,feed,now)
      if(feed.failed)error=feed.failed+' community station requests failed'
    }else{
      const res=await fetch('https://production.gtfsrt.vbb.de/data',{headers:{'User-Agent':'BerlinStationMonitor/1 (+https://github.com/iwaszm/bsm)','Accept-Encoding':'gzip'},signal:AbortSignal.timeout(20000)})
      if(!res.ok)throw Error('VBB '+res.status)
      let bytes=new Uint8Array(await res.arrayBuffer())
      if(bytes[0]===31 && bytes[1]===139){
        bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      }
      feed=decodeFeed(bytes,sites)
      if(now-feed.at>150||feed.at>now+60)throw Error('stale feed')
      await sample(env,feed,now)
      await publish(env,feed)
    }
    if(now%3600<120){
      const cutoff=shift(day,-29)
      for(const table of ['observation','health','quality',...(community(env)?['community_observation','community_health']:[])])await env.DB.prepare('DELETE FROM '+table+' WHERE day<?').bind(cutoff).run()
    }
  }catch(e){error=e.message.slice(0,180);console.error(error)}
  await env.DB.prepare(`INSERT INTO ${table(env,"health")} VALUES(?,1,?,?,?,?,?,?)
    ON CONFLICT(day) DO UPDATE SET polls=polls+1, errors=errors+excluded.errors,
    last_ok=COALESCE(excluded.last_ok,last_ok),feed_at=excluded.feed_at,trips=excluded.trips,
    updates=excluded.updates,last_error=excluded.last_error`)
    .bind(day,error?1:0,error?null:now,feed?.at??null,feed?.trips??0,feed?.updates??0,error??null).run()
}
export async function histories(env,sid,rows){
  if(!sites[sid])return
  const days=[...new Set(rows.map(r=>r.day))]
  for(const day of days){
    const relevant=rows.filter(r=>r.day===day&&sites[sid].lines.includes(r.line)&&r.status!=='cancelled')
    if(!relevant.length)continue
    const dates=[weekday(day)===1?-2:-1,-7,-14,-21,-28].map(n=>shift(day,n))
    const {results}=await env.DB.prepare(`SELECT line,direction,minute,day,AVG(delay) delay FROM ${table(env,"observation")}
      WHERE station=? AND status='live' AND day IN (?,?,?,?,?) GROUP BY line,direction,minute,day`).bind(sid,...dates).all()
    for(const r of relevant){
      const values=Object.fromEntries(results.filter(x=>x.line===r.line&&x.direction===r.direction&&x.minute===r.minute).map(x=>[x.day,x.delay]))
      r.history=estimate(day,values)
    }
  }
}
