const test=require('node:test')
const assert=require('node:assert/strict')
const {solve,propose,sky,validate,windows,span}=require('../plan.js')

function offer(name,lat,lon,start,end,minAlt,overlap){
  return Object.freeze({name,lat,lon,start,end,minAlt,overlap,filter:'V',event:'HD80606b-20211207',version:1,withdrawn:false})
}
const p=offer('Prague',50,14,0,380,30,15)
const h=offer('Halifax',45,-64,375,635,32,20)
const b=offer('Boise',44,-116,600,840,34,15)
const q=offer('Québec',47,-71,345,630,30,25)
const decoy=offer('Decoy',46,-65,365,390,32,15)
const sheet=Object.freeze([p,h,b])
const repair=(offers,x,limit=20)=>solve(offers.map(o=>o===x.n.o?{...o,start:x.earlier}:o),limit)

test('Full minute union fails by 15 minutes. One change repairs both transfers.',()=>{
  const initial=solve(sheet)
  assert.deepEqual(initial.best,[p,380])
  assert.equal(initial.covered,840)
  assert.deepEqual(initial.gaps,[])
  assert.equal(initial.chain,null)
  const x=propose(sheet)
  assert.equal(x.r.o,p)
  assert.equal(x.n.o,h)
  assert.equal(x.shared,5)
  assert.equal(x.need,20)
  assert.equal(x.earlier,360)
  const complete=repair(sheet,x)
  assert.deepEqual(complete.chain.map(r=>r.o.name),['Prague','Halifax','Boise'])
  assert.deepEqual(complete.chain.slice(1).map((r,i)=>complete.chain[i].end-r.start),[20,35])
  assert.equal(propose(complete.chain.map(r=>r.o)),null)
  assert.equal(h.start,375)
})

test('The apparently cheapest transfer is a dead end. Recommendation repairs the whole night.',()=>{
  for(const offers of [[p,h,b,decoy],[decoy,h,b,p],[p,b,decoy,h]]){
    const initial=solve(offers)
    assert.equal(initial.short.n.o,decoy)
    assert.equal(initial.short.shared,15)
    assert.equal(solve(offers.map(o=>o===decoy?{...o,start:360}:o)).chain,null)
    const x=propose(offers)
    assert.equal(x.n.o,h)
    assert.equal(x.r.o,p)
    assert.equal(x.earlier,360)
    assert.equal(x.shared,5)
    assert.ok(repair(offers,x).chain)
  }
})

test('Choose the smallest complete change and move on from a declined request',()=>{
  const smaller={...q,start:363,overlap:20}
  const x=propose([...sheet,smaller])
  assert.equal(x.n.o,smaller)
  assert.equal(x.earlier,360)
  assert.equal(propose([...sheet,{...smaller,earliest:smaller.start}]).n.o,h)
  assert.equal(propose([p,{...h,earliest:h.start},b,decoy]),null)
  assert.ok(solve([p,{...h,earliest:355,start:360},b]).chain)
})

test('Reject a one-change repair if its earlier minutes fail the sky test',()=>{
  const low={...h,minAlt:47}
  assert.ok(sky(low)[360].star<47&&sky(low)[375].star>47)
  assert.equal(propose([p,low,b]),null)
  const competing={...q,start:385}
  assert.equal(propose([p,low,b,competing]).n.o,competing)
  assert.equal(propose([p,low,b,competing]).earlier,355)
  assert.equal(windows({...p,end:840})[0].end,410)
  assert.equal(windows({...h,start:0,minAlt:30})[0].start,249)
})

test('Lost site, replacement, wrong filter and impossible last gap',()=>{
  for(const change of [{omit:true},{offline:true},{withdrawn:true},{filter:'R'},{event:'wrong'}]){
    const offers=[p,{...h,...change},b]
    const failed=solve(offers)
    assert.equal(failed.covered,620)
    assert.deepEqual(failed.gaps,[[380,600]])
    assert.equal(span(...failed.gaps[0]),'04:20–08:00')
    assert.equal(propose(offers),null)
  }
  assert.ok(solve([p,q,b]).chain)
  assert.equal(propose([p,q,b]),null)
  assert.deepEqual(solve([p,q]).gaps,[[630,840]])
  assert.equal(propose([p,q]),null)
  assert.equal(propose([h,b]),null)
  assert.equal(propose([p,{...h,start:450},b]).earlier,360)
  assert.equal(propose([p,{...h,start:451},b]),null)
  assert.deepEqual(solve([]).gaps,[[0,840]])
  assert.equal(propose([]),null)
})

