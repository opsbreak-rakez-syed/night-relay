const test=require('node:test'), assert=require('node:assert/strict'),fs=require('fs')
const {prepare,assess,parse}=require('../audit-core.js')
const text=fs.readFileSync(require.resolve('../sample.csv'),'utf8')
const sample={from:'2021-12-07T22:00',to:'2021-12-08T12:00',ra:140.65654167,dec:50.60372222,limit:20,band:'V',text}
test('Withdrawal requires time for both handoffs in addition to the chronological gap',()=>{
 const data=prepare(sample),full=assess(data),lost=assess(data,'Halifax')
 assert.equal(full.chain.length,3)
 assert.equal(full.covered,840)
 assert.equal(full.losses[1].extra,220)
 assert.deepEqual(lost.reserve,{start:360,end:620,minutes:260})
 assert.deepEqual(lost.gaps,[[380,600]])
 assert.ok(assess(data).chain)
})
test('Same UTC minutes, but a high altitude threshold removes 71 minutes from the reserve',()=>{
 const reserve=text.replace('Halifax,45,-64','Reserve,46,-72').replace('08:35,V,32','08:20,V,55')
 assert.deepEqual(assess(prepare({...sample,text:reserve})).gaps,[[380,451]])
 const eligible=reserve.replace('V,55','V,30')
 assert.ok(assess(prepare({...sample,text:eligible})).chain)
 assert.equal(assess(prepare({...sample,text:eligible.replace('V,30,20','R,30,20')})).covered,620)
})
test('Smallest single change can advance a start or extend an end',()=>{
 const custom=text.replace('Halifax,45,-64','Reserve,46,-72').replace('04:00','03:50').replace('08:35,V,32,20','08:29,V,30,30')
 const r=assess(prepare({...sample,text:custom}))
 assert.equal(r.covered,840)
 assert.deepEqual(r.fixes.find(x=>x.name==='Reserve'),{name:'Reserve',edge:'end',at:630,minutes:1})
 const t=assess(prepare({...sample,text:custom.replace('03:50','03:51').replace('08:29','08:30')}))
 assert.equal(t.fixes.length,2)
 assert.deepEqual(t.fixes.find(x=>x.name==='Reserve'),{name:'Reserve',edge:'start',at:350,minutes:1})
})
test('Different night, polar target, one active band, 24h with clipped UTC endpoints',()=>{
 const other={from:'2026-12-24 00:00',to:'2026-12-25 00:00',ra:50,dec:88,band:'R',limit:10,text:'Polar,89,0,2026-12-23 19:00,2026-12-25 01:00,R,45,10'}
 const north=assess(prepare(other))
 assert.equal(north.covered,1440)
 assert.equal(assess(prepare({...other,dec:-88})).covered,0)
 assert.equal(assess(prepare({...other,band:'r'})).covered,0)
 assert.equal(assess(prepare({...other,band:'V'})).covered,0)
})
test('Strict date and row parsing rejects wrong nights, blank values and duplicate sites',()=>{
 for(const partial of [{ra:''},{dec:91},{ra:360},{to:'2021-12-09 00:01'},{from:'2021-02-29 22:00'},{text:text.replace('Prague','Boise')},{text:text.replaceAll('2021-12-08','2020-12-08')},{text:text.replace(',-64,',',,')},{text:text.replace('Prague','=A1')}])
 assert.throws(()=>parse({...sample,...partial}))
 assert.equal(parse({...sample,text:text.replaceAll(',','\t')}).offers.length,3)
})
test('A pair can pass a comparison on to a third site at a shared end time',()=>{
 const text='A,90,0,2021-12-07 22:00,2021-12-07 23:00,V,0,30\nB,90,0,2021-12-07 22:29,2021-12-07 23:00,V,0,5\nC,90,0,2021-12-07 22:55,2021-12-08 12:00,V,0,5'
 const group=assess(prepare({...sample,limit:5,text}))
 assert.deepEqual(group.chain.map(r=>r.o.name),['A','B','C'])
 assert.equal(group.fixes,undefined)
})
