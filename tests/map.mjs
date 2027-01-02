import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser = await chromium.launch({channel:'msedge',headless:true})
try {
 const page = await browser.newPage()
 const errors=[]
 page.on('pageerror', e=>{errors.push(e);console.log(e.message)})
 page.setDefaultTimeout(12000)
 const location={latitude:52.52,longitude:13.405}
 const stop={id:'900000001',name:'Test',location}
 const when=new Date(Date.now()+300000).toISOString()
 const dep={line:{name:'M5',product:'tram'},direction:'Test',tripId:'a',when,plannedWhen:when}
 const requests=[]
 let radarRequests=0
 let startApp
 const startup=new Promise(resolve=>{startApp=resolve})
 await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), path=url.pathname
    if(path==='/js/main.js')await startup
    if(url.hostname!=='localhost'){
      if(/vue@|leaflet@|axios/.test(path))return r.continue()
      return r.fulfill({body:'',contentType:'text/javascript'})
    }
    if(!path.startsWith('/api/'))return r.fulfill({body:await readFile('web'+(path==='/'?'/index.html':path)),contentType:path==='/'?'text/html':'text/javascript'})
    if(path==='/api/pilot')return r.fulfill({json:[stop]})
    if(path.startsWith('/api/favorites'))return r.fulfill({json:{}})
    if(path.endsWith('/departures'))return r.fulfill({json:{departures:[dep,{...dep,tripId:'b',direction:'B'}]}})
    if(path==='/api/radar'){
      radarRequests++
      const others=['bus','regionalExp','suburban','subway','ferry'].map((product,i)=>({
        tripId:product,line:{name:'L'+i,product},direction:'B',location:{...location,latitude:52.522+i*.001}
      }))
      return r.fulfill({json:{movements:[{...dep,location,frames:[{...location,longitude:13.408,t:10000}]},...others]}})
    }
    requests.push(path)
    if(path.endsWith('/a'))await new Promise(resolve=>setTimeout(resolve,700))
    return r.fulfill({json:{trip:{stopovers:[{stop:{id:'next',location:{latitude:52.516,longitude:13.42},name:path},plannedDeparture:when}],polyline:{type:'LineString',coordinates:[[13.405,52.52],[13.42,52.516]]}}}})
 })
 const loading=page.waitForRequest('**/js/main.js')
 await page.goto('http://localhost/?station=900000001',{waitUntil:'commit'})
 await loading
 try {
   assert.equal(await page.locator('#app[v-cloak]').count(),1)
   assert.equal(await page.locator('.settings-modal:visible').count(),0,'raw dialogs before Vue mounts')
   assert.equal(await page.locator('#app').isVisible(),false)
 } finally { startApp() }
 await page.locator('#app:not([v-cloak])').waitFor()
 const marker=page.locator('.vehicle-marker-wrapper').filter({has:page.locator('.marker-tram')})
 await marker.waitFor()
 assert.equal(await page.locator('#map path[stroke-dasharray]').count(),0)
 const x=(await marker.boundingBox()).x
 const cards=page.locator('.bus-card .card-header')
 const badges=cards.locator('.line-badge')
 await badges.first().click()
 assert.equal(await cards.count(),1)
 assert.equal(await page.locator('.vehicle-icon').count(),1)
 assert.equal(await marker.count(),1)
 assert.equal(await page.locator('.stopover-container').count(),0)
 await badges.first().click()
 assert.equal(await cards.count(),2)
 assert.equal(await page.locator('.vehicle-icon').count(),6)
 await cards.first().click()
 await cards.nth(1).click()
 await page.waitForTimeout(1000)
 assert.ok((await marker.boundingBox()).x>x+1)
 assert.deepEqual(await page.locator('.route-stop-label').allTextContents(),['/api/trips/b'])
 const label=page.locator('.route-stop-label')
 const dot=page.locator('.route-stop-dot')
 await label.waitFor()
 await dot.waitFor()
 await page.locator('.top-right-zoom button').last().click()
 await dot.waitFor({state:'hidden'})
 await marker.waitFor({state:'detached'})
 assert.equal(await page.locator('.vehicle-icon').count(),0)
 assert.equal(await label.isVisible(),false)
 assert.ok(await page.locator('.route-line:visible').count())
 assert.ok(await page.locator('.favorite-pin').count())
 await page.locator('.top-right-zoom button').first().click()
 await marker.waitFor()
 assert.equal(await page.locator('.vehicle-icon').count(),6)
 await dot.waitFor()
 await label.waitFor()
 await cards.nth(1).click()
 await cards.nth(1).click()
 assert.deepEqual(requests,['/api/trips/a','/api/trips/b'])
 await marker.dispatchEvent('click')
 await page.waitForSelector('.vehicle-popup')
 await page.waitForFunction(()=>document.querySelector('.route-stop-label')?.textContent==='/api/radar-trip/a')
 assert.equal(await page.locator('.vehicle-icon.selected').count(),1)
 const follow=page.locator('.follow-vehicle')
 await follow.click()
 assert.equal(await follow.getAttribute('aria-pressed'),'true')
 await page.locator('#map').click({position:{x:120,y:200}})
 await follow.waitFor({state:'detached'})
 assert.equal(await page.locator('.vehicle-icon.selected').count(),0)
 assert.equal(await page.locator('.status-static').count(),2)
 assert.doesNotMatch(await cards.first().innerText(),/Live|Nur Fahrplan/)
 await marker.dispatchEvent('click')
 await follow.click()
 await badges.nth(1).click()
 assert.equal(await cards.count(),1)
 assert.equal(await page.locator('.vehicle-icon').count(),0)
 assert.equal(await follow.count(),0)
 assert.equal(await page.locator('.route-line').count(),0)
 await badges.first().click()
 await marker.dispatchEvent('click')
 await follow.click()
 await page.locator('.settings-btn').click()
 await page.locator('.btn-terminal').click()
 await page.locator('.terminal-chip').filter({hasText:'Test'}).click()
 await marker.waitFor({state:'detached'})
 assert.equal(await cards.count(),1)
 await page.locator('.btn-terminal').click()
 await marker.waitFor()
 await page.locator('.line-toggle-title').click()
 await marker.waitFor({state:'detached'})
 assert.equal(await cards.count(),0)
 await page.locator('.line-toggle-title').click()
 for(const [button,product] of [['tram','tram'],['re','regional'],['bus','bus'],['u','subway'],['s','suburban'],['ferry','ferry']]){
    const vehicle=page.locator('.marker-'+product)
    await vehicle.waitFor()
    await page.locator('.filter-group .btn-'+button).click()
    await vehicle.waitFor({state:'detached'})
 }
 assert.equal(await cards.count(),0)
 assert.equal(await follow.count(),0)
 await label.waitFor({state:'detached'})
 assert.equal(await page.locator('.route-line').count(),0)
 assert.equal(await page.locator('.vehicle-icon').count(),0)
 await page.locator('.filter-group .btn-tram').click()
 await marker.waitFor()
 assert.equal(await cards.count(),2)
 assert.equal(await page.locator('.vehicle-icon').count(),1)
 await page.locator('.reset-icon-btn').last().dispatchEvent('click')
 await page.waitForFunction(()=>document.querySelectorAll('.vehicle-icon').length===6)
 assert.equal(radarRequests,1)
 assert.deepEqual(errors,[])
 console.log('Motion, route switching, trip cache and popup passed')
}finally{await browser.close()}
