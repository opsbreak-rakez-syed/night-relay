import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {compile,marker} from '../publisher.mjs'

test('Public examples reload as single observer networks and reproduce their original files', async()=>{
  for (const [folder,name,flex] of [['prague','Prague',0],['halifax','Halifax',20],['boise','Boise',10],['quebec','Québec',15]]) {
    const load=async path=>JSON.parse(await readFile(new URL('../clubs/'+folder+'/'+path,import.meta.url),'utf8'))
    const graph=await load('club.network.json')
    assert.deepEqual(graph.tools[0].tools,[])
    const policy=JSON.parse(graph.tools[0].instructions.split(marker)[1])
    assert.equal(policy.offer.name,name)
    assert.equal(policy.flex,flex)
    for (const [path,value] of Object.entries(compile(policy))) assert.deepEqual(await load(path),value)
    for(const x of [-1,1.5,91,'1']) assert.throws(()=>compile({...policy,flex:x}))
    for(const changes of [{version:0},{start:policy.offer.end},{name:'   '},{lat:91},{notes:'private'},{event:'another'}])
      assert.throws(()=>compile({...policy,offer:{...policy.offer,...changes}}))
  }
})
