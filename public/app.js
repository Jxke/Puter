import {usageRows,renderCredits} from './usage.mjs';
import {puterArtwork,puterPreviewStates,puterRigMarkup,puterState} from './puter-state.mjs';
const $=s=>document.querySelector(s);
if(location.pathname==='/pet')document.body.classList.add('pet');
$('#hero-art-mount').innerHTML=puterRigMarkup('/puter.png','hero');
let token=localStorage.getItem('mote-token')||'',state=null,busy=false,previewState=null;
let toastTimer;
function notice(message){$('#notice').textContent=message;$('#notice').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#notice').classList.remove('visible'),6500);}
async function api(url,body){const r=await fetch('/api/'+url,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();if(!r.ok){if(r.status===401){$('#pair').hidden=false;$('#dashboard').hidden=true;}throw new Error(data.error);}return data;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=ms=>new Date(ms).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function renderCharacter(liveState){
  const visual=previewState||liveState,heroTimer=$('text#hero-reset-time'),stage=$('#hero-puter-stage'),rig=stage.querySelector('.puter-rig');
  rig.dataset.mood=visual.mood;
  heroTimer.toggleAttribute('hidden',visual.mood!=='resting'||!visual.countdown);$('#hero-reset-fill').toggleAttribute('hidden',visual.mood!=='resting'||!visual.countdown);heroTimer.textContent=visual.countdown;
  stage.dataset.mood=visual.mood;stage.dataset.activity=visual.activity;
  stage.setAttribute('aria-label',previewState?`Puter preview: ${previewState.name}`:'Puter, your CRT companion');
  $('#puter-preview-status').textContent=previewState?`Preview · ${previewState.name}`:`Live · ${liveState.mood==='resting'?'Resting':liveState.mood==='tired'?'Low allowance':liveState.activity==='sending'?'Sending':liveState.activity==='queued'?'Queued':liveState.activity==='completed'?'Done':liveState.activity==='attention'?'Needs attention':'Idle'}`;
  document.querySelectorAll('[data-preview-state]').forEach(button=>button.setAttribute('aria-pressed',String(previewState?button.dataset.previewState===previewState.name:button.dataset.previewState==='live')));
}
function render(){
  $('#pair').hidden=true;$('#dashboard').hidden=false;
  $('#dot').classList.toggle('online',state.connected&&!state.error);
  $('#connection').textContent=state.error?'Needs attention':state.connected?'Connected to your PC':'Codex disconnected';
  const visual=puterState(state.windows,Date.now(),state.jobs);renderCharacter(visual);
  $('#mood').textContent=state.error||'Remaining usage and reset times.';
  $('#pet-summary').textContent='Codex allowance';
  for(const [id,key] of [['#chat-alerts','chatAlerts'],['#wander','walking']]){
    if(!$(id).disabled)$(id).checked=state.settings?.[key]??(key==='chatAlerts');
  }
  $('#meters').innerHTML=usageRows(state).map(w=>`<article class="meter"><div class="meter-top">${w.label} allowance</div><div class="value">${w.percent}${w.value===null?'':'<small>remaining</small>'}</div><div class="track"><div class="fill" data-percent="${w.value??0}"></div></div><div class="reset">${esc(w.reset)}</div>${w.pace?`<div class="reset">${esc(w.pace)}</div>`:''}</article>`).join('');
  document.querySelectorAll('.fill').forEach(el=>el.style.width=el.dataset.percent+'%');
  renderCredits($('#credits'),state);
  $('#updated').textContent=state.updatedAt?'Updated '+date(state.updatedAt)+' · allowance, not token count':'No usage data yet';
  const pairAddresses=$('#pair-addresses');if(pairAddresses){pairAddresses.hidden=false;pairAddresses.replaceChildren();const title=document.createElement('strong');title.textContent='Phone link · same Wi-Fi';pairAddresses.append(title);for(const address of (state.addresses||[])){const link=document.createElement('a');link.href=address;link.textContent=address;pairAddresses.append(link);}const instructions=document.createElement('span');instructions.textContent='Keep Puter running on this PC. Open a link on your phone, then enter the pairing code shown on the PC.';pairAddresses.append(instructions);}
  if($('#phone-info').hidden||!$('#phone-info').hasChildNodes())$('#phone-info').innerHTML='<strong>On the same trusted Wi-Fi</strong><br>Open one of these addresses on your phone:<br>'+state.addresses.map(a=>esc(a)).join('<br>')+'<br><br>Use the pairing code from this dashboard. If the phone cannot connect, Windows Firewall may need a private-network exception for Node. This prototype uses local HTTP; use only on trusted Wi-Fi. Internet access and HTTPS can come later.';
}
async function poll(){if(!token||busy)return;busy=true;try{state=await api('state');render();}catch(e){if(state){$('#connection').textContent='PC unreachable · showing last snapshot';$('#dot').classList.remove('online');}else if($('#pair').hidden)notice(e.message);}finally{busy=false;}}
$('#pair-form').onsubmit=async e=>{e.preventDefault();token=$('#code').value.trim();try{state=await api('state');localStorage.setItem('mote-token',token);$('#code').value='';render();}catch(e){notice(e.message);}};
$('#puter-state-controls').onclick=e=>{const button=e.target.closest('[data-preview-state]');if(!button)return;previewState=button.dataset.previewState==='live'?null:puterPreviewStates.find(item=>item.name===button.dataset.previewState)||null;if(state)renderCharacter(puterState(state.windows,Date.now(),state.jobs));};
$('#refresh').onclick=async()=>{try{await api('refresh',{});await poll();}catch(e){notice(e.message);}};
$('#unpair').onclick=()=>{localStorage.removeItem('mote-token');token='';state=null;$('#dashboard').hidden=true;$('#pair').hidden=false;};
$('#phone').onclick=()=>{
  const info=$('#phone-info');info.hidden=!info.hidden;
  render();
  if(!info.hidden&&['localhost','127.0.0.1'].includes(location.hostname)){
    const code=info.querySelector('code')||document.createElement('code');
    code.textContent='Pairing code · '+token;
    if(!code.isConnected)info.append(document.createElement('br'),code);
  }
};
for(const [id,key] of [['#chat-alerts','chatAlerts'],['#wander','walking']]){
  $(id).onchange=async e=>{
    const input=e.target;input.disabled=true;
    try{state.settings=await api('settings',{[key]:input.checked});}
    catch(e){input.checked=!input.checked;notice(e.message);}
    finally{input.disabled=false;}
  };
}
await poll();setInterval(poll,5000);
