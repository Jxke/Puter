import {mountAvatar} from './avatar.js';
import {usageRows,renderCredits,resetSummary} from '../public/usage.mjs';
import {puterPreviewStates,puterRigMarkup,puterState} from '../public/puter-state.mjs';
const $=s=>document.querySelector(s);
const kind=new URLSearchParams(location.search).get('view');
const api=window.puter;
const escapeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if(kind==='pet'){
  $('#pet-view').hidden=false;
  const mount=$('#pet-art-mount');mount.innerHTML=puterRigMarkup('../public/puter.png','pet');const art=mount.querySelector('.puter-rig'),timer=$('#pet-reset-time'),timerFill=$('#pet-reset-fill'),status=$('#pet-status'),preview=$('#pet-preview'),pet=$('#pet');const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');let petBusy=false,previewing=false,previewTimer=null,previewIndex=0,animateEnabled=true,reduceMotion=false,systemReducedMotion=systemMotion.matches;
    const activityLabels={idle:'',queued:'QUEUED',sending:'SENDING',completed:'DONE',attention:'CHECK'};
  const moodLabels={normal:'ready',tired:'low on five-hour allowance',resting:'resting until allowance resets'};
  mountAvatar(pet,$('#avatar'),api);
  const readout=$('#readout');
  const syncPill=()=>{if(readout.offsetWidth)api.pillWidth(readout.offsetWidth,readout.textContent);};
  new ResizeObserver(syncPill).observe(readout);
  new MutationObserver(syncPill).observe(readout,{childList:true});
  let landing;
  api.onFlight(value=>{
    clearTimeout(landing);
    pet.dataset.flight=value;
    if(value.endsWith('-land'))landing=setTimeout(()=>{pet.dataset.flight='';},245);
  });
  api.onPanelCover(active=>readout.classList.toggle('panel-covered',active));
  api.onImpact(state=>{
    const art=$('#avatar').hidden?mount:$('#avatar');
    art.animate([{scale:'1'},{scale:'1.06 .91',offset:.23},{scale:'.98 1.03',offset:.63},{scale:'1'}],
      {duration:state==='bounce'?155:260,easing:'ease-out'});
  });
  let alertTimer,summary='7d —';
  api.onAlert(text=>{
    clearTimeout(alertTimer);readout.textContent=text;
    alertTimer=setTimeout(()=>{alertTimer=null;readout.textContent=summary;},6500);
  });
  let waveTimer;
  api.onCelebrate(title=>{
    clearTimeout(alertTimer);clearTimeout(waveTimer);
    pet.dataset.celebrate='jump';
    readout.textContent=summary;
    waveTimer=setTimeout(()=>{pet.dataset.celebrate='wave';},725);
    alertTimer=setTimeout(()=>{
      delete pet.dataset.celebrate;alertTimer=null;readout.textContent=summary;
    },7200);
  });
  function applyState(state){
    art.dataset.mood=state.mood;
    art.setAttribute('aria-label',state.mood==='resting'?'Puter resting until the five-hour allowance resets':state.mood==='tired'?'Puter low on five-hour allowance':'Puter, a smiling cartoon CRT computer');
    const showTimer=state.mood==='resting'&&Boolean(state.countdown);
    timer.toggleAttribute('hidden',!showTimer);timerFill.toggleAttribute('hidden',!showTimer);timer.textContent=state.countdown;
    pet.dataset.mood=state.mood;pet.dataset.activity=state.activity;
    status.textContent=activityLabels[state.activity]||'';status.hidden=state.activity==='idle';
    const activityDescription={idle:'ready',queued:'holding a prompt',sending:'sending a prompt',completed:'finished a prompt',attention:'needs your attention'}[state.activity]||'ready';
    const description=`Puter is ${activityDescription} and ${moodLabels[state.mood]||'ready'}. Click for allowance.`;
    pet.setAttribute('aria-label',description);
  }
  function setMotion(enabled,reduced=reduceMotion,system=systemReducedMotion){animateEnabled=enabled;reduceMotion=reduced;systemReducedMotion=system;pet.dataset.motion=enabled&&!reduced&&!system?'on':'off';pet.dataset.reducedMotion=String(reduced||system);}
  async function refreshPet(){if(petBusy||previewing||document.hidden)return;petBusy=true;try{const data=await api.state();pet.dataset.working=String(data.activity?.some(chat=>chat.status==='Running')??false);const rows=usageRows(data);const visual=puterState(rows.every(w=>w.value===null)?[]:data.windows,Date.now(),data.jobs);const credits=resetSummary(data);summary=rows.map(w=>w.short+' '+w.percent).join(' · ')+(visual.countdown?' · '+visual.countdown:credits.count!==null?' · '+credits.count+(credits.count===1?' reset':' resets'):'');if(!alertTimer)readout.textContent=summary;setMotion(data.motionEnabled!==false,data.reducedMotion===true,data.systemReducedMotion===true||systemMotion.matches);if(!previewing)applyState(visual);}catch{summary='Offline';readout.textContent=summary;if(!previewing)applyState({mood:pet.dataset.mood||'normal',countdown:'',activity:'attention'});}finally{petBusy=false;}}
  function showPreviewState(){applyState(puterPreviewStates[previewIndex]);}
  api.onPreview(enabled=>{
    previewing=Boolean(enabled);clearInterval(previewTimer);preview.hidden=!previewing;pet.dataset.preview=String(previewing);
    if(previewing){previewIndex=0;showPreviewState();previewTimer=setInterval(()=>{if(document.hidden)return;previewIndex=(previewIndex+1)%puterPreviewStates.length;showPreviewState();},2200);}
    else refreshPet();
  });
  api.onPreviewStep(direction=>{if(!previewing)return;previewIndex=(previewIndex+direction+puterPreviewStates.length)%puterPreviewStates.length;showPreviewState();});
  api.onMotion(enabled=>setMotion(enabled));
  api.onReduceMotion(enabled=>setMotion(animateEnabled,enabled));
  api.systemMotion(systemReducedMotion);systemMotion.addEventListener('change',event=>{setMotion(animateEnabled,reduceMotion,event.matches);api.systemMotion(event.matches);});
  api.onWalk((active,direction)=>{pet.dataset.walking=String(Boolean(active));pet.dataset.walkDirection=direction<0?'left':'right';});
  refreshPet();setInterval(refreshPet,3000);
  document.addEventListener('visibilitychange',()=>{
    document.body.classList.toggle('document-hidden',document.hidden);
    if(document.hidden){pet.dataset.walking='false';}
    else{if(previewing)showPreviewState();else refreshPet();}
  });
  let start=null,moved=false,held=false,holdTimer;
  pet.onpointermove=e=>{if(!start)return;if(Math.hypot(e.screenX-start.x,e.screenY-start.y)>5){moved=true;pet.dataset.gesture='dragging';}if(moved){clearTimeout(holdTimer);api.drag('move');}};
  pet.onpointerup=()=>{if(!start)return;clearTimeout(holdTimer);api.drag('end');start=null;pet.dataset.gesture='';};
  pet.onclick=e=>{
    if(moved||held||e.detail>1){moved=false;held=false;return;}
    pet.dataset.gesture='tap';
    setTimeout(()=>{if(pet.dataset.gesture==='tap')pet.dataset.gesture='';},260);
    api.peek();
  };
  pet.onpointercancel=pet.onlostpointercapture=()=>{
    if(!start)return;
    clearTimeout(holdTimer);start=null;held=false;api.drag('end');pet.dataset.gesture='';
  };
  pet.onpointerenter=()=>{pet.dataset.hover='true';api.drag('enter');};pet.onpointerleave=()=>{pet.dataset.hover='false';api.drag('leave');};
  pet.onpointerdown=e=>{if(e.button!==0)return;start={x:e.screenX,y:e.screenY};moved=false;held=false;pet.dataset.gesture='press';
    holdTimer=setTimeout(()=>{held=true;pet.dataset.gesture='held';},170);pet.setPointerCapture(e.pointerId);api.drag('start');};
  pet.oncontextmenu=e=>{e.preventDefault();api.menu();};
}else{
  document.body.classList.add('panel-window');
  $('#panel-view').hidden=false;
  const stage=$('#panel-stage');
  stage.hidden=false;
  api.onPanelMorph(({mode,label,notification,width,x,bottom,reduced,stowed,tracking})=>{
    const open=mode==='expanded';
    $('#island-label').textContent=label??'7d —';
    const center=Math.max(116,Math.min(innerWidth-116,x));
    stage.style.setProperty('--notice-left',center-116+'px');
    stage.style.setProperty('--notice-right',innerWidth-center-116+'px');
    if(notification){
      $('#island-notice strong').textContent=(notification.progress?'':'✓  ')+notification.title;
      $('#island-notice span').textContent=notification.body;
    }
    stage.style.setProperty('--pill-left',Math.max(0,Math.min(innerWidth-width,x-width/2))+'px');
    stage.style.setProperty('--pill-right',Math.max(0,Math.min(innerWidth-width,innerWidth-x-width/2))+'px');
    stage.style.setProperty('--pill-bottom',bottom+'px');
    stage.classList.toggle('instant',reduced);
    stage.classList.toggle('stowed',Boolean(stowed));
    stage.classList.toggle('tracking',Boolean(tracking));
    stage.classList.toggle('open',open);
    stage.classList.toggle('notification',mode==='notification');
    $('#panel-view').inert=!open;
    if(open)void poll();
  });
  api.onPanelReset(()=>{stage.classList.remove('open','notification');$('#panel-view').inert=true;});
  const panelRoot=$('#panel-view');
  let latestData,forecastRefreshing=false;
  let panelLimit=Infinity,fitFrame,polling=false;
  function fitPanel(){
    cancelAnimationFrame(fitFrame);
    fitFrame=requestAnimationFrame(()=>{
      const height=Math.ceil(panelRoot.scrollHeight);
      panelRoot.classList.toggle('panel-overflow',height>panelLimit);
      api.resize(height);
    });
  }
  api.onPanelLimit(height=>{
    if(panelLimit===height)return;
    panelLimit=height;panelRoot.style.setProperty('--panel-max-height',height+'px');fitPanel();
  });
  new ResizeObserver(fitPanel).observe(panelRoot);
  const notify=text=>{$('#message').textContent=text;};
  async function poll(){
    if(polling||!stage.classList.contains('open'))return;
    polling=true;
    try{
      const data=await api.state();
      latestData=data;
      const connection=$('#connection');
      const connecting=!data.connected&&!data.error&&!data.updatedAt;
      connection.dataset.state=data.error?'disconnected':data.connected?'connected':connecting?'connecting':'disconnected';
      connection.textContent=data.error?'Needs attention':data.connected?'Codex connected':connecting?'Connecting…':'Disconnected';
      $('#allowances').innerHTML=usageRows(data).map(w=>`<div class="allowance"><div class="allowance-line"><span>${w.label} remaining</span><strong>${w.percent}</strong></div><div class="bar"><i data-width="${w.value??0}"></i></div><div class="reset">${escapeText(w.reset)}</div>${w.pace?`<div class="pace">${escapeText(w.pace)}</div>`:''}</div>`).join('');
      document.querySelectorAll('.bar i').forEach(el=>el.style.width=el.dataset.width+'%');
      if(!forecastRefreshing)renderCredits($('#credits'),data,{refresh:true});
      let chats;
      try{({chats}=await api.chatUsage());}catch{}
      const rows=$('#chat-rows');
      if(!chats?.length)rows.textContent='Recent chat usage unavailable';
      else rows.replaceChildren(...chats.map(chat=>{
        const row=document.createElement('div');
        row.className='chat-row';
        const title=document.createElement('span');
        title.className='chat-title';title.textContent=chat.name;title.title=chat.name;
        const usage=document.createElement('small');
        usage.textContent=chat.usage?chat.usage.share+'% of measured · '+Intl.NumberFormat([], {notation:'compact'}).format(chat.usage.total)+' tokens':'Token data unavailable';
        row.append(title,usage);
        return row;
      }));
      fitPanel();
    }catch{ $('#connection').dataset.state='disconnected';$('#connection').textContent='PC service unavailable'; }
    finally{polling=false;}
  }
  $('#close').onclick=()=>api.hide();
  $('#credits').addEventListener('click',async e=>{
    if(e.target.closest('a')){
      e.preventDefault();api.forecastLink();return;
    }
    const button=e.target.closest('.forecast-refresh');
    if(!button||forecastRefreshing||!latestData)return;
    forecastRefreshing=true;button.disabled=true;notify('');
    try{
      const {forecast}=await api.refreshForecast();
      latestData.forecast=forecast;
      renderCredits($('#credits'),latestData,{refresh:true});
      fitPanel();
    }catch(error){notify(error.message);}
    finally{forecastRefreshing=false;button.disabled=false;}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')api.hide();});
  setInterval(poll,10000);
  fitPanel();
}
