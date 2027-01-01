const berlinTime = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit'
})

export function boardTime(iso, nowMs) {
  const at = Date.parse(iso)
  if (!Number.isFinite(at)) return {value:'–', countdown:false}
  const minutes = Math.floor((at - nowMs) / 60000)
  return minutes < 10
    ? {value:Math.max(0, minutes), countdown:true}
    : {value:berlinTime.format(at), countdown:false}
}

// Stop IDs can refer to a platform or its parent. Also require the scheduled
// timestamp, since a trip can visit the same station more than once.
export function withPredictions(stops,details,dep,now){
  const fresh=at=>Number.isFinite(at)&&now>=at&&now-at<=90
  const byTime=new Map()
  if(details&&fresh(details.at)){
    for(const s of details.stops){
      for(const field of ['departure','arrival']){
        const planned=Date.parse(s[field==='departure'?'plannedDeparture':'plannedArrival'])
        if(!Number.isFinite(planned)||!s[field])continue
        for(const id of s.ids){
          const key=id+'|'+field+'|'+planned
          byTime.set(key,byTime.has(key)?null:s[field])
        }
      }
    }
  }
  return stops.map(s=>{
    const id=s.stop.id
    const planned=Date.parse(s.plannedDeparture)
    const board=dep&&dep.stationId===id&&Date.parse(dep.plannedWhen)===planned&&
      dep.delay!=null&&fresh(dep.measured)?dep.when:null
    return {...s,departure:byTime.get(id+'|departure|'+planned)||board,
      arrival:byTime.get(id+'|arrival|'+Date.parse(s.plannedArrival))||null}
  })
}

export function formatStopTime(stop,format){
  const departure=stop.departure&&stop.plannedDeparture
  const plan=departure||stop.plannedArrival||stop.plannedDeparture
  if(!plan)return ''
  const actual=departure?stop.departure:stop.arrival
  const scheduled=format(plan)
  const delta=Date.parse(actual)-Date.parse(plan)
  const minutes=Math.sign(delta)*Math.round(Math.abs(delta)/60000)
  return minutes ? scheduled+' ('+(minutes>0?'+':'')+minutes+')' : scheduled
}
