// ZIP method 0 (stored). These three short JSON documents need no compression.
// Header offsets follow the standard local, central directory and end records.
function archive(files) {
  const encode = new TextEncoder();
  const local = [], directory = [];
  let offset = 0, length = 0;
  function header(size, signature) {
    const view = new DataView(new ArrayBuffer(size));
    view.setUint32(0, signature, true);
    return view;
  }
  for (const [filename, document] of Object.entries(files)) {
    const name = encode.encode(filename);
    const data = encode.encode(JSON.stringify(document, null, 2) + '\n');
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const entry = header(30, 0x04034b50);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 0x800, true);
    entry.setUint16(12, 33, true); // Fixed 1980-01-01 date for repeatable downloads.
    entry.setUint32(14, ~crc, true);
    entry.setUint32(18, data.length, true);
    entry.setUint32(22, data.length, true);
    entry.setUint16(26, name.length, true);
    local.push(entry, name, data);
    const central = header(46, 0x02014b50);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer).set(new Uint8Array(entry.buffer, 4), 6);
    central.setUint32(42, offset, true);
    directory.push(central, name);
    offset += entry.byteLength + name.length + data.length;
    length += central.byteLength + name.length;
  }
  const end = header(22, 0x06054b50);
  end.setUint16(8, directory.length / 2, true);
  end.setUint16(10, directory.length / 2, true);
  end.setUint32(12, length, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end], { type: 'application/zip' });
}
import {compile, checkPolicy} from './publisher.mjs'

