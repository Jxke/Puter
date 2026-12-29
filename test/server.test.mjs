import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as queue from '../src/queue.mjs';
import * as visual from '../public/puter-state.mjs';
const {windows,canRun,makeJob,eligible,updateJob,canRetryBeforeSend,deliveryOutcome}=queue;
const quota=(a=20,b=30)=>({rateLimits:{primary:{usedPercent:a,windowDurationMins:300,resetsAt:200},secondary:{usedPercent:b,windowDurationMins:10080,resetsAt:300}}});
test('both windows must have allowance, missing is unknown',()=>{
  assert.equal(canRun(quota()),true);assert.equal(canRun(quota(100,20)),false);assert.equal(canRun(quota(20,100)),false);assert.equal(canRun(null),false);
  assert.equal(windows(quota())[0].remaining,80);
});
test('future jobs and reset jobs wait; consumed weekly window blocks a five-hour reset',()=>{
  const j=makeJob({prompt:'hello',cwd:'C:\\project',mode:'at',scheduledAt:new Date(10000).toISOString()},0);
  assert.equal(eligible(j,quota(),9000),false);assert.equal(eligible(j,quota(),10000),true);
  j.mode='reset';j.waitUntil=20000;
  assert.equal(eligible(j,quota(),15000),false);assert.equal(eligible(j,quota(),21000),true);assert.equal(eligible(j,quota(0,100),21000),false);
  j.status='uncertain';assert.equal(eligible(j,quota(),21000),false);
});
test('invalid prompts, modes, timestamps and thread IDs cannot be queued',()=>{
  for(const body of [{prompt:' '},{prompt:'hi',cwd:'C:\\p',mode:'bad'},{prompt:'hi',cwd:'C:\\p',mode:'at',scheduledAt:'oops'},{prompt:'hi',cwd:'C:\\p',mode:'now',threadId:'../bad'}])assert.throws(()=>makeJob(body));
});
test('active-writer rejection is safe to retry; a timeout after turn start is not',()=>{
  assert.equal(typeof canRetryBeforeSend,'function','safe retry classification is not implemented');
  assert.equal(canRetryBeforeSend(new Error('thread already has an active writer')),true);
  assert.equal(canRetryBeforeSend(new Error('Codex timed out: turn/start')),false);
  assert.equal(deliveryOutcome(new Error('thread already has an active writer'),'opening-thread').status,'queued');
  const activeWriter=new Error('thread already has an active writer');activeWriter.remote=true;
  assert.equal(deliveryOutcome(activeWriter,'opening-thread').status,'queued');
  assert.equal(deliveryOutcome(new Error('Codex disconnected'),'opening-thread').status,'failed');
  assert.equal(deliveryOutcome(new Error('Codex timed out: turn/start'),'turn-start-requested').status,'uncertain');
  const rejected=new Error('model is unavailable');rejected.remote=true;assert.equal(deliveryOutcome(rejected,'turn-start-requested').status,'failed');
});
test('queued job edits preserve its identity and replace its prompt and schedule',()=>{
  assert.equal(typeof updateJob,'function','queued prompt editing is not implemented');
  const original=makeJob({prompt:'old',cwd:'C:\\project',mode:'now',threadId:'thread_1'},100);
  const edited=updateJob(original,{prompt:'new',cwd:'C:\\project',mode:'at',scheduledAt:new Date(500).toISOString(),threadId:'thread_2'},200);
  assert.equal(edited.id,original.id);assert.equal(edited.createdAt,original.createdAt);assert.equal(edited.prompt,'new');
  assert.equal(edited.threadId,'thread_2');assert.equal(edited.scheduledAt,500);assert.equal(edited.status,'queued');
  original.status='running';assert.throws(()=>updateJob(original,{prompt:'no'},200),/queued/i);
});
test('Puter shows the real reset countdown whenever allowance is below twenty percent',()=>{
  assert.equal(typeof visual.puterState,'function','quota-driven character states are not implemented');
  const now=1_000_000,windows=[{windowDurationMins:300,remaining:0,resetsAt:(now+46*60_000)/1000}];
  assert.deepEqual(visual.puterState(windows,now),{mood:'resting',countdown:'46m',activity:'idle'});
  assert.deepEqual(visual.puterState([{windowDurationMins:300,remaining:19,resetsAt:(now+46*60_000)/1000}],now),
    {mood:'tired',countdown:'46m',activity:'idle'});
  assert.deepEqual(visual.puterState([{windowDurationMins:300,remaining:1,resetsAt:(now+300*60_000)/1000}],now),
    {mood:'tired',countdown:'300m',activity:'idle'});
  assert.deepEqual(visual.puterState([{windowDurationMins:300,remaining:20,resetsAt:(now+300*60_000)/1000}],now),
    {mood:'normal',countdown:'',activity:'idle'});
});
test('Puter countdown keeps minutes literal and marks an unavailable reset time',()=>{
  const now=1_000_000;
  assert.deepEqual(visual.puterState([{windowDurationMins:300,remaining:10,resetsAt:(now+100*60_000)/1000}],now),
    {mood:'tired',countdown:'100m',activity:'idle'});
  assert.deepEqual(visual.puterState([{windowDurationMins:300,remaining:10,resetsAt:null}],now),
    {mood:'tired',countdown:'--m',activity:'idle'});
});
test('Puter looks tired below twenty percent and normal above it',()=>{
  assert.equal(visual.puterState([{windowDurationMins:300,remaining:19,resetsAt:1200}],1_000_000).mood,'tired');
  assert.equal(visual.puterState([{windowDurationMins:300,remaining:20,resetsAt:1200}],1_000_000).mood,'normal');
});
test('Puter activity state reflects queued, sending, completion feedback, and attention-needed jobs',()=>{
  const state=jobs=>visual.puterState([{windowDurationMins:300,remaining:60}],1_000_000,jobs);
  assert.equal(state([{status:'queued'}]).activity,'queued');
  assert.equal(state([{status:'dispatching'}]).activity,'sending');
  assert.equal(state([{status:'running'}]).activity,'sending');
  assert.equal(state([{status:'running',note:'Action needs approval. Open this conversation in Codex.'}]).activity,'attention');
  assert.equal(state([{status:'uncertain'},{status:'queued'}]).activity,'attention');
  assert.equal(state([{status:'queued'},{status:'failed'}]).activity,'queued');
  assert.equal(state([{status:'completed',completedAt:999_000}]).activity,'completed');
  assert.equal(state([{status:'completed',completedAt:900_000}]).activity,'idle');
  assert.equal(state([{status:'completed'}]).activity,'idle');
});
test('Puter preview cycles expose every mood and activity without queue data',()=>{
  assert.equal(Array.isArray(visual.puterPreviewStates),true,'state preview data is not available');
  assert.deepEqual(visual.puterPreviewStates.map(s=>s.name),['Idle','Low allowance','Resting','Queued','Sending','Completed','Needs attention']);
  assert.equal(visual.puterPreviewStates.find(s=>s.name==='Resting').countdown,'300m');
  assert.ok(visual.puterPreviewStates.every(s=>['normal','tired','resting'].includes(s.mood)));
});
test('Puter preview uses complete generated character art for each mood',()=>{
  assert.equal(typeof visual.puterArtwork,'function','mood artwork selection is shared by the dashboard and desktop');
  assert.equal(visual.puterArtwork({mood:'normal'}),'puter.png');
  assert.equal(visual.puterArtwork({mood:'tired'}),'puter-tired.png');
  assert.equal(visual.puterArtwork({mood:'resting'}),'puter-resting.png');
  assert.equal(visual.puterArtwork({mood:'normal',activity:'sending'}),'puter.png');
});
test('shared Puter rig uses complete mood illustrations without hand overlays',()=>{
  assert.equal(typeof visual.puterRigMarkup,'function','the app still lacks a reusable articulated character rig');
  const rig=visual.puterRigMarkup('/','hero');
  assert.match(rig,/viewBox="0 0 150 150"/);
  assert.doesNotMatch(rig,/puter-arm|puter-glove|body-clip/,'the artwork should supply Puter’s original hands without overlays or clipping');
  for(const mood of ['normal','tired','resting'])assert.match(rig,new RegExp(`data-art-mood="${mood}"`));
});
test('Puter motion maps every visible status to an atlas clip and distinguishes loops from reactions',()=>{
  assert.equal(typeof visual.puterAnimation,'function','sprite animation clips are not mapped from Puter state');
  const clip=state=>visual.puterAnimation(state);
  assert.deepEqual(clip({mood:'normal',activity:'idle'}),{name:'idle',row:0,loop:true});
  assert.deepEqual(clip({mood:'tired',activity:'idle'}),{name:'low',row:1,loop:true});
  assert.deepEqual(clip({mood:'resting',activity:'idle'}),{name:'resting',row:2,loop:true});
  assert.deepEqual(clip({mood:'normal',activity:'queued'}),{name:'queued',row:3,loop:false});
  assert.deepEqual(clip({mood:'normal',activity:'sending'}),{name:'sending',row:0,loop:true});
  assert.deepEqual(clip({mood:'normal',activity:'completed'}),{name:'completed',row:5,loop:false});
  assert.deepEqual(clip({mood:'normal',activity:'attention'}),{name:'attention',row:6,loop:false});
  assert.deepEqual(clip({mood:'tired',activity:'sending'}),{name:'low',row:1,loop:true},'quota mood takes priority over activity');
});
test('Puter states use complete individual artwork with matching canvas dimensions',()=>{
  const root=new URL('../public/',import.meta.url),server=readFileSync(new URL('../src/server.mjs',import.meta.url),'utf8');
  let dimensions;
  for(const file of ['puter.png','puter-tired.png','puter-resting.png']){
    const png=readFileSync(new URL(file,root));
    assert.equal(png.toString('ascii',1,4),'PNG');
    const current=[png.readUInt32BE(16),png.readUInt32BE(20)];
    if(dimensions)assert.deepEqual(current,dimensions,`${file} must share the same stable canvas`);else dimensions=current;
    assert.match(server,new RegExp(`['"]/${file}['"]\\s*:\\s*['"]${file}['"]`),`the local server must serve ${file}`);
  }
});
test('main dashboard exposes the same character state previews',()=>{
  const root=new URL('../public/',import.meta.url);
  const html=readFileSync(new URL('index.html',root),'utf8');
  const app=readFileSync(new URL('app.js',root),'utf8');
  assert.match(html,/id="puter-state-preview"/);
  assert.match(html,/id="puter-state-controls"/);
  assert.match(app,/puterPreviewStates/);
  assert.match(app,/puterRigMarkup\(/);
  assert.match(app,/data-preview-state/);
  assert.match(html,/id="hero-art-mount"/);
  const css=readFileSync(new URL('style.css',root),'utf8');
  assert.match(css,/\.puter-rig\{display:block;width:100%;height:100%/,'the full character must remain inside a fixed frame');
  assert.match(css,/\.puter-stage\[data-mood="normal"\]\[data-activity="idle"\] \.puter-shell\{animation:puter-breathe/,'dashboard preview must animate the complete character at idle');
  for(const activity of ['queued','sending','completed','attention'])assert.match(css,new RegExp(`data-activity="${activity}"[^}]*\\.puter-shell`),`dashboard preview must animate the full character for ${activity}`);
  assert.match(css,/@keyframes puter-breathe/,'dashboard character must breathe gently');
  assert.doesNotMatch(html,/puter-animation-atlas/,'the malformed generated atlas must not be rendered');
  assert.match(css,/prefers-reduced-motion:reduce\)[^{]*\{[^}]*\.puter-stage/);
});
test('dashboard preview animates the original character artwork without hand overlays',()=>{
  const root=new URL('../public/',import.meta.url),html=readFileSync(new URL('index.html',root),'utf8'),css=readFileSync(new URL('style.css',root),'utf8');
  const rig=visual.puterRigMarkup('/','hero');
  assert.doesNotMatch(rig,/puter-arm|puter-glove/);
  assert.match(css,/\.puter-stage\[data-mood="normal"\]\[data-activity="idle"\] \.puter-shell\{animation:puter-breathe/);
  for(const activity of ['queued','sending','completed','attention'])assert.match(css,new RegExp(`data-activity="${activity}"[^}]*\\.puter-shell`));
});
test('desktop pet renders activity labels and keeps motion optional',()=>{
  const root=new URL('../desktop/',import.meta.url);
  const html=readFileSync(new URL('index.html',root),'utf8');
  const css=readFileSync(new URL('style.css',root),'utf8');
  const renderer=readFileSync(new URL('renderer.js',root),'utf8');
  const main=readFileSync(new URL('main.cjs',root),'utf8');
  const preload=readFileSync(new URL('preload.cjs',root),'utf8');
  assert.match(html,/id="pet-status"/);
  assert.match(html,/id="pet-preview"/);
  for(const activity of ['queued','sending','completed','attention'])assert.match(css,new RegExp(`data-activity=["']${activity}["']`));
  assert.match(renderer,/puterRigMarkup\('\.\.\/public\/puter\.png','pet'\)/);
  assert.doesNotMatch(html,/id="body-mask"/,'the single full character layer should not use the removed partial body mask');
  assert.match(main,/Preview character states/);
  assert.match(preload,/onPreview/);
  assert.match(renderer,/onPreview/);
  assert.match(css,/prefers-reduced-motion\s*:\s*reduce/);
  assert.match(renderer,/puterRigMarkup\('\.\.\/public\/puter\.png','pet'\)/);
  assert.doesNotMatch(html,/puter-animation-atlas|sprite-clip/);
  assert.match(css,/#pet-art image\.pet-body\{animation:none!important;transform:none!important\}/);
  assert.doesNotMatch(css,/#pet-art\{animation:pet-breathe/);
  assert.doesNotMatch(css,/translateX\(-300px\)/,'desktop art must not shift between atlas cells');
  assert.match(renderer,/visibilitychange/);
  assert.match(renderer,/document\.hidden/);
});
test('brand star is black and generated CRT favicon is linked from the app and manifest',()=>{
  const root = new URL('../public/', import.meta.url);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const css = readFileSync(new URL('style.css', root), 'utf8');
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  const png = readFileSync(new URL('puter-favicon.png', root));
  assert.match(css, /\.wordmark span\s*\{[^}]*color\s*:\s*#000(?:000)?\b/i);
  assert.match(html, /<link rel="icon"[^>]*href="\/puter-favicon\.png"/);
  assert.equal(manifest.icons[0].src, '/puter-favicon.png');
  assert.equal(manifest.icons[0].type, 'image/png');
  assert.equal(manifest.icons[0].sizes, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  assert.equal(existsSync(new URL('puter-favicon.png', root)), true);
});

test('weekly-only accounts do not invent a five-hour reading or treat missing usage as 100%',()=>{
  const s={rateLimits:{primary:{usedPercent:37,windowDurationMins:10080},secondary:null}};
  assert.equal(windows(s)[0].remaining,63);
  assert.equal(canRun(s),true);
  assert.equal(queue.resetTarget(s),null);
  s.rateLimits.primary.resetsAt=500;
  assert.equal(queue.resetTarget(s),500000);
  s.rateLimits.primary.usedPercent=null;
  assert.equal(windows(s)[0].remaining,null);
  assert.equal(canRun(s),false);
});
test('restarting cannot replay a prompt already accepted or of uncertain delivery',()=>{
  for(const j of [{dispatchStage:'turn-start-accepted'},{turnId:'abc'},{dispatchStage:'turn-start-requested'}])
    assert.equal(queue.recoverJob({status:'running',...j}).status,'uncertain');
  assert.equal(queue.recoverJob({status:'dispatching',dispatchStage:'opening-thread'}).status,'queued');
});
test('an ongoing writer conflict stops retrying after a short grace period and stays editable',()=>{
  const e=new Error('already has an active writer');
  assert.equal(deliveryOutcome(e,'opening-thread',0).status,'queued');
  const outcome=deliveryOutcome(e,'opening-thread',3);
  assert.equal(outcome.status,'blocked');
  assert.equal(eligible({...outcome,scheduledAt:1},quota()),false);
  const retry=updateJob({...makeJob({mode:'now',cwd:'C:/project',prompt:'Continue'}),...outcome,writerAttempts:3},{});
  assert.equal(retry.status,'queued');
  assert.equal(retry.writerAttempts,0);
});

import {forecastCache,parseForecast} from '../src/forecast.mjs';
import {forecastLines} from '../public/usage.mjs';
test('reset forecast keeps announced odds distinct from cadence and expires',async()=>{
  let now=Date.now(),calls=0;
  const o={scope:'global_or_new_banked',mode:'announced',updated_at:new Date(now).toISOString(),
    probabilities:{rounded_24h:18,rounded_48h:32,commitment_floor_percent:93},
    display_signal:{signal_type:'dated_commitment',window:{target_at:new Date(now+60000).toISOString()}}};
  const read=forecastCache(async()=>{calls++;return {ok:true,json:async()=>({reset_outlook:o})}},()=>now);
  assert.equal(read(),null);read();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,1);
  assert.match(forecastLines(read(),now)[0],/^93% by .*1m left/);
  now+=60000;
  assert.deepEqual(forecastLines(read(),now),['Historical · 18% in 24h · 32% in 48h']);
  now+=1800000;
  assert.equal(read(),null);
  o.probabilities.rounded_24h=102;
  assert.equal(parseForecast({reset_outlook:o}),null);
});

test('forecast preserves a live announcement without a structured deadline',()=>{
  const forecast=parseForecast({reset_outlook:{
    scope:'global_or_new_banked',mode:'announced',updated_at:new Date().toISOString(),
    probabilities:{rounded_24h:18,rounded_48h:33,commitment_floor_percent:83},
    display_signal:{signal_type:'promise',window:null,summary:'Lands by 4pm PST. https://example.com/post'}
  }});
  assert.equal(forecast.chance,83);
  assert.equal(forecast.target,undefined);
  assert.match(forecastLines(forecast).join(' '),/83%.*4pm PST.*18%/);
});

test('conversation ranking counts only tokens in the current allowance window',async()=>{
  const {rankChatUsage}=await import('../src/chat-usage.mjs');
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const folder=await mkdtemp(join(tmpdir(),'puter-usage-'));
  try{
    const event=(at,total,delta)=>JSON.stringify({timestamp:new Date(at).toISOString(),payload:{type:'token_count',info:{total_token_usage:{total_tokens:total},last_token_usage:{total_tokens:delta}}}});
    const a=join(folder,'a.jsonl'),b=join(folder,'b.jsonl');
    await writeFile(a,[event(1000,100,100),event(3000,130,30),event(4000,130,30),event(5000,145,15)].join('\n'));
    await writeFile(b,event(4000,15,15));
    const rows=await rankChatUsage([{id:'a',path:a},{id:'b',path:b}],2000);
    assert.deepEqual(rows.map(r=>r.usage),[{total:45,share:75},{total:15,share:25}]);
  }finally{await rm(folder,{recursive:true,force:true});}
});
