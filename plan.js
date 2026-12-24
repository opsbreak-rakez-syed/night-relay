const A=typeof module==='undefined'?Astronomy:require('./astro.js')
function createPlan(future=false){
const eventKey=future?'HD80606b-20270214':'HD80606b-20211207'
const samples=(future?[
 ['Alaska',64,-148,0,380,30,0],
 ['Tokyo',36,140,375,635,30,0],
 ['Ladakh',33,79,600,840,30,0]
]:[
 ['Prague',50,14,0,380,30,15],
 ['Halifax',45,-64,375,635,32,20],
 ['Boise',44,-116,600,840,34,15]
]).map(([name,lat,lon,start,end,minAlt,overlap])=>({name,lat,lon,start,end,minAlt,overlap,version:1,filter:'V',withdrawn:false,event:eventKey}))
const date=m=>new Date(future?Date.UTC(2027,1,14,8,m):Date.UTC(2021,11,7,22,m)), clock=m=>date(m).toISOString().slice(11,16)
const span=(a,b)=>clock(a)+'–'+clock(b)
const duration=840
// The supplied stellar distance is nominal. Parallax is negligible here.
const star=future?'Star3':'Star1'
if(future)A.DefineStar(star,140.6569501/15,50.6037764,190)
else A.DefineStar(star,9+22/60+37.57/3600,50+36/60+13.4/3600,190)
const memo=new Map()
const positionOK=o=>!!o&&Number.isFinite(o.lat)&&Number.isFinite(o.lon)&&Math.abs(o.lat)<=90&&Math.abs(o.lon)<=180
const intervalOK=o=>[o.start,o.end,o.minAlt,o.overlap].every(Number.isSafeInteger)&&
  o.start>=0&&o.start<o.end&&o.end<=duration&&o.minAlt>=0&&o.minAlt<=90&&o.overlap>=0&&o.overlap<=120
function sky(o){
  if(!positionOK(o))throw RangeError('Invalid location')
  const key=o.lat+','+o.lon
  if(memo.has(key))return memo.get(key)
  const observer=new A.Observer(o.lat,o.lon,0)
  const samples=Array.from({length:duration+1},(_,m)=>{
    const t=date(m)
    function alt(body){
      const p=A.Equator(body,t,observer,true,true)
      return A.Horizon(t,observer,p.ra,p.dec).altitude
    }
    return {star:alt(star),sun:alt('Sun')}
  })
  if(memo.size>=128)memo.delete(memo.keys().next().value)
  memo.set(key,samples)
  return samples
}
function windows(o){
  if(!positionOK(o)||!intervalOK(o)||o.withdrawn||o.filter!=='V'||o.offline||o.omit||o.noPower||
     (o.event!==undefined&&o.event!==eventKey))return []
  const samples=sky(o)
  const allowed=m=>samples[m].star>=o.minAlt&&samples[m].sun<=-18
  const runs=[]
  for(let i=o.start;i<o.end;i++){
    if(allowed(i)&&allowed(i+1)){
      if(runs.at(-1)?.end===i)runs.at(-1).end++
      else runs.push({o,start:i,end:i+1})
    }
  }
  return runs
}
const minimum=(r,n,limit)=>Math.max(r.o.overlap,n.o.overlap,limit)
// Intersect the actual clipped intervals. A gap never counts as a zero-minute transfer.
const overlap=(r,n)=>Math.max(0,Math.min(r.end,n.end)-Math.max(n.start,r.start))
function solve(offers,limit=20,select=windows,length=duration,allowTies=false){
  if(!Array.isArray(offers)||!Number.isSafeInteger(limit)||limit<0)throw RangeError('Invalid planning inputs')
  const runs=[...new Set(offers)].flatMap(select).sort((a,b)=>a.start-b.start||b.end-a.end)
  const gaps=[]
  let end=0
  const lengths=new Map()
  for(const r of runs){
    if(r.start>end)gaps.push([end,r.start])
    end=Math.max(end,r.end)
    lengths.set(r.o,(lengths.get(r.o)||0)+r.end-r.start)
  }
  if(end<length)gaps.push([end,length])
  const best=[...lengths].sort((a,b)=>b[1]-a[1])[0]||[null,0]
  const covered=length-gaps.reduce((sum,[a,b])=>sum+b-a,0)
  // Replay legs must extend the frontier. The private checker also allows
  // a simultaneous transfer when observations can serve both comparisons.
  // Breadth-first search minimizes leg count.
  const queue=runs.filter(r=>r.start===0)
  const prior=new Map(queue.map(r=>[r,null]))
  let chain=null,short=null,deficit=Infinity
  for(const r of queue){
    if(r.end===length){
      chain=[]
      for(let leg=r;leg;leg=prior.get(leg))chain.push(leg)
      chain.reverse()
      break
    }
    for(const n of runs){
      if(n.end<r.end||(!allowTies&&n.end===r.end)||prior.has(n)||r.o===n.o)continue
      const need=minimum(r,n,limit),shared=overlap(r,n)
      const missing=Math.max(0,n.start-r.end)+need-shared
      if(missing<=0){prior.set(n,r);queue.push(n)}
      else if(missing<deficit){short={r,n,need,shared};deficit=missing}
    }
  }
  return {chain,runs,covered,best,gaps,short:chain?null:short}
}

// A locally short overlap is useful for diagnosis but may lead to a dead end.
// Search for a single earlier start joining an intact prefix to an intact suffix.
function propose(offers,limit=20){
  const {runs,chain}=solve(offers,limit)
  if(chain)return null
  const ordered=[...runs].sort((a,b)=>a.end-b.end)
  const prefix=[]
  for(const n of ordered){
    if(n.start===0||prefix.some(r=>r.end<n.end&&r.o!==n.o&&n.start<=r.end&&overlap(r,n)>=minimum(r,n,limit)))prefix.push(n)
  }
  if(!prefix.length)return null
  const suffix=[],options=[]
  for(const n of ordered.reverse()){
    // Latest this leg could start and still reach the end. A late start may
    // need to move for the outgoing handoff as well as the incoming one.
    let latest=n.end===duration?n.start:-1
    for(const t of suffix){
      if(n.end>=t.end||n.o===t.o)continue
      const bound=n.end-minimum(n,t,limit)
      if(t.start<=bound)latest=Math.max(latest,bound)
    }
    if(latest<0)continue
    if(n.start<=latest)suffix.push(n)
    if(n.start!==n.o.start||!n.start)continue
    let best=null
    for(const r of prefix){
      if(r.end>=n.end||r.o===n.o)continue
      const need=minimum(r,n,limit)
      if(r.start>r.end-need)continue
      const earlier=Math.min(r.end-need,latest)
      // The club protocol permits at most 90 minutes of flexibility.
      // Actual willingness within this bound is decided by the club.
      if(earlier>=n.start||earlier<(n.o.earliest??0)||n.start-earlier>90||earlier<=(best?.earlier??-1))continue
      best={r,n,need,shared:overlap(r,n),earlier}
    }
    if(best)options.push(best)
  }
  options.sort((a,b)=>(a.n.start-a.earlier)-(b.n.start-b.earlier))
  for(const candidate of options){
    const {n,earlier}=candidate
    const revised={...n.o,start:earlier}
    // A mathematical intersection can fall below the horizon or after dawn.
    // Replay the entire plan with the revised offer and unchanged peers.
    const trial=solve(offers.map(o=>o===n.o?revised:o),limit)
    if(trial.chain&&trial.runs.some(r=>r.o===revised&&r.start===earlier&&r.end===n.end))return candidate
  }
  return null
}
function validate(o){
  if(!positionOK(o)||!intervalOK(o)||o.event!==eventKey||typeof o.name!=='string'||
    !/^[\p{L} .-]{1,32}$/u.test(o.name)||!/[\p{L}]/u.test(o.name)||
    !Number.isSafeInteger(o.version)||o.version<1||!['V','R'].includes(o.filter)||typeof o.withdrawn!=='boolean')throw Error('Invalid offer')
  return Object.fromEntries(['event','name','lat','lon','version','start','end','overlap','minAlt','filter','withdrawn'].map(k=>[k,o[k]]))
}
return {date,clock,span,sky,solve,validate,propose,windows,duration,samples,eventKey}
}
const future=typeof location!=='undefined' && /\/(?:index\.html|classic\.html|club\.html)?$/.test(location.pathname) &&
  new URLSearchParams(location.search).get('event')==='2027'
const {date,clock,span,sky,solve,validate,propose,windows,duration,samples,eventKey}=createPlan(future)
if(typeof module!=='undefined')module.exports={solve,propose,sky,validate,windows,span,createPlan}
