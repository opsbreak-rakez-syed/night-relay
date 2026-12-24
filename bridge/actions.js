import {runs,analyze,source} from '../campaign.mjs'
// Cross-origin callers see a new public rehearsal only. Never read the
// coordinator tab, saved values, peer links, chat or credentials here.
export function registerActions(actions){
 const bounded=(minimum,maximum)=>({type:'integer',minimum,maximum});
 const common={effect:'read',availability:'bridge',callerOrigins:['*']};
 const rules={overlap:bounded(5,90)};
 const schema=properties=>({type:'object',additionalProperties:false,properties});
 function assess({overlap=20,omit},candidate){
   const defaults=[['Prague',50,14,0,380,30,15],['Halifax',45,-64,375,635,32,20],['Boise',44,-116,600,840,34,15]];
   const offers=defaults.map(([name,lat,lon,start,end,minAlt,minimum])=>({name,lat,lon,start,end,minAlt,overlap:minimum,version:1,withdrawn:false,filter:'V',event:'HD80606b-20211207'})).filter(o=>o.name!==omit);
   if(candidate)offers.push(validate(candidate));
   const plan=solve(offers,overlap);
   return {simulation:true,source:'Original example hours',startUTC:'2021-12-07T22:00Z',coveredMinutes:plan.covered,requiredMinutes:840,
     minimumOverlapMinutes:overlap,connected:!!plan.chain,minutesMissing:840-plan.covered,gapsUTC:plan.gaps.map(([a,b])=>[clock(a),clock(b)]),
     relay:(plan.chain||[]).map(r=>({site:r.o.name,startUTC:clock(r.start),endUTC:clock(r.end)}))};
 }
 actions.register({...common,name:'read_relay',description:'Test the original example hours for HD 80606 b with an optional club removed. No access to any open plan.',
  inputSchema:schema({...rules,omit:{type:'string',enum:['Prague','Halifax','Boise']}}),execute:args=>assess(args)});
 const fields={latitude:{type:'number',minimum:-90,maximum:90},longitude:{type:'number',minimum:-180,maximum:180},
   startMinute:bounded(0,839),endMinute:bounded(1,840),minAltitude:bounded(0,90),clubOverlap:bounded(0,120)};
 actions.register({...common,name:'test_replacement',description:'Replace Halifax with a proposed public V-band slot. Times are whole minutes from 22:00 UTC, 7 Dec 2021. Use public coordinates only.',
   inputSchema:{...schema({...rules,...fields}),required:Object.keys(fields)},
   execute:q=>assess({overlap:q.overlap,omit:'Halifax'},{name:'Visiting club',event:'HD80606b-20211207',version:1,withdrawn:false,filter:'V',lat:q.latitude,lon:q.longitude,start:q.startMinute,end:q.endMinute,minAlt:q.minAltitude,overlap:q.clubOverlap})});
 actions.register({...common,name:'read_campaign',description:'Measure gaps between published HD 80606 b run boundaries. Optionally exclude one run. No access to private schedules.',
   inputSchema:schema({omit:{type:'string',enum:runs.map(r=>r.id)}}),
   execute:({omit})=>({...analyze(omit),omitted:omit||null,source,runIds:runs.map(r=>r.id),startUTC:'2021-12-07T22:00:00Z',endUTC:'2021-12-08T12:00:00Z',
     scope:'Table 2 span union only. No continuity or data quality inference.'})});
}
