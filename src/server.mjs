import {rankChatUsage} from './chat-usage.mjs';
import {forecastCache} from './forecast.mjs';
const readForecast=forecastCache();
import http from 'node:http';
import { readFileSync,writeFileSync,mkdirSync,renameSync,existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomBytes,timingSafeEqual } from 'node:crypto';
import { Bridge } from './bridge.mjs';
import { resetCredits,windows,recoverJob,deliveryOutcome } from './queue.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const dataDir = process.env.MOTE_DATA_DIR || path.join(root,'.local'); mkdirSync(dataDir,{recursive:true});
const dataFile = path.join(dataDir,'queue.json');
const secretFile = path.join(dataDir,'pairing-code');
const secret = existsSync(secretFile) ? readFileSync(secretFile,'utf8').trim() : randomBytes(18).toString('hex');
writeFileSync(secretFile,secret,{mode:0o600});
let jobs = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile,'utf8')) : [];
function persist(){writeFileSync(dataFile+'.tmp',JSON.stringify(jobs,null,2));renameSync(dataFile+'.tmp',dataFile);}
jobs=jobs.map(recoverJob);
persist();
const bridge = new Bridge();
let snapshot=null,updatedAt=null,error=null,refreshing=null;
const port=Number(process.env.MOTE_PORT || 4783);
const addresses=Object.values(os.networkInterfaces()).flat().filter(i=>i?.family==='IPv4'&&!i.internal).map(i=>`http://${i.address}:${port}`);
async function refresh(){
  if(refreshing) return refreshing;
  refreshing=(async()=>{try {snapshot=await bridge.call('account/rateLimits/read');updatedAt=Date.now();error=null;return snapshot;} catch(e){error=e.message;throw e;} finally{refreshing=null;}})();
  return refreshing;
}
bridge.on('disconnected',message=>{error=message;for(const job of jobs)if(['running','dispatching'].includes(job.status)){const outcome=deliveryOutcome(new Error(message),job.dispatchStage);job.status=outcome.status;job.note=outcome.status==='uncertain'?outcome.note:'Codex disconnected before sending; the prompt was not sent.';if(outcome.retryAfter)job.retryAt=outcome.retryAfter;}persist();});
bridge.on('approval',p=>{const job=jobs.find(j=>j.threadId===p?.threadId&&j.status==='running');if(job){job.note='Action needs approval. Open this conversation in Codex.';persist();}});
bridge.on('notification',msg=>{
  const p=msg.params;
  if(msg.method==='account/rateLimits/updated'){snapshot=p;updatedAt=Date.now();if(!p.rateLimitResetCredits)void refresh().catch(()=>{});}
  const job=jobs.find(j=>j.threadId===p?.threadId&&['dispatching','running'].includes(j.status)); if(!job)return;
  if(msg.method==='item/agentMessage/delta'){job.output=(job.output+(p.delta||'')).slice(-40000);persist();}
  if(msg.method==='turn/completed'){
    job.status=p.turn?.status==='completed'?'completed':'failed';job.completedAt=Date.now();job.note=p.turn?.error?.message || p.turn?.status || 'Finished';persist();
  }
});

