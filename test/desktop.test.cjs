const test=require('node:test');
const assert=require('node:assert/strict');
let logic;try{logic=require('../desktop/logic.cjs');}catch{logic={};}
test('pet bounds stay inside a work area, including a monitor left of the primary',()=>{
  assert.equal(typeof logic.clampPosition,'function','desktop window positioning is not implemented');
  assert.deepEqual(logic.clampPosition({x:-2100,y:1000,width:150,height:174},{x:-1920,y:0,width:1920,height:1040}),{x:-1920,y:866});
  assert.deepEqual(logic.clampPosition({x:1900,y:-20,width:150,height:174},{x:0,y:0,width:1920,height:1040}),{x:1770,y:0});
});
test('pet stands above the taskbar',()=>{
  assert.equal(typeof logic.petArea,'function','pet drag is still limited to the work area');
  const display={bounds:{x:0,y:0,width:1920,height:1080},workArea:{x:0,y:0,width:1920,height:1040}};
  assert.deepEqual(logic.petArea(display),display.workArea);
  assert.deepEqual(logic.clampPosition({x:500,y:930,width:150,height:150},logic.petArea(display)),
    {x:500,y:890});
});
test('reduced motion pauses native wandering without changing the saved Wander choice',()=>{
  assert.equal(typeof logic.canWander,'function','native wandering does not consider reduced-motion preferences');
  const base={walking:true,reducedMotion:false,systemReducedMotion:false,hovered:false,dragging:false,panelVisible:false};
  assert.equal(logic.canWander(base),true);
  for(const key of ['reducedMotion','systemReducedMotion','hovered','dragging','panelVisible'])
    assert.equal(logic.canWander({...base,[key]:true}),false,`${key} must pause the desktop walk cycle`);
  assert.equal(logic.canWander({...base,walking:false}),false);
});
test('wander bouts alternate direction and reverse at either display edge',()=>{
  assert.equal(typeof logic.nextWalkDirection,'function','wander does not choose a new direction for each bout');
  const area={x:0,y:0,width:1000,height:800};
  assert.equal(logic.nextWalkDirection({tick:1,currentDirection:-1,bounds:{x:400,width:150},area}),1);
  assert.equal(logic.nextWalkDirection({tick:1,currentDirection:1,bounds:{x:400,width:150},area}),-1);
  assert.equal(logic.nextWalkDirection({tick:42,currentDirection:-1,bounds:{x:0,width:150},area}),1);
  assert.equal(logic.nextWalkDirection({tick:42,currentDirection:1,bounds:{x:850,width:150},area}),-1);
  assert.equal(logic.nextWalkDirection({tick:42,currentDirection:-1,bounds:{x:400,width:150},area}),-1);
});
test('pet uses one complete mood illustration and clips scan to the CRT screen',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const html=fs.readFileSync(path.join(__dirname,'../desktop/index.html'),'utf8');
  const renderer=fs.readFileSync(path.join(__dirname,'../desktop/renderer.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../desktop/style.css'),'utf8');
  const rig=fs.readFileSync(path.join(__dirname,'../public/puter-state.mjs'),'utf8');
  assert.match(renderer,/puterRigMarkup\('\.\.\/public\/puter\.png','pet'\)/,'desktop view must mount the shared character artwork');
  assert.doesNotMatch(rig,/puter-arm|puter-glove|body-clip/,'the original character artwork should supply the hands without vector overlays');
  assert.match(rig,/class="crt-glass-effect" clip-path="url\(#\$\{prefix\}-screen-clip\)"/);
  assert.match(rig,/clipPath id="\$\{prefix\}-screen-clip"><path d="\$\{screen\}"/,'the CRT screen contour must stay clipped to the glass');
  assert.doesNotMatch(html,/mood-face|expression-screen|expression-(?:tired|resting|sending)|class="pet-eye/,
    'faces and blinking must come from complete generated artwork, not elements layered over it');
  assert.match(rig,/class="puter-body" data-art-mood="\$\{mood\}"/,'the desktop rig must use complete mood illustrations');
  assert.doesNotMatch(rig,/clip-path="url\(#\$\{prefix\}-body-clip\)"/);
  assert.doesNotMatch(rig,/puter-animation-atlas/,'the desktop view must not crop sprite cells');
  assert.match(rig,/class="scan-tracks"><path d="M46 54 C/,'scan tracks must follow the perspective of the CRT glass');
  assert.match(css,/#pet-art image\.pet-body\{[^}]*transform:none!important\}/,'the source artwork must not shift between atlas cells');
  assert.match(css,/@keyframes pet-stable-breathe/,'the desktop pet should use restrained continuous motion');
  for(const activity of ['idle','queued','sending','completed','attention'])assert.match(css,new RegExp(`data-activity="${activity}"`),`desktop preview must animate ${activity}`);
  assert.doesNotMatch(css,/translateX\(-300px\)/,'desktop artwork must not shift between atlas cells');
  assert.doesNotMatch(css,/#pet-art\{animation:pet-breathe/,'the full character should stay anchored while the sprite changes');
  assert.match(css,/#pet\[data-activity="sending"\] \.scan-line\{opacity:\.12\}/,'scan highlights should stay subtle');
});
test('desktop Puter uses original hands and keeps activity badges outside the moving artwork',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const html=fs.readFileSync(path.join(__dirname,'../desktop/index.html'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../desktop/style.css'),'utf8');
  assert.match(html,/id="pet-art-mount"><\/span><\/span><span id="pet-status"/,'status badge must be outside the moving character wrapper');
  assert.doesNotMatch(html,/puter-arm|puter-glove/);
  assert.match(css,/#pet\[data-mood="normal"\]\[data-activity="idle"\] \.puter-shell\{animation:pet-stable-breathe/);
  assert.match(css,/#pet\[data-mood="tired"\] \.puter-shell\{animation:pet-stable-tired/);
  for(const activity of ['queued','sending','completed','attention'])assert.match(css,new RegExp(`#pet\\[data-activity="${activity}"\\] \\.puter-shell\\{animation:pet-stable-`));
  assert.match(css,/#pet-status\{[^}]*white-space:nowrap/);
});
test('desktop Puter stays still on first launch unless Wander was explicitly enabled',()=>{
  const main=require('node:fs').readFileSync(require('node:path').join(__dirname,'../desktop/main.cjs'),'utf8');
  assert.match(main,/walking=process\.argv\.includes\('--still'\)\?false:preferences\.walking===true/);
});
test('allowance panel sizes collapsed content and stays on screen',()=>{
  assert.equal(typeof logic.panelHeight,'function','panel content sizing is not implemented');
  assert.equal(logic.panelHeight(650,1000),650);
  assert.equal(logic.panelHeight(370,1000),370);
  assert.equal(logic.panelHeight(410,1000),410);
  assert.equal(logic.panelHeight(410.2,1000),411);
  assert.equal(logic.panelHeight(1200,900),860);
});
test('short work areas take precedence over the panel baseline',()=>{
  assert.equal(logic.panelHeight(410,340),300);
  assert.equal(logic.panelHeight(100,340),300);
  assert.equal(logic.panelHeight(100,1000),300);
  assert.equal(logic.panelHeight(410,40),1);
  assert.equal(logic.panelHeight(410,30),1);
});
test('desktop prompt targets an existing conversation and uses available-allowance mode',()=>{
  assert.equal(typeof logic.promptJob,'function','existing-conversation submission is not implemented');
  const thread={id:'thread_123',cwd:'C:\\example'};
  assert.deepEqual(logic.promptJob('Review the README',thread),{prompt:'Review the README',threadId:'thread_123',cwd:'C:\\example',mode:'now'});
  assert.throws(()=>logic.promptJob('Review',null),/conversation/i);
  assert.throws(()=>logic.promptJob(' ',thread),/prompt/i);
});

test('panel height uses bounded ease-out cubic interpolation in both directions',()=>{
  assert.equal(typeof logic.interpolatePanelHeight,'function','panel height interpolation is not implemented');
  for(const [progress,expected] of [[-1,400],[0,400],[0.5,575],[1,600],[2,600]]){
    assert.equal(logic.interpolatePanelHeight(400,600,progress),expected);
  }
  assert.equal(logic.interpolatePanelHeight(600,400,0.5),425);
});

test('repositioning across work areas refreshes bounds from retained content height',()=>{
  const vm=require('node:vm');
  const fs=require('node:fs');
  const path=require('node:path');
  let workArea={x:0,y:0,width:1920,height:1200},size=[360,980],minimum,maximum,limit,clock=0;
  const pet={getBounds:()=>({x:1500,y:500,width:150,height:174})};
  const panel={getBounds:()=>({x:0,y:0,width:size[0],height:size[1]}),getSize:()=>size,
    setPosition:()=>{},setResizable:()=>{},setMinimumSize:(width,height)=>{minimum=height;},
    setMaximumSize:(width,height)=>{maximum=height;},setSize:(width,height)=>{size=[width,height];},
    setBounds:({width,height})=>{size=[width,height];},
    isDestroyed:()=>false,webContents:{send:(name,height)=>{if(name==='puter:panel-limit')limit=height;}}};
  const electron={app:{requestSingleInstanceLock:()=>true,setName:()=>{},on:()=>{},
    whenReady:()=>({then:()=>({catch:()=>{}})})},screen:{getDisplayMatching:()=>({workArea})}};
  const context=vm.createContext({require:name=>name==='electron'?electron:name==='./physics.cjs'?require('../desktop/physics.cjs'):name==='./logic.cjs'?logic:require(name),
    process:{env:{},argv:[]},__dirname:path.join(__dirname,'../desktop'),
    performance:{now:()=>clock+=200},setTimeout,clearTimeout,console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../desktop/main.cjs'),'utf8'),context);
  context.fixturePet=pet;context.fixturePanel=panel;
  vm.runInContext('pet=fixturePet;panel=fixturePanel;resizePanel(980)',context);
  assert.equal(maximum,1160);
  workArea={x:-1920,y:0,width:1920,height:700};
  vm.runInContext('alignPanel()',context);
  assert.equal(maximum,660,'new display must update native maximum');
  assert.equal(limit,660,'new display must update renderer scrolling limit');
  assert.equal(size[1],660,'retained content must fit the shorter display');
  workArea={x:-1920,y:0,width:1920,height:340};
  vm.runInContext('alignPanel()',context);
  assert.equal(minimum,300,'native minimum must yield to the current display cap');
  assert.equal(maximum,300,'short display must lower native maximum below the baseline');
  assert.equal(limit,300,'renderer fallback must receive the short display cap');
  assert.equal(size[1],300,'native size must fit below the baseline');
  workArea={x:0,y:0,width:1920,height:1200};
  vm.runInContext('alignPanel()',context);
  assert.equal(maximum,1160);
  assert.equal(limit,1160);
  assert.equal(minimum,300,'returning to a taller display must restore the baseline');
  assert.equal(size[1],980,'returning to a taller display must restore retained content height');
});

// Run the real main-process resize path; only Electron and the clock are replaced.
// The window double records the native boundary and applies each mutation to bounds.
function resizeFixture(initialHeight=370){
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  let clock=0,bounds={x:1395,y:1034-initialHeight,width:360,height:initialHeight};
  const pending=new Map(),mutations=[];let nextTimer=0;
  const pet={getBounds:()=>({x:1500,y:1000,width:150,height:174})};
  const panel={getBounds:()=>({...bounds}),getSize:()=>[bounds.width,bounds.height],
    setPosition:(x,y)=>{bounds={...bounds,x,y};mutations.push({method:'setPosition',...bounds});},
    setSize:(width,height)=>{bounds={...bounds,width,height};mutations.push({method:'setSize',...bounds});},
    setBounds:value=>{bounds={...bounds,...value};mutations.push({method:'setBounds',...bounds});},
    setResizable:()=>{},setMinimumSize:()=>{},setMaximumSize:()=>{},isDestroyed:()=>false,
    webContents:{send:()=>{}}};
  const electron={app:{requestSingleInstanceLock:()=>true,setName:()=>{},on:()=>{},
    whenReady:()=>({then:()=>({catch:()=>{}})})},
    screen:{getDisplayMatching:()=>({workArea:{x:0,y:0,width:1920,height:1200}})}};
  const context=vm.createContext({require:name=>name==='electron'?electron:name==='./physics.cjs'?require('../desktop/physics.cjs'):name==='./logic.cjs'?logic:require(name),
    process:{env:{},argv:[]},__dirname:path.join(__dirname,'../desktop'),performance:{now:()=>clock},
    setTimeout:fn=>{pending.set(++nextTimer,fn);return nextTimer;},clearTimeout:id=>pending.delete(id),console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../desktop/main.cjs'),'utf8'),context);
  context.fixturePet=pet;context.fixturePanel=panel;
  vm.runInContext('pet=fixturePet;panel=fixturePanel',context);
  return {mutations,pending,panel,
    resize:height=>vm.runInContext(`resizePanel(${height})`,context),
    at:time=>{clock=time;const callbacks=[...pending.values()];pending.clear();for(const callback of callbacks)callback();},
    bounds:()=>({...bounds})};
}

test('animation frames resize and anchor the panel in one native bounds update',()=>{
  const fixture=resizeFixture();
  fixture.resize(760);
  fixture.at(90);
  assert.deepEqual(fixture.bounds(),{x:1395,y:323,width:360,height:711});
  fixture.at(180);
  assert.deepEqual(fixture.bounds(),{x:1395,y:274,width:360,height:760});
  assert.equal(fixture.pending.size,0,'the animation ends at 180 ms');
  assert.ok(fixture.mutations.every(frame=>frame.method==='setBounds'),
    'each frame must update size and position atomically, avoiding two native mutations');
  assert.equal(fixture.mutations.length,3,'one native update per sampled frame');
  assert.ok(fixture.mutations.every(frame=>frame.y+frame.height===1034),
    'the panel bottom must stay anchored throughout each native update');
});

test('collapse preserves the same easing and finishes at the content baseline',()=>{
  const fixture=resizeFixture(760);
  fixture.resize(370);
  fixture.at(90);
  assert.deepEqual(fixture.bounds(),{x:1395,y:615,width:360,height:419});
  fixture.at(180);
  assert.deepEqual(fixture.bounds(),{x:1395,y:664,width:360,height:370});
  assert.equal(fixture.pending.size,0);
});

test('repeated measurements retain the animation deadline and collapse cancels expansion',()=>{
  const fixture=resizeFixture();
  fixture.resize(760);
  fixture.at(90);
  fixture.resize(760);
  fixture.at(180);
  assert.equal(fixture.bounds().height,760,'same-target observations must not restart expansion');
  assert.equal(fixture.pending.size,0);
  fixture.resize(980);
  fixture.at(270);
  assert.equal(fixture.bounds().height,953);
  fixture.resize(370);
  assert.equal(fixture.pending.size,1,'collapse replaces the expansion timer');
  fixture.at(360);
  assert.equal(fixture.bounds().height,443,'collapse starts at the current interpolated height');
  fixture.at(450);
  assert.equal(fixture.bounds().height,370);
  assert.equal(fixture.pending.size,0);
});

test('pointer stops wandering before reaching the pet',()=>{
  const b={x:-500,y:200,width:150,height:150};
  assert.equal(logic.nearPointer(b,{x:-530,y:275}),true);
  assert.equal(logic.nearPointer(b,{x:-430,y:275}),true);
  assert.equal(logic.nearPointer(b,{x:-900,y:500}),false);
});
test('reset alerts wait for a fresh window, survive sleep and fire once even on a repeated sample',()=>{
  const read=(time,reset,remaining=50)=>({connected:true,updatedAt:time*1000,windows:[{windowDurationMins:10080,resetsAt:reset,remaining}]});
  let history={};
  function check(data,now=data.updatedAt){
    const result=logic.observeResets(history,data,now);
    history=JSON.parse(JSON.stringify(result.history));
    return result.alerts;
  }
  assert.deepEqual(check(read(90,100)),[]);
  assert.deepEqual(check(read(96,100,45)),[]);
  assert.deepEqual(check(read(101,100)),[]);
  assert.deepEqual(check({...read(102,200),error:'offline'}),[]);
  assert.deepEqual(check(read(103,200),999000),[]);
  assert.deepEqual(check(read(110,200,97)),['Weekly allowance reset · 97% remaining']);
  assert.deepEqual(check(read(115,200,96)),[]);
  assert.deepEqual(check(read(116,190,96)),[]);
});
test('five-hour and weekly resets are tracked separately, with no alert on initial data',()=>{
  const data=(at,f,w)=>({connected:true,updatedAt:at*1000,windows:[{windowDurationMins:300,remaining:100,resetsAt:f},{windowDurationMins:10080,remaining:80,resetsAt:w}]});
  const first=logic.observeResets({},data(50,100,100),50000);
  assert.deepEqual(first.alerts,[]);
  assert.equal(logic.observeResets(first.history,data(110,300,500),110000).alerts.length,2);
});





test('the dashboard and pet label by duration even when only the weekly allowance is reported',async()=>{
  const {usageRows}=await import('../public/usage.mjs');
  const now=1770000000000;
  const data={connected:true,updatedAt:now,windows:[{windowDurationMins:10080,remaining:61,resetsAt:now/1000+86700}]};
  const rows=usageRows(data,now);
  assert.deepEqual(rows.map(r=>[r.short,r.percent]),[['7d','61%']]);
  assert.match(rows[0].reset,/^Resets in 1d/);
  data.windows.push({windowDurationMins:300,remaining:0,resetsAt:now/1000+2760});
  assert.equal(usageRows(data,now)[0].percent,'0%');
  assert.match(usageRows(data,now)[0].reset,/^Resets in 46m/);
  assert.ok(usageRows(data,now+120001).every(r=>r.value===null));
  assert.ok(usageRows({...data,error:'disconnected'},now).every(r=>r.value===null));
});

test('reset credits omit IDs, sort expiries, ignore spent credits and tick down independently',async()=>{
  const {resetCredits}=await import('../src/queue.mjs');
  const {resetSummary}=await import('../public/usage.mjs');
  const now=1770000000000;
  const credits=[120,10,60].map((mins,i)=>({id:'private',status:i===1?'used':'available',expiresAt:now/1000+mins*60}));
  const value=resetCredits({rateLimitResetCredits:{availableCount:2,credits}});
  assert.deepEqual(value,{count:2,expiries:[now/1000+3600,now/1000+7200]});
  const data={connected:true,updatedAt:now,resetCredits:value};
  assert.match(resetSummary(data,now+60000).lines[0],/59m/);
  assert.equal(resetSummary({...data,updatedAt:now+3600000},now+3600000).count,1);
  assert.equal(resetSummary({...data,resetCredits:null},now).count,null);
  assert.equal(resetSummary({...data,resetCredits:{count:0,expiries:[]}},now).count,0);
  assert.equal(resetSummary(data,now+180000).count,null);
});

test('watched chat only celebrates fresh completions once across restarts',()=>{
  const watch={since:100,ids:['old']};
  const turn=(id,status='completed',completedAt=101)=>({id,status,completedAt});
  assert.equal(logic.recordFinished(watch,[turn('old','completed',100),turn('older','completed',80),turn('i','interrupted'),turn('f','failed'),turn('p','inProgress',null)]),false);
  assert.equal(logic.recordFinished(watch,[turn('p')]),true);
  const saved=JSON.parse(JSON.stringify(watch));
  assert.equal(logic.recordFinished(saved,[turn('p')]),false);
  assert.equal(logic.recordFinished(saved,[turn('p'),turn('other')]),true);
  assert.equal(logic.recordFinished(saved,[turn('other'),turn('p')]),false);
});

test('all-chat notifications discover new conversations across pages and skip old and duplicate turns',async()=>{
  const scan=logic.chatMonitor(async route=>{
    if(route.endsWith('cursor='))return {threads:[{id:'a',name:'First',updatedAt:102},{id:'missing',updatedAt:101}],nextCursor:'next'};
    if(route.endsWith('cursor=next'))return {threads:[{id:'b',name:'Second',updatedAt:101},{id:'c',updatedAt:80}]};
    if(route.endsWith('missing'))throw Error('unavailable');
    return {turns:[{id:'old',status:'completed',completedAt:99},{id:route,status:'completed',completedAt:101}]};
  },()=>100000);
  assert.deepEqual(await scan(),['First','Second']);
  assert.deepEqual(await scan(),[]);
});

test('activity distinguishes recent desktop updates from confirmed running turns and expires',async()=>{
  let time=100,rows;
  const scan=logic.chatMonitor(async route=>route.includes('recent')?
    {threads:[{id:'a',name:'A',updatedAt:99},{id:'b',name:'B',updatedAt:99}]}:
    {turns:[{status:route.endsWith('a')?'inProgress':'interrupted',completedAt:null}]},
    ()=>time*1000,v=>rows=v);
  await scan();assert.deepEqual(rows.map(r=>r.status),['Running','Recently active']);
  time=124;await scan();assert.deepEqual(rows.map(r=>r.name),['A']);
});

test('command notifications distinguish a shell command from unrelated tools and expire',()=>{
  const {commandStatus}=require('../desktop/commands.cjs');
  const line=payload=>JSON.stringify({timestamp:new Date(100000),payload});
  const start=line({type:'custom_tool_call',name:'exec',input:'await tools.exec_command({})'});
  const end=line({type:'item_completed',item:{type:'CommandExecution'}});
  assert.equal(commandStatus([start],101000).body,'Running command');
  assert.equal(commandStatus([start,end],102000).body,'Ran command');
  assert.equal(commandStatus([end],110000),null);
  assert.equal(commandStatus([start,line({type:'task_complete'})],101000),null);
  assert.equal(commandStatus([line({type:'custom_tool_call',name:'exec',input:'view_image'})],101000),null);
});
test('long tasks keep Puter awake after dropping out of the recent list',async()=>{
  let now=100000,status='inProgress',activity;
  const scan=logic.chatMonitor(async route=>route.includes('recent=1')
    ?{threads:now===100000?[{id:'abc',name:'Project',updatedAt:100}]:[]}
    :{turns:[{id:'turn',status}]},()=>now,rows=>{activity=rows;});
  await scan();
  now+=200000;
  await scan();
  assert.equal(activity[0].status,'Running');
  status='completed';
  await scan();
  assert.deepEqual(activity,[]);
});

test('curiosity follows all four sides of the face on offset monitors',()=>{
  const bounds={x:-400,y:300,width:150,height:150};
  const direction=(x,y,last)=>logic.lookDirection(bounds,{x:x-335.5,y:y+373.5},last);
  assert.equal(direction(-55,5),'left');
  assert.equal(direction(55,5,'left'),'right');
  assert.equal(direction(4,-70,'right'),'up');
  assert.equal(direction(4,70,'up'),'down');
  assert.equal(direction(0,0,'down'),'down');
  assert.equal(direction(46,42,'down'),'down-right');
  assert.equal(direction(55,18,'down'),'right');
});

test('diagonal curiosity mirrors both tilts and ignores sleep as a direction',()=>{
  const bounds={x:0,y:0,width:150,height:150};
  const look=(x,y,last)=>logic.lookDirection(bounds,{x:x+64.5,y:y+73.5},last);
  for(const [y,pitch] of [[-60,'up'],[60,'down']]){
    assert.equal(look(-60,y),pitch+'-left');
    assert.equal(look(60,y,pitch+'-left'),pitch+'-right');
    assert.equal(look(2,y,pitch+'-right'),pitch);
    assert.equal(look(10,y,pitch),pitch);
  }
  assert.equal(look(0,0,'sleep'),'left');
});
test('throw rebounds inside the monitor and settles exactly on the taskbar',()=>{
  const {velocity,advance}=require('../desktop/physics.cjs');
  const samples=[{x:400,y:300,t:0},{x:200,y:100,t:80}];
  assert.deepEqual(velocity(samples,200),{vx:0,vy:0});
  const s={x:-900,y:240,width:150,height:150,...velocity(samples,80)};
  const area={x:-1000,y:0,width:1000,height:800};
  let result,bounced=false,left=false,right=false;
  for(let i=0;i<300&&result!=='rest';i++){
    result=advance(s,area,.016);
    bounced||=result==='bounce';left||=s.x===-1000&&s.vx>0;right||=s.x===-150&&s.vx<0;
    assert.ok(s.x>=-1000&&s.x<=-150&&s.y>=0&&s.y<=650);
  }
  assert.ok(bounced&&left&&right);
  assert.equal(result,'rest');assert.equal(s.y,650);
});
test('only sustained airtime cycles through the four flailing poses',()=>{
  const {flightPhase}=require('../desktop/physics.cjs');
  const s={vy:500};
  assert.equal(flightPhase(s,'air',349),'fall');
  assert.deepEqual([350,455,560,665,770].map(t=>flightPhase(s,'air',t)),['flail0','flail1','flail2','flail3','flail0']);
  assert.equal(flightPhase(s,'rest',800),'land');
  assert.equal(flightPhase(s,'bounce',800),'fall');
});

test('custom avatars map sixteen clockwise directions and respect gesture priorities',async()=>{
  const {customPose}=await import('../desktop/sprites.js');
  for(let i=0;i<16;i++)assert.deepEqual(customPose({},i,true),[9+Math.floor(i/8),i%8]);
  assert.deepEqual(customPose({},0,false),[0]);
  assert.deepEqual(customPose({gesture:'held'},4,true),[4,2]);
  assert.deepEqual(customPose({flight:'left-land'},4,true),[4,4]);
  assert.deepEqual(customPose({motion:'off',walking:'true'},0,true),[0,0]);
  assert.deepEqual(customPose({working:'true'},'',true),[7]);
  assert.deepEqual(customPose({activity:'completed'},'',true),[8]);
});
test('avatar studio checks required cells, legacy layout and alpha',async()=>{
  const {inspectPixels,states,brief}=await import('../desktop/sprites.js');
  const pixels=new Uint8ClampedArray(1536*2288*4);
  assert.throws(()=>inspectPixels(pixels,1872),/Idle frame 1 is empty/);
  for(let i=3;i<pixels.length;i+=8)pixels[i]=255;
  pixels.fill(0,1536*1872*4);
  inspectPixels(pixels,1872);
  assert.throws(()=>inspectPixels(pixels,2288),/Look frame 1/);
  pixels.fill(255);
  assert.throws(()=>inspectPixels(pixels,2288),/transparent/);
  assert.equal(states.reduce((sum,s)=>sum+s[1],0),73);
  assert.match(brief('an owl'),/an owl[\s\S]*chibi/);
});

test('avatar brief fixes the proportions, mirrored stride and desktop comparison',async()=>{
  const {brief}=await import('../desktop/sprites.js');
  const prompt=brief('a little tree');
  for(const phrase of ['crown-to-chin','sole line','Mirror each finished cell','idle → left → idle → right','150 × 150','14 unused cells']){
    assert.ok(prompt.includes(phrase),phrase);
  }
});

test('registration matches two differently padded sheets and keeps the same scale in flight',async()=>{
  const {inspectPixels,paintPose}=await import('../desktop/sprites.js');
  for(const [head,sole,apex] of [[51,181,19],[44,204,13]]){
    const pixels=new Uint8ClampedArray(1536*1872*4);
    function fill(col,row,start,end){
      for(let y=start;y<end;y++){
        const offset=((208*row+y)*1536+col*192+40)*4;
        pixels.fill(255,offset,offset+112*4);
      }
    }
    fill(0,0,head,sole);
    fill(2,4,apex,sole-(head-apex));
    const layout=inspectPixels(pixels,1872,false);
    const scale=layout.height/208;
    assert.ok(Math.abs(layout.y+sole*scale-148)<0.001);
    assert.ok(Math.abs(layout.y+head*scale-49)<0.001);
    assert.ok(layout.y+apex*scale>0);
    const draws=[];
    const ctx={canvas:{width:300,height:300},save(){},scale(){},restore(){},clearRect(){},drawImage(...args){draws.push(args);}};
    paintPose(ctx,null,layout,0,0);
    paintPose(ctx,null,layout,4,2);
    assert.deepEqual(draws[0].slice(5),draws[1].slice(5));
    assert.deepEqual(draws[1].slice(1,5),[384,832,192,208]);
  }
});

test('weekly pace estimates depletion at sample time and skips invalid windows',async()=>{
  const {usageRows}=await import('../public/usage.mjs');
  const hour=3600000,now=Date.UTC(2026,11,30,12);
  const window={windowDurationMins:10080,resetsAt:(now+147*hour)/1000,remaining:83};
  const data={connected:true,updatedAt:now,windows:[window]};
  const pace=usageRows(data,now)[0].pace;
  assert.match(pace,/1\.4× pace · Est\. empty .*1d 20h early/);
  assert.equal(usageRows(data,now+30000)[0].pace,pace);
  assert.equal(usageRows(data,now+130000)[0].pace,'');
  window.remaining=90;
  assert.match(usageRows(data,now)[0].pace,/On track/);
  for(const remaining of [0,100,null]){window.remaining=remaining;assert.equal(usageRows(data,now)[0].pace,'');}
  window.remaining=83;
  window.resetsAt=now/1000;
  assert.equal(usageRows(data,now)[0].pace,'');
});
