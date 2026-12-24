import assert from 'node:assert/strict'
import test from 'node:test'
import {readVacancy,testVacancy} from '../vacancy.mjs'
import {checkPolicy} from '../publisher.mjs'
import planner from '../plan.js'
const read=q=>readVacancy(q,planner.createPlan)
const solve=q=>testVacancy(q,planner.createPlan)
const ha={latitude:45,longitude:-64}
const nf={latitude:48,longitude:-53}
const ak={latitude:64,longitude:-148,vacancy:'2027'}
const fj=(from,to)=>({availableFrom:'2027-02-14T'+from+'Z',availableTo:'2027-02-14T'+to+'Z'})
const sub=s=>({shiftFrom:s.start,shiftTo:s.end})
test('Published boundaries, a hypothetical shift, and exact uncovered time are distinct',()=>{
 const v=read({}),a=solve(ha)
 assert.equal(v.evidence.listedRuns,13)
 assert.equal(v.gap.seconds,6970)
 assert.equal(v.request.minutes,157)
 assert.equal(a.eligibleMinutes,109)
 assert.equal(a.uncoveredMinutes,48)
 assert.equal(a.gapLeftSeconds,1653)
 assert.equal(a.nextShifts[0].minutes,68)
 assert.equal(a.blocked[0].reason,'star_too_low')
 assert.equal(a.blocked[0].starAltitudeDeg[0],24.1)
 assert.equal(solve({...ha,minAltitude:20}).status,'fits')
 assert.equal(solve({...nf,minAltitude:35}).eligibleMinutes,130)
 assert.equal(solve(nf).status,'fits')
 assert.equal(read({handoffMinutes:0}).request.minutes,117)
})
test('A missing handoff never becomes an invented minute of missing observation',()=>{
 const [shift]=solve(ha).nextShifts
 const query={...nf,...sub(shift)}
 const short=solve({...query,availableTo:'2021-12-08T02:28Z'})
 assert.equal(short.status,'short_handoff')
 assert.equal(short.gapLeftSeconds,0)
 assert.equal(short.uncoveredMinutes,1)
 assert.equal(short.nextShifts[0].minutes,21)
 const bridge=solve({...nf,...sub(short.nextShifts[0])})
 assert.equal(bridge.status,'fits')
 assert.equal(bridge.gap.seconds,0)
 assert.equal(solve(query).status,'fits')
 assert.equal(solve({...ha,...sub(shift)}).status,'none')
})
test('Future drafts need a name, both bounds and a usable shift. No claim is stored.',()=>{
 const tk={vacancy:'2027',latitude:36,longitude:140,...fj('14:00','18:00')}
 const v=read({vacancy:'2027'}),a=solve(tk)
 assert.equal(a.offerDraft,null)
 assert.equal(solve({...tk,name:'Tokyo',availableFrom:undefined}).offerDraft,null)
 const t=solve({...tk,name:'Tokyo'})
 assert.deepEqual(checkPolicy(t.offerDraft),t.offerDraft)
 assert.equal(t.offerDraft.offer.start,360)
 assert.equal(t.offerDraft.offer.end,600)
 assert.deepEqual(t.nextShifts.map(p=>p.minutes),[380,260])
 const first={...ak,...sub(t.nextShifts[0]),name:'Alaska'}
 assert.equal(solve({...first,...fj('08:00','14:00')}).status,'short_handoff')
 assert.equal(solve({...first,...fj('08:00','14:00')}).gapLeftSeconds,0)
 assert.equal(solve({...first,...fj('08:00','14:20')}).status,'fits')
 const end=solve({vacancy:'2027',latitude:33,longitude:79,...sub(t.nextShifts[1]),name:'Ladakh',...fj('17:40','22:00')})
 assert.equal(end.status,'fits')
 assert.equal(end.booked,false)
 assert.deepEqual(read({vacancy:'2027'}),v)
})
test('Every continuation shrinks the shift even on a one-handoff-only offer',()=>{
 const no=solve({...ak,...fj('08:00','08:20')})
 assert.equal(no.status,'none')
 assert.equal(no.nextShifts.length,0)
 for(const handoffMinutes of [0,1,5,20,60]){
  for(let k=1;k<=130;k++){
   const a=solve({...ak,handoffMinutes,availableTo:new Date(Date.UTC(2027,1,14,8,k)).toISOString().slice(0,16)+'Z'})
   for(const p of a.nextShifts)assert.ok(p.minutes>0&&p.minutes<a.shift.minutes)
   if(k<=handoffMinutes)assert.equal(a.status,'none')
   else assert.equal(a.nextShifts[0].minutes,840-k+handoffMinutes)
  }
 }
})
test('Malformed coordinates, dates, offers and subshifts are rejected',()=>{
 for(const q of [{latitude:91},{longitude:-181},{latitude:NaN},{vacancy:'draft'},{handoffMinutes:-1},{minAltitude:12.5},
 {shiftFrom:'2021-12-08T01:21Z'},{shiftFrom:'2021-12-07T00:00Z',shiftTo:'2021-12-08T02:29Z'},
 {availableFrom:'2021-02-29T23:00Z'},{availableFrom:'2021-12-08T02:09:01Z'},
 {availableFrom:'2021-12-08T03:01Z',availableTo:'2021-12-08T02:09Z'}])assert.throws(()=>solve({...ha,...q}))
 assert.throws(()=>solve({...ak,...fj('08:00','14:00'),name:'<private>'}))
})
