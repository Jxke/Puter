import {states,customPose,measureSheet,paintPose} from './sprites.js';
// Use source rectangles so downscaling cannot sample the next pose.
export function mountAvatar(pet,canvas,api){
  const context=canvas.getContext('2d');

  // Bundled CRT frames are already registered in transparent 192 × 208 cells.
  const flail=new Image();
  flail.src='../public/puter-flail.png';
  const original=new Image();
  original.src='../public/puter-motion.png';
  const idleSheet=new Image();
  idleSheet.src='../public/puter-idles.png';
  const vertical=new Image();
  vertical.src='../public/puter-look.png';
  let verticalReady=false,direction='';
  vertical.decode().then(()=>{verticalReady=true;draw();}).catch(()=>console.warn('Vertical poses unavailable'));
  let idleReady=false,pose='',sequence='',step=0,peeked=false;
  idleSheet.decode().then(()=>{idleReady=true;draw();}).catch(()=>console.warn('Idle poses unavailable'));
  const clips={
    sleep:[[1,200],[2,240],[3,260],[4,340],[5,0]],
    wake:[[4,85],[3,85],[2,75],[1,75],[0,150]],
    curious:[[1,95],[2,240],[3,180],[4,650],[3,110],[2,150],[1,85],[0,120]]
  };
  api.onIdlePose(value=>{
    pose=value;
    if(typeof pose==='number')sequence='';
    peeked=false;
    if(sequence==='curious'){
      if(!pose||pose==='sleep')sequence='';
      else {direction=pose;step=0;peeked=true;}
    }
    draw();
  });
  let ready=false;
  original.decode().then(()=>{ready=true;draw();}).catch(()=>console.warn('Using fallback CRT'));
  let image=null,layout,token=0,timer,row=-1,frame=0;
  function draw(){
    clearTimeout(timer);
    if(document.hidden)return;
    const d=pet.dataset;
    const still=d.motion==='off';
    const heldPose=d.gesture==='held'||d.gesture==='dragging';
    const grabbing=heldPose||d.gesture==='press';
    if(image){
      const [target,fixed]=customPose(d,pose,image.height===2288);
      canvas.hidden=false;d.custom='true';canvas.classList.remove('original');
      sequence='';
      if(row!==target||fixed!==undefined){row=target;frame=0;}
      paintPose(context,image,layout,row,fixed??frame);
      if(fixed===undefined){
        frame=(frame+1)%states[row][1];
        timer=setTimeout(draw,states[row][2]);
      }
      return;
    }
    if(!still&&grabbing&&ready&&d.mood==='normal'){
      canvas.hidden=false;pet.dataset.custom='true';canvas.classList.add('original');
      sequence='';row=-1;
      context.clearRect(0,0,192,208);
      if(heldPose&&flail.naturalWidth)context.drawImage(flail,600,0,200,180,-9,23,200,180);
      else context.drawImage(original,0,0,192,208,0,0,192,208);
      return;
    }
    if(!still&&d.flight&&ready&&d.mood==='normal'){
      const [side,phase]=d.flight.split('-');
      const index={rise:1,float:2,fall:3,land:4}[phase];
      canvas.hidden=false;pet.dataset.custom='true';canvas.classList.add('original');
      sequence='';row=-1;
      context.clearRect(0,0,192,208);
      context.save();
      if(side==='right')context.setTransform(-1,0,0,1,phase.startsWith('flail')?184:170,0);
      if(phase.startsWith('flail')&&flail.naturalWidth){
        const i=Number(phase.at(-1));
        // Register each pose by the CRT centre, independent of the glove positions.
        context.drawImage(flail,i*200,0,200,180,[-12,-9,-8,-9][i],28,200,180);
      }else{
        const pose=index??2;
        context.drawImage(original,pose*192,832,192,208,0,[0,9,24,14,0][pose],192,208);
      }
      context.restore();
      return;
    }
    const next=still||grabbing?0:d.celebrate==='jump'?4:d.celebrate==='wave'?3:d.walking==='true'?(d.walkDirection==='left'?2:1):
      ({queued:6,sending:7,attention:5,completed:4}[d.activity]??0);
    const useOriginal=ready&&(d.mood==='normal'||!!d.celebrate);
    const showCanvas=Boolean(useOriginal);
    canvas.hidden=!showCanvas;
    pet.dataset.custom=String(showCanvas);
    canvas.classList.toggle('original',Boolean(useOriginal));
    const eligible=useOriginal&&idleReady&&typeof pose==='string'&&!still&&next===0&&!grabbing&&d.preview!=='true';
    if(!eligible)sequence='';
    else if(pose==='sleep'&&sequence!=='sleep'){
      sequence='sleep';step=0;
    }else if(sequence==='sleep'&&pose!=='sleep'){
      sequence='wake';step=4-step;
    }else if(!sequence&&pose&&pose!=='sleep'&&!peeked){
      sequence='curious';direction=pose;step=0;peeked=true;
    }
    if(sequence){
      const clip=clips[sequence];
      if(step<clip.length){
        const [index,delay]=clip[step];
        row=-1;
        context.clearRect(0,0,192,208);
        const looking=sequence==='curious';
        const tilt=direction.split('-')[0];
        const pitch=looking&&verticalReady&&index>=3&&(tilt==='up'||tilt==='down');
        const column=pitch?index-3+(tilt==='down'?2:0):index;
        context.save();
        // Reflect around the shoe midpoint, not the wider transparent canvas.
        if(looking&&direction.endsWith('right')&&index>=2)context.setTransform(-1,0,0,1,170,0);
        context.drawImage(pitch?vertical:idleSheet,column*192,looking&&!pitch?208:0,192,208,0,0,192,208);
        context.restore();
        if(delay)timer=setTimeout(()=>{step++;draw();},delay);
        return;
      }
      sequence='';
    }
    if(!showCanvas){row=-1;return;}
    if(next!==row||still){row=next;frame=0;}
    context.clearRect(0,0,192,208);
    context.drawImage(original,192*frame,208*row,192,208,0,0,192,208);
    frame=(frame+1)%states[row][1];
    if(!still)timer=setTimeout(draw,useOriginal&&row===0?(frame===0?2750:frame===4?90:155):states[row][2]);
  }
  api.onAvatar(async source=>{
    const current=++token;
    pose='';sequence='';
    let next=null;
    if(source){
      next=new Image();
      next.src=source;
      try{await next.decode();}catch{next=null;}
      if(next?.width!==1536||![1872,2288].includes(next.height))next=null;
    }
    if(token!==current)return;
    // Existing library sheets may predate strict import validation.
    layout=next?measureSheet(next,false):null;
    canvas.width=next?300:192;
    canvas.height=next?300:208;
    image=next;row=-1;sequence='';
    draw();
  });
  new MutationObserver(changes=>{
    if(changes.some(c=>pet.getAttribute(c.attributeName)!==c.oldValue))draw();
  }).observe(pet,{attributeOldValue:true,attributeFilter:['data-gesture','data-flight','data-preview','data-celebrate','data-motion','data-walking','data-walk-direction','data-activity','data-working','data-hover','data-mood']});
  document.addEventListener('visibilitychange',draw);
}
