export const listKey='bvg_fav_stations'
const seededKey='bsm_default_stops_v1'
const statsKey='bsm_favorite_sync_v1'
export function readStars(){
  try{
    const list=JSON.parse(localStorage.getItem(listKey)||'[]')
    if(Array.isArray(list))return list.filter(s=>s&&/^\d{9}$/.test(s.id)&&typeof s.name==='string')
  }catch{/* An invalid list must not block opening the board. */}
  return []
}
function token(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
}
// Defaults are local conveniences, never votes for extending data collection.
export function addDefaults(list,pilot){
  const known=new Set(list.map(s=>s.id))
  for(const s of pilot){
    if(known.has(s.id))continue
    known.add(s.id)
    list.push({...s,preset:true})
  }
}
// Only replace presets still present. A missing preset was dismissed by the user.
const changes202701={
  '900093252':'900095154','900120523':'900120545',
  '900171526':'900175559','900180021':'900180530'
}
export function migratePresets(list,pilot){
  const targets=new Map(pilot.map(s=>[s.id,s]))
  if(!Object.values(changes202701).every(id=>targets.has(id)))return list
  const known=new Set(list.map(s=>s.id))
  return list.flatMap(s=>{
    const id=s.preset&&changes202701[s.id]
    if(!id)return [s]
    if(known.has(id))return []
    known.add(id)
    return [{...targets.get(id),preset:true}]
  })
}
export function initialState(stars){
  stars=stars.filter(s=>!s.preset)
  return {enabled:true,legacy:stars.map(s=>s.id),prompt:stars.length>0,entries:{}}
}
export function reconcile(state,stars){
  const wanted=new Set(stars.filter(s=>!s.preset).map(s=>s.id))
  state.legacy=state.legacy.filter(id=>wanted.has(id))
  if(!state.legacy.length)state.prompt=false
  for(const id of state.legacy)wanted.delete(id)
  if(!state.enabled)wanted.clear()
  for(const id of new Set([...Object.keys(state.entries),...wanted])){
    const entry=state.entries[id],active=wanted.has(id)
    if(entry?.active===active)continue
    state.entries[id]={token:entry?.token||token(),revision:(entry?.revision||0)+1,active,pending:true}
  }
  return state
}

export function favoriteController(stars,ui){
  let enabled=false,disposed=false,sending=false,timer,attempt=0
  const lock=fn=>navigator.locks?navigator.locks.request('bsm-favorites',fn):Promise.resolve().then(fn)
  const stateFor=list=>JSON.parse(localStorage.getItem(statsKey)||'null')||initialState(list)
  function show(state){
    Object.assign(ui.value,{available:true,enabled:state.enabled,prompt:state.prompt&&state.enabled,
      legacy:state.legacy.length,pending:Object.values(state.entries).some(e=>e.pending)})
  }
  function save(state){
    localStorage.setItem(statsKey,JSON.stringify(state))
    show(state)
  }
  function change(action){
    return lock(()=>{
      const list=readStars()
      const state=enabled?stateFor(list):null
      action(list,state)
      ui.value.error=false
      if(state)save(reconcile(state,list))
    }).then(flush).catch(()=>{ui.value.error=true})
  }
  function seed(pilot){
    if(!Array.isArray(pilot)||!pilot.length||pilot.some(s=>!/^\d{9}$/.test(s?.id)||!s.name))return
    return lock(()=>{
      const current=readStars()
      const seeded=localStorage.getItem(seededKey)
      const list=seeded?migratePresets(current,pilot):current
      if(seeded&&current.length===list.length&&current.every((s,i)=>s===list[i]))return
      if(!seeded)addDefaults(list,pilot)
      localStorage.setItem(listKey,JSON.stringify(list))
      localStorage.setItem(seededKey,'1')
      stars.value=list
    }).catch(()=>{ui.value.error=true})
  }
  function toggle(s){
    return change(list=>{
      const i=list.findIndex(x=>x.id===s.id)
      if(i>=0)list.splice(i,1)
      else list.unshift({id:s.id,name:s.name,location:s.location,type:s.type})
      localStorage.setItem(listKey,JSON.stringify(list))
      stars.value=list
    })
  }
  async function flush(){
    if(!enabled||sending||disposed||!navigator.onLine)return
    sending=true
    clearTimeout(timer)
    let retry=false
    try{
      const snapshot=stateFor(readStars()).entries
      const ids=Object.keys(snapshot).filter(id=>snapshot[id].pending)
        .sort((a,b)=>Number(snapshot[a].active)-Number(snapshot[b].active))
      for(const stationId of ids){
        if(disposed)break
        // Always read the current revision, including after another tab changed it.
        const entry=await lock(()=>stateFor(readStars()).entries[stationId])
        if(!entry?.pending||(entry.active&&ui.value.paused))continue
        const {token,revision,active}=entry
        const controller=new AbortController()
        const timeout=setTimeout(()=>controller.abort(),10000)
        let res
        try{
          res=await fetch('/api/favorites',{method:'POST',headers:{'Content-Type':'application/json'},
            credentials:'omit',signal:controller.signal,body:JSON.stringify({stationId,token,revision,active,sentAt:Math.floor(Date.now()/1000)})})
        }finally{clearTimeout(timeout)}
        if(!res.ok){
          retry=true
          if(res.status===429)break
          continue
        }
        await lock(()=>{
          const state=stateFor(readStars())
          const current=state.entries[stationId]
          if(current?.revision!==revision||current.token!==token)return
          if(active)current.pending=false
          else delete state.entries[stationId]
          save(state)
        })
      }
    }catch{retry=true}
    finally{
      sending=false
      if(!disposed&&ui.value.pending){
        attempt=retry?Math.min(attempt+1,6):0
        if(retry||!ui.value.paused||!ui.value.enabled)timer=setTimeout(flush,retry?1000*2**attempt:300)
      }else attempt=0
    }
  }
  function storage(e){
    if(e.key===listKey||e.key===null)stars.value=readStars()
    if(enabled&&e.key===statsKey&&e.newValue)show(stateFor(readStars()))
  }
  async function connect(){
    if(enabled)return flush()
    // No statistics requests or token creation on the public site.
    if(!['localhost','127.0.0.1'].includes(location.hostname)||!navigator.locks)return
    try{
      const config=await (await fetch('/api/favorites/config')).json()
      if(disposed||!config.enabled)return
      ui.value.paused=config.paused
      enabled=true
      await change(()=>{})
    }catch{/* Keep local favorites available. */}
  }
  function start(){
    stars.value=readStars()
    window.addEventListener('storage',storage)
    window.addEventListener('online',connect)
    connect()
  }
  return {start,toggle,seed,
    setEnabled:value=>change((_,s)=>{s.enabled=value}),
    migrate:accept=>change((_,s)=>{s.prompt=false;if(accept)s.legacy=[]}),
    destroy(){disposed=true;clearTimeout(timer);window.removeEventListener('storage',storage);window.removeEventListener('online',connect)}
  }
}
