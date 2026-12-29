const {Notification,dialog,screen,powerMonitor}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {canWander,clampPosition,lookDirection,nearPointer,observeResets,petArea}=require('./logic.cjs');

function readDimensions(bytes){
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'){
    switch(bytes.toString('ascii',12,16)){
      case 'VP8X':return [bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1];
      case 'VP8L':{const bits=bytes.readUInt32LE(21);return [(bits&16383)+1,((bits>>>14)&16383)+1];}
      case 'VP8 ':return [bytes.readUInt16LE(26)&16383,bytes.readUInt16LE(28)&16383];
    }
  }
  throw Error('Choose a valid PNG or WebP.');
}
module.exports=function companion({pet,panel,local,api,preferences,save,flags,show,notifyDone,panelOpen=()=>panel.isVisible()}){
  const folder=path.join(local,'avatars');
  fs.mkdirSync(folder,{recursive:true});
  const sheets=()=>fs.readdirSync(folder).filter(f=>/\.(png|webp)$/i.test(f));
  function choose(file){
    let data=null;
    if(file){
      if(!sheets().includes(file))return;
      const src=path.join(folder,file);
      if(fs.statSync(src).size>20*1024*1024)return;
      data='data:image/'+path.extname(file).slice(1).toLowerCase()+';base64,'+fs.readFileSync(src).toString('base64');
    }
    preferences.avatar=file;save();pet.webContents.send('puter:avatar',data);
  }
  async function importAvatar(){
    const {filePaths}=await dialog.showOpenDialog(pet,{title:'Import ChatGPT pet sheet',filters:[{name:'ChatGPT pet · PNG or WebP',extensions:['png','webp']}]});
    if(!filePaths.length)return;
    try{
      const file=filePaths[0];
      if(fs.statSync(file).size>20*1024*1024)throw Error('Choose a file up to 20 MB.');
      const bytes=fs.readFileSync(file);
      const dimensions=readDimensions(bytes);
      if(dimensions[0]!==1536||![1872,2288].includes(dimensions[1]))throw Error('Expected 1536 × 1872 or 1536 × 2288 pixels.');
      const name=path.basename(file);
      if(!/\.(webp|png)$/i.test(name))throw Error('Choose PNG or WebP.');
      fs.copyFileSync(file,path.join(folder,name),fs.constants.COPYFILE_EXCL);
      choose(name);
    }catch(e){dialog.showErrorBox('Could not add this avatar',e.code==='EEXIST'?'That filename already exists. Rename the sheet first.':e.message);}
  }
  if(preferences.avatar&&sheets().includes(preferences.avatar))choose(preferences.avatar);
  const checkbox=(label,key)=>({label,type:'checkbox',checked:preferences[key]!==false,click:item=>{preferences[key]=item.checked;save();}});
  const items=()=>[
    {label:'Avatar',submenu:[{label:'Puter · original CRT',type:'radio',checked:!preferences.avatar,click:()=>choose(null)},
      ...sheets().map(file=>({label:path.parse(file).name.replaceAll('&','&&'),type:'radio',checked:file===preferences.avatar,click:()=>choose(file)})),
      {type:'separator'},{label:'Import pet sheet…',click:importAvatar}]},
    checkbox('Reset notifications','resets'),
    {label:'Preview completion wave',click:()=>{pet.showInactive();celebrate('Design review');notifyDone('Design review','The updated layout is ready for review. All checks passed.');}},
  ];
  let started=Date.now();

  let busy=false,lastWalk='',walkAt=started+3500,direction=-1,walkingUntil=0;
  const recent=[];
  let watching=false,celebrateUntil=0;
  let activity=[];
  const commands=require('./commands.cjs').monitor((title,body)=>{
    if(scan&&pet.isVisible()&&Date.now()>celebrateUntil)notifyDone(title,body,true);
  });
  const makeScan=()=>{
    const check=require('./logic.cjs').chatMonitor(api,Date.now,rows=>{if(scan===check)activity=rows;},async ({name,id,turn})=>{
      let snippet='';
      try{
        const route='monitor?thread='+encodeURIComponent(id)+'&preview='+encodeURIComponent(turn);
        snippet=(await Promise.race([api(route),new Promise(resolve=>setTimeout(()=>resolve({}),2000))])).snippet;
      }catch{}
      if(scan===check&&pet.isVisible())notifyDone(name,snippet||'Reply ready in Codex');
    },rows=>{if(scan===check)commands.track(rows);});
    return check;
  };
  let scan=preferences.chatAlerts===false?null:makeScan();
  function watch(enabled){
    preferences.chatAlerts=Boolean(enabled);
    commands.clear();activity=[];
    scan=enabled?makeScan():null;
    save();
  }
  function celebrate(name){
    celebrateUntil=Date.now()+7200;
    pet.webContents.send('puter:celebrate',name);
  }
  async function checkChats(){
    if(watching||!scan)return;
    watching=true;
    const current=scan;
    try{
      const names=await current();
      if(current!==scan)return;
      if(names.length){
        const message=names.join(' · ');
        celebrate(names.length===1?message:names.length+' chats finished');
        alert('Puter · Codex finished',message,'Finished');
      }
    }catch(e){activity=[];console.error("Chat alerts:",e.message);}finally{watching=false;}
  }
  checkChats();setInterval(checkChats,7500).unref();
  function alert(title,body,badge){
    recent.unshift({badge,body,at:Date.now()});recent.length=Math.min(recent.length,5);
    panel.webContents.send('puter:alerts',recent);
    if(badge!=='Finished')pet.webContents.send('puter:alert',badge);
    if(!Notification.isSupported())return;
    const toast=new Notification({title,body,icon:path.join(__dirname,'../public/puter-app.ico')});
    toast.on('click',show);
    toast.on('failed',(_event,reason)=>console.error('Notification failed',reason));
    toast.show();
  }
  async function poll(){
    if(busy)return;
    busy=true;
    try{
      const data=await api('monitor');
      const {history,alerts}=observeResets(preferences.history||{},data);
      if(JSON.stringify(history)!==JSON.stringify(preferences.history)){preferences.history=history;save();}
      if(alerts.length&&preferences.resets!==false)alert('Puter · Codex allowance',alerts.join('\n'),'Allowance reset');
    }catch(e){console.error('Monitor:',e.message);}finally{busy=false;}
  }
  poll();setInterval(poll,15000).unref();
  function walk(active,dir){
    const key=active?String(dir):'stop';
    if(key!==lastWalk){lastWalk=key;pet.webContents.send('puter:walk',active,dir);}
  }
  let pose='',nearSince=null,checkedAt=0,idleSeconds=0;
  function updatePose(f,now,near,b,pointer){
    if(now>=checkedAt){
      idleSeconds=powerMonitor.getSystemIdleTime();
      checkedAt=now+400;
    }
    const enabled=pet.isVisible()&&!f.dragging&&f.motionEnabled&&!f.reducedMotion&&!f.systemReducedMotion&&now>=celebrateUntil;
    if(!near||!enabled)nearSince=null;
    else nearSince??=now;
    const sleep=idleSeconds>=180&&!activity.length;
    const next=!enabled?'':sleep?'sleep':nearSince!==null&&now-nearSince>=450?lookDirection(b,pointer,pose):'';
    if(next!==pose){
      if(pose==='sleep')walkAt=now+2500;
      pose=next;
      pet.webContents.send('puter:idle-pose',pose);
    }
  }
  function move(){
    const f=flags(),now=Date.now();
    if(f.dragging||!pet.isVisible()){
      walkingUntil=0;walkAt=now+2200;walk(false,direction);return 160;
    }
    const b=pet.getBounds(),pointer=screen.getCursorScreenPoint(),near=nearPointer(b,pointer);
    updatePose(f,now,near,b,pointer);
    const allowed=!pose&&now>=celebrateUntil&&pet.isVisible()&&canWander({...f,walking:true,panelVisible:panelOpen()});
    if(!allowed||!f.walking){walkingUntil=0;walk(false,direction);return 160;}
    const a=petArea(screen.getDisplayMatching(b));
    if(near){
      walkingUntil=0;walkAt=now+2500;walk(false,direction);return 100;
    }
    if(f.walking&&now>=walkAt){
      if(b.x-a.x<160)direction=1;
      else if(a.x+a.width-b.x-b.width<160)direction=-1;
      else direction*=-1;
      walkingUntil=now+3000+Math.random()*2500;walkAt=walkingUntil+10000+Math.random()*12000;
    }
    if(f.walking&&now<walkingUntil){
      const p=clampPosition({...b,x:b.x+2*direction},a);
      if(p.x===b.x)direction*=-1;
      else pet.setPosition(p.x,p.y);
      walk(true,direction);return 40;
    }
    walk(false,direction);return 85;
  }
  function loop(){if(!pet.isDestroyed())setTimeout(loop,move()).unref();}
  loop();
  return {items,recent,watch,celebrate,get activity(){return activity;}};
};
