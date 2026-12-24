import assert from 'node:assert/strict'
import test from 'node:test'
import {analyze, runs} from '../campaign.mjs'
import planner from '../plan.js'

// This control uses the original full-night scheduler independently of
// the vacancy action. All times are relative to 22:00 on 7 Dec UTC.
const night=planner.createPlan(false)
const from=s=>(Date.parse(s)-night.date(0).getTime())/60000
const gap=analyze().gaps[0]
const first=Math.floor(from(gap.start))-20
const last=Math.ceil(from(gap.end))+20
const site=(lat,lon,end=last,minAlt=30)=>({
  lat,lon,start:first,end,minAlt,overlap:20,filter:'V'
})
const clipped=o=>night.windows(o).map(r=>({...r,start:r.start-first,end:r.end-first}))
const mins=o=>clipped(o).reduce((n,r)=>n+r.end-r.start,0)
test('The empty interval is between the listed runs, with separate padding and outward rounding',()=>{
  assert.equal(runs.length,13)
  assert.equal(gap.seconds,6970)
  assert.equal(first,201)
  assert.equal(last,358)
  assert.equal(night.span(first,last),'01:21–03:58')
  assert.equal(last-first,157)
  assert.equal(runs.filter(r=>r.start<=gap.start && r.end>gap.start).length,0)
})
test('Both the location and the altitude threshold change eligibility',()=>{
  assert.equal(mins(site(45,-64)),109)
  assert.equal(mins(site(48,-53)),157)
  assert.equal(mins(site(48,-53,last,35)),130)
  assert.equal(mins(site(45,-64,last,20)),157)
  const [leg]=clipped(site(45,-64))
  assert.equal(leg.start,48)
  assert.equal(night.clock(first+leg.start),'02:09')
  assert.equal(Date.parse(night.date(first+leg.start).toISOString())-Date.parse(gap.start),1653000)
})
test('The minute between 02:28 and 02:29 changes the relay, even with full coverage',()=>{
  for (const n of [48,67,68]){
    const plan=night.solve([site(45,-64),site(48,-53,first+n)],20,clipped,last-first)
    assert.equal(plan.covered,157)
    assert.equal(!!plan.chain,n===68)
    if(n<68)assert.equal(plan.short.shared,n-48)
  }
})
