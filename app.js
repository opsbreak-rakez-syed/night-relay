import {contact,clubAddress,rule} from './network.js'
import {checkPolicy} from './publisher.mjs'
const raw='https://raw.githubusercontent.com/opsbreak-rakez-syed/night-relay/main/clubs/'
const local=new URL('./clubs/',location.href).href
const replayUrl=slug=>new URL(slug+'/club',['halifax','quebec','tokyo','seoul'].includes(slug)?raw:local).href
const initial=samples.map(o=>({...o,url:replayUrl(o.name.toLowerCase())}))
const middle=initial[1]
const $=id=>document.getElementById(id)
let directory,offers,land,plan,log=[]
const msg=text=>{$('msg').textContent=text}
const pct=m=>m*100/duration+'%'
const width=(a,b)=>'left:'+pct(a)+';width:'+pct(b-a)
function draw(){
  const m=Number($('minute').value)
  $('skytime').textContent='Sky at '+clock(m)+' UTC'
  $('skydata').innerHTML=offers.map(o=>{
    const {star,sun}=sky(o)[m]
    return '<div><b>'+o.name+'</b> &nbsp; Star '+star.toFixed(1)+'° &nbsp; Sun '+sun.toFixed(1)+'° &nbsp; '+(sun>-18?'Too bright':star<o.minAlt?'Star too low':'Sky limits met')+'</div>'
  }).join('')
  const canvas=$('globe'),ctx=canvas.getContext('2d')
  const center=[(future?-120:30)-m/4,37],radius=138
  const projection=d3.geoOrthographic().rotate([-center[0],-center[1]]).translate([220,155]).scale(radius)
  const path=d3.geoPath(projection,ctx)
  ctx.setTransform(2,0,0,2,0,0)
  ctx.clearRect(0,0,440,310)
  for(let i=0;i<160;i++){
    ctx.fillStyle=i%3?'#b9d6ff35':'#cedcff80'
    ctx.fillRect((i*119.3)%439,(i*i*7.72)%306,i%3?.8:1.4,1)
  }
  function geo(shape,fill,line,size=1){
    ctx.beginPath();path(shape)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(line){ctx.lineWidth=size;ctx.strokeStyle=line;ctx.stroke()}
  }
  const globe={type:'Sphere'}
  const ocean=ctx.createRadialGradient(175,125,12,220,155,radius)
  ocean.addColorStop(0,'#132c4e');ocean.addColorStop(.91,'#09162a');ocean.addColorStop(1,'#233b5c')
  ctx.shadowColor='#568eff66';ctx.shadowBlur=46;geo(globe,ocean,'#6e90bb');ctx.shadowBlur=0
  geo(land,'#294c73','#5f86af',.65)
  geo(d3.geoGraticule().step([15,15])(),null,'#91bce530',.65)
  const color=plan.chain?'#80f2cc':'#ffb278'
  const points=(plan.chain||plan.runs).map(r=>[r.o.lon,r.o.lat])
  if(!plan.chain)ctx.setLineDash([5,6])
  if(!plan.gaps.length&&points.length>1)geo({type:'LineString',coordinates:points},null,color,1.7)
  ctx.setLineDash([])
  for(const [i,o] of offers.entries()){
    const pos=[o.lon,o.lat]
    if(d3.geoDistance(center,pos)>Math.PI/2)continue
    const [x,y]=projection(pos),active=plan.runs.some(r=>r.o===o&&r.start<=m&&m<r.end)
    const ink=o.omit||o.withdrawn||o.offline?'#8a9bb2':active?color:'#dae8fa'
    ctx.beginPath();ctx.arc(x,y,active?5:3.5,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle='#08101b';ctx.stroke();ctx.fillStyle=ink;ctx.fill()
    if(active){ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.lineWidth=1;ctx.strokeStyle=ink;ctx.stroke()}
    const anchor=[355,204,25,140][i]??Math.min(280,Math.max(4,x-20)),ty=[48,24,74,251][i]??Math.min(295,y+28)
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(anchor+14,ty+6);ctx.strokeStyle=ink;ctx.lineWidth=.7;ctx.stroke()
    ctx.font='600 14px DM, sans-serif'
    ctx.fillStyle='#0e192b';ctx.fillRect(anchor-5,ty-14,ctx.measureText(o.name).width+10,20)
    ctx.fillStyle=ink;ctx.fillText(o.name,anchor,ty,435-anchor)
  }
  $('time').textContent=clock(m)+' UTC  ·  Drag to rotate Earth'
  document.querySelectorAll('.track s').forEach(el=>el.style.left=pct(m))
}
function render(note=''){
  plan=solve(offers,Number($('limit').value))
  const {chain,runs,covered,best,gaps,short}=plan
  const fix=propose(offers,Number($('limit').value))
  document.body.classList.toggle('good',!!chain)
  const title=(line,accent)=>{$('head').innerHTML=line+'<br><span>'+accent+'</span>'}
  const action=(label,func)=>{$('action').textContent=label;$('action').onclick=func}
  const target=offers.find(o=>o.url===middle.url && o.source==='Proposal' && !o.omit && !o.withdrawn && !o.offline)
  const selected=chain?.some(r=>r.o===target)
  const choices=target && (!chain||selected) && powerOptions(target)
  $('energy').hidden=!target?.battery
  $('energy').classList.toggle('unused',!selected)
  $('energy').textContent=target?.battery && chain && !selected
    ? target.name+' is outside this relay. '+target.load+' W battery test '+(target.noPower?'failed.':'passed.')+' Calendar uses '+chain.map(r=>r.o.name).join(' → ')+'.'
    : target?.battery||''
  $('power').hidden=!choices
  $('power').textContent=target?.battery?'Retest '+target.name+' ↗':'Test battery ↗'
  $('power').onclick=()=>battery(target,choices)
  $('timing').hidden=true
  $('issue').hidden=!!chain
  $('issue').textContent=gaps.length?'Uncovered':'Short overlap'
  if(chain){
    title('Every minute covered.','Handoffs work.')
    const turns=chain.slice(1).map(({o,start},i)=>chain[i].o.name+' → '+o.name+' ('+(chain[i].end-Math.max(chain[i].start,start))+' min)')
    $('problem').textContent=turns.length?'Shared observing time meets every handoff rule. '+turns.join(' · ')+'.':'One site covers the full planning window.'
    if(future && choices && !target.battery){
      action('Test Tokyo’s battery →',()=>battery(target,choices))
      $('power').hidden=true
      $('timing').hidden=false
      $('timing').onclick=calendar
    }else action(future && !(selected&&target.battery)?'Export timing only ↓':'Export replay calendar ↓',calendar)
  } else if(fix){
    const {r,n,need,shared,earlier}=fix
    title(gaps.length?(duration-covered)+' minutes missing.':'Every minute covered.',gaps.length?'A gap remains.':'The handoff fails.')
    const gap=shared>0?' share only '+shared+' minutes.':' lack shared observing time.'
    $('problem').textContent='To compare readings, '+r.o.name+' and '+n.o.name+' need '+need+' minutes together. They'+gap+' Can '+n.o.name+' start at '+clock(earlier)+' UTC?'
    action('Ask '+n.o.name+' for '+(n.o.start-earlier)+' min →',()=>request(n.o,earlier))
  } else if(gaps.length){
    title((duration-covered)+' minutes missing.','No complete relay.')
    $('problem').textContent='No eligible offer covers '+gaps.map(([a,b])=>span(a,b)).join(', ')+' UTC. A replacement must also cover the handoffs.'
    action('Import a backup offer',add)
  } else {
    title('Every minute covered.','The handoff fails.')
    $('problem').textContent='No single earlier start can repair the relay under the current rules. Try importing a compatible club.'
    action('Import a backup offer',add)
  }
  $('metrics').innerHTML='<b><small>Best site · '+(best[0]?.name||'none')+'</small>'+Math.round(best[1]*100/840)+'%</b><b><small>Pooled time</small>'+(covered===840?'100':Math.floor(covered*1000/840)/10)+'%</b><b><small>Handoff test</small>'+(chain?'Pass':gaps.length?'Gap':'Fail')+'</b>'
  $('rows').replaceChildren()
  $('clubLinks').replaceChildren()
  for(const o of offers){
    const w=runs.filter(r=>r.o===o)
    const issue=o.noPower&&!o.omit?'Power insufficient':o.battery&& !o.omit?'Battery · '+o.load+' W':o.offline?'Unavailable':o.withdrawn?'Withdrawn by club':o.omit?'Withdrawn here':o.filter!=='V'?'R filter excluded':!w.length?'Below sky limits':'V · ≥'+o.minAlt+'° · '+o.overlap+' min'
    const row=document.createElement('div')
    row.className='row site'
    row.innerHTML='<div><b>'+o.name+'</b><small>'+issue+'</small></div><div class=track><i style="'+width(o.start,o.windowEnd??o.end)+'"></i>'+
      w.map(r=>'<u title="'+span(r.start,r.end)+'" style="'+width(r.start,r.end)+'">'+(r.end-r.start>=140?span(r.start,r.end):'')+'</u>').join('')+
      gaps.map(([a,b])=>'<mark style="'+width(a,b)+'"></mark>').join('')+
      (!chain&&!gaps.length&&short&&[short.r.o,short.n.o].includes(o)?'<mark style="'+width(short.n.start,short.r.end)+'"></mark>':'')+
      '<s></s></div><button>'+(o.omit?'Restore':'Withdraw')+'</button>'
    const b=row.querySelector('button')
    b.setAttribute('aria-label',b.textContent+' '+o.name)
    b.disabled=o.withdrawn||o.offline
    b.onclick=()=>{o.omit=!o.omit;render(o.name+(o.omit?' withdrawn':' restored')+' in this replay only.')}
    $('rows').append(row)
    const link=document.createElement('a')
    if(o.url)link.href=new URL('club.network.json',o.url);link.target='_blank';link.rel='noopener noreferrer'
    link.textContent=o.name+' v'+o.version+(o.url?' ↗':' · file')
    $('clubLinks').append(link)
  }
  $('source').textContent=['Sheet','Club','Proposal','File'].map(src=>{
    const names=offers.filter(o=>!o.offline&&!o.omit&&!o.withdrawn&&!o.noPower&&(o.source||'Sheet')===src).map(o=>o.name)
    return names.length?src+' · '+names.join(', '):''
  }).filter(Boolean).join('     /     ')
  notice(gaps.length?gaps.map(g=>span(...g)).join(', ')+' UTC missing · '+(duration-covered)+' min.':'',gaps.length>0)
  $('audit').textContent=log.slice(-8).join(' • ')
  $('trace').hidden=!log.length
  msg(note+(chain?' Tentative plan. '+(chain.some(r=>!r.o.source)?'Some slots use the original sheet.':'Uses displayed revisions.'):''))
  draw()
}
function notice(text,backup=false){
  const n=$('notice')
  n.hidden=!text
  n.querySelector('span').textContent=text
  n.querySelector('button').hidden=!backup
  n.querySelector('button').onclick=add
}
// Compute a shorter candidate from the time needed on both sides of the
// selected leg. Re-solve both schedules before offering a battery comparison.
function powerOptions(target){
  const limit=Number($('limit').value)
  const slot={...target,noPower:false,end:target.windowEnd??target.end}
  const trial=()=>solve(offers.map(o=>o===target?slot:o),limit).chain
  const chain=trial()
  const i=chain?.findIndex(r=>r.o===slot)
  if(!i||i<0||i===chain.length-1)return null
  const prev=chain[i-1],leg=chain[i],next=chain[i+1]
  const overlapWith=r=>Math.max(limit,r.o.overlap,slot.overlap)
  const end=Math.max(next.start+overlapWith(next),Math.max(prev.start,leg.start)+overlapWith(prev),prev.end+1)
  if(end>=leg.end||leg.start!==slot.start||leg.end!==slot.end)return null
  slot.end=end
  if(!trial()?.some(r=>r.o===slot))return null
  return {shorter:end-slot.start,longer:leg.end-slot.start}
}
async function battery(target,{shorter,longer}){
  if(!await permit('Can '+target.name+' last on battery?', 'Ask Svitlo Planner to compare two sample shifts, '+longer+' and '+shorter+' minutes. Its public calculator receives only the durations, load, 500 Wh capacity, 100% charge and 20% reserve.', ['https://kolesnichenko575-boop.github.io/svitlo-planner/'],false,true))return
  const load=Number($('watts').value)
  await transact(async()=>{
    msg('Comparing both shifts with Svitlo Planner…')
    try{
      const {estimatePower}=await import('./power.mjs')
      const {short,full,usableWh}=await estimatePower(load,shorter,longer)
      const windowEnd=target.start+longer
      const end=!full&&short?target.start+shorter:windowEnd
      const decision=full?'The full shift fits.':short?'Finish at '+clock(end)+' UTC instead of '+clock(windowEnd)+'.':'Neither shift fits. Try 80 W or another club.'
      const receipt=target.name+' · Svitlo Planner · '+load+' W · '+usableWh+' Wh usable. '+longer+' min '+(full?'pass':'fail')+' / '+shorter+' min '+(short?'pass':'fail')+'. '+decision
      Object.assign(target,{end,windowEnd,noPower:!short,load,battery:receipt})
      log.push('estimate_outage × 2 · '+receipt+' · https://kolesnichenko575-boop.github.io/svitlo-planner/')
      render(short?'Selected time stays inside the permitted window.':'The middle site is excluded on battery power.')
    }catch{
      const text='Svitlo Planner unavailable. No new estimate. '+(target.battery?'Previous result retained.':'Only timing has been checked.')
      log.push(text);render(text)
    }
  })
}
function permit(title,description,origins,invite=false,power=false){
  $('loadChoice').hidden=!power
  $('privacy').textContent=power?'Opens a sandboxed third-party frame once. No club details, chat or model key are shared.':'Requests omit credentials. Permission applies once.'
  const d=$('consent')
  $('purpose').textContent=title
  $('context').textContent=description
  $('address').hidden=!invite
  $('file').value='';$('url').disabled=false
  $('url').value=invite?directory.invite:''
  $('allow').textContent='Allow once'
  $('file').onchange=()=>{$('url').disabled=!!$('file').files.length;$('allow').textContent=$('url').disabled?'Import locally':'Allow once'}
  $('destinations').innerText=origins.join('\n')
  msg('');d.returnValue=''
  d.showModal()
  return new Promise(resolve=>d.onclose=()=>{
    d.onclose=null
    if(d.returnValue!=='ok')msg(power?'Canceled. No battery check sent.':'Canceled. No club contacted.')
    resolve(d.returnValue==='ok')
  })
}
async function read(url,query,base){
  const policy=base?.filePolicy
  let response
  const label=policy?'Local file':url
  try{
    response=policy?rule(policy,query,validate):await contact(url,query,validate)
    const x=response.offer
    if(base&&(x.name!==base.name||x.lat!==base.lat||x.lon!==base.lon||x.version<base.version))throw Error('Club or revision mismatch.')
    const instruction=query.action==='offer'?'Read posted hours':'Test '+clock(query.start)+' UTC'
    log.push(x.name+' v'+x.version+' · '+instruction+' → '+(x.withdrawn?'WITHDRAWN':response.answer)+' · '+(response.flex??policy?.flex??0)+' min permitted advance · '+span(x.start,x.end)+' UTC · '+label)
    if(response.answer==='DECLINE'){
      const flex=response.flex??policy?.flex??0
      const earliest=Math.max(0,x.start-flex)
      throw Object.assign(Error(x.name+' declined. Its earliest permitted start is '+clock(earliest)+' UTC ('+flex+' min earlier).'),{earliest})
    }
    return {...x,url,filePolicy:policy,omit:base?.omit||false,earliest:base?.version===x.version?base.earliest:undefined,source:query.action==='propose'?'Proposal':policy?'File':'Club'}
  }catch(e){
    if(!e.message.includes('declined'))log.push('No verified result · '+label)
    throw e
  }
}
async function transact(fn){
  $('reset').disabled=true
  document.querySelector('main').inert=true
  msg('Checking the published rules…')
  try{await fn()}catch(e){log.push('Not applied · '+e.message);msg(e.message);notice(e.message,!!plan.gaps.length)}
  finally{$('reset').disabled=false;document.querySelector('main').inert=false;$('trace').hidden=!log.length}
}
async function request(o,start){
  if(!o.filePolicy&&!await permit('Run the '+o.name+' agent?','Load its public manifest and observer graph from the network below. The browser tests '+clock(start)+' UTC against its published rule. No booking or message is sent.',[o.url]))return
  await transact(async()=>{
    try{
      const x=await read(o.url,{action:'propose',start,version:o.version},o)
      if(x.start!==start||x.version!==o.version||x.withdrawn||x.end!==(o.windowEnd??o.end)||['minAlt','overlap','filter'].some(k=>x[k]!==o[k]))throw Error('Mismatched reply.')
      Object.assign(o,x,{battery:null,noPower:false,windowEnd:undefined})
      const original=directory.snapshot.find(s=>s.url===o.url)
      const result=x.name+' permits '+clock(x.start)+' UTC.'+(future&&x.name==='Tokyo'?' Will a battery last the extended shift?':original?' The original sheet still starts at '+clock(original.start)+'.':'')
      log.push(result);render(result)
    }catch(e){
      let note=e.message
      if(Number.isInteger(e.earliest)){
        o.earliest=e.earliest
        const limit=Number($('limit').value)
        for(const opt of [...$('limit').options].reverse()){
          const smaller=Number(opt.value)
          if(smaller>=limit)continue
          const alternative=propose(offers,smaller)
          if(alternative?.n.o===o){
            note+=' If the exercise allows it, try '+smaller+' min under Planning rules and ask again.'
            break
          }
        }
      }else o.offline=true
      log.push(note);render(note)
    }
  })
}
async function add(){
  if(!await permit('Import a club','Load the public manifest and observer graph at this address. The sample is '+(future?'Seoul':'Québec')+'. Or choose a local policy file. A higher version from the same local club replaces its previous offer.',[],true))return
  await transact(async()=>{
    const f=$('file').files[0]
    if(f&&f.size>16384)throw Error('Choose a policy file under 16 KB.')
    const url=f?null:clubAddress($('url').value.trim())
    if(url&&offers.some(o=>o.url===url))throw Error('Already loaded. Restore this club or check offers.')
    const filePolicy=f?checkPolicy(JSON.parse(await f.text())):null
    const x=await read(url,{action:'offer'},f?{...filePolicy.offer,filePolicy}:null)
    const prior=offers.find(o=>o.name.trim().toLowerCase()===x.name.trim().toLowerCase())
    if(prior){
      if(!filePolicy||!prior.filePolicy||prior.name!==x.name||prior.lat!==x.lat||prior.lon!==x.lon)throw Error('Duplicate club name. Check the source and coordinates.')
      if(x.version<=prior.version)throw Error('Choose a newer version. '+x.name+' v'+prior.version+' is already loaded.')
      x.omit=prior.omit
      offers[offers.indexOf(prior)]=x
      const result=x.name+' v'+x.version+(x.withdrawn?' withdrawn.':' applied.')+' Replaced v'+prior.version+'.'
      log.push(result);render(result)
      notice(result+(plan.gaps.length?' Missing '+plan.gaps.map(g=>span(...g)).join(', ')+' UTC.':''),!!plan.gaps.length)
      return
    }
    if(offers.length>=12)throw Error('This replay supports up to twelve clubs.')
    offers.push(x)
    render(x.name+(x.withdrawn?' is withdrawn.':' joined the replay. The original sheet stays fixed.'))
  })
}
async function refresh(){
  if(!await permit('Check current offers?','Load each listed manifest and observer graph. Replace proposed times with published hours and preserve local withdrawals.',offers.map(o=>o.url).filter(Boolean)))return
  await transact(async()=>{
    offers=await Promise.all(offers.map(async o=>{
      try{return await read(o.url,{action:'offer'},o)}
      catch{return {...o,offline:true}}
    }))
    const missing=offers.filter(o=>o.offline).length
    const result=(missing?missing+' unavailable. ':'Checked all offers. ')+'Original sheet still shows 100% pooled coverage.'
    log.push(result);render(result)
  })
}
function calendar(){
  if(!plan.chain)return
  const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace('.000','')
  const data=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Night Relay//Trial//EN',...plan.chain.flatMap(({start,end,o},i)=>[
    'BEGIN:VEVENT','UID:replay-'+eventKey+'-'+i+'-'+start+'-'+end+'@night.invalid','DTSTAMP:'+stamp(new Date()),
    'DTSTART:'+stamp(date(start)),'DTEND:'+stamp(date(end)),'STATUS:TENTATIVE','TRANSP:TRANSPARENT',
    'SUMMARY:Simulation HD 80606 b - '+o.name,'DESCRIPTION:Tentative v'+o.version+(o.battery?' / battery scenario '+o.load+' W':' / timing only'),'END:VEVENT'
  ]),'END:VCALENDAR',''].join('\r\n')
  const a=document.createElement('a');a.download='night-relay-simulation.ics';a.href=URL.createObjectURL(new Blob([data],{type:'text/calendar'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
function reset(){
  offers=structuredClone(directory.snapshot)
  $('minute').value=375;$('limit').value=20;$('watts').value=80;log=[]
  render(future?'14 Feb 2027 · A predicted transit. Can Tokyo’s battery last the extra 15 minutes?':'Track one planet crossing its star with three telescopes.')
}
async function init(){
  directory={snapshot:initial,invite:replayUrl(future?'seoul':'quebec')}
  if(future){
    $('switch').href='./classic.html'
    $('switch').textContent='2021 replay →'
    $('historical').hidden=true
    $('forecast').hidden=false
    for(const el of document.querySelectorAll('header span,.mobile'))el.textContent='HD 80606 b · 14 Feb 2027'
    for(const a of document.querySelectorAll('a[href="./club.html"]'))a.href='./club.html?event=2027'
    const paper=$('paper')
    paper.innerHTML=paper.innerHTML.replace('7–8 December 2021','14 February 2027').replace('22:00–12:00','08:00–22:00')
      .replace('Times after midnight fall on 8 December. ','').replaceAll('Prague','Alaska').replaceAll('Halifax','Tokyo').replaceAll('Boise','Ladakh')
      .replace(/0([348]):/g,'1$1:').replace('Based on AAVSO Alert 755','NASA Exoplanet Archive prediction')
  }
  const earth=await (await fetch('./earth.json')).json()
  land=topojson.feature(earth,earth.objects.land)
  await document.fonts.ready
  $('ticks').innerHTML=Array.from({length:8},(_,i)=>'<span>'+clock(i*120).slice(0,2)+'</span>').join('')
  $('minute').oninput=draw
  $('limit').onchange=()=>render('Overlap rule changed for this replay.')
  $('check').onclick=refresh;$('add').onclick=add;$('reset').onclick=reset
  $('drill').onclick=()=>window.print()
  window.addEventListener('beforeprint',()=>{
    $('floor').textContent='Coordinator minimum · '+$('limit').value+' minutes'
    $('sheet').replaceChildren()
    for(const o of offers){
      const row=$('sheet').insertRow()
      const ranges=plan.runs.filter(r=>r.o===o).map(r=>span(r.start,r.end))
      for(const value of [o.name,ranges.join(', ')||'—',o.overlap+' min',(o.source||'Sheet')+' v'+o.version])row.insertCell().textContent=value
    }
    $('verdict').textContent=plan.covered+' / 840 minutes covered · '+(plan.chain?'Handoffs pass':'Incomplete relay')
    $('printed').textContent=$('problem').textContent+($('energy').hidden?'':' '+$('energy').textContent)
  })
  $('trace').onclick=()=>{$('events').replaceChildren(...log.slice(-30).reverse().map(t=>{const li=document.createElement('li');li.textContent=t;return li}));$('history').showModal()}
  reset()
  const {initGuide}=await import('./guide.js'); await initGuide({getOffers:()=>offers,getLimit:()=>Number($('limit').value),solve,propose,sky,clock,duration})
}
init()
