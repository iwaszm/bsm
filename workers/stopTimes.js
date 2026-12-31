import {fresh} from './core.js'
const hosts={vbb:'v6.vbb.transport.rest',bvg:'v6.bvg.transport.rest'}
export async function stopTimes(provider,id){
  if(!Object.hasOwn(hosts,provider)||!/^\d+(?:\|\d+){4}$/.test(id))return null
  try{
    const url='https://'+hosts[provider]+'/trips/'+encodeURIComponent(id)+'?stopovers=true&polyline=false&remarks=false&pretty=false'
    const res=await fetch(url,{signal:AbortSignal.timeout(6000),redirect:'manual',
      headers:{'User-Agent':'BerlinStationMonitor/1 (+https://github.com/iwaszm/bsm)'},
      cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':20,'400-599':0}}})
    if(!res.ok)return {issue:'http-'+res.status}
    const data=await res.json(),at=Number(data.realtimeDataUpdatedAt)
    const now=Math.floor(Date.now()/1000)
    if(!fresh(at,now))return {issue:'timestamp',age:now-at}
    if(!Array.isArray(data.trip?.stopovers))return {issue:'missing'}
    const stops=data.trip.stopovers.filter(s=>s.stop&&!s.cancelled).map(s=>{
      const ids=[s.stop.ids?.ifopt?.split(':')[2],s.stop.station?.id,s.stop.id]
      const result={ids:[...new Set(ids.filter(Boolean))]}
      for(const field of ['Arrival','Departure']){
        const name=field.toLowerCase(),plan='planned'+field
        if(!Number.isFinite(Date.parse(s[plan]))||!Number.isFinite(Date.parse(s[name])))continue
        result[plan]=s[plan]
        result[name]=s[name]
      }
      return result
    })
    return {at,stops}
  }catch(e){return {issue:e.name}}
}
