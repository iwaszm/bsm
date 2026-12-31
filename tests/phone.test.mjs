import test from 'node:test'
import assert from 'node:assert/strict'
import {effective,shouldShowHistory} from '../web/js/poststadionHistory.mjs'
test('offline card expires without a network response',()=>{
 const d={measured:10,delay:180,plannedWhen:'A',when:'B'}
 assert.equal(effective(d,100000).when,'B')
 assert.equal(effective(d,101000).when,'A')
})
test('unrounded historical threshold',()=>{
 for(const [sampleCount,averageDelayMin,expected] of [[1,5,false],[2,1.9,false],[2,-1.9,false],[2,2,true],[2,-2,true]]){
   assert.equal(shouldShowHistory({poststadionHistory:{sampleCount,averageDelayMin,expiresAt:2000}},1000),expected)
 }
})
