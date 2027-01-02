import test from 'node:test'
import assert from 'node:assert/strict'
import {boardRows} from '../web/js/utils.js'

const call = {
  stationId:'900003201', stationName:'S+U Berlin Hauptbahnhof',
  tripId:'20270101_314680122', plannedWhen:'2027-01-01T04:05:00+01:00',
  line:{name:'M41', product:'bus'}, direction:'S+U Hauptbahnhof', platform:'Pos. 1'
}
const end = {...call, direction:'Fahrt endet hier', platform:'Pos. 2'}

test('M41 terminal pair has one named card in either order and after cache reload', () => {
  for (const items of [[call,end],[end,call],[end]]) {
    const rows = boardRows(items)
    assert.equal(rows.length,1)
    assert.equal(rows[0].direction,call.stationName)
    assert.equal(rows[0].endsHere,true)
    if (items.length===2) assert.equal(rows[0].platform,call.platform)
    assert.deepEqual(boardRows(rows),rows)
  }
})

test('repeated station visits and simultaneous platform calls have distinct render keys', () => {
  const rows = boardRows([call,{...call,platform:'Pos. 3'},
    {...end,plannedWhen:'2027-01-01T04:15:00+01:00'},
    {...call,stationId:'900003200'}])
  assert.equal(new Set(rows.map(row=>row.uniqueId)).size,4)
  assert.equal(rows[0].direction,call.direction)
  assert.deepEqual(boardRows(rows),rows)
})
