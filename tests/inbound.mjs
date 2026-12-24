import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const servers=[];
async function site(port){const h=spawn(process.execPath,['serve.mjs',String(port)],{windowsHide:true});servers.push(h);await once(h.stdout,'data');return 'http://127.0.0.1:'+port+'/'}
const b=await chromium.launch({channel:'chrome'});
try{
 const caller=await site(9431),peer=process.env.SITE||await site(9432);
 const p=await b.newPage();await p.goto(caller);
 const results=await p.evaluate(async url=>{
  const {ActionBridgeClient}=await import('./runtime/action-transport.js');
  const m=await (await fetch(url+'agent-manifest.json',{credentials:'omit'})).json();
  const client=new ActionBridgeClient(new URL(m.actions.bridge,url).href,m.brand);
  try{
   await client.connect();
   const catalog=await client.request('catalog');
   const execute=(name,args)=>client.request('execute',{name,args,requestId:crypto.randomUUID(),slyData:{}});
   const input={latitude:46,longitude:-72,startMinute:350,endMinute:632,minAltitude:30,clubOverlap:27};
   return [catalog.map(x=>x.effect),await execute('read_relay',{}),await execute('read_relay',{omit:'Halifax'}),await execute('test_replacement',input),await execute('test_replacement',{...input,minAltitude:90}),await execute('read_campaign',{}),await execute('read_campaign',{omit:'GDAI'})];
  }finally{client.dispose()}
 },peer);
 assert.deepEqual(results[0],['read','read','read']);assert.equal(results[1].coveredMinutes,840);assert.equal(results[1].connected,false);
 assert.equal(results[2].minutesMissing,220);assert.equal(results[3].connected,true);assert.equal(results[4].connected,false);
 assert.equal(results[5].runCount,13);assert.equal(results[5].gaps[0].seconds,6970);assert.equal(results[6].gaps[0].seconds,9925)
 console.log('PASS: fresh third-party caller, historical campaign and exclusion, three public read-only actions, 840/840 failed handoff, 220-minute gap, replacement and altitude rejection');
}finally{await b.close();servers.forEach(s=>s.kill())}
