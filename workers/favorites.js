// Release gate. Only a loopback test deployment can enable statistics.
const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const limits=new Map()
function limited(key,now){
  const minute=Math.floor(now/60)
  if(limits.get(key)?.minute!==minute){
    if(limits.size>=2048)limits.delete(limits.keys().next().value)
    limits.set(key,{minute,n:0})
  }
  return ++limits.get(key).n>60
}
const reply=(status,data=null)=>new Response(data?JSON.stringify(data):null,{
  status,headers:{'cache-control':'no-store','content-type':'application/json'}
})
export async function favorites(request,env,stations,now=Math.floor(Date.now()/1000)){
  const url=new URL(request.url)
  const enabled=local.test(url.origin)&&local.test(env.FAVORITE_ORIGIN)
  if(url.pathname==='/api/favorites/config'&&request.method==='GET'){
    return reply(200,{enabled,paused:enabled&&env.FAVORITE_PAUSED==='1'})
  }
  if(!enabled)return reply(404)
  if(request.method!=='POST'||url.pathname!=='/api/favorites'||url.search)return reply(405)
  if(request.headers.get('origin')!==env.FAVORITE_ORIGIN)return reply(403)
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply(415)
  if(limited(request.headers.get('cf-connecting-ip')||'local',now))return reply(429)
  if(!request.body||Number(request.headers.get('content-length'))>512)return reply(413)
  const reader=request.body.getReader(),bytes=new Uint8Array(512)
  let length=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    if(length+value.length>512){await reader.cancel();return reply(413)}
    bytes.set(value,length);length+=value.length
  }
  let body
  try{body=JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)))}catch{return reply(400)}
  const {stationId,token,revision,active,sentAt}=body||{}
  if(typeof stationId!=='string'||!/^\d{9}$/.test(stationId)||
    typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token)||
    !Number.isSafeInteger(revision)||revision<1||typeof active!=='boolean'||
    !Number.isSafeInteger(sentAt)||sentAt>now+60||sentAt<now-600||Object.keys(body).length!==5)return reply(400)
  if(active&&env.FAVORITE_PAUSED==='1')return reply(503)
  if(active&&!Object.hasOwn(await stations(),stationId))return reply(422)
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stationId+':'+token))
  const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  await env.DB.batch([
    env.DB.prepare('DELETE FROM favorite_state WHERE active=0 AND withdrawn_at<?').bind(now-86400),
    env.DB.prepare(`INSERT INTO favorite_state(station_id,token_hash,revision,active,withdrawn_at)
      VALUES(?,?,?,?,?) ON CONFLICT(station_id,token_hash) DO UPDATE SET
      revision=excluded.revision,active=excluded.active,withdrawn_at=excluded.withdrawn_at
      WHERE excluded.revision>favorite_state.revision`).bind(stationId,hash,revision,Number(active),active?null:now)
  ])
  return reply(204)
}
