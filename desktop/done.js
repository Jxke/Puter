let fade;
window.puter.onDone(({title,body,progress,duration=6200,pillWidth=90,offset=0,reduced=false})=>{
  document.body.style.setProperty('--w',pillWidth+'px');
  document.body.style.setProperty('--dx',offset+'px');
  document.body.classList.toggle('reduced',reduced);
  document.querySelector('svg').style.display=progress?'none':'';
  document.body.classList.toggle('progress',!!progress);
  document.querySelector('strong').textContent=title;
  document.querySelector('div').textContent=body;
  clearTimeout(fade);
  document.body.classList.add('visible');
  fade=setTimeout(()=>document.body.classList.remove('visible'),duration);
});
