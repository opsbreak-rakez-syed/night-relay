import {readVacancy,testVacancy} from './vacancy.mjs'

// The local agent and a caller through the bridge see the same tool contract.
// Only the local agent can report its own receipts to the visible guide.
export function registerVacancies(actions, common, onRead=()=>{}){
 const bounded=(minimum,maximum)=>({type:'integer',minimum,maximum})
 const schema=properties=>({type:'object',additionalProperties:false,properties})
 const report=answer=>{onRead(answer);return answer}
 const vacancy={type:'string',enum:['2021','2027'],default:'2021',
   description:'2021 is a past gap between published runs. 2027 is a future night with no confirmed offers.'};
 const handoffMinutes={...bounded(0,60),default:20,description:'Minutes two telescopes should observe together at each handoff.'};
 const utc=description=>({type:'string',minLength:17,maxLength:20,description:description+' Format 2027-02-14T14:00Z.'});
 actions.register({...common,name:'read_vacancy',description:'Read what a missing HD 80606 b telescope needs: target, exact gap, requested UTC shift, rules, evidence and limits.',
   inputSchema:schema({vacancy,handoffMinutes}),execute:q=>report(readVacancy(q,createPlan))});
 actions.register({...common,name:'test_vacancy',description:'Could your site be the missing telescope? Send approximate public coordinates and optional hours. Returns the minutes that fit, why others fail, what stays empty and the next shift to find. Read only. Nothing is booked or sent.',
   inputSchema:{...schema({vacancy,
     latitude:{type:'number',minimum:-90,maximum:90,description:'Degrees north. Approximate public value.'},
     longitude:{type:'number',minimum:-180,maximum:180,description:'Degrees east. West is negative.'},
     minAltitude:{...bounded(0,90),default:30,description:'Lowest usable star altitude in degrees.'},handoffMinutes,
     availableFrom:utc('Start of the hours your site could observe.'),availableTo:utc('End of those hours.'),
     shiftFrom:utc('Test a smaller shift: start from an earlier nextShifts entry.'),shiftTo:utc('End of that shift.'),
     name:{type:'string',minLength:1,maxLength:32,description:'Public site name. With both available times for 2027, returns a validated offerDraft.'}
   }),required:['latitude','longitude']},execute:q=>report(testVacancy(q,createPlan))});
}
