const {app,BrowserWindow,ipcMain,screen,Menu,Tray,shell,dialog,clipboard}=require('electron');
const {spawn}=require('node:child_process');
const {readFileSync,existsSync,mkdirSync,writeFileSync}=require('node:fs');
const path=require('node:path');
const {clampPosition,petArea,panelHeight,interpolatePanelHeight}=require('./logic.cjs');
const root=path.resolve(__dirname,'..');
const local=process.env.MOTE_DATA_DIR||(app.isPackaged?app.getPath('userData'):path.join(root,'.local'));
const settingsFile=path.join(local,'desktop-settings.json');
let preferences={};try{preferences=JSON.parse(readFileSync(settingsFile,'utf8'));}catch{}
function savePreferences(){mkdirSync(local,{recursive:true});writeFileSync(settingsFile,JSON.stringify({...preferences,walking,motionEnabled,reducedMotion},null,2));}
const port=Number(process.env.MOTE_PORT||4783);
const origin=`http://127.0.0.1:${port}`;
let pet,panel,dragStart,walking=process.argv.includes('--still')?false:preferences.walking===true,motionEnabled=preferences.motionEnabled!==false,reducedMotion=preferences.reducedMotion===true,systemReducedMotion=false,hovered=false,previewMode=false,panelResizeState={};
let companion={items:()=>[],recent:[]},menuOpen=false;
let notification,notificationTimer,tray,quitting=false;
let serviceProcess,panelResizeTimer,panelWorkArea,panelMode='idle',morphingToIdle=false,pillReturn;
if(!app.requestSingleInstanceLock())app.quit();
else{
app.setName('Puter');
if(process.platform==='win32')app.setAppUserModelId('com.jxke.Puter');
let studioRequested=process.argv.includes('--studio');
app.on('second-instance',(_event,argv)=>{
  if(argv.includes('--studio')){
    if(companion.openStudio)companion.openStudio();
    else studioRequested=true;
  }else if(tray)showPet();
});
async function api(route,body){
  const token=readFileSync(path.join(local,'pairing-code'),'utf8').trim();
  const r=await fetch(origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(50000)});
  const data=await r.json();if(!r.ok)throw new Error(data.error||'Local Codex service is unavailable.');return data;
}
async function ensureService(){
  try{await api('state');return;}catch{}
  serviceProcess=spawn(process.execPath,[path.join(root,'src/server.mjs')],{env:{...process.env,MOTE_DATA_DIR:local,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,stdio:'ignore',detached:false});
  serviceProcess.on('error',e=>console.error(e.message));
  for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,200));try{await api('state');return;}catch{}}
  throw new Error('Could not start the local Codex service. Check whether port 4783 is in use.');
}
function area(){return screen.getDisplayMatching(pet.getBounds()).workArea;}
function alignPanel(animatedHeight){
  const b=pet.getBounds(),a=screen.getDisplayMatching(b).workArea;
  if(!panelWorkArea||['x','y','width','height'].some(key=>panelWorkArea[key]!==a[key])){
    resizePanel(panelResizeState.height);return;
  }
  const resizing=typeof animatedHeight==='number';
  const p=resizing?{width:360,height:panelHeight(animatedHeight,a.height)}:panel.getBounds();
  const point=clampPosition({x:b.x+(b.width-p.width)/2,y:b.y+34-p.height,width:p.width,height:p.height},a);
  // Commit the anchored position and size together, avoiding a second native move.
  if(resizing)panel.setBounds({...point,width:p.width,height:p.height});
  else panel.setPosition(point.x,point.y);
  if(panelMode!=='expanded'&&panel.isVisible?.())sendPanelMorph(resizing?{...point,height:p.height}:point);
}
function resizePanel(height){
  const a=area(),maxHeight=Math.max(1,a.height-40),minHeight=Math.min(300,maxHeight),target=panelHeight(height,a.height);
  panelWorkArea={...a};
  panel.webContents.send('puter:panel-limit',maxHeight);
  panelResizeState={...panelResizeState,height,target};
  panel.setResizable(true);panel.setMinimumSize(360,minHeight);panel.setMaximumSize(360,maxHeight);
  // Repeated observer measurements must not restart an animation to the same target.
  if(panelResizeTimer&&panelResizeTimer.target===target)return;
  if(panelResizeTimer){clearTimeout(panelResizeTimer.timer);panelResizeTimer=null;}
  const from=panel.getSize()[1];
  if(from===target){alignPanel();return;}
  const animation={target,started:performance.now(),timer:null};
  panelResizeTimer=animation;
  function tick(){
    if(panel.isDestroyed()){panelResizeTimer=null;return;}
    const progress=Math.min(1,(performance.now()-animation.started)/180);
    alignPanel(interpolatePanelHeight(from,target,progress));
    if(progress<1)animation.timer=setTimeout(tick,16);
    else panelResizeTimer=null;
  }
  tick();
}
function showPet(){
  if(!pet.isVisible())pet.showInactive();
  pet.setAlwaysOnTop(true,'screen-saver');
  pet.moveTop();
  if(panel&&!panel.isVisible()){alignPanel();sendPanelMorph();panel.showInactive();panel.moveTop();}
}
function sendPanelMorph(point=panel.getBounds()){
  const petBounds=pet.getBounds();
  panel.webContents.send('puter:panel-morph',{
    mode:panelMode,stowed:pillStowed,tracking:!pillStowed&&panelMode==='idle'&&!morphingToIdle,label:pillLabel,notification:panelMode==='notification'?notification:null,width:pillWidth,x:petBounds.x+petBounds.width/2-point.x,
    bottom:Math.max(0,point.y+(point.height??panel.getSize()[1])-petBounds.y-34),reduced:!animate()
  });
}
function stowPill(){
  clearTimeout(pillReturn);
  pillStowed=true;
  morphingToIdle=false;
  closePanel();
}
function restorePill(){
  if(!pillStowed)return;
  pillStowed=false;
  sendPanelMorph();
}
function closePanel(){
  if(!panel.isVisible())return;
  const previous=panelMode;
  panelMode=notification&&!dragStart&&!flight&&panelMode==='expanded'?'notification':'idle';
  panel.setIgnoreMouseEvents(true);
  if(panelMode==='idle'&&previous!=='idle'&&!pillStowed){
    morphingToIdle=true;
    clearTimeout(pillReturn);
    pillReturn=setTimeout(()=>{morphingToIdle=false;sendPanelMorph();},290);
  }
  sendPanelMorph();
}
function showPanel(){
  if(dragStart?.moved||flight)return;
  showPet();
  alignPanel();
  panelMode='expanded';
  panel.setIgnoreMouseEvents(false);
  sendPanelMorph();
  panel.show();
  panel.setAlwaysOnTop(true,'screen-saver');
  panel.moveTop();
  panel.focus();
}
function toggle(){
  if(panelMode==='expanded')closePanel();
  else showPanel();
}
const {velocity,advance,flightPhase}=require('./physics.cjs');
let flight,flightPose='',pillStowed=false,pillWidth=90,pillLabel='7d —';
function setFlight(value){
  if(value===flightPose)return;
  flightPose=value;
  pet.webContents.send('puter:flight',value);
}
const animate=()=>motionEnabled&&!reducedMotion&&!systemReducedMotion;
function drop(samples=[]){
  clearTimeout(flight);flight=null;setFlight('');
  const b=pet.getBounds(),a=area(),floor=a.y+a.height-b.height;
  let last=performance.now();
  const s={...b,...velocity(samples,last)};
  let airtime=0;
  function tick(){
    const now=performance.now();
    const state=animate()?advance(s,a,Math.min(.033,(now-last)/1000)):'rest';
    airtime=state==='air'?airtime+Math.min(33,now-last):0;
    last=now;
    const x=Math.round(s.x),y=state==='rest'?floor:Math.round(s.y);
    if(x!==b.x||y!==b.y){pet.setPosition(x,y);b.x=x;b.y=y;}
    const side=s.vx>0?'right':'left';
    const phase=flightPhase(s,state,airtime);
    setFlight(animate()?side+'-'+phase:'');
    if(state==='rest'){flight=null;flightPose='';restorePill();}
    else flight=setTimeout(tick,16);
    if(state!=='air'&&animate())pet.webContents.send('puter:impact',state);
  }
  if(b.y!==floor||s.vx||s.vy)tick();
  else restorePill();
}
function notifyDone(title,body,progress=false){
  clearTimeout(notificationTimer);
  notification={title,body,progress};
  if(pet.isVisible()&&panelMode!=='expanded'&&!dragStart&&!flight){
    panelMode='notification';
    alignPanel();
    panel.setIgnoreMouseEvents(true);
    sendPanelMorph();
    panel.showInactive();
    panel.moveTop();
  }
  const duration=progress&&body==='Running command'?90000:progress?4200:6200;
  notificationTimer=setTimeout(()=>{
    notification=null;
    if(panelMode==='notification')closePanel();
  },duration);
}
function hidePet(){
  clearTimeout(pillReturn);
  morphingToIdle=false;pillStowed=false;
  panelMode='idle';
  panel.hide();
  pet.hide();
  hovered=false;
  dragStart=null;drop();
}
function buildMenu(){return Menu.buildFromTemplate([
  {label:'Allowance and prompts',click:showPanel},
  {label:pet.isVisible()?'Hide Puter':'Show Puter',click:pet.isVisible()?hidePet:showPet},
  {type:'separator'},
  ...companion.items(),
  {label:'Wander',type:'checkbox',checked:walking,click:item=>{walking=item.checked;savePreferences();void api('settings',{walking}).catch(()=>{});}},
  {label:'Animate Puter',type:'checkbox',checked:motionEnabled,click:item=>{motionEnabled=item.checked;savePreferences();pet.webContents.send('puter:motion',motionEnabled);}},
  {label:'Reduce motion',type:'checkbox',checked:reducedMotion,click:item=>{reducedMotion=item.checked;savePreferences();pet.webContents.send('puter:reduce-motion',reducedMotion);}},
  {label:previewMode?'Stop state preview':'Preview character states',click:()=>{previewMode=!previewMode;pet.webContents.send('puter:preview',previewMode);}},
  ...(previewMode?[{label:'Previous preview state',click:()=>pet.webContents.send('puter:preview-step',-1)},{label:'Next preview state',click:()=>pet.webContents.send('puter:preview-step',1)}]:[]),
  {label:'Dashboard & settings',click:()=>shell.openExternal(`http://localhost:${port}`)},
  {type:'separator'},{label:'Quit Puter',click:()=>app.quit()},
]);}
function menu(){
  menuOpen=true;
  buildMenu().popup({window:pet,callback:()=>{menuOpen=false;}});
}
function createTray(){
  tray=new Tray(path.join(root,'public',process.platform==='darwin'?'puter-favicon.png':'puter-app.ico'));
  if(process.platform==='darwin')tray.setImage(require('electron').nativeImage.createFromPath(path.join(root,'public','puter-favicon.png')).resize({width:18,height:18}));
  tray.setToolTip('Puter · Codex allowance');
  tray.on('click',toggle);
  tray.on('right-click',()=>{
    const context=buildMenu();
    menuOpen=true;
    context.once('menu-will-close',()=>{menuOpen=false;});
    tray.popUpContextMenu(context);
  });
}
function allowed(event){return [pet?.webContents,panel?.webContents].includes(event.sender);}
function handle(name,fn){ipcMain.handle('puter:'+name,(event,...args)=>{if(!allowed(event))throw new Error('Unknown window');return fn(...args);});}
function on(name,fn){ipcMain.on('puter:'+name,(event,...args)=>{if(allowed(event))fn(...args);});}
app.whenReady().then(async()=>{
  await ensureService();
  if(process.argv.includes('--wander')){walking=true;savePreferences();}
  const primary=screen.getPrimaryDisplay(),a=primary.workArea,petBounds=petArea(primary);
  const prefs={preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true};
  pet=new BrowserWindow({title:'Puter — desktop pet',width:150,height:150,x:petBounds.x+petBounds.width-190,y:petBounds.y+petBounds.height-150,transparent:true,frame:false,resizable:false,hasShadow:false,alwaysOnTop:true,skipTaskbar:true,show:false,webPreferences:prefs});
  panel=new BrowserWindow({title:'Puter — allowance & prompts',width:360,height:panelHeight(370,a.height),frame:false,resizable:false,show:false,alwaysOnTop:true,skipTaskbar:true,transparent:true,hasShadow:false,webPreferences:prefs});
  // Movement and display changes can invalidate bounds without changing content.
  pet.on('move',()=>{if(panel.isVisible())alignPanel();});
  panel.on('hide',()=>{
    panelMode='idle';
    panel.webContents.send('puter:panel-reset');

  });
  for(const event of ['display-metrics-changed','display-added','display-removed'])screen.on(event,()=>{
    const b=pet.getBounds(),p=clampPosition(b,petArea(screen.getDisplayMatching(b)));
    pet.setPosition(p.x,p.y);drop();alignPanel();
  });
  for(const win of [pet,panel]){
    // Windows can rebuild taskbar entries when a hidden window is restored.
    win.on('show',()=>win.setSkipTaskbar(true));
    win.on('minimize',event=>{event.preventDefault();if(win===panel)closePanel();else hidePet();});
    win.on('close',event=>{
      if(quitting||!tray)return;
      event.preventDefault();
      if(win===panel)closePanel();else hidePet();
    });
    win.setMenu(null);win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
    win.webContents.on('preload-error',(_event,_path,error)=>console.error('Preload:',error.message));
    win.webContents.on('console-message',(_event,details)=>{if(details.level==='error')console.error('Renderer:',details.message);});
  }
  handle('chat-usage',()=>api('chat-usage'));
  handle('state',async()=>({...await api('state'),alerts:companion.recent,activity:companion.activity||[],chatAlerts:preferences.chatAlerts!==false,walking,motionEnabled,reducedMotion,systemReducedMotion}));
  handle('watch',params=>companion.watch(params));
  handle('refresh-forecast',()=>api('forecast/refresh',{}));
  on('forecast-link',()=>shell.openExternal('https://codex-reset.com/'));
  handle('wander',value=>{walking=value;savePreferences();return walking;});
  handle('motion',value=>{motionEnabled=value;savePreferences();pet.webContents.send('puter:motion',motionEnabled);return motionEnabled;});
  handle('reduce-motion',value=>{reducedMotion=value;savePreferences();pet.webContents.send('puter:reduce-motion',reducedMotion);return reducedMotion;});
  handle('system-motion',value=>{systemReducedMotion=value;return systemReducedMotion;});
  on('pill-width',(width,label)=>{
    if(!Number.isFinite(width)||typeof label!=='string')return;
    const measuredWidth=Math.min(148,Math.max(40,width));
    if(measuredWidth===pillWidth&&label===pillLabel)return;
    pillWidth=measuredWidth;pillLabel=label.slice(0,160);
    if(panelMode!=='expanded'&&panel.isVisible())sendPanelMorph();
  });
  on('peek',()=>{console.log('Puter clicked');toggle();});on('hide',closePanel);
  on('expand',height=>{panelResizeState.expanded=true;resizePanel(height);});
  on('collapse',height=>{panelResizeState.expanded=false;resizePanel(height);});
  on('resize',height=>resizePanel(height));
  on('menu',menu);
  on('preview-step',direction=>{if(previewMode)pet.webContents.send('puter:preview-step',direction<0?-1:1);});
  on('drag',phase=>{
    if(phase==='start'){clearTimeout(flight);flight=null;setFlight('');const cursor=screen.getCursorScreenPoint();dragStart={cursor,bounds:pet.getBounds(),samples:[{...cursor,t:performance.now()}]};}
    else if(phase==='move'&&dragStart){if(!dragStart.moved){dragStart.moved=true;stowPill();}const cursor=screen.getCursorScreenPoint();dragStart.samples.push({...cursor,t:performance.now()});if(dragStart.samples.length>32)dragStart.samples.shift();const proposed={...dragStart.bounds,x:dragStart.bounds.x+cursor.x-dragStart.cursor.x,y:dragStart.bounds.y+cursor.y-dragStart.cursor.y};const a=petArea(screen.getDisplayNearestPoint(cursor));const p=clampPosition(proposed,a);pet.setPosition(p.x,p.y);}
    else if(phase==='end'&&dragStart){const {samples}=dragStart;dragStart=null;drop(samples);}
    else if(phase==='enter')hovered=true;
    else if(phase==='leave')hovered=false;
  });
  await pet.loadFile(path.join(__dirname,'index.html'),{query:{view:'pet'}});
  await panel.loadFile(path.join(__dirname,'index.html'),{query:{view:'panel'}});
  pet.setTitle('Puter — desktop pet');panel.setTitle('Puter — allowance & prompts');
  createTray();
  if(process.platform==='darwin')app.dock?.hide();
  panel.setIgnoreMouseEvents(true);
  pet.webContents.send('puter:panel-cover',true);
  showPet();
  if(process.argv.includes('--peek'))toggle();
  companion=require('./companion.cjs')({
    pet,panel,local,api,preferences,save:savePreferences,
    flags:()=>({walking,reducedMotion,systemReducedMotion,motionEnabled,hovered:hovered||menuOpen||previewMode||process.argv.includes('--still'),dragging:Boolean(dragStart||flight)}),
    notifyDone,show:showPanel,panelOpen:()=>panelMode==='expanded'
  });
  if(studioRequested)companion.openStudio();
  async function syncDashboardSettings(){
    try{
      const controls=await api('settings');
      if(typeof controls.walking==='boolean')walking=controls.walking;
      if(typeof controls.chatAlerts==='boolean'&&controls.chatAlerts!==(preferences.chatAlerts!==false))companion.watch(controls.chatAlerts);
    }catch{}
  }
  void syncDashboardSettings();
  setInterval(syncDashboardSettings,5000).unref();
  // Picture-in-picture windows can join the topmost group after Puter.
  if(process.platform==='win32')setInterval(()=>{
    if(menuOpen||dragStart||!pet.isVisible()||pet.isDestroyed())return;
    pet.moveTop();
    if(panel.isVisible())panel.moveTop();

  },1500).unref();
  // Inspectable native-window diagnostics, without exposing any credentials.
  setInterval(()=>{
    if(!pet.isAlwaysOnTop())pet.setAlwaysOnTop(true,'screen-saver');
    if(panel.isVisible()&&!panel.isAlwaysOnTop())panel.setAlwaysOnTop(true,'screen-saver');
    mkdirSync(local,{recursive:true});writeFileSync(path.join(local,'desktop-state.json'),JSON.stringify({pid:process.pid,tray:{active:!tray.isDestroyed(),bounds:tray.getBounds()},pet:{visible:pet.isVisible(),transparent:true,alwaysOnTop:pet.isAlwaysOnTop(),bounds:pet.getBounds()},panel:{visible:panel.isVisible(),bounds:panel.getBounds(),size:panel.getSize(),minimum:panel.getMinimumSize(),maximum:panel.getMaximumSize(),resizable:panel.isResizable()},panelResizeState,walking},null,2));
  },10000).unref();
  console.log('Puter is on the desktop. Click to peek; drag to move; right-click to quit.');
}).catch(e=>{console.error(e);app.quit();});
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{
  quitting=true;
  tray?.destroy();
  if(serviceProcess){if(process.platform==='win32')spawn('taskkill',['/PID',String(serviceProcess.pid),'/T','/F'],{windowsHide:true});else serviceProcess.kill();}});
}
