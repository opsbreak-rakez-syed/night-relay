import {contact,clubAddress,rule} from './network.js'
import {checkPolicy} from './publisher.mjs'
const raw='https://raw.githubusercontent.com/opsbreak-rakez-syed/night-relay/main/clubs/'
const local=new URL('./clubs/',location.href).href
const replayUrl=slug=>new URL(slug+'/club',slug==='halifax'||slug==='quebec'?raw:local).href
const initial=[
 ['Prague',50,14,0,380,30,15,'prague'],
 ['Halifax',45,-64,375,635,32,20,'halifax'],
 ['Boise',44,-116,600,840,34,15,'boise']
].map(([name,lat,lon,start,end,minAlt,overlap,slug])=>({name,lat,lon,start,end,minAlt,overlap,url:replayUrl(slug),version:1,filter:'V',withdrawn:false,event:'HD80606b-20211207'}))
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
  const center=[30-m/4,37],radius=138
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
  $('issue').hidden=!!chain
  $('issue').textContent=gaps.length?'Uncovered':'Short overlap'
  if(chain){
    title('Every minute covered.','Handoffs work.')
    const turns=chain.slice(1).map(({o,start},i)=>chain[i].o.name+' → '+o.name+' ('+(chain[i].end-Math.max(chain[i].start,start))+' min)')
    $('problem').textContent=turns.length?'Shared observing time meets every handoff rule. '+turns.join(' · ')+'.':'One site covers the full planning window.'
    action('Export replay calendar ↓',calendar)
  } else if(fix){
    const {r,n,need,shared,earlier}=fix
    title(gaps.length?(duration-covered)+' minutes missing.':'Every minute covered.',gaps.length?'A gap remains.':'The handoff fails.')
    const gap=shared>0?' share only '+shared+' minutes.':' lack shared observing time.'
    $('problem').textContent='To compare readings, '+r.o.name+' and '+n.o.name+' need '+need+' minutes together. They'+gap+' Can '+n.o.name+' start at '+clock(earlier)+' UTC?'
    action('Ask '+n.o.name+' for '+(n.o.start-earlier)+' min →',()=>request(n.o,earlier))
  } else if(gaps.length){
    title((duration-covered)+' minutes missing.','No complete relay.')
    $('problem').textContent='No eligible offer covers '+gaps.map(([a,b])=>span(a,b)).join(', ')+' UTC. A new club must also allow time for any handoffs.'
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
    const issue=o.offline?'Unavailable':o.withdrawn?'Withdrawn by club':o.omit?'Withdrawn here':o.filter!=='V'?'R filter excluded':!w.length?'Below sky limits':'V · ≥'+o.minAlt+'° · '+o.overlap+' min'
    const row=document.createElement('div')
    row.className='row site'
    row.innerHTML='<div><b>'+o.name+'</b><small>'+issue+'</small></div><div class=track><i style="'+width(o.start,o.end)+'"></i>'+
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
    const names=offers.filter(o=>!o.offline&&!o.omit&&(o.source||'Sheet')===src).map(o=>o.name)
    return names.length?src+' · '+names.join(', '):''
  }).filter(Boolean).join('     /     ')
  $('audit').textContent=log.slice(-8).join(' • ')
  $('trace').hidden=!log.length
  msg(note+(chain?' Tentative replay only. '+(chain.some(r=>!r.o.source)?'Some slots use the original sheet.':'Uses displayed revisions.'):''))
  draw()
}
function permit(title,description,origins,invite=false){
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
    if(d.returnValue!=='ok')msg('Canceled. No club contacted.')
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
    log.push(x.name+' v'+x.version+' · '+instruction+' → '+response.answer+' · '+(response.flex??policy?.flex??0)+' min permitted advance · '+span(x.start,x.end)+' UTC · '+label)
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
  document.querySelector('main').inert=true
  msg('Checking the published rules…')
  try{await fn()}catch(e){msg(e.message)}
  finally{document.querySelector('main').inert=false;$('trace').hidden=!log.length}
}
async function request(o,start){
  if(!o.filePolicy&&!await permit('Run the '+o.name+' agent?','Load its public manifest and observer graph from the network below. The browser tests '+clock(start)+' UTC against its published rule. No booking or message is sent.',[o.url]))return
  await transact(async()=>{
    try{
      const x=await read(o.url,{action:'propose',start,version:o.version},o)
      if(x.start!==start||x.version!==o.version||x.withdrawn||['minAlt','end','overlap','filter'].some(k=>x[k]!==o[k]))throw Error('Mismatched reply.')
      Object.assign(o,x)
      const original=directory.snapshot.find(s=>s.url===o.url)
      const result=x.name+' permits '+clock(x.start)+' UTC.'+(original?' The original sheet still starts at '+clock(original.start)+'.':'')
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
  if(offers.length>=12)return msg('This replay supports up to twelve clubs.')
  if(!await permit('Import a club','Load the public manifest and observer graph at this address. The example is Québec, another simulated club. You can change the address or use a local file instead.',[],true))return
  await transact(async()=>{
    const f=$('file').files[0]
    if(f&&f.size>16384)throw Error('Choose a policy file under 16 KB.')
    const url=f?null:clubAddress($('url').value.trim())
    if(url&&offers.some(o=>o.url===url))throw Error('Already loaded. Restore this club or check offers.')
    const filePolicy=f?checkPolicy(JSON.parse(await f.text())):null
    const x=await read(url,{action:'offer'},f?{...filePolicy.offer,filePolicy}:null)
    if(offers.some(o=>o.name.trim().toLowerCase()===x.name.trim().toLowerCase()))throw Error('Duplicate club name.')
    offers.push(x)
    render(x.name+' joined the replay. The original sheet stays fixed.')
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
    'BEGIN:VEVENT','UID:replay-'+i+'-'+start+'-'+end+'@night.invalid','DTSTAMP:'+stamp(new Date()),
    'DTSTART:'+stamp(date(start)),'DTEND:'+stamp(date(end)),'STATUS:TENTATIVE','TRANSP:TRANSPARENT',
    'SUMMARY:Simulation HD 80606 b - '+o.name,'END:VEVENT'
  ]),'END:VCALENDAR',''].join('\r\n')
  const a=document.createElement('a');a.download='night-relay-simulation.ics';a.href=URL.createObjectURL(new Blob([data],{type:'text/calendar'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
function reset(){
  offers=structuredClone(directory.snapshot)
  $('minute').value=375;$('limit').value=20;log=[]
  render('Track one planet crossing its star with three telescopes.')
}
async function init(){
  directory={snapshot:initial,invite:replayUrl('quebec')}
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
    $('printed').textContent=$('problem').textContent
  })
  $('trace').onclick=()=>{$('events').replaceChildren(...log.slice(-30).reverse().map(t=>{const li=document.createElement('li');li.textContent=t;return li}));$('history').showModal()}
  reset()
  const {initGuide}=await import('./guide.js'); await initGuide({getOffers:()=>offers,getLimit:()=>Number($('limit').value),solve,propose,sky,clock,duration})
}
init()
