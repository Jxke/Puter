function clampPosition(bounds,area){return {x:Math.round(Math.max(area.x,Math.min(bounds.x,area.x+area.width-bounds.width))),y:Math.round(Math.max(area.y,Math.min(bounds.y,area.y+area.height-bounds.height))) };}
function petArea(display){return display.workArea||display.bounds;}
function panelHeight(contentHeight,areaHeight){
  const maximum=Math.max(1,Number(areaHeight)-40),minimum=Math.min(300,maximum);
  return Math.max(minimum,Math.min(Math.ceil(Number(contentHeight)||370),maximum));
}
function interpolatePanelHeight(from,to,progress){
  const t=Math.max(0,Math.min(1,progress));
  return Math.round(from+(to-from)*(1-(1-t)**3));
}
function canWander({walking,motionEnabled=true,reducedMotion=false,systemReducedMotion=false,hovered=false,dragging=false,panelVisible=false}){
  return Boolean(walking&&motionEnabled&&!reducedMotion&&!systemReducedMotion&&!hovered&&!dragging&&!panelVisible);
}
function nextWalkDirection({tick,currentDirection,bounds,area}){
  if(bounds.x<=area.x+12)return 1;
  if(bounds.x+bounds.width>=area.x+area.width-12)return -1;
  return tick===1?-currentDirection:currentDirection;
}
function promptJob(prompt,thread){
  if(!thread?.id||!thread?.cwd)throw new Error('Choose an existing conversation first.');
  if(typeof prompt!=='string'||!prompt.trim())throw new Error('Enter a prompt.');
  return {prompt:prompt.trim(),threadId:thread.id,cwd:thread.cwd,mode:'now'};
}
module.exports={clampPosition,petArea,panelHeight,interpolatePanelHeight,canWander,nextWalkDirection,promptJob};

function nearPointer(b,p){
  return Math.abs(p.x-b.x-b.width/2)<b.width/2+48&&Math.abs(p.y-b.y-b.height/2)<b.height/2+48;
}

function observeResets(previous,data,now=Date.now()){
  const history={...previous},alerts=[];
  if(!data.connected||data.error||!data.updatedAt||now-data.updatedAt>120000)return {history,alerts};
  for(const w of data.windows){
    const key=w.windowDurationMins,next=w.resetsAt,prior=history[key];
    if(![300,10080].includes(key)||!Number.isFinite(next)||!Number.isFinite(w.remaining)||next*1000<=data.updatedAt)continue;
    if(prior&&prior*1000<=data.updatedAt&&next>prior){
      alerts.push((key===300?'Five-hour':'Weekly')+' allowance reset · '+Math.round(w.remaining)+'% remaining');
    }
    history[key]=next;
  }
  return {history,alerts};
}

Object.assign(module.exports,{nearPointer,observeResets});

module.exports.recordFinished=function(watch,turns){
  const finished=turns.filter(t=>t.status==='completed'&&t.id&&Number.isFinite(t.completedAt)&&
    (t.completedAt>watch.since||(t.completedAt===watch.since&&!watch.ids.includes(t.id))));
  if(!finished.length)return false;
  const last=Math.max(...finished.map(t=>t.completedAt));
  if(last>watch.since)watch.ids=[];
  watch.since=last;
  watch.ids.push(...finished.filter(t=>t.completedAt===last).map(t=>t.id));
  return true;
};

module.exports.chatMonitor=function(api,now=Date.now,onActivity=()=>{},onDone=()=>{},track=()=>{}){
  const start=Math.floor(now()/1000);
  let since=start;
  const history=new Map(),running=new Map();
  return async function scan(){
    const cutoff=Math.max(start-18, since-90),next=Math.floor(now()/1000);
    const chats=new Map(running);
    let cursor='';
    do{
      const page=await api('monitor?recent=1&cursor='+encodeURIComponent(cursor));
      for(const t of page.threads)if(t.updatedAt>=cutoff)chats.set(t.id,t);
      cursor=page.threads.some(t=>t.updatedAt<cutoff)?null:page.nextCursor;
    }while(cursor);
    track([...chats.values()]);
    const names=[],activity=[];
    for(const [id,{name,updatedAt}] of chats){
      let turns;
      try{({turns}=await api('monitor?thread='+encodeURIComponent(id)));}
      catch{continue;} // An archived or missing conversation must not block other alerts.
      const latest=turns[0];
      if(latest?.status==='inProgress'){running.set(id,{name,updatedAt});activity.push({name,status:'Running'});}
      else if(latest?.status==='interrupted'&&latest.completedAt==null&&next-updatedAt<=22)
        activity.push({name,status:'Recently active'});
      if(latest?.status!=='inProgress')running.delete(id);
      const record=history.get(id)||{since:start+1,ids:[]};
      if(module.exports.recordFinished(record,turns)){
        names.push(name);
        onDone({name,id,turn:record.ids.at(-1)});
      }
      history.set(id,record);
    }
    onActivity(activity);
    since=next;
    return names;
  };
};

module.exports.lookDirection=function(bounds,p,previous){
  // Match the face centre in the 150px desktop window.
  const x=p.x-bounds.x-bounds.width*0.43,y=p.y-bounds.y-bounds.height*0.49;
  const last=/^(left|right|(up|down)(-(left|right))?)$/.test(previous)?previous:'';
  const ax=Math.abs(x),ay=Math.abs(y);
  if(Math.max(ax,ay)<8)return last||'left';
  const side=x<0?'left':'right';
  const pitch=y<0?'up':'down';
  // Keep the previous sector near its boundary so tiny movements don't flip the CRT.
  const horizontal=last==='left'||last==='right';
  if(ay<ax*0.5+(horizontal?5:-3))return side;
  if(ax<8||(ax<14&&last===pitch))return pitch;
  return pitch+'-'+side;
};
