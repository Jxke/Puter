function velocity(samples,now){
  const last=samples.at(-1);
  const first=samples.find(s=>now-s.t<=110);
  if(!first||now-last.t>85)return {vx:0,vy:0};
  const dt=Math.max(24,now-first.t);
  const speed=d=>Math.max(-2500,Math.min(2500,d*1000/dt));
  return {vx:speed(last.x-first.x),vy:speed(last.y-first.y)};
}
function advance(s,a,dt){
  const right=a.x+a.width-s.width,floor=a.y+a.height-s.height;
  s.vy+=3400*dt;
  s.x+=s.vx*dt;s.y+=s.vy*dt;
  if(s.x<a.x||s.x>right){
    s.x=Math.max(a.x,Math.min(right,s.x));s.vx*=-.55;
  }
  if(s.y<a.y){s.y=a.y;s.vy=Math.abs(s.vy)*.38;}
  if(s.y>=floor){
    s.y=floor;
    if(s.vy<320)return 'rest';
    s.vy*=-.33;s.vx*=.56;
    return 'bounce';
  }
  return 'air';
}
function flightPhase(s,state,elapsed){
  if(state==='rest')return 'land';
  if(state==='air'&&elapsed>=350)return 'flail'+(Math.floor((elapsed-350)/105)%4);
  return s.vy<-350?'rise':s.vy>350?'fall':'float';
}
module.exports={velocity,advance,flightPhase};
