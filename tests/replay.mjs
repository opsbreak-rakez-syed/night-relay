import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
const host=spawn(process.execPath,['serve.mjs','9428'],{windowsHide:true});
await once(host.stdout,'data');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
try{
 const p=await b.newPage({viewport:{width:1366,height:768}});
 const site=process.env.SITE||'http://127.0.0.1:9428/';
 const requests=[],errors=[];
 p.on('request',r=>{if(r.url().includes('/clubs/'))requests.push(r.url())});
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 if(!process.env.SITE)await p.route('https://raw.githubusercontent.com/opsbreak-rakez-syed/night-relay/main/clubs/**',async route=>{
   const path=new URL(route.request().url()).pathname.split('/main/')[1];
   assert.match(path,/^clubs\/[a-z]+\/(agent-manifest|club\.network)\.json$/);
   await route.fulfill({body:await readFile(new URL('../'+path,import.meta.url)),headers:{'access-control-allow-origin':'*'},contentType:'application/json'});
 });
 const click=s=>p.locator(s).first().click();
 const text=id=>p.locator(id).innerText();
 p.setDefaultTimeout(16000);
 await p.goto(site+'classic.html');await p.waitForSelector('#action:has-text("Halifax")');
 await p.evaluate(()=>document.fonts.ready);
 const capture=async name=>{if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+name+'.png',animations:'disabled'})};
 await capture('01-night');
 assert.match(await text('#problem'),/5 minutes/);
 await click('#action');await click('#consent button[value=cancel]');assert.equal(requests.length,0);
 const go=async sel=>{await click(sel);await click('#allow');await p.waitForFunction(()=>document.getElementById('consent').onclose===null);await p.waitForSelector('body:has(#consent:not([open])) main:not([inert])');console.log(await text('#msg'))};
 await go('#action');
 assert.match(await text('#head'),/Handoffs work/);assert.equal(requests.length,2);
 await capture('02-handoff');
 const download=p.waitForEvent('download');await click('#action');const file=await download;
 const calendar=await readFile(await file.path(),'utf8');assert.equal(calendar.match(/STATUS:TENTATIVE/g)?.length,3);assert.match(calendar,/20211208T040000Z/);
 await click('[aria-label="Withdraw Halifax"]');assert.match(await text('#head'),/220 minutes/);await capture('03-gap');
 await go('#add');assert.match(await text('#head'),/Handoffs work/);assert.match(await text('#problem'),/Québec/);
 await capture('04-recovery');await click('#trace');assert.match(await text('#events'),/ACCEPT/);await click('#history button');
 await click('[aria-label="Withdraw Boise"]');assert.match(await text('#head'),/missing/);
 await click('#reset');await go('#check');
 assert.equal(requests.length,10);assert.match(await text('#source'),/Club/);
 await click('#action');await click('#allow');await p.waitForFunction(()=>document.getElementById('consent').onclose===null);await p.waitForSelector('body:has(#consent:not([open])) main:not([inert])');assert.match(await text('#head'),/Handoffs work/);
 // A declined start cannot rule out later times the club actually permits.
 await click('#reset');await click('details:has(#limit) > summary')
 await p.selectOption('#limit','30')
 assert.match(await text('#action'),/25 min/)
 await go('#action')
 assert.match(await text('#msg'),/declined.*03:55.*try 25 min/i)
 assert.match(await text('#action'),/Import/)
 await p.selectOption('#limit','25')
 assert.match(await text('#action'),/20 min/)
 await p.selectOption('#limit','20')
 await go('#check')
 assert.match(await text('#action'),/15 min/)
 await go('#action');assert.match(await text('#head'),/Handoffs work/)
 await click('details:has(#limit) > summary')
 await click('#reset');await click('[aria-label="Withdraw Halifax"]');await click('#add');
 const policy={offer:{name:'Laurentides',lat:46,lon:-72,start:350,end:632,minAlt:30,overlap:27,filter:'V',version:1,withdrawn:false,event:'HD80606b-20211207'},flex:0};
 const attach=async o=>p.setInputFiles('#file',{name:'local.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(o))});
 const before=requests.length;await attach(policy);await click('#allow');await p.waitForFunction(()=>document.getElementById('consent').onclose===null);await p.waitForSelector('body:has(#consent:not([open])) main:not([inert])');assert.match(await text('#problem'),/Laurentides/);assert.equal(requests.length,before);assert.match(await text('#head'),/Handoffs work/);
 await click('#add');await attach({...policy,notes:'internal'});await click('#allow');await p.waitForFunction(()=>document.getElementById('consent').onclose===null);await p.waitForSelector('body:has(#consent:not([open])) main:not([inert])');assert.match(await text('#msg'),/only the offer/);
 await click('#reset');
 for(const width of [320,390,550,768,945,1024,1440]){
   await p.setViewportSize({width,height:900});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
   if(width===390)await capture('05-mobile')
 }
 assert.deepEqual(errors,[]);console.log('PASS '+site+' • consent, network, export, loss, backup, recheck, local import, narrow screens');
}finally{await b.close();host.kill()}
