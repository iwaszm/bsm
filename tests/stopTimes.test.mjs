import test from 'node:test'
import assert from 'node:assert/strict'
import {withPredictions,formatStopTime,boardTime} from '../web/js/stopTimes.js'
test('board switches from Berlin time to whole minutes strictly below ten minutes',()=>{
 const now=Date.parse('2026-12-31T22:50:00Z')
 const display=ms=>boardTime(new Date(now+ms).toISOString(),now)
 assert.deepEqual(display(600000),{value:'00:00',countdown:false})
 assert.deepEqual(display(599999),{value:9,countdown:true})
 assert.deepEqual(display(180000),{value:3,countdown:true})
 assert.deepEqual(display(59000),{value:0,countdown:true})
 assert.deepEqual(display(-10000),{value:0,countdown:true})
})
import {stopTimes} from '../workers/stopTimes.js'
const at=Math.floor(Date.now()/1000)
const clock=t=>new Date(t).toISOString().slice(11,16)
const iso=m=>'2026-12-31T12:'+m+':00Z'
const row=m=>({stop:{id:'900002256'},plannedDeparture:iso(m),plannedArrival:iso(m)})
test('stop times pair the correct event with the GTFS clock and expire after 90s',async t=>{
  const data={realtimeDataUpdatedAt:at,trip:{stopovers:[
    {stop:{ids:{ifopt:'de:11000:900002256::1'}},plannedDeparture:iso(30),departure:iso(33)},
    {stop:{id:'900002256'},plannedArrival:iso(35),arrival:iso(34)},
    {stop:{id:'900002256'},plannedDeparture:iso(40),departure:iso(48),cancelled:true}
  ]}}
  t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.startsWith('https://v6.vbb.transport.rest/trips/'))
    return Response.json(data)
  })
  const id='1|29140|14|86|31122026'
  assert.equal(await stopTimes('other',id),null)
  const detail=await stopTimes('vbb',id)
  const labels=age=>withPredictions([row(30),row(35),row(40)],detail,null,at+age).map(s=>formatStopTime(s,clock))
  assert.deepEqual(labels(90),['12:30 (+3)','12:35 (-1)','12:40'])
  assert.deepEqual(labels(91),['12:30','12:35','12:40'])
})
test('card prediction only applies to the matching departure, punctual times appear once',()=>{
 const dep={measured:at,stationId:'900002256',plannedWhen:iso(30),when:iso(31),delay:60}
 const display=()=>withPredictions([row(30),row(35)],null,dep,at).map(s=>formatStopTime(s,clock))
 assert.deepEqual(display(),['12:30 (+1)','12:35'])
 dep.when=iso(30)
 assert.deepEqual(display(),['12:30','12:35'])
})
test('signed stop delays across midnight and missing estimates',()=>{
 const plannedArrival='2026-12-31T23:59:00Z'
 const display=arrival=>formatStopTime({plannedArrival,arrival},clock)
 assert.equal(display('2027-01-01T00:02:00Z'),'23:59 (+3)')
 assert.equal(display('2026-12-31T23:58:30Z'),'23:59 (-1)')
 assert.equal(display(null),'23:59')
})
