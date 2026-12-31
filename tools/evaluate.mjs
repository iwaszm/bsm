// Input: wrangler d1 execute --json export of the observation table.
import fs from 'node:fs'
import {estimate} from '../workers/core.js'
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''))
const rows=data[0]?.results??data
const groups=new Map(),reports={}
for(const row of rows){
 const {day,station,line,direction,minute,delay,status}=row
 const key=[station,line,direction,minute].join('/')
 const values=groups.get(key)??{}
 groups.set(key,values)
 if(status==='live' && Number.isFinite(delay)){
   ;(values[day]??=[]).push(delay)
 }
}
for(const row of rows){
 const {day,station,line,direction,minute,delay,status}=row
 const r=reports[[station,line,direction].join('/')]??={observed:0,valid:0,compared:0,historyError:0,scheduleError:0,shown:0}
 r.observed++
 if(status!=='live'||!Number.isFinite(delay))continue
 r.valid++
 const values=groups.get([station,line,direction,minute].join('/'))
 const avg=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]))
 const pred=estimate(day,avg)
 if(!pred)continue
 r.compared++
 if(Math.abs(pred.averageDelayMin)>=2)r.shown++
 r.historyError+=Math.abs(delay-pred.averageDelayMin*60)
 r.scheduleError+=Math.abs(delay)
}
for(const r of Object.values(reports)){
 for(const k of ['historyError','scheduleError'])r[k]=r.compared?Math.round(r[k]/r.compared):null
}
console.log(JSON.stringify(reports,null,2))
