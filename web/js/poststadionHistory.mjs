// Independent of the refresh interval: expire each trip on the UI clock.
export function effective(dep,ms){
  if(!dep.cancelled&&dep.delay==null)return dep;
  const age=Math.floor(ms/1000)-dep.measured;
  if(dep.measured && age>=0 && age<=90)return dep;
  return {...dep,cancelled:false,when:dep.plannedWhen,delay:null};
}
export function shouldShowHistory(dep,ms=Date.now()){
  const entry=dep.poststadionHistory;
  return Boolean(!dep.cancelled && entry && entry.expiresAt>ms && entry.sampleCount>=2 &&
    Number.isFinite(entry.averageDelayMin) && Math.abs(entry.averageDelayMin)>=2);
}
export function formatHistory(dep){
  const n=Math.round(dep.poststadionHistory.averageDelayMin);
  return 'Ø '+(n>0?'+':'')+n+' min';
}
