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
 await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), path=url.pathname
    if(url.hostname!=='localhost'){
      if(/vue@|leaflet@|axios/.test(path))return r.continue()
      return r.fulfill({body:'',contentType:'text/javascript'})
    }
    if(!path.startsWith('/api/'))return r.fulfill({body:await readFile('web'+(path==='/'?'/index.html':path)),contentType:path==='/'?'text/html':'text/javascript'})
    if(path==='/api/pilot')return r.fulfill({json:[stop]})
    if(path.endsWith('/departures'))return r.fulfill({json:{departures:[dep,{...dep,tripId:'b',direction:'B'}]}})
    if(path==='/api/radar')return r.fulfill({json:{movements:[{...dep,location,frames:[{...location,longitude:13.408,t:10000}]}]}})
    requests.push(path)
    if(path.endsWith('/a'))await new Promise(resolve=>setTimeout(resolve,700))
    return r.fulfill({json:{trip:{stopovers:[{stop:{...stop,name:path},plannedDeparture:when}],polyline:{type:'LineString',coordinates:[[13.405,52.52],[13.408,52.52]]}}}})
 })
 await page.goto('http://localhost/?station=900000001')
 const marker=page.locator('.vehicle-marker-wrapper')
 await marker.waitFor()
 const x=(await marker.boundingBox()).x
 const cards=page.locator('.bus-card .card-header')
 await cards.first().click()
 await cards.nth(1).click()
 await page.waitForTimeout(1000)
 assert.ok((await marker.boundingBox()).x>x+1)
 assert.deepEqual(await page.locator('.route-stop-label').allTextContents(),['/api/trips/b'])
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
 assert.deepEqual(errors,[])
 console.log('Motion, route switching, trip cache and popup passed')
}finally{await browser.close()}
