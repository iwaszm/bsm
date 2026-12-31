import test from 'node:test'
import assert from 'node:assert/strict'
import {match,departures} from '../workers/community.js'
import {events} from '../workers/core.js'
const sid='900002256'
const stop='de:11000:900002256::1'
const row={line:'142',product:'bus',planned:1000,head:'S Ostbahnhof',key:'d_1',seq:8,stop}
const iso=t=>new Date(t*1000).toISOString()
const item={line:{name:'142',product:'bus'},direction:'S Ostbahnhof via S+U Hauptbahnhof',plannedWhen:iso(1000),when:iso(940),delay:-60}
const map=(items,rows=[row])=>match(rows,sid,{at:1012,items}).d_1_8
test('planned trip, direction, mode and station must agree',()=>{
 assert.deepEqual(map([item]),[1012,-60,940,0])
 for(const change of [{direction:'Other'},{stop:{station:{id:'other'}}},{plannedWhen:iso(1060)},{line:{name:'142',product:'tram'}}])
   assert.equal(map([{...item,...change}]),undefined)
 assert.equal(map([item,item]),undefined)
 assert.equal(map([item],[row,{...row,key:'d_2'}]),undefined)
})
test('unconfirmed timing is not punctual, explicit zero and cancellation survive',()=>{
 assert.equal(map([{...item,delay:null}]),undefined)
 assert.equal(map([{...item,delay:0,when:iso(1000)}])[1],0)
 assert.equal(map([{...item,cancelled:true,when:null}])[3],1)
})
test('community query rejects old board, maps S Lichtenrade and tries other host',async t=>{
 const urls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   urls.push(url)
   return Response.json({realtimeDataUpdatedAt:urls.length===1?909:910,departures:[item]})
 })
 const source=await departures('900074701',60,()=>1000)
 assert.equal(source.host,'v6.bvg.transport.rest')
 assert.ok(urls.every(x=>x.includes('/900074201/')&&!x.includes('accessId')))
})
test('early bus remains in the history window after leaving the display',()=>{
 const rows=back=>events([[1000,'s','1',8,stop,'r','S Ostbahnhof','0','']],[{base:0,day:'d',services:new Set(['s'])}],{r:['142','bus']},{d_1_8:map([item])},1019,120,back)
 assert.equal(rows(60).length,0)
 assert.equal(rows(120)[0].delay,-60)
})
