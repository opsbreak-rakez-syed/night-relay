import {runs,analyze,source} from '../campaign.mjs'
import {readRelay,checkSky} from '../site-actions.js'
import {registerVacancies} from '../vacancy-actions.mjs'

// Each request starts with public samples. Never read the coordinator tab,
// saved values, peer links, chat or credentials here.
function publicReplay(event){
 const plan=createPlan(event==='2027');
 return {...plan,getOffers:()=>plan.samples,getMinute:()=>375,getLimit:()=>20};
}

function assess(q,replace=false){
 const api=publicReplay(q.event);
 const {samples,clock,date,duration,eventKey}=api;
 if(replace){
   // In both events the visiting club replaces the middle leg.
   samples[1]=api.validate({name:'Visiting club',event:eventKey,version:1,withdrawn:false,filter:'V',
     lat:q.latitude,lon:q.longitude,start:q.startMinute,end:q.endMinute,minAlt:q.minAltitude,overlap:q.clubOverlap});
 }
 const summary=readRelay(q,api);
 if(q.omit&&!summary.names.includes(q.omit))throw Error(summary.explanation);
 const offers=samples.filter(o=>o.name!==q.omit);
 const plan=api.solve(offers,summary.limit);
 const trial=plan.short&&!plan.gaps.length ? api.propose(offers,summary.limit) : null;
 const short=trial||plan.short;
 return {...summary,simulation:true,source:replace?'Example hours with visiting club':'Original example hours',
   startUTC:date(0).toISOString().slice(0,16)+'Z',coveredMinutes:plan.covered,requiredMinutes:duration,
   minimumOverlapMinutes:summary.limit,minutesMissing:duration-plan.covered,gapsUTC:plan.gaps.map(([a,b])=>[clock(a),clock(b)]),
   shortfallMinutes:short&&!plan.gaps.length ? short.need-short.shared : null,
   trialClub:trial?.n.o.name??null,trialStartUTC:trial?clock(trial.earlier):null,
   relay:(plan.chain||[]).map(r=>({site:r.o.name,startUTC:clock(r.start),endUTC:clock(r.end)}))};
}

export function registerActions(actions){
 const bounded=(minimum,maximum)=>({type:'integer',minimum,maximum});
 const common={effect:'read',availability:'bridge',callerOrigins:['*']};
 const event={type:'string',enum:['2021','2027'],default:'2021',
   description:'Public example starting 7 Dec 2021 at 22:00 UTC or 14 Feb 2027 at 08:00 UTC.'};
 const rules={event,overlap:bounded(0,120)};
 const schema=properties=>({type:'object',additionalProperties:false,properties});
 actions.register({...common,name:'read_relay',description:'Test public HD 80606 b example hours for gaps, handoffs and a hypothetical earlier start. No access to any open plan.',
   inputSchema:schema({...rules,omit:{type:'string',enum:['Prague','Halifax','Boise','Alaska','Tokyo','Ladakh']},
     compare:{type:'boolean',description:'Compare all six planner overlap settings.'}}),execute:q=>assess(q)});
 actions.register({...common,name:'check_sky',description:'Calculate star and Sun altitudes over the public example clubs, independent of any open plan.',
   inputSchema:schema({event,utc:{type:'string',maxLength:5,description:'HH:MM UTC. Defaults to 04:15 in 2021 or 14:15 in 2027.'}}),
   execute:q=>{
     const api=publicReplay(q.event);
     return {simulation:true,event:api.eventKey,...checkSky(q,api)};
   }});
 const fields={latitude:{type:'number',minimum:-90,maximum:90},longitude:{type:'number',minimum:-180,maximum:180},
   startMinute:bounded(0,839),endMinute:bounded(1,840),minAltitude:bounded(0,90),clubOverlap:bounded(0,120)};
 actions.register({...common,name:'test_replacement',description:'Replace Halifax (2021) or Tokyo (2027) with a proposed public V-band slot. Times are whole minutes from the event start. Use public coordinates only.',
   inputSchema:{...schema({...rules,...fields}),required:Object.keys(fields)},execute:q=>assess(q,true)});
 actions.register({...common,name:'read_campaign',description:'Measure gaps between published HD 80606 b run boundaries. Optionally exclude one run. No access to private schedules.',
   inputSchema:schema({omit:{type:'string',enum:runs.map(r=>r.id)}}),
   execute:({omit})=>({...analyze(omit),omitted:omit||null,source,runIds:runs.map(r=>r.id),startUTC:'2021-12-07T22:00:00Z',endUTC:'2021-12-08T12:00:00Z',
     scope:'Table 2 span union only. No continuity or data quality inference.'})});
 registerVacancies(actions,common)
}
