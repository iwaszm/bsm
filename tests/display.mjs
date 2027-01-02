import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {readFile} from 'node:fs/promises'
import {display} from '../workers/display.js'
import api from '../workers/index.js'
const base=process.env.DISPLAY_URL||'http://127.0.0.1:3100/display'
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
await mkdir('reports/display',{recursive:true})
try{
  for(const [w,h,js,theme] of [[390,844,true,'auto'],[600,800,false,'auto'],[1280,720,true,'kindle'],[768,1024,false,'bsm']]){
    const page=await browser.newPage({viewport:{width:w,height:h},javaScriptEnabled:js,deviceScaleFactor:1.25})
    const errors=[]
    let simulated=0,updates=0
    // Deterministic busy station for viewport checks, even outside service hours.
    const env={ASSETS:{fetch:async url=>new Response(await readFile('assets'+new URL(url).pathname))},
      DB:{prepare:()=>({bind:()=>({all:()=>({results:[]})})})}}
    const board=()=>Array.from({length:24},(_,i)=>{
      const when=new Date(Date.now()+(i*2+1)*60000).toISOString()
      return {line:{name:i%2?'M41':'123',product:'bus'},tripId:String(i),plannedWhen:when,when,
        direction:i%2?'S+U Hauptbahnhof':i%4?'Gegenrichtung':'Saatwinkler Damm',delay:i%3===0?0:null,measured:Math.floor(Date.now()/1000)}
    })
    if(!process.env.LIVE_BOARD)await page.route('**/display*',async route=>{
      const url=new URL(route.request().url())
      if(url.pathname!=='/display')return route.continue()
      const request=new Request(url,{headers:await route.request().allHeaders()})
      const locations=(_,path,q)=>api.fetch(new Request(url.origin+path+'?'+q),env)
      const r=await display(request,env,url.searchParams,board,locations,()=>simulated||Date.now())
      if(simulated&&url.searchParams.has('format'))updates++
      await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()})
    })
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(base+'?search=1')
    await page.fill('input[name=query]','Poststadion')
    await page.click('button')
    await page.locator('.choice').first().click()
    await page.waitForSelector('#settings')
    if(theme!=='auto'){
      await page.click('#settings')
      await page.selectOption('[name=theme]',theme)
      await page.click('button')
    }
    await page.goto(base)
    const expected=theme==='auto'?(js?'bsm':'kindle'):theme
    await page.waitForSelector('body.'+expected)
    await page.evaluate(()=>document.fonts.ready)
    if(!process.env.LIVE_BOARD){
      const sizes=await page.evaluate(selectors=>selectors.map(s=>getComputedStyle(document.querySelector(s)).fontSize),
        expected==='bsm'?['.line-badge','.dest-text','.time-large']:['.line','.dest','.time-number'])
      assert.deepEqual(sizes,expected==='bsm'?['22px','13px','24px']:w<=600?['27px','21px','31px']:['30px','24px','34px'])
    }
    assert.match(await page.textContent('#station'),/Poststadion/)
    assert.doesNotMatch(await page.textContent('#list'),/nicht verfügbar/)
    await page.screenshot({path:`reports/display/${process.env.LIVE_BOARD?'live-':''}${w}.png`})
    const clipped=await page.evaluate(()=>{
      const list=document.querySelector('#list').getBoundingClientRect()
      return [...document.querySelectorAll('.row,.bus-card')].filter(el=>{
        const r=el.getBoundingClientRect()
        return r.left<list.right-0.5&&r.top<list.bottom-0.5&&r.bottom>list.bottom+0.5
      }).length
    })
    console.log(w,expected,'clipped',clipped)
    assert.equal(clipped,0)
    if(!process.env.LIVE_BOARD){
      const badges=page.locator('[data-filter]')
      await badges.first().click()
      await page.waitForSelector('#reset')
      assert.equal(await badges.count(),6)
      assert.equal(await page.locator('[aria-pressed=true]').count(),6)
      assert.doesNotMatch(await page.innerText('#list'),/Gegenrichtung|M41/)
      await page.reload()
      assert.equal(await badges.count(),6)
      await badges.first().click()
      await page.waitForSelector('#reset',{state:'hidden'})
      assert.equal(await badges.count(),24)
      await badges.first().press('Enter')
      await page.click('#reset')
      assert.equal(await badges.count(),24)
    }
    if(js){
      await page.context().setOffline(true)
      await page.waitForSelector('#status:has-text("Offline")')
      await page.context().setOffline(false)
      await page.waitForSelector('#status:text-matches("^Stand")')
    }
    if(js&&!process.env.LIVE_BOARD){
      simulated=Date.parse('2027-01-02T21:59:30Z')
      await page.clock.install({time:simulated})
      await page.goto(base+'?sleep=clock&from=06:00&to=23:00')
      await page.clock.fastForward(35000)
      await page.waitForSelector('#pause:has-text("23:00")')
      await page.clock.fastForward(6*3600000)
      assert.equal(updates,0)
      simulated+=7*3600000+35000
      await page.clock.fastForward(3600000)
      await page.waitForSelector('#station')
      assert.equal(updates,1)
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
