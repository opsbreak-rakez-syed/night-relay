import {runs,analyze} from './campaign.mjs'
const $=id=>document.getElementById(id)
const minute=s=>(Date.parse(s)-Date.UTC(2021,11,7,22))/60000
const short=s=>s.slice(11,19)
const elapsed=n=>Math.floor(n/3600)+' h '+Math.floor(n%3600/60)+' min '+n%60+' s'
for(const r of runs){
  $('omit').add(new Option('Exclude '+r.label,r.id))
  const tr=$('table').insertRow()
  for(const v of [r.label,short(r.start),short(r.end)])tr.insertCell().textContent=v
}
function range(a,b,cls=''){
  const node=document.createElement('i')
  node.className=cls
  node.style.left=a/8.4+'%'
  node.style.width=(b-a)/8.4+'%'
  return node
}
const current=()=>analyze($('omit').value).gaps[0]
function redraw(){
  const gap=current()
  const skip=$('omit').value
  const delta=gap.seconds-analyze().gaps[0].seconds
  $('rows').replaceChildren()
  for(const r of runs){
    const row=document.createElement('div')
    row.className='line'
    const title=document.createElement('span')
    title.className='name'+(skip===r.id?' removed':'')
    title.textContent=r.id
    row.title=r.label+' · '+short(r.start)+' – '+short(r.end)+' UTC'
    const bar=document.createElement('div')
    bar.className='rail'
    bar.append(range(minute(gap.start),minute(gap.end),'void'))
    if(skip!==r.id)bar.append(range(Math.max(0,minute(r.start)),Math.min(840,minute(r.end))))
    row.append(title,bar);$('rows').append(row)
  }
  const title=document.createElement('b')
  title.textContent=elapsed(gap.seconds)+' between runs'
  $('gap').replaceChildren(title,short(gap.start)+'–'+short(gap.end)+' UTC on 8 December.'+
    (skip?'\nWithout '+skip+', '+(delta?'the gap grows by '+elapsed(delta)+'.':'the gap stays the same.'):''))
  check()
}
function check(){
  if(!$('site').checkValidity()){$('test').textContent='Check the highlighted values.';return}
  const value=id=>$(id).valueAsNumber
  const gap=current()
  const start=Math.floor(minute(gap.start))-value('min'),end=Math.ceil(minute(gap.end))+value('min')
  const usable=windows({start,end,lat:value('lat'),lon:value('lon'),minAlt:value('alt'),filter:'V',overlap:value('min')})
  const count=usable.reduce((sum,r)=>sum+r.end-r.start,0)
  const text=document.createElement('b')
  text.textContent=count+' of '+(end-start)+' minutes eligible'
  $('test').className='output'+(count===end-start?'':' warn')
  $('test').replaceChildren(text,'Requested '+span(start,end)+' UTC.\n'+(usable.length?'Sky limits met '+usable.map(r=>span(r.start,r.end)).join(', ')+' UTC.':'No eligible interval.')+
  (count===end-start?'':'\nThis site alone cannot cover the request.'))
}
function preset(lat,lon){
  $('lat').value=lat;$('lon').value=lon;check()
}
$('site').onsubmit=e=>{e.preventDefault();check()}
$('site').oninput=()=>{$('test').textContent='Select Test this site to update the calculation.'}
$('east').onclick=()=>preset(48,-53)
$('west').onclick=()=>preset(45,-64)
$('omit').onchange=redraw
redraw()
