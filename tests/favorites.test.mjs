import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {favorites} from '../workers/favorites.js'
import {addDefaults,initialState,reconcile,migratePresets} from '../web/js/favorites.js'
const db = new DatabaseSync(':memory:')
test('pilot changes keep personal choices, dismissed presets and statistics intact',()=>{
  const pilot=Object.entries(JSON.parse(readFileSync('config/stations.json','utf8'))).map(([id,s])=>({id,...s}))
  const list=[{id:'900175559',name:'Mine'},{id:'900120523',name:'Old personal'},
    {id:'900093252',preset:true},{id:'900171526',preset:true}]
  assert.equal(migratePresets(list,[]),list)
  const next=migratePresets(list,pilot)
  assert.deepEqual(next.map(s=>s.id),['900175559','900120523','900095154'])
  assert.equal(next[0],list[0])
  assert.equal(next[2].preset,true)
  assert.deepEqual(initialState(next),initialState(list))
  assert.deepEqual(migratePresets(next,pilot),next)
})
db.exec(readFileSync('db/favorites.sql','utf8'))
const origin='http://127.0.0.1:3000'
const env={FAVORITE_ORIGIN:origin,DB:{prepare:q=>({bind:(...args)=>()=>db.prepare(q).run(...args)}),batch:ops=>ops.forEach(fn=>fn())}}
const stationId='900002256',token='a'.repeat(32),now=1800000000
const stations=()=>({[stationId]:true})
const call=(data={},cfg=env,time=now,src=origin)=>favorites(new Request(origin+'/api/favorites',{
  method:'POST',headers:{origin:src,'content-type':'application/json'},
  body:JSON.stringify({stationId,token,revision:1,active:true,sentAt:now,...data})
}),cfg,stations,time)
const count=()=>db.prepare('SELECT favorites FROM favorite_counts').get()?.favorites||0
test('duplicate, out-of-order, withdrawal and expiry',async()=>{
  for(const payload of [{},{},{token:'b'.repeat(32)}])assert.equal((await call(payload)).status,204)
  assert.equal(count(),2)
  await call({revision:2,active:false})
  await call()
  assert.equal(count(),1)
  await call({revision:3})
  assert.equal(count(),2)
  const later=now+86401
  await call({revision:4,active:false,sentAt:later},env,later)
  assert.equal(count(),1)
  assert.equal((await call({},env,later)).status,400)
  await call({revision:2,active:false,token:'b'.repeat(32),sentAt:later},env,later)
  assert.equal(count(),0)
  assert.ok(!JSON.stringify(db.prepare('select * from favorite_state').all()).includes(token))
})
test('no public writes, bad station, origin, oversize or tracking fields',async()=>{
  assert.equal((await call({},{})).status,404)
  assert.equal((await call({},env,now,'https://other.invalid')).status,403)
  assert.equal((await call({stationId:'999999999'})).status,422)
  assert.equal((await call({token:'x'.repeat(900)})).status,413)
  assert.equal((await call({gps:[1,2]})).status,400)
  assert.equal((await call({},{...env,FAVORITE_PAUSED:'1'})).status,503)
  assert.equal((await call({active:false},{...env,FAVORITE_PAUSED:'1'})).status,204)
  const prod=await favorites(new Request('https://bsm-berlin26.vercel.app/api/favorites/config'),env,stations)
  assert.equal((await prod.json()).enabled,false)
})
test('previous favorites need confirmation, active tokens are independent and durable',()=>{
  const old=[{id:stationId}],all=old.concat({id:'900100003'})
  const state=initialState(old)
  reconcile(state,all)
  assert.equal(state.entries[stationId],undefined)
  state.enabled=false
  reconcile(state,all)
  state.enabled=true
  reconcile(state,all)
  assert.equal(state.entries[stationId],undefined)
  state.legacy=[]
  reconcile(state,all)
  assert.notEqual(state.entries[stationId].token,state.entries['900100003'].token)
  reconcile(state,all)
  assert.equal(state.entries[stationId].revision,1)
  reconcile(state,[])
  assert.equal(state.entries[stationId].active,false)
})
test('write rate is bounded',async()=>{
  let result
  for(let i=0;i<61;i++)result=await call({sentAt:now+120},env,now+120)
  assert.equal(result.status,429)
})

test('defaults preserve manual favorites, never count as user demand or trigger migration',()=>{
  const existing={id:stationId,name:'Mine'}
  const list=[existing]
  const pilot=[{id:stationId},{id:'900100003'}]
  addDefaults(list,pilot)
  addDefaults(list,pilot)
  assert.equal(list.length,2)
  assert.equal(list[0],existing)
  assert.equal(list[1].preset,true)
  const state=initialState(list)
  assert.deepEqual(state.legacy,[stationId])
  state.legacy=[]
  reconcile(state,list)
  assert.deepEqual(Object.keys(state.entries),[stationId])
  assert.equal(initialState(list.slice(1)).prompt,false)
})