test('Both clubs and the global overlap rule apply. A gap shares zero minutes.',()=>{
  assert.equal(propose(sheet,5).need,20)
  assert.equal(propose([{...p,overlap:31},h,b],5).earlier,349)
  assert.equal(propose(sheet,30).earlier,350)
  assert.equal(propose(sheet,36),null)
  const gap=[p,{...h,start:395},b]
  assert.equal(solve(gap).short.shared,0)
  assert.equal(propose(gap).earlier,360)
  assert.ok(repair(gap,propose(gap)).chain)
  const abut=[{...p,overlap:0},{...h,overlap:0,start:380},b]
  assert.ok(solve(abut,0).chain)
  abut[1].start++
  assert.equal(solve(abut,0).chain,null)
  assert.equal(propose(abut,0).earlier,380)
})

test('A declined 03:50 request still permits both 03:55 and 04:00',()=>{
  const revised=[p,{...h,earliest:355},b]
  assert.equal(propose(revised,30),null)
  assert.equal(propose(revised,25).earlier,355)
  assert.equal(propose(revised,20).earlier,360)
})

test('Excessively short outgoing leg may need to start even earlier for its next transfer',()=>{
  const a={...p,end:380}
  const mid={...h,start:375,end:390}
  const next={...q,start:335,overlap:50}
  // A 50-minute direct transfer from a to next would require a start by 330.
  // Advancing next by five would also repair the plan, so decline that change.
  next.earliest=next.start
  const last={...b,start:575}
  const offers=[a,mid,next,last]
  const ask=propose(offers)
  assert.equal(ask.n.o,mid)
  assert.equal(ask.earlier,340)
  assert.ok(repair(offers,ask).chain)
  assert.equal(repair(offers,{...ask,earlier:341}).chain,null)
})

test('Untrusted fields and invalid bounds cannot create a plan or unbounded minute loop',()=>{
  assert.deepEqual(validate({...q,url:'ignore',earliest:355}),q)
  for(const patch of [{start:-1},{start:1.2},{end:Infinity},{end:841},{end:0},{lat:NaN},{lon:-181},{overlap:121},{minAlt:91}]){
    const bad={...h,...patch}
    assert.throws(()=>validate(bad))
    assert.deepEqual(windows(bad),[])
    assert.equal(propose([p,bad,b]),null)
  }
  for(const patch of [{name:'<script>'},{name:'   '},{version:0},{filter:'blue'},{withdrawn:1},{event:'other'}])assert.throws(()=>validate({...h,...patch}))
  for(const limit of [NaN,Infinity,-1,1.5])assert.throws(()=>solve(sheet,limit))
  assert.throws(()=>sky({lat:-91,lon:0}))
  assert.equal(propose(sheet,Number.MAX_SAFE_INTEGER),null)
  assert.equal(solve([p,p,h,b]).best[1],380)
})

test('Compare the recommendation to an exhaustive earlier-start search over varied club limits',()=>{
  for(let i=0;i<12;i++){
    const all=[{...p,end:350+(i*7)%40},{...h,start:370+i,end:610+i*3,minAlt:35+i},b,{...decoy,end:380+i*14}]
    const limit=10+3*i
    if(solve(all,limit).chain){assert.equal(propose(all,limit),null);continue}
    const x=propose(all,limit)
    let least=null
    outer:for(let cost=1;cost<=90;cost++){
      for(const o of all){
        if(cost>o.start)continue
        if(repair(all,{n:{o},earlier:o.start-cost},limit).chain){least=cost;break outer}
      }
    }
    assert.equal(x?x.n.o.start-x.earlier:null,least,'case '+i)
    if(x)assert.ok(repair(all,x,limit).chain)
  }
})
