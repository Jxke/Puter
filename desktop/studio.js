import {states,brief,measureSheet,paintPose,crtLayout} from './sprites.js';
const $=s=>document.querySelector(s);
const message=text=>$('footer').textContent=text;
const library=$('#library'),apply=$('#apply'),ctx=$('#pose').getContext('2d');
const dialog=$('dialog'),nameField=$('#name'),confirm=$('#confirm');
const original=new Image();
original.src='../public/puter-motion.png';
let sheet,layout,row=0,index=0,timer,selected='',current='',busy=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(){
  clearTimeout(timer);
  if(!sheet)return;
  const [,count,delay]=states[row];
  paintPose(ctx,sheet,layout,row+Math.floor(index/8),index%8);
  $('output').textContent=(index+1)+' / '+count;
  $('#pause').textContent=paused?'Play':'Pause';
  if(!paused&&!document.hidden)timer=setTimeout(()=>{index=(index+1)%count;draw();},delay);
}
function select(n){
  row=n;index=0;
  for(const [i,b] of [...$('nav').children].entries()){
    b.setAttribute('aria-pressed',String(i===row));
    b.disabled=i===9&&sheet.height!==2288;
  }
  draw();
}
states.forEach(([name,count,,action],i)=>{
  const b=document.createElement('button');
  b.textContent=name;b.title=action+' · '+count+' frames';
  b.onclick=()=>{if(sheet)select(i);};
  $('nav').append(b);
});
function populate({files,current:active}){
  current=active;
  const names=files.map(stem);
  library.replaceChildren(new Option('Puter · original CRT',''),...files.map((f,i)=>
    new Option(names.indexOf(names[i])===names.lastIndexOf(names[i])?names[i]:f,f)));
  library.value=active;
}
function updateControls(){
  library.disabled=$('#import').disabled=busy;
  $('#rename').hidden=$('#delete').hidden=!selected;
  $('#rename').disabled=$('#delete').disabled=busy;
  apply.disabled=busy||!sheet||selected===current;
  apply.textContent=selected===current?'Currently active':'Use avatar';
}
function status(){
  if(sheet)message((selected===current?'Active':'Preview only')+' · '+(sheet.height===2288?'57 animation frames + 16 looks':'57 animation frames · no directional looks'));
}
function stem(name){return name.replace(/\.(png|webp)$/i,'');}
function showName(name){
  const title=stem(name);
  $('#caption').textContent=title||'Puter';
  library.title=$('#caption').title=name;
}
async function preview(value){
  const result=await studio('preview',value);
  if(!result){if(selected===null)await preview(current);return;}
  const next=value===''?original:new Image();
  if(next!==original)next.src=result.src;
  try{await next.decode();}catch{throw Error('Cannot decode this sheet. Choose a valid PNG or WebP.');}
  if(next.width!==1536||![1872,2288].includes(next.height))throw Error('Invalid sheet dimensions.');
  layout=value===''?crtLayout:measureSheet(next);
  sheet=next;selected=value;
  library.querySelector('[data-new]')?.remove();
  if(value===null){
    const option=new Option('Preview · '+result.name,'preview');
    option.dataset.new='true';library.add(option);
  }
  library.value=value??'preview';
  $('#reference').hidden=value==='';
  showName(result.name);
  select(row===9&&sheet.height!==2288?0:row);
  status();
}
const reason=error=>error.message.replace(/^Error invoking remote method .*?: Error: /,'');
async function run(fn,loadingSaved=false){
  busy=true;updateControls();
  try{await fn();}
  catch(error){
    // A damaged library copy must still be selectable for removal.
    if(loadingSaved&&library.value&&library.value!=='preview'){
      selected=library.value;
      sheet=null;clearTimeout(timer);
      ctx.clearRect(0,0,300,300);
      showName(selected);
      $('output').textContent='No preview';
    }else if(selected===null){
      await preview('');
    }
    message(reason(error));
  }finally{
    busy=false;updateControls();
  }
}
library.onchange=()=>run(()=>preview(library.value),true);
$('#import').onclick=()=>run(()=>preview(null));
apply.onclick=()=>run(async()=>{
  populate(await studio('apply',selected));
  selected=current;
  showName(selected);
  message('Avatar applied to your desktop.');
});
// The tray can change the active pet while this window has a different preview.
window.addEventListener('focus',async()=>{
  if(busy||dialog.open)return;
  const {current:active}=await studio('list');
  if(!busy&&active!==current){current=active;updateControls();status();}
});
function manage(action){
  const removing=action==='delete';
  $('#dialog-title').textContent=removing?'Delete avatar?':'Rename avatar';
  $('#description').textContent=removing?
    'Move the library copy of “'+selected+'” to the trash? If it’s active, the original Puter will return.':
    'The file type stays the same.';
  $('#problem').textContent='';
  nameField.disabled=$('dialog label').hidden=removing;
  nameField.value=stem(selected);
  confirm.textContent=removing?'Delete':'Save name';
  dialog.showModal();
  if(removing)$('#cancel').focus();else nameField.select();
  $('form').onsubmit=async event=>{
    event.preventDefault();
    if(confirm.disabled)return;
    confirm.disabled=$('#cancel').disabled=true;
    try{
      const result=await studio(action,removing?selected:{file:selected,name:nameField.value});
      dialog.close();
      populate(result);
      if(removing){
        await run(()=>preview(current),true);
        if(sheet)message('Library copy moved to the trash.');
      }else{
        selected=library.value=result.selected;
        showName(selected);updateControls();status();
      }
    }catch(error){$('#problem').textContent=reason(error);}
    finally{confirm.disabled=$('#cancel').disabled=false;}
  };
}
$('#rename').onclick=()=>manage('rename');
$('#delete').onclick=()=>manage('delete');
$('#cancel').onclick=()=>dialog.close();
dialog.oncancel=e=>{if(confirm.disabled)e.preventDefault();};
$('#copy').onclick=async()=>{await studio('copy',brief($('textarea').value));message('Prompt copied. Attach the reference PNG with your prompt.');};
$('#save').onclick=()=>run(async()=>{if(await studio('save'))message('Reference saved. Attach it in ChatGPT.');});
$('#chat').onclick=()=>studio('chat');
$('#pause').onclick=()=>{paused=!paused;draw();};
$('#step').onclick=()=>{paused=true;index=(index+1)%states[row][1];draw();};
document.onvisibilitychange=draw;
run(async()=>{
  await original.decode();
  paintPose($('#reference canvas').getContext('2d'),original,crtLayout,0,0);
  populate(await studio('list'));
  await preview(current);
},true);
