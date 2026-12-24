import {initGuide} from './guide.js'

// The guide answers from the public record and fixed public examples.
// It never reads form fields or earlier local test coordinates.
const reply=content=>({content,toolCalls:[]})
const call=(name,args)=>({content:'',toolCalls:[{id:crypto.randomUUID(),type:'function',function:{name:'website_'+name,arguments:JSON.stringify(args)}}]})
const questions=['Where is the gap?', 'Why does Halifax fall short?', 'Can Newfoundland take the rest?', 'What about 2027?']
const recognizes=q=>/gap|halifax|newfoundland|vacan|shift|missing|2021|2027|telescope|handoff|empty|remainder|hold the rest/i.test(q)
const needsBoth=text=>/newfoundland/i.test(text)&&/rest|halifax|after|remain|finish|next/i.test(text)

// A valid receipt for a whole night is not evidence that a site can take
// the remainder. Re-run both public reads if the chain does not match.
function verify(prompt,results){
  if(!needsBoth(prompt))return true
  const a=results.at(-2), b=results.at(-1)
  const shift=a?.nextShifts?.[0]
  return !!(a?.site?.latitude===45&&a.site.longitude===-64&&a.nextShifts.length===1&&
    b?.site?.latitude===48&&b.site.longitude===-53&&a.vacancy===b.vacancy&&
    b.shift.start===shift.start&&b.shift.end===shift.end)
}

async function publicChat({messages,signal}){
  signal?.throwIfAborted()
  const i=messages.findLastIndex(m=>m.role==='user')
  const text=messages[i].content.toLowerCase()
  const answers=messages.slice(i+1).filter(m=>m.role==='tool').map(m=>JSON.parse(m.content))
  const receipt=answers.at(-1)
  if(receipt && receipt.status!=='succeeded')return reply('That calculation was unavailable. Try a sample question.')
  if(/\b(book|email|send|contact|confirm|import|reserve|publish)\b/.test(text))
    return reply('This guide can test public examples only. No message or reservation was sent.')
  const vacancy=/2027|february/.test(text)?'2027':'2021'
  const follow=needsBoth(text)
  const alt=text.match(/\b(\d{1,2})\s*(?:degrees?|°)/)
  const options={vacancy,minAltitude:alt?Number(alt[1]):30}
  if(!answers.length){
    if(follow||/halifax/.test(text))return call('test_vacancy',{...options,latitude:45,longitude:-64})
    if(/newfoundland/.test(text))return call('test_vacancy',{...options,latitude:48,longitude:-53})
    if(!recognizes(text) && !/hello|help|what|when|why|where/.test(text))return reply('I can check the listed gap, Halifax, Newfoundland or the 2027 planning window. Choose an example above.')
    return call('read_vacancy',{vacancy})
  }
  if(follow&&answers.length===1&&receipt.result.nextShifts?.length===1){
    const shift=receipt.result.nextShifts[0]
    return call('test_vacancy',{...options,latitude:48,longitude:-53,shiftFrom:shift.start,shiftTo:shift.end})
  }
  const label=answers.length>1?'Newfoundland on the remaining shift · ':follow?'Halifax · ':''
  return reply(label+receipt.result.explanation)
}
const p=createPlan(false)
await initGuide({...p,publicChat,questions,recognizes,verify,getMinute:()=>375,getOffers:()=>p.samples,getLimit:()=>20})
