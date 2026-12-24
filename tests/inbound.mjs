import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const servers=[];
async function site(port){const h=spawn(process.execPath,['serve.mjs',String(port)],{windowsHide:true});servers.push(h);await once(h.stdout,'data');return 'http://127.0.0.1:'+port+'/'}
const b=await chromium.launch({channel:'chrome'});
try{
 const caller=await site(9431),peer=process.env.SITE?.replace(/\/?$/,'/')||await site(9432);
 const context=await b.newContext();
 const p=await context.newPage();await p.goto(caller);
 // A separate tab at the actual peer has an in-progress, private site.
 // Neither the local fields nor this visitor's changed handoff belong in public replies.
 const owner=await context.newPage();
 await owner.goto(peer+'#2027');
 await owner.waitForSelector('#night[data-year="2027"]');
 if(!await owner.isVisible('#handoff'))await owner.click('#more');
 await owner.fill('#name','Private Summit');
 await owner.fill('#lat','41.2345');
 await owner.fill('#lon','-82.5678');
 await owner.fill('#handoff','33');
 const requests=[];
 p.on('request',req=>requests.push([req.method(),req.url()]));
 const results=await p.evaluate(async url=>{
  const {ActionBridgeClient}=await import('./runtime/action-transport.js');
  const m=await (await fetch(url+'agent-manifest.json',{credentials:'omit'})).json();
  const client=new ActionBridgeClient(new URL(m.actions.bridge,url).href,m.brand);
  try{
   await client.connect();
   const catalog=await client.request('catalog');
   const execute=(name,args)=>client.request('execute',{name,args,requestId:crypto.randomUUID(),slyData:{}});
   const input={latitude:46,longitude:-72,startMinute:350,endMinute:632,minAltitude:30,clubOverlap:27};
   return [catalog,await execute('read_relay',{}),await execute('read_relay',{omit:'Halifax'}),await execute('test_replacement',input),await execute('test_replacement',{...input,minAltitude:90}),await execute('read_campaign',{}),await execute('read_campaign',{omit:'GDAI'}),
     await execute('read_relay',{event:'2027',omit:'Tokyo'}),
     await execute('test_replacement',{...input,event:'2027',latitude:36,longitude:140,startMinute:360,endMinute:635,clubOverlap:20}),
     await execute('check_sky',{event:'2027',utc:'04:15'}),
     await execute('read_relay',{}),await execute('read_vacancy',{}),await execute('test_vacancy',{latitude:45,longitude:-64})];
  }finally{client.dispose()}
 },peer);
 assert.deepEqual(results[0].map(x=>x.name).sort(),['check_sky','read_campaign','read_relay','read_vacancy','test_replacement','test_vacancy']);
 for(const entry of results[0]){
  assert.equal(entry.effect,'read');
  assert.equal(entry.availability,'bridge');
  assert.deepEqual(entry.slyData,{reads:[],writes:[]});
 }
 assert.equal(results[1].coveredMinutes,840);assert.equal(results[1].connected,false);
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
  const read=args=>call(guide,'website_read_vacancy',args);
  const test=args=>call(guide,'website_test_vacancy',args);
  const vacancy=await read({});
  const halifax=await test({vacancy:vacancy.vacancy,latitude:45,longitude:-64});
  // The handoff is included in the follow-up request, not just the uncovered minutes.
  const [next]=halifax.nextShifts;
  const shift={vacancy:vacancy.vacancy,latitude:48,longitude:-53,shiftFrom:next.start,shiftTo:next.end};
  const short=await test({...shift,availableTo:'2021-12-08T02:28Z'});
  const finish=await test({...shift,availableFrom:next.start,availableTo:next.end});
  const empty=await read({vacancy:'2027'});
  const site={vacancy:empty.vacancy,latitude:36,longitude:140};
  const draft=await test({...site,name:'East',availableFrom:'2027-02-14T14:00Z',availableTo:'2027-02-14T18:20Z'});
  return {
   declared:manifest.actions.agentTools,vacancy,halifax,short,finish,empty,draft,
   noNameOrHours:await test(site),afterDraft:await read({vacancy:'2027'}),afterChain:await read({}),
   guide:websiteTools(guide),sky:websiteTools(sky),
   past:await call(guide,'website_read_relay',{compare:true}),
   future:await call(guide,'website_read_relay',{event:'2027',compare:true}),
   defaultSky:await call(sky,'website_check_sky',{}),
   futureSky:await call(sky,'website_check_sky',{event:'2027',utc:'14:00'})
  };
 },peer);
 assert.deepEqual(graph.declared.sort(),['check_sky','read_relay','read_vacancy','test_vacancy']);
 assert.deepEqual(graph.guide.sort(),['website_read_relay','website_read_vacancy','website_test_vacancy']);
 assert.deepEqual(graph.sky,['website_check_sky']);
 assert.deepEqual(graph.vacancy,results[11]);
 assert.deepEqual(graph.halifax,results[12]);
 assert.equal(graph.vacancy.status,'historical_gap');
 assert.deepEqual(graph.vacancy.gap,results[5].gaps[0]);
 assert.equal(graph.vacancy.request.minutes,157);
 assert.equal(graph.vacancy.request.handoffMinutes,20);
 assert.equal(graph.halifax.status,'partial');
 assert.equal(graph.halifax.eligibleMinutes,109);
 assert.equal(graph.halifax.blocked[0].reason,'star_too_low');
 assert.equal(graph.halifax.gapLeftSeconds,1653);
 assert.equal(graph.halifax.uncoveredMinutes,48);
 assert.deepEqual(graph.halifax.nextShifts,[{start:'2021-12-08T01:21Z',end:'2021-12-08T02:29Z',minutes:68}]);
 assert.equal(graph.short.status,'short_handoff');
 assert.equal(graph.short.gapLeftSeconds,0);
 assert.equal(graph.short.uncoveredMinutes,1);
 assert.equal(graph.short.eligibleMinutes,67);
 assert.equal(graph.finish.status,'fits');
 assert.equal(graph.finish.eligibleMinutes,68);
 assert.equal(graph.finish.gapLeftSeconds,0);
 assert.deepEqual(graph.finish.nextShifts,[]);
 assert.equal(graph.finish.offerDraft,null);
 assert.equal(graph.empty.status,'no_confirmed_offers');
 assert.equal(graph.empty.confirmedOffers,0);
 assert.equal(graph.empty.canReceiveOffers,false);
 assert.equal(graph.empty.request.minutes,840);
 assert.equal(graph.draft.booked,false);
 assert.equal(graph.draft.eligibleMinutes,260);
 assert.deepEqual(graph.draft.offerDraft,{offer:{event:'HD80606b-20270214',name:'East',lat:36,lon:140,
   start:360,end:620,minAlt:30,overlap:20,filter:'V',version:1,withdrawn:false},flex:0});
 assert.equal(graph.noNameOrHours.offerDraft,null);
 assert.deepEqual(graph.afterDraft,graph.empty);
 assert.deepEqual(graph.afterChain,graph.vacancy);
 assert.doesNotMatch(JSON.stringify([graph,results,requests]),/Private(?: |%20|\+)Summit|41\.2345|82\.5678/);
 assert.ok(requests.every(([method,url])=>method==='GET'&&!new URL(url).search));
 assert.equal(await owner.inputValue('#name'),'Private Summit');
 assert.equal(await owner.inputValue('#handoff'),'33');
 assert.equal(graph.past.shortfallMinutes,15);
 assert.equal(graph.past.trialStartUTC,'04:00');
 assert.match(graph.past.explanation,/5 min · short overlap/);
 assert.equal(graph.future.startUTC,'2027-02-14T08:00Z');
 assert.equal(graph.future.trialStartUTC,'14:00');
 assert.match(graph.future.explanation,/5 min · pass/);
 assert.match(graph.defaultSky.explanation,/04:15 UTC[\s\S]*Halifax · star/);
 assert.match(graph.futureSky.explanation,/14:00 UTC[\s\S]*Tokyo · star/);
 console.log('PASS: cross-origin graph discovery and dispatch, six public reads, Halifax to Newfoundland, 2027 draft, private tab isolation, relay, replacement, altitude rejection and historical exclusion');
}finally{await b.close();servers.forEach(s=>s.kill())}
