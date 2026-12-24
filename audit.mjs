const $=id=>document.getElementById(id)
const example={from:'2021-12-07T22:00',to:'2021-12-08T12:00',ra:'140.65654167',dec:'50.60372222',limit:'20',band:'V',text:"site,lat,lon,start_utc,end_utc,filter,min_alt,overlap\nPrague,50,14,2021-12-07 22:00,2021-12-08 04:20,V,30,15\nHalifax,45,-64,2021-12-08 04:00,2021-12-08 08:35,V,32,20\nBoise,44,-116,2021-12-08 08:00,2021-12-08 12:00,V,34,15"}
const field=k=>$(k==='text'?'sheet':k)
const read=()=>Object.fromEntries(Object.keys(example).map(k=>[k,field(k).value]))
let data,summary=''
function clear(){
  data=null;summary=''
  $('report').hidden=true;$('stale').hidden=false
  for(const id of ['mode','error','times','losses','decision','omit'])$(id).replaceChildren()
  $('verdict').textContent='Waiting for a schedule'
}
function check(){
  clear()
  try{
    const input=read()
    data=Audit.prepare(input)
    $('mode').textContent=JSON.stringify(input)===JSON.stringify(example)?'Example · fictional offers':'Custom sheet · local only'
    $('omit').add(new Option('All sites',''))
    data.offers.forEach(o=>$('omit').add(new Option('Without '+o.name,o.name)))
    render()
  }catch(e){clear();$('error').textContent=e.message}
}
function render(){
  const plan=Audit.assess(data,$('omit').value)
  const {length,base,band,limit,ra,dec}=data
  const utc=t=>Audit.stamp(base+t*60000)
  const span=(a,b)=>utc(a)+(utc(a).slice(0,10)===utc(b).slice(0,10)?'–'+utc(b).slice(11):' to '+utc(b))
  const headline=plan.chain?'Handoffs work':plan.gaps.length?(length-plan.covered)+' minutes uncovered':'Full coverage, no qualifying chain'
  $('verdict').textContent=headline
  const result=[]
  if(plan.chain){
    result.push(plan.chain.map(r=>r.o.name).join(' → '))
    plan.chain.slice(1).forEach((r,i)=>{
      const prev=plan.chain[i]
      result.push(prev.o.name+' → '+r.o.name+' · '+(prev.end-Math.max(prev.start,r.start))+' min shared, '+Math.max(limit,prev.o.overlap,r.o.overlap)+' required.')
    })
  }else{
    if(plan.gaps.length)result.push('Gaps · '+plan.gaps.map(g=>span(...g)).join(', ')+' UTC.')
    else if(plan.short){
      const {r,n,shared,need}=plan.short
      result.push('One possible handoff · '+r.o.name+' → '+n.o.name+
       (n.start>r.end?' has a '+(n.start-r.end)+' min gap. Minimum overlap '+need+' min.':' shares '+shared+' of '+need+' min.'))
    }
    if(plan.fixes.length>1)result.push('Each change works on its own. Choose one.')
    for(const f of plan.fixes){
      result.push('Ask '+f.name+' to '+(f.edge==='start'?'start':'finish')+' at '+utc(f.at)+' UTC ('+f.minutes+' extra min).')
    }
    const r=plan.reserve
    if(r)result.push('One reserve option · '+span(r.start,r.end)+' UTC ('+r.minutes+' min). Assumes ideal sky and a '+limit+' min reserve minimum.')
  }
  const metric=plan.covered+' of '+length+' minutes covered'
  const label=document.createElement('b');label.textContent=metric
  $('decision').className='output'+(plan.chain?'':' warn')
  $('decision').replaceChildren(label,result.join('\n'))
  const lines=['Night Relay · '+$('mode').textContent,span(0,length)+' UTC', 'J2000 RA '+ra+'° Dec '+dec+'° · '+band+' · minimum overlap '+limit+' min',$('omit').selectedOptions[0].textContent,headline,metric,...result,'','Eligible intervals · UTC']
  const stripe=(a,b,cls)=>{
    const bar=document.createElement('i')
    bar.style.left=a*100/length+'%';bar.style.width=(b-a)*100/length+'%';bar.className=cls;return bar
  }
  $('times').replaceChildren()
  for(const o of plan.sites){
    const row=document.createElement('div'),name=document.createElement('b'),bar=document.createElement('div'),times=document.createElement('p')
    row.className='line';name.textContent=o.name;name.className='name';bar.className='rail'
    plan.gaps.forEach(([a,b])=>bar.append(stripe(a,b,'void')))
    o.parts.forEach(r=>bar.append(stripe(r.start,r.end,'ok')))
    times.className='mono'
    times.textContent=o.filter!==band?o.filter+' excluded by filter':o.parts.length?o.parts.map(r=>span(r.start,r.end)).join(', '):'No minutes meet sky limits'
    lines.push(o.name+' · '+times.textContent)
    row.append(name,bar);$('times').append(row,times)
  }
  lines.push('','Individual withdrawals · change from displayed plan')
  $('losses').replaceChildren()
  for(const loss of plan.losses){
    const cells=[loss.name,loss.extra+' min',loss.connected?'Pass':'Fail']
    const row=$('losses').insertRow()
    cells.forEach(v=>row.insertCell().textContent=v)
    lines.push(cells.join(' · '))
  }
  summary=lines.concat(['','Planning only. Confirm availability, weather, calibration and equipment separately.']).join('\n')
  $('report').hidden=false;$('stale').hidden=true
}
$('save').onclick=()=>{
  if(!summary)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([summary],{type:'text/plain;charset=utf-8'}))
  a.download='night-relay-private.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('clean').onclick=()=>{clear();$('entry').reset();$('from').focus()}
$('entry').oninput=clear
$('entry').onsubmit=e=>{e.preventDefault();check();if(data&&innerWidth<891)$('mode').scrollIntoView({block:'start'})}
$('omit').onchange=render
$('example').onclick=()=>{for(const [k,v] of Object.entries(example))field(k).value=v;check()}
$('example').click()
