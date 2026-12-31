import test from 'node:test'
import assert from 'node:assert/strict'
import {compactMovement} from '../workers/index.js'
import {makeTrack,sample,routePoints,projectRoute} from '../web/js/motion.js'

const location={latitude:52.52,longitude:13.4}
const coords=[[13.4,52.52],[13.401,52.52],[13.401,52.52],[13.401,52.521]]
const polyline={type:'FeatureCollection',features:coords.map(coordinates=>({type:'Feature',geometry:{type:'Point',coordinates}}))}
const radar={location,frames:[0,6000,12000,18000].map(t=>({t,origin:{location}})),polyline}
const v=compactMovement(radar)

test('BVG timestamps and coordinates stay paired, including dwell frames',()=>{
  assert.deepEqual(v.frames[2],{t:12000,latitude:52.52,longitude:13.401})
  assert.deepEqual(compactMovement({...radar,frames:radar.frames.slice(1)}).frames,[])
  const track=makeTrack({...v,sampleTime:1000},4000)
  assert.ok(Math.abs(sample(track,4000).longitude-13.4005)<1e-8)
  assert.equal(sample(track,4000).bearing,90)
  assert.equal(sample(track,9000).bearing,null)
  assert.equal(sample(track,13000).bearing,0)
  assert.equal(sample(track,50000).latitude,52.521)
})
test('new samples correct smoothly and never extrapolate across jumps',()=>{
  const previous={...location,longitude:13.3998}
  const track=makeTrack(v,0,previous)
  assert.equal(sample(track,0).longitude,previous.longitude)
  assert.equal(sample(track,6000).longitude,13.401)
  const bad=makeTrack({location,frames:[{t:6000,latitude:30,longitude:11}]},0)
  assert.equal(sample(bad,3000).latitude,location.latitude)
})
test('route shapes accept GTFS lines, radar points and stop fallback',()=>{
  const expected=coords.map(([x,y])=>[y,x])
  assert.deepEqual(routePoints({polyline}),expected)
  assert.deepEqual(routePoints({polyline:{type:'LineString',coordinates:coords}}),expected)
  assert.deepEqual(routePoints({stopovers:[null,{stop:{location}}]}),[expected[0]])
})

test('route projection splits segments and respects the selected leg of a return trip',()=>{
  const line=[[52.5,13.4],[52.5,13.41],[52.5,13.4]]
  const hit=projectRoute(line,52.5001,13.405,1,2)
  assert.ok(Math.abs(hit.index-1.5)<1e-8)
  assert.ok(hit.meters>10 && hit.meters<12)
  assert.equal(hit.point[0],52.5)
  assert.equal(projectRoute([],52.5,13.4),null)
})
