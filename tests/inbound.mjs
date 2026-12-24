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
   return [catalog.map(x=>x.effect),await execute('read_relay',{}),await execute('read_relay',{omit:'Halifax'}),await execute('test_replacement',input),await execute('test_replacement',{...input,minAltitude:90}),await execute('read_campaign',{}),await execute('read_campaign',{omit:'GDAI'}),
     await execute('read_relay',{event:'2027',omit:'Tokyo'}),
     await execute('test_replacement',{...input,event:'2027',latitude:36,longitude:140,startMinute:360,endMinute:635,clubOverlap:20}),
     await execute('check_sky',{event:'2027',utc:'04:15'}),
     await execute('read_relay',{})];
  }finally{client.dispose()}
 },peer);
 assert.deepEqual(results[0],['read','read','read','read']);assert.equal(results[1].coveredMinutes,840);assert.equal(results[1].connected,false);
 assert.equal(results[2].minutesMissing,220);assert.equal(results[3].connected,true);assert.equal(results[4].connected,false);
 assert.equal(results[5].runCount,13);assert.equal(results[5].gaps[0].seconds,6970);assert.equal(results[6].gaps[0].seconds,9925)
 assert.deepEqual(results[7].gapsUTC,[['14:20','18:00']]);
 assert.equal(results[8].connected,true);
 assert.deepEqual(results[8].relay.map(leg=>leg.site),['Alaska','Visiting club','Ladakh']);
 assert.match(results[9].explanation,/08:00 to 22:00/);
 assert.deepEqual(results[10],results[1]);

 // Discover and dispatch through the published graph as a partner network.
 // The two direct-only actions must not leak into either agent's tool table.
 assert.notEqual(new URL(caller).origin,new URL(peer).origin);
 const graph=await p.evaluate(async base=>{
  const {registerRemoteActions}=await import('./runtime/action-transport.js');
  const {AgentNetwork}=await import('./runtime/kernel.js');
  const {ActionRegistry}=await import('./runtime/actions.js');
  const {buildToolTable,dispatchToolCall}=await import('./runtime/runner.js');
  const load=async path=>(await fetch(new URL(path,base),{credentials:'omit'})).json();
  const manifest=await load('agent-manifest.json');
  const spec=manifest.networks.find(n=>n.name==='night_relay');
  const network=new AgentNetwork(await load(spec.hocon),spec.name);
  const actions=new ActionRegistry(),scope={base,network:network.name};
  await registerRemoteActions(actions,scope,manifest);
  const ctx={network,actions,manifest,baseOrigin:base,isTop:false,trace:{note(){}}};
  const table=async name=>(await buildToolTable(ctx,network.getAgentSpec(name),[],null)).toolByName;
  const guide=await table('relay_guide'),sky=await table('sky_reader');
  const websiteTools=tools=>[...tools.keys()].filter(name=>name.startsWith('website_'));
  async function call(tools,name,args){
   const entry=tools.get(name);
   if(entry?.kind!=='website')throw Error('Missing partner tool '+name);
   const receipt=await dispatchToolCall(ctx,entry,args,null,[]);
   if(receipt.status!=='succeeded')throw Error(receipt.error || receipt.status);
   return receipt.result;
  }
  return {
   guide:websiteTools(guide),sky:websiteTools(sky),
   past:await call(guide,'website_read_relay',{compare:true}),
   future:await call(guide,'website_read_relay',{event:'2027',compare:true}),
   defaultSky:await call(sky,'website_check_sky',{}),
   futureSky:await call(sky,'website_check_sky',{event:'2027',utc:'14:00'})
  };
 },peer);
 assert.deepEqual(graph.guide,['website_read_relay']);
 assert.deepEqual(graph.sky,['website_check_sky']);
 assert.equal(graph.past.shortfallMinutes,15);
 assert.equal(graph.past.trialStartUTC,'04:00');
 assert.match(graph.past.explanation,/5 min · short overlap/);
 assert.equal(graph.future.startUTC,'2027-02-14T08:00Z');
 assert.equal(graph.future.trialStartUTC,'14:00');
 assert.match(graph.future.explanation,/5 min · pass/);
 assert.match(graph.defaultSky.explanation,/04:15 UTC[\s\S]*Halifax · star/);
 assert.match(graph.futureSky.explanation,/14:00 UTC[\s\S]*Tokyo · star/);
 console.log('PASS: cross-origin graph discovery and dispatch, four public reads, both events, failed handoff, 220-minute gap, replacement, altitude rejection and historical exclusion');
}finally{await b.close();servers.forEach(s=>s.kill())}
