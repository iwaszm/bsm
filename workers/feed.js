// Read only FeedHeader / TripUpdate fields. Keep one protobuf entity in memory at a time.
const decoder=new TextDecoder()
const str=v=>v?decoder.decode(v):''
function* fields(data){
  let p=0
  function uint(){
    let x=0,scale=1
    for(let i=0;i<10 && p<data.length;i++){
      const b=data[p++]
      if(i<5)x+=(b&127)*scale // timestamps and signed int32 delays fit within 35 bits
      if(b<128)return x
      scale*=128
    }
    throw Error('bad varint')
  }
  while(p<data.length){
    const tag=uint(),wire=tag&7
    if(!tag)throw Error('invalid tag')
    if(!wire){yield [tag>>>3,uint()];continue}
    const len=wire===2?uint():wire===1?8:wire===5?4:-1
    if(len<0||p+len>data.length)throw Error('bad field length')
    if(wire===2)yield [tag>>>3,data.subarray(p,p+len)]
    p+=len
  }
}
function obj(data){
  const o=[]
  for(const [k,v] of fields(data))if(k<32)o[k]=v
  return o
}
export function decodeFeed(data,sites) {
  let at=0,trips=0,updates=0
  const byStop=Object.create(null),cancelled=Object.create(null)
  for(const [tag,msg] of fields(data)){
    if(tag===1){
      const h=obj(msg)
      if(h[2]===1)throw Error('differential feed unsupported')
      at=h[3]
    }
    if(tag!==2)continue
    const trip=obj(msg)[3]
    if(!trip)continue
    const t=obj(trip)
    if(!t[1])continue
    const d=obj(t[1]),date=str(d[3]),id=str(d[1]),route=str(d[5])
    if(!/^\d{8}$/.test(date)||!/^\d+$/.test(id))continue
    const key=date+'_'+id
    const measured=t[4]||0
    trips++
    if(d[4]===3){
      cancelled[key+'_all']=[measured,null,null,1,null,route]
      continue
    }
    for(const [k,v] of fields(trip)){
      if(k!==2)continue
      const u=obj(v),stop=str(u[4])
      if(!stop.startsWith('de:11000:')||u[1]==null||u[5]===2)continue
      const sid=stop.split(':')[2]
      if(!/^\d+$/.test(sid))continue
      if(sites && !sites[sid] && at-measured>90 && u[5]!==1)continue
      const e=u[3]?obj(u[3]):[]
      if(!e[2]&&e[1]==null&&u[5]!==1)continue
      const row=[measured,e[1]==null?null:e[1]|0,e[2]??null,u[5]===1?1:0,stop,route]
      const board=byStop[sid]??=Object.create(null)
      board[key+'_'+u[1]]=row
      updates++
    }
  }
  if(!at||!trips||!updates)throw Error('no Berlin updates')
  return {at,trips,updates,byStop,cancelled}
}
