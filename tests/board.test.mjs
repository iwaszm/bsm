import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import {start,shift,events,estimate,fresh,near,active} from '../workers/core.js'
import {decodeFeed} from '../workers/feed.js'
import {sample,sites,asset,collect} from '../workers/data.js'
import api,{board} from '../workers/index.js'
const db=new DatabaseSync(':memory:')
db.exec(await readFile('db/schema.sql','utf8'))
function bind(stmt,args=[]){
  return {bind:(...v)=>bind(stmt,v),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)}
}
const env={DB:{prepare:q=>bind(db.prepare(q)),batch:qs=>qs.map(q=>q.run())},LIVE:{get:async()=>null},
  ASSETS:{fetch:async url=>new Response(await readFile('assets'+new URL(url).pathname))}}
test('Berlin dates, calendar exceptions and service days',()=>{
 assert.equal(shift('20270101',-1),'20261231')
 assert.equal(start('20270328')-start('20270327'),23*3600)
 assert.equal(start('20271031')-start('20271030'),25*3600)
 assert.equal(active(['20270101','20271231','1111111',{20270105:2}],'20270105'),false)
 assert.equal(new Date((start('20270105')+90000)*1000).toISOString(),'2027-01-06T00:00:00.000Z')
})
test('90s freshness and near window',()=>{
 assert.ok(fresh(910,1000)&&!fresh(909,1000)&&!fresh(null,1000))
 assert.ok(near(940,1000)&&near(1120,1000)&&!near(1121,1000))
})
test('weighted reference needs two different days and skips Sunday',()=>{
 assert.equal(estimate('20270111',{20270110:300,20270104:150}),null)
 assert.deepEqual(estimate('20270111',{20270109:60,20270104:180}),{sampleCount:2,averageDelayMin:2})
})
test('zero delay is distinct from missing data, cancellation and mismatch',()=>{
 const get=u=>events([[1000,'1','2',3,'s','r','dest','0','']], [{base:0,day:'d',services:new Set(['1'])}],{r:['142','bus']},{d_2_3:u},1000,120)[0]
 assert.equal(get([910,0,1000,0]).delay,0)
 assert.equal(get([909,0,1000,0]).delay,null)
 assert.equal(get([910,null,null,1]).status,'cancelled')
 assert.equal(get([910,30,1100,0]).status,'mismatch')
 assert.equal(get().delay,null)
})
test('12 sites and five transit modes, trips and search',async()=>{
 const stations=await asset(env,'stations')
 assert.equal(new Set(Object.values(sites).map(s=>s.district)).size,12)
 const now=start('20270105')+28800
 const results=await board(env,'900002256',now,60)
 assert.ok(results.some(r=>r.line.name==='142'))
 const get=async path=>(await api.fetch(new Request('https://test/api/'+path),env)).json()
 assert.ok((await get('trips/'+results[0].tripId)).trip.stopovers.length>1)
 assert.equal((await get('locations?query=poststadion'))[0].id,'900002256')
 const modes=new Set()
 for(const id of ['900002256','900003201','900100003','900078101']){
  assert.ok(stations[id])
  for(const d of await board(env,id,now,120))modes.add(d.line.product)
 }
 assert.equal(modes.size,5)
})
test('same snapshot twice does not duplicate a station observation',async()=>{
 const feed={byStop:{},cancelled:{}},now=start('20270105')+8*3600+2*60
 await sample(env,feed,now)
 const count=()=>db.prepare('SELECT count(*) n FROM observation').get().n
 const n=count();assert.ok(n>0)
 await sample(env,feed,now)
 assert.equal(count(),n)
 assert.equal(db.prepare("SELECT COUNT(DISTINCT station) n FROM quality WHERE line='123'").get().n,2)
})
if(process.env.SNAPSHOT)test('VBB snapshot',async()=>{
 const feed=decodeFeed(gunzipSync(await readFile(process.env.SNAPSHOT)),sites)
 assert.ok(feed.trips>0)
 await sample(env,feed,feed.at)
 console.log(feed.trips,feed.updates,db.prepare('SELECT status,COUNT(*) n FROM observation GROUP BY status').all())
})

test('collector records failed upstream calls',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}))
  t.mock.method(console,'error',()=>{})
  await collect(env,1798649489)
  assert.equal(db.prepare('select errors from health').get().errors,1)
})
if(process.env.SNAPSHOT)test('end to end collection with gzip and D1',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(await readFile(process.env.SNAPSHOT)))
  const objects=new Map()
  await collect({...env,LIVE:{put:async(k,v)=>objects.set(k,v)}},1798649490)
  assert.equal(objects.size,9)
  assert.equal(db.prepare('select last_ok from health').get().last_ok,1798649490)
})

test('community collector saves only its own near-stop samples, without R2',async t=>{
  db.exec(await readFile('db/community.sql','utf8'))
  const day=start('20270105'),morning=day+28800
  const dep=(await board(env,'900002256',morning,60)).find(d=>d.line.name==='142')
  const now=Date.parse(dep.plannedWhen)/1000
  t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.includes('transport.rest'))
    return Response.json({realtimeDataUpdatedAt:now-10,departures:[{...dep,
      stop:{station:{id:'900002256'}},when:dep.plannedWhen,delay:0}]})
  })
  const local={...env,REALTIME_SOURCE:'community'}
  await collect(local,now,()=>now)
  await collect(local,now,()=>now)
  assert.equal(db.prepare("select count(*) n from community_observation where status='live' and station='900002256' and delay=0").get().n,1)
  assert.equal(db.prepare("select polls from community_health").get().polls,2)
})

test('pilot assets, districts and documented selection agree',async()=>{
 const pilot=await asset(env,'pilot')
 assert.deepEqual(Object.keys(pilot).sort(),Object.keys(sites).sort())
 assert.equal(pilot['900074701'],undefined)
 assert.deepEqual(sites['900067458'].lines,['283'])
 const routes=await asset(env,'routes')
 assert.equal(new Set(Object.values(sites).map(s=>s.district)).size,12)
 const rows=(await readFile('docs/haltestellen-2027-01.csv','utf8')).trim().split(/\r?\n/).slice(1).map(l=>l.split(';')).filter(r=>r[0]==='aktiv')
 assert.equal(rows.length,13)
 let total=0
 const cal=await asset(env,'calendar')
 for(const [id,site] of Object.entries(sites)){
   const entries=rows.filter(r=>r[2]===id)
   assert.deepEqual(entries.map(r=>r[6]).sort(),[...site.lines].sort())
   assert.deepEqual([...new Set(pilot[id].map(v=>routes[v[5]][0]))].sort(),[...site.lines].sort())
   for(const row of entries){
     assert.deepEqual([row[1],row[3]],[site.district,site.name])
     let n=0,exact=0
     for(let day=4;day<=8;day++){
       const prev=new Map()
       for(const [sec,svc,,,,route,,dir] of pilot[id]){
         if(sec<21600||sec>=72000||routes[route][0]!==row[6]||!active(cal[svc],'2027010'+day))continue
         if(sec-prev.get(dir)===1200)exact++
         prev.set(dir,sec)
         n++
       }
       assert.equal(prev.size,2)
     }
     assert.deepEqual([n,n-10,exact],row.slice(7,10).map(Number))
     if(id!=='900002256')assert.ok(exact/(n-10)>=0.9)
     total+=n
   }
 }
 assert.equal(total,5450)
 assert.ok(pilot['900067458'].every(row=>routes[row[5]][0]==='283'))
 assert.equal(new Set(pilot['900067458'].map(row=>row[7])).size,2)
})
