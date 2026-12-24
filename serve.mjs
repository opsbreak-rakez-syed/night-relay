import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('./',import.meta.url));
const port=Number(process.argv[2]||8080);
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'};
createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const target=resolve(base,'.'+path+(path.endsWith('/')?'index.html':''));
    if(!target.startsWith(base)||target.split(sep).some(k=>k.startsWith('.')))throw Error();
    const content=await readFile(target);
    res.writeHead(200,{'Content-Type':types[extname(target)]||'text/plain','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});
    res.end(content);
  } catch {res.writeHead(404); res.end('Missing resource')}
}).listen(port,'127.0.0.1',()=>console.log('Night Relay http://127.0.0.1:'+port+'/'));