const settingsFile=path.join(dataDir,'puter-controls.json');
function getSettings(){
  let desktop={},controls={};
  try{desktop=JSON.parse(readFileSync(path.join(dataDir,'desktop-settings.json'),'utf8'));}catch{}
  try{controls=JSON.parse(readFileSync(settingsFile,'utf8'));}catch{}
  return {chatAlerts:desktop.chatAlerts!==false,walking:desktop.walking===true,...controls};
}
let usageCache;
async function windowChatUsage(){
  const now=Date.now();
  const window=windows(snapshot).filter(w=>Number.isFinite(w.resetsAt)&&w.windowDurationMins>0&&w.resetsAt*1000>now)
    .sort((a,b)=>a.windowDurationMins-b.windowDurationMins)[0];
  if(!window)return {chats:[]};
  const windowMinutes=window.windowDurationMins;
  const start=(window.resetsAt-windowMinutes*60)*1000;
  if(usageCache?.start===start&&now-usageCache.at<60000)return usageCache.pending;
  const pending=(async()=>{
    const threads=[];
    let cursor;
    do{
      const page=await bridge.call('thread/list',{limit:50,sortKey:'updated_at',cursor,sourceKinds:['cli','vscode','appServer','exec']});
      threads.push(...page.data.filter(t=>t.updatedAt*1000>=start));
      cursor=page.data.some(t=>t.updatedAt*1000<start)?null:page.nextCursor;
    }while(cursor);
    return {windowMinutes,chats:await rankChatUsage(threads,start)};
  })();
  usageCache={start,at:now,pending};
  try{return await pending;}catch(error){if(usageCache?.pending===pending)usageCache=null;throw error;}
}
const attempts=new Map();
function authorized(req){const provided=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,''));const expected=Buffer.from(secret);return provided.length===expected.length&&timingSafeEqual(provided,expected);}
function reply(res,status,value){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
async function body(req){let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>30000)throw new Error('Request too large');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString()||'{}');}
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'");
  const url=new URL(req.url,'http://localhost');
  try{
    if(url.pathname.startsWith('/api/')){
      if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`)return reply(res,403,{error:'Cross-origin requests are blocked'});
      const ip=req.socket.remoteAddress;const failure=attempts.get(ip);
      if(failure?.count>=20&&Date.now()-failure.at<60000)return reply(res,429,{error:'Too many attempts. Wait one minute.'});
      if(!authorized(req)){attempts.set(ip,{count:(failure&&Date.now()-failure.at<60000?failure.count:0)+1,at:Date.now()});return reply(res,401,{error:'Pair this device with the code on your PC.'});}
      attempts.delete(ip);
      if(req.method==='GET'&&url.pathname==='/api/monitor'&&['127.0.0.1','::ffff:127.0.0.1','::1'].includes(ip)){
        if(url.searchParams.has('recent')){
          const cursor=url.searchParams.get('cursor')||undefined;
          const page=await bridge.call('thread/list',{limit:50,sortKey:'updated_at',cursor,sourceKinds:['cli','vscode','appServer','exec']});
          return reply(res,200,{threads:page.data.map(t=>({id:t.id,file:t.path,updatedAt:t.updatedAt,name:t.name?.slice(0,100)||'Codex conversation'})),nextCursor:page.nextCursor});
        }
        const threadId=url.searchParams.get('thread');
        if(threadId){
          if(!/^[a-zA-Z0-9_-]{1,120}$/.test(threadId))return reply(res,400,{error:'Invalid conversation'});
          const preview=url.searchParams.get('preview');
          if(preview){
            const page=await bridge.call('thread/turns/list',{threadId,sortDirection:'desc',limit:10,itemsView:'full'});
            const turn=page.data.find(t=>t.id===preview&&t.status==='completed');
            const message=turn?.items.findLast(m=>m.type==='agentMessage'&&m.phase==='final_answer');
            const snippet=(message?.text||'').replace(/!?\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/[*#`]/g,'').replace(/\s+/g,' ').trim().slice(0,150);
            return reply(res,200,{snippet});
          }
          const result=await bridge.call('thread/turns/list',{threadId,sortDirection:'desc',limit:10,itemsView:'notLoaded'});
          return reply(res,200,{turns:result.data.map(({id,status,completedAt})=>({id,status,completedAt}))});
        }
        return reply(res,200,{connected:bridge.ready,windows:windows(snapshot),updatedAt,error});
      }
      if(url.pathname==='/api/settings'){
        const current=getSettings();
        if(req.method==='GET')return reply(res,200,current);
        if(req.method==='POST'){
          const patch=await body(req);
          Object.assign(current,getSettings());
          for(const key of ['chatAlerts','walking'])if(typeof patch?.[key]==='boolean')current[key]=patch[key];
          writeFileSync(settingsFile+'.tmp',JSON.stringify(current));renameSync(settingsFile+'.tmp',settingsFile);
          return reply(res,200,current);
        }
      }
      if(req.method==='GET'&&url.pathname==='/api/chat-usage')return reply(res,200,await windowChatUsage());
      if(req.method==='GET'&&url.pathname==='/api/state')return reply(res,200,{forecast:readForecast(),connected:bridge.ready,windows:windows(snapshot),updatedAt,error,resetCredits:resetCredits(snapshot),jobs,settings:getSettings(),addresses,defaultCwd:path.resolve(root,'../..')});
      if(req.method==='POST'&&url.pathname==='/api/forecast/refresh')return reply(res,200,{forecast:await readForecast.refresh()});
      if(req.method==='POST'&&url.pathname==='/api/refresh'){await refresh();return reply(res,200,{ok:true});}
      if(req.method==='GET'&&url.pathname==='/api/threads'){
        const params={limit:40,sortKey:'updated_at',sourceKinds:['cli','vscode','appServer','exec']};
        if(url.searchParams.get('cursor'))params.cursor=url.searchParams.get('cursor');
        if(url.searchParams.get('search'))params.searchTerm=url.searchParams.get('search').slice(0,100);
        const result=await bridge.call('thread/list',params);
        return reply(res,200,{threads:result.data.map(t=>({id:t.id,name:t.name||t.preview?.slice(0,100)||t.id,cwd:t.cwd})),nextCursor:result.nextCursor||null});
      }
      const cancel=url.pathname.match(/^\/api\/jobs\/([\w-]+)\/cancel$/);
      if(req.method==='POST'&&cancel){const job=jobs.find(j=>j.id===cancel[1]);if(!job||!['queued','blocked'].includes(job.status))throw new Error('Only queued prompts can be cancelled.');job.status='cancelled';job.note='Cancelled';persist();return reply(res,200,{ok:true});}
      return reply(res,404,{error:'Not found'});
    }
    const files={'/usage.mjs':'usage.mjs','/':'index.html','/pet':'index.html','/app.js':'app.js','/puter-state.mjs':'puter-state.mjs','/style.css':'style.css','/manifest.json':'manifest.json','/icon.svg':'icon.svg','/puter-favicon.png':'puter-favicon.png','/fonts/Areal.woff2':'fonts/Areal.woff2','/puter.png':'puter.png','/puter-tired.png':'puter-tired.png','/puter-resting.png':'puter-resting.png'};
    const file=files[url.pathname];if(!file){res.writeHead(404);res.end();return;}
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','mjs':'text/javascript','css':'text/css','json':'application/json','svg':'image/svg+xml','woff2':'font/woff2','png':'image/png'})[file.split('.').pop()]);res.end(readFileSync(path.join(root,'public',file)));
  }catch(e){reply(res,400,{error:e.message});}
});
server.listen(port,process.env.MOTE_HOST||'0.0.0.0',()=>console.log(`Puter ready: http://localhost:${port}\nPhone (same Wi-Fi): ${addresses.join(', ')}\nPairing code is in .local/pairing-code (use Show-Pairing.ps1).`));
server.on('error',e=>{console.error(e.message);bridge.close();process.exit(1);});
await bridge.connect().then(()=>refresh()).catch(e=>{error=e.message;console.error('Codex:',e.message);});
setInterval(()=>{if(bridge.ready)void refresh().catch(()=>{});},60000).unref();

process.on('SIGINT',()=>{bridge.close();server.close();process.exit();});
process.on('SIGTERM',()=>{bridge.close();server.close();process.exit();});
