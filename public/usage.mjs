function isFresh(data,now){
  return data.connected&&!data.error&&data.updatedAt&&now-data.updatedAt<=120000;
}
function deadline(seconds,now,expiry=false){
  if(!Number.isFinite(seconds))return expiry?'Expiry unavailable':'Reset time unavailable';
  const minutes=Math.ceil((seconds*1000-now)/60000);
  if(minutes<=0)return expiry?'Expired · checking Codex':'Reset due · checking Codex';
  const time=new Date(seconds*1000).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'});
  const interval=[minutes>=1440?Math.floor(minutes/1440)+'d':'',minutes>=60?Math.floor(minutes%1440/60)+'h':'',minutes%60+'m'].filter(Boolean).join(' ');
  return (expiry?'Expires in ':'Resets in ')+interval+' · '+time;
}
// Compare usage and elapsed time at the same reading, even between polls.
export function weeklyPace(w,at,now){
  const week=7*86400000,end=w?.resetsAt*1000,start=end-week;
  if(!Number.isFinite(end)||!Number.isFinite(at)||at<start||at>now||now>=end||
    !Number.isFinite(w.remaining)||w.remaining<=0||w.remaining>=100)return '';
  const elapsed=Math.max(60000,at-start);
  const used=(100-w.remaining)/100;
  const ratio=used*week/elapsed;
  const pace=ratio.toFixed(1)+'× pace';
  if(ratio<=1)return pace+' · On track';
  const empty=start+elapsed/used;
  if(empty<=now)return '';
  const time=new Date(empty).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'});
  const hours=Math.floor((end-empty)/3600000);
  const lead=hours>=24?Math.floor(hours/24)+'d '+hours%24+'h':hours?hours+'h':'<1h';
  return pace+' · Est. empty '+time+' · '+lead+' early';
}
export function usageRows(data,now=Date.now()){
  const fresh=isFresh(data,now);
  return [[300,'Five-hour','5h'],[10080,'Weekly','7d']].filter(([duration])=>duration!==300||data.windows?.some(w=>w.windowDurationMins===300&&Number.isFinite(w.remaining))).map(([duration,label,short])=>{
    const w=data.windows?.find(item=>item.windowDurationMins===duration);
    const value=fresh&&Number.isFinite(w?.remaining)?Math.max(0,Math.min(100,Math.round(w.remaining))):null;
    const reset=!fresh?'Waiting for fresh data':w?deadline(w.resetsAt,now):'Not reported by Codex';
    const pace=fresh&&duration===10080?weeklyPace(w,data.updatedAt,now):'';
    return {label,short,value,percent:value===null?'—':value+'%',reset,pace};
  });
}
export function resetSummary(data,now=Date.now()){
  const credits=data.resetCredits;
  if(!isFresh(data,now)||!credits)return {count:null,title:'Reset credits unavailable',lines:[]};
  const remaining=credits.expiries.filter(t=>t===null||t*1000>now);
  const count=credits.count-(credits.expiries.length-remaining.length);
  const lines=remaining.map((t,i)=>(count>1?'#'+(i+1)+' · ':'')+deadline(t,now,true));
  if(count>remaining.length)lines.push('Expiry unavailable for '+(count-remaining.length));
  return {count,title:count+' reset credit'+(count===1?'':'s')+' available',lines};
}
export function renderCredits(element,data,{refresh=false}={}){
  const {title,lines}=resetSummary(data);
  const heading=document.createElement('strong');
  heading.textContent=title;
  const forecast=document.createElement('section');
  forecast.className='forecast';
  forecast.innerHTML='<header><b>Reset signal</b><div class="forecast-actions"><a href="https://codex-reset.com/" target="_blank" rel="noopener noreferrer">codex-reset.com</a></div></header>';
  if(refresh){
    const button=document.createElement('button');
    button.type='button';button.className='forecast-refresh';button.textContent='↻';
    button.setAttribute('aria-label','Refresh reset signal');button.title='Refresh reset signal';
    forecast.querySelector('.forecast-actions').append(button);
  }
  const updated=document.createElement('small');
  updated.className='forecast-updated';
  updated.textContent=data.forecast?.updated?'Updated '+new Date(data.forecast.updated).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Awaiting forecast';
  const meta=forecast.querySelector('.forecast-actions');
  const source=document.createElement('div');
  source.className='forecast-source';
  meta.replaceWith(source);
  source.append(meta,updated);
  const readings=document.createElement('div');
  readings.className='forecast-readings';
  forecast.append(readings);
  forecast.title='Experimental estimate for a global reset or a new reset credit. Your scheduled reset is separate.';
  for(const text of forecastLines(data.forecast)){
    const line=document.createElement('div');
    line.textContent=text;
    if(text.startsWith('Historical · '))line.className='forecast-history';
    readings.append(line);
  }
  forecast.querySelector('b').after(readings);
  element.replaceChildren(heading,...lines.map(text=>{
    const line=document.createElement('div');
    line.className='reset';line.textContent=text;return line;
  }));
  element.append(forecast);
}
export function forecastLines(f,now=Date.now()){
  if(!f||now-f.updated>1800000)return ['Forecast unavailable'];
  const lines=[];
  if(f.target>now){
    const time=new Date(f.target).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    const mins=Math.ceil((f.target-now)/60000);
    lines.push(f.chance+'% by '+time+' · '+(mins>=60?Math.floor(mins/60)+'h ':'')+mins%60+'m left');
  }
  if(f.chance!=null&&!f.target){
    lines.push(f.chance+'% · Announcement signal');
    const timing=f.summary?.match(/\bLands by [^.]+/i)?.[0];
    if(timing)lines.push(timing);
  }
  lines.push('Historical · '+f.day+'% in 24h · '+f.twoDays+'% in 48h');
  return lines;
}
