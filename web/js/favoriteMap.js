// This layer never fits bounds or starts a departure/radar request.
export function favoriteLayer(map, open, lookup) {
  const layer = L.layerGroup().addTo(map)
  const markers = new Map(), pending = new Set(), resolved = new Map()
  const icon = L.divIcon({
    className:'favorite-pin', iconSize:[40,40], iconAnchor:[20,20],
    html:'<svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#ffdf24" stroke="white" stroke-width="1.5"/><circle cx="16" cy="16" r="13.5" fill="none" stroke="#075535" stroke-width="2.5"/><path d="M11 8v16M21 8v16M11 16h10" stroke="#075535" stroke-width="4"/></svg>'
  })
  function labelPin(marker,name){
    const el=marker.getElement()
    if(!el)return
    el.setAttribute('aria-label',name)
    el.onkeydown=el.classList.contains('favorite-pin')?event=>{
      if(event.key!=='Enter'&&event.key!==' ')return
      event.preventDefault()
      event.stopPropagation()
      if(!event.repeat)marker.fire('click')
    }:null
  }
  let last, disposed=false
  const valid=p=>Number.isFinite(p?.latitude)&&Number.isFinite(p?.longitude)
  function sync(stars, watched){
    last=[stars,watched]
    const remaining=new Map(stars.map(s=>[s.id,s]))
    for(const marker of watched){
      const station=marker.favoriteStation
      const active=remaining.delete(station.id)
      if(active===!!marker.favoriteClick)continue
      if(active){
        marker.favoriteClick=()=>open(station)
        marker.setIcon(icon).setZIndexOffset(1200).on('click',marker.favoriteClick)
      }else{
        marker.off('click',marker.favoriteClick)
        marker.favoriteClick=null
        marker.setIcon(marker.originalIcon).setZIndexOffset(0)
      }
      labelPin(marker,station.name)
    }
    for(const [id,m] of markers){
      if(!remaining.has(id)){layer.removeLayer(m);markers.delete(id)}
    }
    for(const [id,s] of remaining){
      const pos=valid(s.location)?s.location:resolved.get(id)
      if(!valid(pos)){
        if(!pending.has(id)&&/^\d{9}$/.test(id)){
          pending.add(id)
          lookup(id).then(loc=>{
            if(!disposed&&valid(loc)){resolved.set(id,loc);sync(...last)}
          }).catch(()=>pending.delete(id))
        }
        continue
      }
      if(markers.has(id))continue
      const label=document.createElement('span')
      label.textContent=s.name
      const m=L.marker([pos.latitude,pos.longitude],{icon,title:s.name,zIndexOffset:1200})
        .addTo(layer).bindTooltip(label,{direction:'top',offset:[0,-14]})
        .on('click',()=>open({...s,location:pos}))
      labelPin(m,s.name)
      markers.set(id,m)
    }
  }
  return {sync,destroy(){disposed=true;layer.remove()}}
}
