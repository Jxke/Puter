import { randomUUID } from 'node:crypto';
export function windows(snapshot) {
  const bucket = snapshot?.rateLimitsByLimitId?.codex || snapshot?.rateLimits;
  return [bucket?.primary,bucket?.secondary].filter(Boolean).map(w => ({...w,remaining:Number.isFinite(w.usedPercent)?Math.min(100,Math.max(0,100-w.usedPercent)):null}));
}
export function canRun(snapshot) {
  const ws = windows(snapshot);
  return snapshot?.ordinaryUsageAllowed!==false && ws.length > 0 && ws.every(w => Number.isFinite(w.usedPercent) && w.usedPercent < 100);
}
export function makeJob(body, now=Date.now()) {
  if(typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 20000) throw new Error('Enter a prompt (up to 20,000 characters).');
  if(!['now','at','reset'].includes(body.mode)) throw new Error('Choose when to send.');
  if(typeof body.cwd !== 'string' || !body.cwd.trim()) throw new Error('Enter a project folder.');
  const scheduledAt = body.mode === 'at' ? Date.parse(body.scheduledAt) : now;
  if(!Number.isFinite(scheduledAt)) throw new Error('Choose a valid date and time.');
  if(body.threadId && !/^[a-zA-Z0-9_-]{1,120}$/.test(body.threadId)) throw new Error('Invalid conversation ID.');
  return {id:randomUUID(),prompt:body.prompt.trim(),cwd:body.cwd.trim(),threadId:body.threadId || null,mode:body.mode,scheduledAt,createdAt:now,status:'queued',output:'',note:body.mode==='reset'?'Waiting for allowance':'Waiting for scheduled time'};
}
export function eligible(job, snapshot, now=Date.now()) {
  if(job.status !== 'queued' || job.scheduledAt > now || (job.retryAt||0)>now || !canRun(snapshot)) return false;
  if(job.mode !== 'reset') return true;
  const ws = windows(snapshot);
  return job.waitUntil != null && now >= job.waitUntil && ws.every(w => w.usedPercent < 100);
}
export function canRetryBeforeSend(error) {
  return /already has an active writer/i.test(String(error?.message||error));
}
export function deliveryOutcome(error,stage,attempts=0) {
  if(stage==='turn-start-accepted')return {status:'uncertain',note:'Turn accepted. Check Codex before sending again.'};
  if(stage==='opening-thread'&&canRetryBeforeSend(error)&&attempts>=3)return {status:'blocked',note:'Another Codex window owns this conversation. Nothing sent. Release it there, then edit and save to retry.'};
  if(stage==='opening-thread'&&canRetryBeforeSend(error))return {status:'queued',retryAfter:Date.now()+30000,note:'Conversation locked by another Codex session. Nothing sent. Retrying shortly.'};
  if(error?.remote)return {status:'failed',note:`${error.message} · Codex rejected the request before delivery.`};
  if(stage==='turn-start-requested')return {status:'uncertain',note:`${error.message} · Check Codex before retrying.`};
  return {status:'failed',note:`${error.message} · The prompt was not sent.`};
}
export function updateJob(job,patch,now=Date.now()) {
  if(!['queued','blocked'].includes(job.status)) throw new Error('Only queued prompts can be edited.');
  const revised=makeJob({...job,...patch},now);
  return {...job,...revised,id:job.id,createdAt:job.createdAt,status:'queued',output:'',retryAt:0,writerAttempts:0,waitUntil:null,note:revised.mode==='reset'?'Waiting for allowance':'Waiting for scheduled time'};
}

export function resetTarget(snapshot){
  const ws=windows(snapshot), blocked=ws.filter(w=>w.usedPercent>=100);
  const targets=blocked.length?blocked:[ws.find(w=>w.windowDurationMins===300)||ws.find(w=>w.windowDurationMins===10080)];
  if(targets.some(w=>!Number.isFinite(w?.resetsAt)))return null;
  return Math.max(...targets.map(w=>w.resetsAt*1000));
}
export function recoverJob(job){
  if(!['dispatching','running'].includes(job.status))return job;
  if(job.turnId||!['before-turn','opening-thread'].includes(job.dispatchStage))
    return {...job,status:'uncertain',note:'Puter restarted during delivery. Check Codex before retrying.'};
  return {...job,status:'queued',retryAt:Date.now()+30000,note:'Restarted before sending. Retrying shortly.'};
}

export function resetCredits(snapshot){
  const source=snapshot?.rateLimitResetCredits;
  if(!Number.isSafeInteger(source?.availableCount)||source.availableCount<0)return null;
  const expiries=(source.credits??[]).filter(c=>c.status==='available')
    .map(c=>Number.isFinite(c.expiresAt)?c.expiresAt:null)
    .sort((a,b)=>(a??Infinity)-(b??Infinity)).slice(0,source.availableCount);
  return {count:source.availableCount,expiries};
}
