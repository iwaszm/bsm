import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFile} from 'node:fs/promises'
import {displayRows,renderRows,running} from '../web/js/displayRows.js'
import {retainCancelled} from '../workers/displayCancel.js'
import {preferences,display} from '../workers/display.js'
import api from '../workers/index.js'

const sql=await readFile('db/display.sql','utf8')
function database(){
  const db=new DatabaseSync(':memory:')
  db.exec(sql)
  return {prepare:q=>({bind:(...args)=>({
    all:()=>({results:db.prepare(q).all(...args)}),run:()=>db.prepare(q).run(...args)
  })}),batch:s=>s.map(x=>x.run())}
}
const row={tripId:'20270102_5',seq:7,plannedWhen:new Date(1600000).toISOString(),
  when:new Date(1600000).toISOString(),delay:null,line:{name:'123',product:'bus'},direction:'<West>'}
test('cancelled call survives refresh and is only superseded by newer live data',async()=>{
  const db=database()
  async function get(changes={},now=1000){
    const rows=[{...row,...changes}]
    await retainCancelled(db,'900002256',rows,now)
    return displayRows(rows,now*1000)[0]?.state
  }
  assert.equal(await get({cancelled:true,measured:1000}),'cancel')
  assert.equal(await get({},1090),'cancel')
  assert.equal(await get({},1091),'pending')
  assert.equal(await get({seq:8},1091),'plan')
  assert.equal(await get({delay:0,measured:999},1091),'pending')
  assert.equal(await get({delay:0,measured:1092},1092),'live')
  assert.equal(await get({},1093),'plan')
  assert.equal(await get({},1631),undefined)
})
test('real time, delayed sorting, zero delay, offline and escaping',()=>{
  const late={...row,delay:180,measured:1000,when:new Date(1780000).toISOString()}
  const other={...row,tripId:'a',measured:1000,delay:0}
  assert.deepEqual(displayRows([late,other],1090000).map(x=>x.tripId),['a',row.tripId])
  assert.equal(displayRows([late],1091000)[0].state,'plan')
  assert.match(renderRows([other],1090000,true),/8<span class="time-unit"> min/)
  assert.doesNotMatch(renderRows([other],1090000),/8 min|<West>/)
  assert.match(renderRows([other],1090000),/&lt;West&gt;/)
})
test('Berlin time windows across midnight and both DST transitions',()=>{
  const r=(from,to,iso)=>running({from,to},Date.parse(iso))
  assert.ok(r('22:00','06:00','2027-01-02T00:00Z'))
  assert.ok(!r('22:00','06:00','2027-01-02T05:00Z'))
  assert.ok(r('03:00','04:00','2027-03-28T01:00Z'))
  for(const hour of ['00','01'])assert.ok(r('02:00','03:00','2027-10-31T'+hour+':30Z'))
})
test('settings precedence, safe defaults and independent styles',()=>{
  const p=preferences(new URLSearchParams('theme=bsm&from=25:00&to=04:30'),'bsm_display=mode=lite&theme=kindle&station=900002256')
  assert.deepEqual(p,{theme:'bsm',mode:'lite',station:'900002256',sleep:'black',from:'',to:'04:30'})
})
const env={DB:database(),ASSETS:{fetch:async url=>new Response(await readFile('assets'+new URL(url).pathname))}}
test('default status dots and original VRR formatting',()=>{
  const dep={...row,measured:1000,delay:-180,when:new Date(1420000).toISOString(),
    line:{name:'142',product:'bus'},direction:'U Leopoldplatz via Amrumer Str.',
    poststadionHistory:{sampleCount:3,averageDelayMin:5,expiresAt:1700000}}
  const kindle=renderRows([dep],1000000,true,'kindle','900002256')
  assert.match(kindle,/platform-two">2/)
  assert.match(kindle,/class="delay">\(-3\)/)
  assert.match(kindle,/time-number">7/)
  assert.doesNotMatch(kindle,/>In</)
  assert.equal(preferences(new URLSearchParams('theme=kindle_vrr'),'').theme,'kindle')
  assert.match(kindle,/U Leopoldplatz<span class="history-badge">\[avg. \+5\]/)
  assert.match(kindle,/title="Filtern: 142 → U Leopoldplatz via Amrumer Str\."/)
  assert.doesNotMatch(kindle.replace(/<[^>]*>/g,''),/via Amrumer|Nur Fahrplan|Live/)
  for(const [delay,color] of [[0,'green'],[1,'orange'],[300,'red'],[null,'static']]){
    const card=renderRows([{...dep,delay}],1000000,true)
    assert.ok(card.includes('status-dot status-'+color))
    assert.match(card,/class="bus-card product-bus/)
  }
})
test('real Worker routes support search and HTML without JavaScript',async()=>{
  const get=path=>api.fetch(new Request('https://localhost/display?'+path),env)
  assert.match(await (await get('search=1&query=Poststadion')).text(),/900002256/)
  assert.match(await (await get('station=bad')).text(),/Unbekannte/)
  assert.match(await (await get('station=90016073&settings=1')).text(),/Münsterlandplatz/)
  const res=await get('station=900002256&mode=lite')
  assert.match(res.headers.get('set-cookie'),/station=900002256/)
  const page=await res.text()
  assert.match(page,/http-equiv="refresh"/)
  assert.doesNotMatch(page,/type="module"|Daten nicht verfügbar/)
  assert.match(page,/Poststadion/)
})
test('paused board skips the upstream entirely',async()=>{
  const q=new URLSearchParams('station=900002256&from=02:00&to=02:01')
  const hour=new Date().toLocaleString('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit'})
  if(hour==='02'){q.set('from','03:00');q.set('to','03:01')}
  let calls=0
  const resp=await display(new Request('http://localhost/display'),env,q,()=>{calls++;return []})
  assert.match(await resp.text(),/board sleep/)
  assert.equal(calls,0)
})
