// Only persist cancellations, never device preferences or ordinary observations.
export async function retainCancelled(db,station,rows,now){
  const {results}=await db.prepare('SELECT call,measured FROM display_cancel WHERE station=? AND expires>=?').bind(station,now).all()
  const previous=new Map(results.map(r=>[r.call,r.measured]))
  const writes=[]
  for(const row of rows){
    const call=row.tripId+'_'+row.seq
    const known=previous.get(call)
    if(known && row.delay!=null && !row.cancelled && row.measured>known){
      writes.push(db.prepare('DELETE FROM display_cancel WHERE station=? AND call=? AND measured<?').bind(station,call,row.measured))
    }else if(row.cancelled && row.measured && (!known||row.measured>known)){
      writes.push(db.prepare(`INSERT INTO display_cancel VALUES(?,?,?,?)
        ON CONFLICT(station,call) DO UPDATE SET measured=excluded.measured,expires=excluded.expires
        WHERE excluded.measured>display_cancel.measured`)
        .bind(station,call,row.measured,Date.parse(row.plannedWhen)/1000))
    }else if(known){
      Object.assign(row,{cancelled:true,measured:known,delay:null,when:row.plannedWhen})
    }
  }
  if(writes.length)await db.batch(writes)
}
