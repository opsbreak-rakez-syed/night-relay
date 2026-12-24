// Discovery comes first. Ask which shift remains after Halifax, then
// test that exact request in Newfoundland. Hours never enter the payload.
import {minute} from './handoff.mjs'
const contract='night-relay-vacancy/1'
function check(ok){
  if(!ok)throw Error('The relay returned an incompatible request.')
}
function stamp(s){
  check(typeof s==='string' && /^2021-12-08T\d\d:\d\dZ$/.test(s))
  return minute(s.slice(11,16))
}
function interval(part){
  const a=stamp(part.start),b=stamp(part.end)
  check(a<b && b-a===part.minutes)
  return [a,b]
}
export async function askSky(read){
  const vacancy=await read('read_vacancy',{vacancy:'2021',handoffMinutes:20})
  check(vacancy.contract===contract&&vacancy.status==='historical_gap'&&vacancy.request.handoffMinutes===20)
  const [first,last]=interval(vacancy.request)
  const options={vacancy:'2021',handoffMinutes:20,minAltitude:30}
  const late=await read('test_vacancy',{...options,latitude:45,longitude:-64})
  check(late.contract===contract&&late.status==='partial'&&late.holds.length===1&&late.nextShifts.length===1)
  const shift=late.nextShifts[0], after=interval(late.holds[0]), before=interval(shift)
  check(after[1]===last&&after[0]>first&&before[0]===first&&before[1]-after[0]===20)
  const early=await read('test_vacancy',{...options,latitude:48,longitude:-53,shiftFrom:shift.start,shiftTo:shift.end})
  check(early.contract===contract&&early.status==='fits'&&early.holds.length===1)
  const ours=interval(early.holds[0])
  check(ours[0]===first && ours[1]===before[1])
  return {first,last,early:ours,late:after,minimum:vacancy.request.handoffMinutes}
}
