import {open,stat} from 'node:fs/promises';

const cache=new Map();
async function tokensSince(file,start){
  const meta=await stat(file);
  const old=cache.get(file);
  if(old?.size===meta.size&&old.mtime===meta.mtimeMs&&old.start===start)return old;
  const handle=await open(file,'r');
  let total=0,previous=null,end=meta.size,suffix='',done=false;
  try{
    // Walk backward in small chunks and stop once the window baseline is found.
    const buffer=Buffer.alloc(128*1024);
    while(end>0&&!done){
      const length=Math.min(buffer.length,end);
      end-=length;
      const {bytesRead}=await handle.read(buffer,0,length,end);
      const lines=(buffer.toString('utf8',0,bytesRead)+suffix).split('\n');
      suffix=end?lines.shift():'';
      for(let i=lines.length-1;i>=0;i--){
        const line=lines[i];
        if(!line.includes('"token_count"'))continue;
        let event;
        try{event=JSON.parse(line);}catch{continue;}
        const info=event.payload?.type==='token_count'&&event.payload.info;
        const cumulative=info?.total_token_usage?.total_tokens;
        const at=Date.parse(event.timestamp);
        if(!Number.isFinite(cumulative)||!Number.isFinite(at))continue;
        if(previous)total+=previous.total>=cumulative?previous.total-cumulative:previous.delta;
        if(at<start){previous=null;done=true;break;}
        previous={total:cumulative,delta:info.last_token_usage?.total_tokens||0};
      }
    }
    if(previous)total+=previous.delta;
    const result={start,total,size:meta.size,mtime:meta.mtimeMs};
    cache.set(file,result);
    if(cache.size>200)cache.delete(cache.keys().next().value);
    return result;
  }finally{await handle.close();}
}

export async function rankChatUsage(threads,start){
  const measured=[];
  for(const thread of threads){
    if(!thread.path)continue;
    const usage=await tokensSince(thread.path,start).catch(()=>null);
    if(usage?.total>0)measured.push({id:thread.id,name:thread.name||thread.preview?.slice(0,85)||'Codex conversation',total:usage.total});
  }
  const total=measured.reduce((sum,chat)=>sum+chat.total,0);
  return measured.sort((a,b)=>b.total-a.total).slice(0,3)
    .map(({total:chatTotal,...chat})=>({...chat,usage:{total:chatTotal,share:Math.round(100*chatTotal/total)}}));
}
