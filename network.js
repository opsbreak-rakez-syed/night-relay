import {Engine} from './runtime/engine.js';
import {AgentNetwork,validateNetwork} from './runtime/kernel.js';
import {RemoteRegistry} from './runtime/remote.js';
import {runAgent} from './runtime/runner.js';
import {marker,checkPolicy} from './publisher.mjs';

export function clubAddress(value) {
 const url=new URL(value);
 if ((url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))||
   url.username || url.password || url.href.includes('?') || url.href.includes('#') || !url.pathname.endsWith('/club'))
   throw Error('Use a public HTTPS network URL ending in /club. Loopback addresses work for testing.');
 return url.href;
}
async function readFile(url,signal){
 const r=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal,referrerPolicy:'no-referrer'});
 if(!r.ok||!r.body)throw Error('The club files are unavailable. Check the address and public access.');
 const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,text='';
 while(true){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>65536){await reader.cancel();throw Error('Club files must be under 64 KB each.')}
  text+=decoder.decode(value,{stream:true});
 }
 return JSON.parse(text+decoder.decode(),(key,value)=>{
  if(['__proto__','constructor','prototype'].includes(key))throw Error('Unsupported field.');
  return value;
 });
}
export function rule(data,request,validate){
 if(!Number.isSafeInteger(data.flex)||data.flex<0||data.flex>90)throw Error('Invalid earlier-start allowance.');
 const o=validate(data.offer);
 if(request.action==='offer')return {answer:'OFFER',offer:o};
 if(request.action!=='propose'||request.version!==o.version)throw Error('The offer changed. Check published offers first.');
 const accept=!o.withdrawn&&Number.isInteger(request.start)&&request.start>=0&&request.start<o.start&&o.start-request.start<=data.flex;
 return {answer:accept?'ACCEPT':'DECLINE',offer:accept?{...o,start:request.start}:o};
}

// Each instance has one explicit user-approved URL and one public operation.
// No publisher script, model configuration, private context or onward tools run.
class Relay extends Engine {
 async resolveLink(name){
  if(name!=='club')throw Error('Only the club link is available.');
  return this.address;
 }
 async requestConsent(info){
  return info.kind==='network'&&info.peerOrigin===new URL(this.address).host?'allow':'decline';
 }
 async resolveMcp(){throw Error('No onward tools.')}
 async resolveRemote(ref,chain,parentSpan,sourceManifest,sourceBase){
  if(ref!==this.address||sourceBase!==this.top.base||this.used)throw Error('Club permission expired.');
  const {folder,name,key}=RemoteRegistry.peerOf(ref,sourceBase);
  this.registry.checkCycle(chain,folder,name);
  return {invoke:async (_input,{composition})=>{
   if(this.used)throw Error('Club permission expired.');
   this.used=true;
   const signal=AbortSignal.timeout(12000);
   const manifest=await readFile(new URL('agent-manifest.json',ref),signal);
   const entries=manifest.networks?.filter(e=>e.name==='club');
   if(entries?.length!==1||entries[0].front_man!=='observer'||!['./club.network.json','club.network.json'].includes(entries[0].hocon)||manifest.actions||manifest.coded_tools)throw Error('A data-only club manifest is required.');
   const graph=await readFile(new URL('club.network.json',ref),signal);
   const observer=graph.tools?.[0];
   if(!Array.isArray(graph.tools)||graph.tools.length!==1||observer?.name!=='observer'||
      !Array.isArray(observer.tools)||observer.tools.length||observer.class||observer.toolbox||observer.command||
      graph.links||graph.link_slots||graph.commondefs||graph.cruse||graph.actions||graph.coded_tools||
      typeof observer.instructions!=='string'||observer.instructions.split(marker).length!==2)
    throw Error('Unsupported observer graph.');
   const network=new AgentNetwork(graph,name);
   if(network.findFrontMan()!=='observer'||validateNetwork(network).errors.length)throw Error('Invalid observer network.');
   const llm=Object.create(this.top.llm);
   llm.chat=async ({messages,tools})=>{
    if(tools?.length)throw Error('Unexpected observer tools.');
    const policy=JSON.parse(messages[0].content.split(marker)[1].trim());
    const query=JSON.parse(messages.at(-1).content);
    const published=checkPolicy(policy);
    this.reply=rule(published,query,this.validate);
    this.reply.flex=published.flex;
    return {content:this.reply.answer,toolCalls:[]};
   };
   const path=[...chain,key];
   const ctx=this._makeCtx({network,base:folder,manifest:{},llm,slyData:{},history:[],composition,chain:path,isTop:false});
   ctx.maxSteps=1;
   const result=await runAgent(ctx,'observer',JSON.stringify(this.request),parentSpan,path);
   if(result.text!==this.reply?.answer)throw Error('No matching club decision.');
   return {result,slyData:{}};
  }};
 }
}
export async function contact(address,request,validate){
 const engine=new Relay({originUrl:new URL('./',import.meta.url).href});
 Object.assign(engine,{address:clubAddress(address),request,validate});
 await engine.loadTop();
 const lead=engine.topFrontSpec();lead.tools=['club'];
 engine.top.llm.chat=async({messages,tools})=>{
  const response=messages.find(m=>m.role==='tool');
  if(response)return {content:response.content,toolCalls:[]};
  if(!tools.some(t=>t.function.name==='club'))throw Error('The planner cannot find its club link.');
  return {content:'',toolCalls:[{id:crypto.randomUUID(),type:'function',function:{name:'club',arguments:JSON.stringify({request:JSON.stringify(request)})}}]};
 };
 const output=await engine.run(JSON.stringify(request));
 if(!engine.reply||!output.includes(engine.reply.answer))throw Error(output.includes('offer changed')?'The offer changed. Check published offers first.':'Club unavailable or invalid. Verify the network URL and access.');
 return engine.reply;
}
