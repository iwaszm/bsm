import {chromium,expect} from '@playwright/test'
import {getPlatformProxy} from 'wrangler'
import {readFile} from 'node:fs/promises'
import api from '../workers/index.js'
import assert from 'node:assert/strict'
const mf=await getPlatformProxy({persist:false,remoteBindings:false})
const origin='http://localhost:3000'
const DB=mf.env.DB
const sql=await readFile('db/favorites.sql','utf8')
for(const part of sql.split(';'))if(part.trim())await DB.prepare(part).run()
const env={DB,FAVORITE_ORIGIN:origin,ASSETS:{fetch:async url=>new Response(await readFile('assets'+new URL(url).pathname))}}
const count=async()=>Number((await DB.prepare('SELECT SUM(favorites) AS n FROM favorite_counts').first()).n)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
const stop={id:'900002256',name:'Poststadion',type:'stop',location:{latitude:52.52,longitude:13.405},lines:['142']}
const pages=[],errors=[],writes=[]
const root=process.env.FAVORITE_WEB||'web'
async function open(previous=false,existing=null){
  const c=existing||await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const p=await c.newPage()
  pages.push(p)
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  await p.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url()),path=url.pathname
    if(url.origin!==origin){
      if(/vue@|leaflet@|axios/.test(path))return r.continue()
      return r.fulfill({body:'',contentType:'text/javascript'})
    }
    if(path.startsWith('/api/favorites')){
      const body=req.postData()
      if(body)writes.push(JSON.parse(body))
      const response=await api.fetch(new Request(url,{method:req.method(),headers:req.headers(),body}),env)
      return r.fulfill({status:response.status,body:await response.text(),contentType:'application/json'})
    }
    if(path==='/api/pilot'||path==='/api/locations')return r.fulfill({json:[stop]})
    if(path.startsWith('/api/'))return r.fulfill({json:{departures:[],movements:[]}})
    return r.fulfill({body:await readFile(root+(path==='/'?'/index.html':path)),contentType:path==='/'?'text/html':'text/javascript'})
  })
  if(previous)await p.addInitScript(s=>{if(!localStorage.bvg_fav_stations)localStorage.bvg_fav_stations=JSON.stringify([s])},stop)
  await p.goto(origin)
  await p.locator('.stops-dashboard-item .star-btn').first().waitFor()
  return p
}
const tick=async n=>expect.poll(count,{timeout:8000}).toBe(n)
try{
  const a=await open(true)
  await a.locator('#keep-local').click()
  assert.equal(writes.length,0)
  await a.locator('.sidebar-footer-toggle').click()
  await a.locator('.favorite-pin').click()
  await expect(a.locator('.main-search-row input')).toHaveValue(/Poststadion/)
  await expect(a.locator('.favorite-pin')).toHaveCount(1)
  await expect(a.locator('.station-pos-marker')).toHaveCount(0)
  await a.waitForTimeout(500)
  const pin=await a.locator('.favorite-pin').boundingBox()
  const panel=await a.locator('.sidebar').boundingBox()
  assert.ok(pin.y>panel.y+panel.height,'favorite hidden behind the departure sheet')
  await a.locator('.settings-btn').click()
  await a.locator('.favorite-actions button').click()
  await a.locator('#include-old').click()
  await tick(1)
  const b=await open()
  await b.locator('.stops-dashboard-item .star-btn').first().click()
  await expect(b.locator('.favorite-pin')).toHaveCount(0)
  await b.reload()
  await expect(b.locator('.stops-tab.active')).toHaveText('Favoriten')
  await expect(b.locator('.stops-tab')).toHaveCount(2)
  await b.locator('.main-search-row input').fill('Poststadion')
  await b.locator('.search-item .star-btn').first().waitFor()
  await expect(b.locator('.favorite-pin')).toHaveCount(0)
  assert.equal(writes.length,1)
  await b.locator('.search-item .star-btn').first().click()
  await tick(2)
  assert.notEqual(writes[0].token,writes[1].token)
  const tab=await open(false,b.context())
  await expect(tab.locator('.favorite-pin')).toHaveCount(1)
  await tab.locator('.stops-dashboard-item .star-btn').first().click()
  await tick(1)
  await expect(b.locator('.favorite-pin')).toHaveCount(0)
  await a.context().setOffline(true)
  await a.waitForFunction(()=>!navigator.onLine)
  await a.locator('#count-favorites').uncheck()
  await a.locator('.settings-content [role=status]').waitFor()
  assert.equal(await count(),1)
  await a.context().setOffline(false)
  await tick(0)
  await expect(a.locator('.favorite-pin')).toHaveCount(1)
  await a.locator('#count-favorites').check()
  await tick(1)
  await a.reload()
  await expect(a.locator('.favorite-pin')).toHaveCount(1)
  await expect(a.locator('#sync-title')).toHaveCount(0)
  await a.locator('.sidebar-footer-toggle').click()
  await a.locator('.favorite-pin').focus()
  await a.keyboard.press('Enter')
  await expect(a.locator('.main-search-row input')).toHaveValue(/Poststadion/)
  await tick(1)
  assert.deepEqual(errors,[])
  console.log('Local D1 and mobile favorites passed: 0 -> 1 -> 2 -> 1 -> 0 -> 1')
} catch(e){
 await pages.at(-1)?.screenshot({path:'reports/favorite-debug.png'})
 console.log('writes',writes.length,'errors',errors)
 throw e
} finally {await browser.close();await mf.dispose()}
