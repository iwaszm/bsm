// Local only. Feed the Worker static schedules and an empty real-time store.
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import api,{board} from '../workers/index.js'
import {display} from '../workers/display.js'
import {asset} from '../workers/data.js'

const db=new DatabaseSync(':memory:')
db.exec(await readFile('db/display.sql','utf8'))
db.exec(await readFile('db/schema.sql','utf8'))
let queries=0
const env={
  ASSETS:{fetch:async url=>new Response(await readFile('assets'+new URL(url).pathname))},
  DB:{prepare:q=>({bind:(...args)=>({all:()=>{
    queries++
    return {results:db.prepare(q).all(...args)}
  }})})},
  LIVE:{get:async()=>null}
}
const ids=Object.keys(await asset(env,'stations')).slice(0,10)
const same=Array(10).fill('900002256')
for(const group of [same,same,ids,ids]){
  queries=0
  const begin=performance.now(),cpu=process.cpuUsage()
  const sizes=await Promise.all(group.map(async station=>{
    const req=new Request('https://localhost/display?station='+station+'&format=json')
    const res=await api.fetch(req,env)
    assert.equal(res.status,200)
    return (await res.arrayBuffer()).byteLength
  }))
  const elapsed=performance.now()-begin
  const {user,system}=process.cpuUsage(cpu)
  console.log({screens:group.length,stations:new Set(group).size,queries,wallMs:Math.round(elapsed),
    nodeCpuMs:(user+system)/1000,totalBytes:sizes.reduce((a,b)=>a+b,0)})
  assert.ok(queries>=group.length && queries<=group.length*4)
}

// Simulate a full Berlin day with one HTML/JSON request per minute.
for(const hours of ['', '&from=06:00&to=23:00']){
  queries=0
  const req=new Request('https://localhost/display?station=900002256&format=json'+hours)
  const q=new URL(req.url).searchParams
  const start=Date.parse('2027-01-02T00:00:00+01:00')
  let bytes=0,activeMinutes=0
  for(let minute=0;minute<1440;minute++){
    const now=start+minute*60000
    // A sleeping browser does not poll the server.
    if(hours&&(minute<360||minute>=1380))continue
    const res=await display(req,env,q,board,null,()=>now)
    assert.equal(res.status,200)
    const text=await res.text()
    bytes+=Buffer.byteLength(text)
    const {rows,active}=JSON.parse(text)
    assert.ok(active)
    assert.ok(rows.every(r=>Date.parse(r.plannedWhen)>=now-60000))
    activeMinutes++
  }
  assert.equal(activeMinutes,hours?1020:1440)
  assert.ok(queries>=activeMinutes&&queries<=4*activeMinutes)
  console.log({activeMinutes,queries,bytes})
}
