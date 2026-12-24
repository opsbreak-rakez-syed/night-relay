// Compare a member's private hours with two windows supplied by the
// public site. Minute numbers use the same midnight UTC as the request.
export function assess({first,last,early,late,minimum},start,end){
  if(![start,end].every(Number.isSafeInteger)||start<0||end>1440||end<=start)
    throw RangeError('Use a start and later end on 8 December UTC.')
  const a=Math.max(first,start,early[0])
  const b=Math.min(last,end,early[1])
  const c=Math.max(first,late[0])
  const d=Math.min(last,late[1])
  const together=Math.max(0,Math.min(b,d)-Math.max(a,c))
  const ours=Math.max(0,b-a)
  const covered=ours+Math.max(0,d-c)-together
  const need=c+minimum
  const canExtend=a===first&&d===last&&need<=early[1]&&need<=last&&need>end
  const connects=covered===last-first&&together>=minimum&&a===first&&d===last
  return {ours:ours?[a,b]:null,theirs:[c,d],covered,together,connects,extend:canExtend?need:null}
}
export const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
export function minute(s){
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))throw RangeError('Use 24-hour times such as 01:21.')
  return Number(s.slice(0,2))*60+Number(s.slice(3))
}
