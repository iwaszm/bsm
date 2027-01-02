import {asset} from './data.js'
import {calendarDays,today} from './core.js'

// Deployment assets are immutable. Never share in-flight I/O, predictions or settings.
const schedules=new WeakMap()
export async function displaySchedule(env,sid,now){
  const day=today(now)
  let cache=schedules.get(env.ASSETS)
  if(cache?.day!==day){
    const [calendar,routes]=await Promise.all([asset(env,'calendar'),asset(env,'routes')])
    cache={day,days:calendarDays(calendar,now),routes,stations:new Map(),count:0}
    schedules.set(env.ASSETS,cache)
  }
  let schedule=cache.stations.get(sid)
  if(!schedule){
    const shard=await asset(env,'board'+(Number(sid)%512))
    schedule=shard[sid]
    if(schedule && schedule.length<=30000){
      while(cache.stations.size>=12||cache.count+schedule.length>30000){
        const oldest=cache.stations.keys().next().value
        cache.count-=cache.stations.get(oldest).length
        cache.stations.delete(oldest)
      }
      if(!cache.stations.has(sid)){
        cache.stations.set(sid,schedule)
        cache.count+=schedule.length
      }
    }
  }
  return {schedule,days:cache.days,routes:cache.routes}
}
