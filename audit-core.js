// Private sheets use the same interval search as the public exercise, on a different sky.
const Audit=(()=>{
 const node=typeof module!=='undefined'
 const astronomy=node?require('./astro.js'):Astronomy
 const search=node?require('./plan.js').solve:solve
 const header='site,lat,lon,start_utc,end_utc,filter,min_alt,overlap'
 const stamp=value=>new Date(value).toISOString().slice(0,16).replace('T',' ')
 function utc(raw){
   const date=raw.trim().replace('T',' ').replace(/Z$/,'')
   const n=Date.parse(date.replace(' ','T')+':00Z')
   if(!/^20\d\d-\d\d-\d\d \d\d:\d\d$/.test(date)||!Number.isFinite(n)||stamp(n)!==date)
      throw Error('Use a valid UTC date and time, YYYY-MM-DD HH:MM, from 2000 to 2099.')
   return n
 }
 function number(raw,min,max,label,integer=false){
   const v=Number(raw)
   if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(raw).trim())||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))
     throw Error(label+' must be '+(integer?'a whole number ':'')+'from '+min+' to '+max+'.')
   return v
 }
 function parse(input){
   const base=utc(input.from)
   const length=(utc(input.to)-base)/60000
   if(length<=0||length>1440)throw Error('The end must follow the start by 1 minute to 24 hours.')
   const ra=number(input.ra,0,360,'Right ascension')
   if(ra===360)throw Error('Use 0° instead of 360° for right ascension.')
   const dec=number(input.dec,-90,90,'Declination')
   const limit=number(input.limit,0,120,'Minimum overlap',true)
   const band=input.band.trim()
   if(!/^[a-zA-Z0-9.-]{1,10}$/.test(band))throw Error('Use a short filter code.')
   if(input.text.length>32768)throw Error('Use a sheet under 32,768 characters.')
   const lines=input.text.trim().split(/\r?\n/)
   const split=line=>line.split(/,|\t/).map(x=>x.trim())
   const start=split(lines[0]).join(',').toLowerCase()===header?1:0
   if(!input.text.trim()||lines.length<=start||lines.length-start>20)throw Error('Include 1 to 20 site rows.')
   const seen=new Set()
   const offers=lines.slice(start).map((line,i)=>{
     try{
       const cells=split(line)
       if(cells.length!==8)throw Error('Expected 8 comma- or tab-separated fields.')
       const [name,lat,lon,first,last,filter,alt,shared]=cells
       if(!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,31}$/u.test(name))throw Error('Use a short site alias starting with a letter or number.')
       const alias=name.normalize('NFC').toLowerCase()
       if(seen.has(alias))throw Error('Use one distinct alias per site.')
       seen.add(alias)
       const a=(utc(first)-base)/60000,b=(utc(last)-base)/60000
       if(a>=b||b<=0||a>=length)throw Error('Use a positive interval intersecting the observing window. Check the date.')
       if(!/^[a-z0-9.-]{1,10}$/i.test(filter))throw Error('Check the filter code.')
       return {name,lat:number(lat,-90,90,'Latitude'),lon:number(lon,-180,180,'Longitude'),
         filter,minAlt:number(alt,0,90,'Minimum altitude'),overlap:number(shared,0,120,'Overlap',true),
         start:Math.max(0,a),end:Math.min(length,b)}
     }catch(e){throw Error('Row '+(i+start+1)+' · '+e.message)}
   })
   return {base,length,ra,dec,limit,band,offers}
 }
 function prepare(input){
   const sheet=parse(input)
   const {base,length,ra,dec,offers,band}=sheet
   astronomy.DefineStar('Star2',ra/15,dec,1000)
   for(const o of offers){
     o.eligible=new Uint8Array(length)
     if(o.filter!==band)continue
     const observer=new astronomy.Observer(o.lat,o.lon,0)
     let prev=false
     for(let m=0;m<=length;m++){
       const t=new Date(base+m*60000)
       const alt=body=>{
         const p=astronomy.Equator(body,t,observer,true,true)
         return astronomy.Horizon(t,observer,p.ra,p.dec).altitude
       }
       const good=alt('Star2')>=o.minAlt&&alt('Sun')<=-18
       if(m&&prev&&good)o.eligible[m-1]=1
       prev=good
     }
   }
   return sheet
 }
 function runs(o){
   const list=[]
   for(let t=o.start;t<o.end;t++)if(o.eligible[t]){
     if(list.at(-1)?.end===t)list.at(-1).end++
     else list.push({o,start:t,end:t+1})
   }
   return list
 }
 // Try one additional site with ideal visibility. Candidate endpoints include
 // enough time for the adjacent site rules. Always verify the entire chain.
 function reserve(offers,plan,limit,length){
   const starts=new Set([0]),ends=new Set([length])
   for(const r of plan.runs){
     const need=Math.max(r.o.overlap,limit)
     if(r.end-r.start>=need){
       starts.add(r.end-need);ends.add(r.start+need)
     }
   }
   const stub={name:'Reserve',overlap:limit}
   let best=null
   for(const start of starts)for(const end of ends){
     if(start>=end||end-start>=(best?.minutes??Infinity))continue
     const possible=search([...offers,stub],limit,o=>o===stub?[{o,start,end}]:o.parts,length,true)
     if(possible.chain)best={start,end,minutes:end-start}
   }
   return best
 }
 function assess(sheet,omit=''){
   const {offers,limit,length}=sheet
   const sites=offers.filter(o=>o.name!==omit)
   for(const o of sites)o.parts=runs(o)
   const check=list=>search(list,limit,o=>o.parts,length,true)
   const plan=check(sites)
   const losses=sites.map(o=>{
     const without=check(sites.filter(p=>o!==p))
     return {name:o.name,extra:plan.covered-without.covered,connected:!!without.chain}
   })
   const result={...plan,sites,losses}
   if(plan.chain)return result
   result.reserve=reserve(sites,plan,limit,length)
   // Search in ascending cost order. An extension is only a question for a site.
   result.fixes=[]
   for(let d=1;d<=90&&!result.fixes.length;d++)for(const o of sites){
     for(const edge of ['start','end']){
       const at=edge==='start'?o.start-d:o.end+d
       if(at<0||at>length||!o.eligible[edge==='start'?at:at-1])continue
       const candidate={...o,[edge]:at}
       candidate.parts=runs(candidate)
       if(check(sites.map(p=>o===p?candidate:p)).chain){
         result.fixes.push({name:o.name,edge,at,minutes:d})
       }
     }
   }
   return result
 }
 return {header,stamp,parse,prepare,assess}
})()
if(typeof module!=='undefined')module.exports=Audit