const el = id => document.getElementById(id)
const fields = ['lat','lon','version','minAlt','overlap']
const day = minute => future ? '14 Feb' : minute < 120 ? '7 Dec' : '8 Dec'
const startUTC = date(0).getUTCHours()*60
const stamp = minute => day(minute)+' '+clock(minute)
const policyText = policy => JSON.stringify(policy,null,2)+'\n'
const buttons = document.querySelectorAll('.buttons button')
if (future) {
  document.title='14 Feb 2027 · Club publisher · Night Relay'
  el('event-label').textContent='Club publisher'
  el('return').textContent='← Back to plan'
  el('return').href='./?event=2027'
  document.querySelector('.plan-link').href=el('return').href
  el('event-tag').textContent='HD 80606 b  /  14 Feb 2027'
  el('switch').href='./club.html'
  el('switch').textContent='2021 replay →'
  el('instructions').textContent='Osaka is an example. Enter your club’s approximate location and available hours for the predicted transit. The offer stays in this browser until you share it.'
  el('time-range').textContent='14 Feb 2027 · 08:00 to 22:00 UTC'
  for (const [id,value] of Object.entries({name:'Osaka',lat:35,lon:135,start:clock(350),end:clock(632)}))
    el(id).value=value
  el('export-title').textContent='Share with a coordinator'
  el('share-info').innerHTML='Save your offer as JSON and send the file to your coordinator. They can import it in the <a href="./?event=2027" target="_blank" rel="noopener">14 Feb plan ↗</a>. Anyone with the file can see these coordinates and hours.'
  el('test-slot').textContent='Can I replace Tokyo?'
  el('trial-info').textContent='Test your hours between the example Alaska and Ladakh offers. This check uses the original plan and leaves your coordinator’s plan untouched.'
}
function minute(id) {
  const value = el(id).value.trim()
  const [h,m] = value.split(':').map(Number)
  const n = /^([0-9]|[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value) ? (h*60+m+1440-startUTC)%1440 : NaN
  el(id+'Date').textContent = n<=840 ? day(n) : '—'
  return n
}
function read() {
  const offer = {
    event:eventKey, name:el('name').value.trim(),
    start:minute('start'), end:minute('end'), filter:el('filter').value,
    withdrawn:el('withdrawn').checked
  }
  for (const key of fields) offer[key] = el(key).valueAsNumber
  if (!Number.isInteger(offer.start) || !Number.isInteger(offer.end))
    throw Error('Enter both times as HH:MM in 24-hour UTC.')
  return checkPolicy({offer,flex:el('flex').valueAsNumber})
}

function draw(o,runs) {
  const canvas = el('plot')
  const g = canvas.getContext('2d')
  const w = canvas.clientWidth
  canvas.width = w*2
  canvas.height = 300
  g.scale(2,2)
  const x = m => m*w/840
  const y = alt => 100-alt
  g.fillStyle = '#0a1425'
  g.fillRect(0,10,w,90)
  const samples = sky(o)
  g.fillStyle = '#334e75'
  for (let i=0;i<840;i++) {
    if (samples[i].sun<=-18 && samples[i+1].sun<=-18)
      g.fillRect(Math.round(x(i)*2)/2,10,(Math.round(x(i+1)*2)-Math.round(x(i)*2))/2,90)
  }
  g.strokeStyle = '#8092a9'
  g.setLineDash([4,4])
  g.beginPath()
  g.moveTo(0,y(o.minAlt)); g.lineTo(w,y(o.minAlt)); g.stroke()
  g.setLineDash([])
  g.save()
  g.beginPath(); g.rect(0,9,w,92); g.clip()
  g.strokeStyle = '#88caff'
  g.lineWidth = 2
  g.beginPath()
  samples.forEach(({star},m)=>g.lineTo(x(m),y(star)))
  g.stroke()
  g.restore()
  g.font = '12px Consolas, monospace'
  g.fillStyle = '#0a1425'
  g.fillRect(0,y(o.minAlt)-8,35,16)
  g.fillStyle = '#d7e6fb'
  g.fillText(o.minAlt+'°',5,y(o.minAlt)+4)
  g.fillStyle = '#25334a'
  g.fillRect(0,106,w,9)
  g.fillStyle = '#80f2cc'
  for(const {start,end} of runs)g.fillRect(x(start),106,Math.max(1,x(end-start)),9)
  g.fillStyle = '#c0cfe4'
  g.fillText(stamp(0),0,135)
  g.textAlign = 'right'
  g.fillText(stamp(840),w,135)
  if(w>290){g.textAlign='center';g.fillText(clock(420)+' UTC',w/2,135)}
}

let current, timer, trial, previous
const testSlot = el('test-slot')
function reportTrial(text, failed=false) {
  el('trial-result').classList.toggle('bad',failed)
  el('trial-result').textContent=text
}
testSlot.onclick=async()=>{
  const policy=current
  const o=policy?.offer
  if(!o||o.withdrawn||o.filter!=='V'||trial)return
  testSlot.disabled=true
  reportTrial('Testing the handoffs…')
  let client
  try {
    const {ActionBridgeClient}=await import('./runtime/action-transport.js')
    if(current!==policy)return
    // Keep this optional trial on the publisher's own origin. Arguments travel
    // over the in-browser channel only, never in a URL or an HTTP request.
    const bridge=new URL('./bridge/action-bridge.html',location.href)
    trial=client=new ActionBridgeClient(bridge.href,'Night Relay')
    await client.connect()
    const args={latitude:o.lat,longitude:o.lon,startMinute:o.start,endMinute:o.end,
      minAltitude:o.minAlt,clubOverlap:o.overlap}
    if(future)args.event='2027'
    const result=await client.request('execute',{name:'test_replacement',args,requestId:crypto.randomUUID(),slyData:{}})
    if(current!==policy)return
    if (result.startUTC!==date(0).toISOString().slice(0,16)+'Z') throw Error('Wrong event')
    const {coveredMinutes,requiredMinutes,minutesMissing,gapsUTC,connected,minimumOverlapMinutes}=result
    const coverage=coveredMinutes+' of '+requiredMinutes+' minutes covered. '
    let reason=minutesMissing ? 'Gap at '+gapsUTC.map(g=>g.join('–')).join(', ')+' UTC.' :
      'Handoff failed. Each pair needs at least '+Math.max(o.overlap,minimumOverlapMinutes)+' minutes together.'
    if(!connected&&!minutesMissing&&result.trialClub==='Visiting club'&&result.trialStartUTC)
      reason+=' Try starting at '+result.trialStartUTC+' UTC if available.'
    reportTrial(coverage+(connected?'The relay connects.':reason),!connected)
  } catch {
    if(current===policy)reportTrial('Check unavailable. Try again or import your file in Night Relay.',true)
  } finally {
    client?.dispose()
    if(current===policy){trial=null;testSlot.disabled=false}
  }
}
function preview() {
  const {offer:o,flex} = current
  const runs = windows(o)
  const sum = runs.reduce((n,r)=>n+r.end-r.start,0)
  el('summary').classList.toggle('empty',!sum)
  el('summary').textContent = sum+' of '+(o.end-o.start)+' minutes eligible'
  el('note').textContent = o.withdrawn ? 'Withdrawn offers contribute no time.' :
    o.filter!=='V' ? 'The plan requires V-band observations. R-band offers contribute no time.' :
    (sum ? runs.map(r=>stamp(r.start)+' – '+stamp(r.end)).join(', ')+' UTC. ' : 'No matching minutes. ')+
    'The target must reach '+o.minAlt+'° and the Sun must be at least 18° below the horizon.'
  el('rule').textContent = !o.withdrawn && flex && o.start ?
    'The observer can accept a start as early as '+stamp(Math.max(0,o.start-flex))+' UTC. Sky limits still apply.' :
    'The observer declines all earlier starts.'
  draw(o,runs)
}
function update() {
  clearTimeout(timer)
  trial?.dispose()
  trial=null
  for(const id of ['feedback','error','note','rule','json','revision']) el(id).textContent=''
  current = null
  try { current=read() } catch(e) { el('error').textContent=e.message }
  testSlot.disabled=!current||current.offer.withdrawn||current.offer.filter!=='V'
  reportTrial(current&&testSlot.disabled?'Only active V-band offers can replace '+(future?'Tokyo':'Halifax')+'.':'',true)
  for(const button of buttons) button.disabled=!current
  el('site').textContent=current?.offer.name || 'Check your policy'
  el('plot').getContext('2d').clearRect(0,0,el('plot').width,300)
  if(!current) {
    el('summary').textContent='Preview unavailable'
    el('summary').classList.add('empty')
    return
  }
  if(previous && previous.offer.name===current.offer.name) {
    const old=previous.offer
    const changed=policyText(previous)!==policyText(current)
    if(old.lat!==current.offer.lat||old.lon!==current.offer.lon)
      el('revision-help').textContent='A different location needs a new club name. Keep your original coordinates for a revision.'
    else if(changed&&current.offer.version<=old.version)
      el('revision-help').textContent='Use +1 to increase the version before sharing this change to v'+old.version+'.'
    else el('revision-help').textContent='To revise or withdraw v'+old.version+', share a new file with a higher version and the same club name and location.'
  } else el('revision-help').textContent='For a revision, load your saved JSON, keep the name and location, increase the version and share the updated file.'
  if(future)el('save').textContent=current.offer.withdrawn?'Save withdrawal JSON':'Save offer JSON'
  el('revision').textContent='v'+current.offer.version+' · UTC'
  el('json').textContent=policyText(current)
  el('summary').textContent='Checking sky…'
  timer=setTimeout(preview,120)
}
function feedback(message,error=false) {
  el('feedback').classList.toggle('bad',error)
  el('feedback').textContent=message
}
el('editor').oninput=update
el('editor').onsubmit=e=>e.preventDefault()
el('bump').onclick=()=>{
  const version=el('version')
  version.value=Math.max(version.valueAsNumber||0,previous?.offer.version||0)+1
  update()
}
el('withdrawn').oninput=()=>{
  if(previous&&previous.offer.name===el('name').value.trim()&&
     previous.offer.withdrawn!==el('withdrawn').checked&&el('version').valueAsNumber<=previous.offer.version)
    el('version').value=previous.offer.version+1
}
el('open').onclick=()=>el('file').click()
el('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try {
    if(file.size>65536)throw Error('Choose a policy file under 64 KB.')
    const policy=checkPolicy(JSON.parse(await file.text()))
    const {offer,flex}=policy
    if (offer.event!==eventKey) throw Error(future?'Open the 2021 replay to edit this file.':'Open the 14 Feb 2027 plan to edit this file.')
    previous=policy
    for(const key of [...fields,'name','filter']) el(key).value=offer[key]
    el('flex').value=flex
    el('withdrawn').checked=offer.withdrawn
    el('start').value=clock(offer.start)
    el('end').value=clock(offer.end)
    update()
    feedback('Policy loaded. Increase the version before publishing a revision.')
  } catch(err) {
    el('error').textContent='File skipped. '+(err instanceof SyntaxError?'Choose a valid JSON policy.':err.message)
  }
}
el('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(policyText(current))
    feedback('Policy JSON copied.')
  } catch {
    el('json').parentElement.open=true
    feedback('Clipboard unavailable. Select the public policy below to copy it.',true)
  }
}
function download(blob,extension) {
  const a=document.createElement('a')
  const url=URL.createObjectURL(blob)
  a.href=url
  a.download='night-relay-'+(future?'2027-02-14-':'')+current.offer.name.toLowerCase().replaceAll(' ','-')+'-v'+current.offer.version+'.'+extension
  a.click()
  previous=current
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
el('save').onclick=()=>{
  download(new Blob([policyText(current)],{type:'application/json'}),'json')
  feedback((current.offer.withdrawn?'Withdrawal':'Offer')+' v'+current.offer.version+' saved. Share this file with the coordinator to update the plan.')
}
el('zip').onclick=()=>{
  download(archive(compile(current)),'zip')
  el('hosting').open=true
  feedback('ZIP prepared. Follow the hosting steps below.')
}
new ResizeObserver(()=>{if(current)draw(current.offer,windows(current.offer))}).observe(el('plot'))
update()
