import assert from 'node:assert/strict'
import {test} from 'node:test'
import {analyze, runs} from '../campaign.mjs'

test('Published runs intersect the replay and retain unclipped UTC times in chronological order', () => {
  assert.equal(new Set(runs.map(r => r.id)).size, 13)
  assert.equal(runs[0].start, '2021-12-07T19:52:49Z')
  assert.equal(runs.at(-1).end, '2021-12-08T12:26:33Z')
  assert.ok(runs.some(r => r.id === 'CCHD')) // Present in the journal version of Table 2
  for (const [i, r] of runs.entries()) {
    assert.ok(!i || runs[i - 1].start <= r.start)
    assert.ok(Date.parse(r.start) < Date.parse(r.end))
    assert.ok(r.start < '2021-12-08T12:00:00Z' && r.end > '2021-12-07T22:00:00Z')
  }
})

test('The union counts overlapping spans once and only within the 14-hour window', () => {
  assert.deepEqual(analyze(), {
    runCount: 13, coveredSeconds: 43430,
    gaps: [{start: '2021-12-08T01:41:27Z', end: '2021-12-08T03:37:37Z', seconds: 6970}]
  })
})

test('Only the runs at the two edges of the gap change its length when omitted individually', () => {
  for (const {id} of runs) {
    const {runCount, coveredSeconds, gaps} = analyze(id)
    const seconds = id === 'GDAI' ? 9925 : id === '3mh' ? 7155 : 6970
    assert.equal(runCount, 12)
    assert.equal(coveredSeconds, 50400 - seconds)
    assert.deepEqual(gaps, [{
      start: id === '3mh' ? '2021-12-08T01:38:22Z' : '2021-12-08T01:41:27Z',
      end: id === 'GDAI' ? '2021-12-08T04:26:52Z' : '2021-12-08T03:37:37Z',
      seconds
    }])
  }
  assert.equal(analyze('').runCount, 13)
})

test('An omission must name one known run exactly', () => {
  for (const bad of [null, false, 257, ['3mh'], 'gdai', 'GDAI ', 'unknown']) {
    assert.throws(() => analyze(bad), RangeError)
  }
})
