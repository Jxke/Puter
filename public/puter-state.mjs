export const puterPreviewStates=[
  {name:'Idle',mood:'normal',countdown:'',activity:'idle'},
  {name:'Low allowance',mood:'tired',countdown:'',activity:'idle'},
  {name:'Resting',mood:'resting',countdown:'300m',activity:'idle'},
  {name:'Queued',mood:'normal',countdown:'',activity:'queued'},
  {name:'Sending',mood:'normal',countdown:'',activity:'sending'},
  {name:'Completed',mood:'normal',countdown:'',activity:'completed'},
  {name:'Needs attention',mood:'normal',countdown:'',activity:'attention'},
];

export function puterArtwork(state){
  if(state?.mood==='tired')return 'puter-tired.png';
  if(state?.mood==='resting')return 'puter-resting.png';
  return 'puter.png';
}

export function puterRigMarkup(base='/puter.png',prefix='puter'){
  const baseDir=base.endsWith('/')?base:base.slice(0,base.lastIndexOf('/')+1);
  const screen='M49 46 Q51 41 57 42 Q77 43 94 48 Q99 49 98 55 L93 87 Q92 92 86 91 L48 85 Q43 84 44 78 Z';
  const moodImages=['normal','tired','resting'].map(mood=>`<image class="puter-body" data-art-mood="${mood}" href="${baseDir}puter${mood==='normal'?'':'-'+mood}.png" x="0" y="0" width="150" height="150" preserveAspectRatio="xMidYMid meet"/>`).join('');
  return `<svg id="${prefix}-art" class="puter-rig" viewBox="0 0 150 150" role="img" aria-label="Puter, a cartoon CRT computer"><defs><clipPath id="${prefix}-screen-clip"><path d="${screen}"/></clipPath><linearGradient id="${prefix}-screen-scan-gradient" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#111" stop-opacity=".008"/><stop offset=".52" stop-color="#111" stop-opacity=".06"/><stop offset=".6" stop-color="#111" stop-opacity=".01"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="${prefix}-screen-rest-gradient" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fffefa"/><stop offset=".58" stop-color="#f5f4ef"/><stop offset="1" stop-color="#d8d7d1"/></linearGradient></defs><g class="puter-shell">${moodImages}<g class="screen-rest" clip-path="url(#${prefix}-screen-clip)"><path id="${prefix}-reset-fill" class="puter-reset-fill" hidden d="${screen}"/><text id="${prefix}-reset-time" hidden x="71" y="73" text-anchor="middle">300m</text></g><g id="${prefix}-crt-glass-effect" class="crt-glass-effect" clip-path="url(#${prefix}-screen-clip)" aria-hidden="true"><path class="scan-wash" d="M45 51 C63 45 89 52 109 59 L108 65 C88 58 63 51 45 57 Z" fill="url(#${prefix}-screen-scan-gradient)"/><g class="scan-tracks"><path d="M46 54 C64 48 89 55 108 62"/><path d="M45 62 C63 56 88 63 106 69"/><path d="M45 70 C62 64 87 71 104 77"/></g><path class="scan-line" d="M45 57 C63 51 89 58 107 65"/></g></g></svg>`;
}

const animationClips={
  idle:{name:'idle',row:0,loop:true},
  low:{name:'low',row:1,loop:true},
  resting:{name:'resting',row:2,loop:true},
  queued:{name:'queued',row:3,loop:false},
  sending:{name:'sending',row:0,loop:true},
  completed:{name:'completed',row:5,loop:false},
  attention:{name:'attention',row:6,loop:false},
};

export function puterAnimation(state){
  if(state?.mood==='resting')return animationClips.resting;
  if(state?.mood==='tired')return animationClips.low;
  return animationClips[state?.activity]||animationClips.idle;
}

export function puterState(windows,now=Date.now(),jobs=[]){
  let activity='idle';
  const active=jobs.find(j=>['dispatching','running'].includes(j.status));
  if(active)activity=/needs approval/i.test(active.note||'')?'attention':'sending';
  else if(jobs[0]&&['uncertain','failed','blocked'].includes(jobs[0].status))activity='attention';
  else if(jobs.some(j=>j.status==='queued'))activity='queued';
  else if(jobs.some(j=>j.status==='completed'&&Number.isFinite(j.completedAt)&&now-j.completedAt<5000))activity='completed';
  const fiveHour=windows.find(w=>w.windowDurationMins===300);
  if(!Number.isFinite(fiveHour?.remaining))return {mood:'normal',countdown:'',activity};
  const low=fiveHour.remaining<20;
  const resetMinutes=Number.isFinite(fiveHour.resetsAt)?Math.min(300,Math.max(0,Math.ceil((fiveHour.resetsAt*1000-now)/60000))):null;
  const countdown=low?(resetMinutes==null?'--m':`${resetMinutes}m`):'';
  if(fiveHour.remaining<=0){
    return {mood:'resting',countdown,activity};
  }
  return {mood:low?'tired':'normal',countdown,activity};
}
