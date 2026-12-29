const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');

function commandStatus(lines,now){
  for(const line of lines.reverse()){
    if(!/item_completed|custom_tool_call|exec_command|task_complete|turn_aborted|task_started/.test(line))continue;
    let e;
    try{e=JSON.parse(line);}catch{continue;}
    const p=e.payload,at=Date.parse(e.timestamp);
    if(!p||!Number.isFinite(at))continue;
    if(['task_complete','turn_aborted','task_started'].includes(p.type))return null;
    if(p.type==='item_completed'&&p.item?.type==='CommandExecution'||p.type==='exec_command_end')
      return now-at<9000?{at,body:'Ran command'}:null;
    if(p.type==='exec_command_begin'||p.type==='function_call'&&p.name==='exec_command'||
      p.type==='custom_tool_call'&&p.name==='exec'&&/\btools\.exec_command\s*\(/.test(p.input))
      return now-at<90000?{at,body:'Running command'}:null;
  }
  return null;
}
function monitor(show){
  const root=path.resolve(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions');
  const files=new Map();
  let last=Date.now()-8000,busy=false;
  function track(rows){
    for(const {file,name} of rows){
      if(!file||!path.resolve(file).startsWith(root+path.sep)||!file.endsWith('.jsonl'))continue;
      const entry=files.get(file)||{};
      files.set(file,Object.assign(entry,{name,until:Date.now()+120000}));
    }
  }
  async function poll(){
    if(busy||!files.size)return;
    busy=true;
    try{
      let latest;
      for(const [file,entry] of files){
        if(entry.until<Date.now()){files.delete(file);continue;}
        try{
          const {size}=await fs.stat(file);
          if(entry.size===size)continue;
          const handle=await fs.open(file,'r');
          try{
            const buf=Buffer.alloc(Math.min(size,512*1024));
            await handle.read(buf,0,buf.length,size-buf.length);
            entry.size=size;
            const status=commandStatus(buf.toString().split('\n'),Date.now());
            if(status&&status.at>last&&(!latest||status.at>=latest.at))latest={...status,name:entry.name};
          }finally{await handle.close();}
        }catch{continue;}
      }
      if(latest&&files.size){last=latest.at;show(latest.name,latest.body);}
    }finally{busy=false;}
  }
  setInterval(poll,650).unref();
  return {track,clear(){files.clear();last=Date.now();}};
}
module.exports={monitor,commandStatus};
