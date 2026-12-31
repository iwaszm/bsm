const dateFmt = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'})
const hourFmt = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',hourCycle:'h23'})
export const today = seconds => dateFmt.format(seconds*1000).replaceAll('-','')
export const midnightUTC = day => Date.UTC(+day.slice(0,4),+day.slice(4,6)-1,+day.slice(6))/1000
export const shift = (day,n) => today(midnightUTC(day)+86400*n)
export const weekday = day => new Date(midnightUTC(day)*1000).getUTCDay()
// GTFS time is measured from local noon minus 12 hours on the service date.
export function start(day) {
  const utc=midnightUTC(day)
  return utc-(Number(hourFmt.format((utc+43200)*1000))-12)*3600
}
export function active(rule,day) {
  if(!rule)return false
  const [first,last,week,extra]=rule
  if(day in extra)return extra[day]===1
  return day>=first && day<=last && week[(weekday(day)+6)%7]==='1'
}
export function calendarDays(cal,now) {
  const current=today(now)
  return [-1,0,1].map(n=>{
    const day=shift(current,n)
    const services=new Set(Object.keys(cal).filter(id=>active(cal[id],day)))
    return {day,base:start(day),services}
  })
}
export const fresh=(at,now)=>Number.isFinite(at)&&at>0&&now>=at&&now-at<=90
export const near=(when,now)=>when>=now-120&&when<=now+120
export function estimate(day,values){
  const dates=[shift(day,weekday(day)===1?-2:-1),... [7,14,21,28].map(n=>shift(day,-n))]
  let count=0,total=0,weight=0
  for(const [i,d] of dates.entries()){
    if(dates.indexOf(d)!==i||!Number.isFinite(values[d]))continue
    const w=[35,35,15,10,5][i]
    count++;weight+=w;total+=values[d]*w
  }
  return count<2?null:{sampleCount:count,averageDelayMin:total/weight/60}
}
export function events(board,days,routes,rt,now,windowSec,lookback=60) {
  const rows=[]
  for(const {day,base,services} of days){
    for(const [sec,service,trip,seq,stop,route,head,direction,platform] of board){
      const planned=base+sec
      if(planned<now-14400||planned>now+windowSec+3600||!services.has(service))continue
      const key=day+'_'+trip
      const u=rt[key+'_'+seq]||rt[key+'_all']
      const match=u && (!u[4]||u[4]===stop) && (!u[5]||u[5]===route)
      const measured=match?u[0]:null
      const cancel=match&&u[3]===1
      const delta=match?u[1]:null
      const timestamp=match?u[2]:null
      const compatible=delta==null||timestamp==null||Math.abs(timestamp-delta-planned)<=1
      const usable=fresh(measured,now)&&compatible&&!cancel
      const delay=usable?(timestamp!=null?timestamp-planned:delta):null
      const when=planned+(delay??0)
      if(when<now-lookback||when>now+windowSec)continue
      const [line,product]=routes[route]
      rows.push({stop,day,trip,seq,planned,minute:Math.floor(sec/60),key,head,direction,platform,line,product,measured,delay,when,
        status:cancel?'cancelled':!compatible?'mismatch':delay!=null?'live':measured?'stale':'missing'})
    }
  }
  return rows.sort((a,b)=>a.when-b.when)
}
