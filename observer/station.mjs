import {consult,relay} from './connection.mjs'
import {assess,clock,minute} from './handoff.mjs'
import {askSky} from './visit.mjs'

const $=id=>document.getElementById(id)
const base=location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).has('pair')
  ?'http://127.0.0.1:9626/':relay
$('source').textContent=base
$('home').href=base
let snapshot
function msg(label,title,explanation,fit=''){
  $('result').dataset.fit=fit
  $('state').textContent=label
  $('title').textContent=title
  $('body').textContent=explanation
  $('chart').replaceChildren()
  $('adjust').hidden=true
}
function plot(label,slot){
  const {first,last}=snapshot
  const row=document.createElement('div')
  row.className='bar'
  const text=document.createElement('b')
  text.textContent=label
  const bounds=document.createElement('span')
  bounds.className='mono'
  bounds.textContent=slot?slot.map(clock).join('–')+' UTC':'No usable minutes'
  row.append(text,bounds)
  const rail=document.createElement('div')
  rail.className='rail'
  if(slot){
    const bar=rail.appendChild(document.createElement('div'))
    bar.style.left=(slot[0]-first)*100/(last-first)+'%'
    bar.style.width=(slot[1]-slot[0])*100/(last-first)+'%'
  }
  $('chart').append(row,rail)
}
function paint(){
  if(!snapshot)return
  const {first,last,minimum}=snapshot
  const length=last-first
  let fit,end
  try{
    end=minute($('end').value)
    fit=assess(snapshot,minute($('start').value),end)
  }catch(e){
    msg('Check our hours','Use a valid UTC window',e.message)
    return
  }
  const {ours,theirs,together,covered,connects,extend}=fit
  const gap=length-covered
  const heading=connects?'Both shifts connect.':gap?gap+' minutes uncovered.':(minimum-together)+' minute'+(minimum-together===1?'':'s')+' short.'
  const label=covered+' of '+length+' minutes covered'
  const why='We share '+together+' minutes with Halifax. '+(connects?'That meets the '+minimum+'-minute rule.':gap?'We need to cover the full request and share '+minimum+' minutes.':'The exercise requires '+minimum+'.')
  msg(label,heading,why,connects?'yes':'no')
  plot('Our shift',ours)
  plot('Halifax',theirs)
  if(extend){
    const btn=$('adjust')
    btn.textContent='Stay until '+clock(extend)+' (+'+(extend-end)+' min)'
    btn.hidden=false
    btn.onclick=()=>{$('end').value=clock(extend);paint();$('end').focus({preventScroll:true})}
  }
}
for(const id of ['start','end'])$(id).addEventListener('input',paint)
$('send').onclick=async()=>{
  snapshot=null
  $('send').disabled=true
  $('record').hidden=true
  $('record').querySelector('pre').textContent=''
  msg('Read only','Checking the published gap…','Waiting for the public site’s sky calculations.')
  try{
    const calls=[]
    snapshot=await consult(read=>askSky(async (name,args)=>{
      const result=await read(name,args)
      calls.push({name,args,result})
      return result
    }),base)
    $('record').querySelector('pre').textContent=JSON.stringify(calls,null,2)
    $('record').hidden=false
    paint()
    if(matchMedia('(max-width:720px)').matches)$('result').scrollIntoView({block:'center'})
  }catch{
    msg('No verified result','Couldn’t check the sky.','Check your connection and retry. This kit needs to run on a website or local HTTP server.')
  }finally{
    $('send').disabled=false
    $('send').textContent='Ask Night Relay again ↗'
  }
}
