const {BrowserWindow,ipcMain,dialog,clipboard,shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs');

module.exports=function studio({folder,choose,sheets,preferences,readDimensions}){
  let win,pending;
  const reference=path.join(__dirname,'../public/puter-motion.png');
  const {list,savedPath,rename,remove}=require('./library.cjs')({
    folder,choose,sheets,preferences,trashItem:file=>shell.trashItem(file)
  });
  function read(file){
    if(fs.statSync(file).size>20*1024*1024)throw Error('Choose a sheet up to 20 MiB.');
    const bytes=fs.readFileSync(file);
    const [w,h]=readDimensions(bytes);
    if(w!==1536||![1872,2288].includes(h))throw Error(`Got ${w} × ${h}. Expected 1536 × 2288 or 1536 × 1872.`);
    return bytes;
  }
  ipcMain.handle('avatar-studio',async(event,action,value)=>{
    if(!win||event.sender!==win.webContents)throw Error('Unknown window');
    switch(action){
      case 'list':return list();
      case 'rename':return rename(value);
      case 'delete':return remove(value);
      case 'copy':clipboard.writeText(value);return;
      case 'chat':return shell.openExternal('https://chatgpt.com/');
      case 'save':{
        const {filePath}=await dialog.showSaveDialog(win,{defaultPath:'Puter-reference.png',filters:[{name:'PNG',extensions:['png']}]});
        if(filePath)fs.copyFileSync(reference,filePath);
        return Boolean(filePath);
      }
      case 'preview':{
        pending=null;
        if(value==='')return {name:'',src:'../public/puter-motion.png'};
        let file;
        if(value===null){
          const {filePaths}=await dialog.showOpenDialog(win,{filters:[{name:'Pet sheet',extensions:['png','webp']}]});
          if(!filePaths.length)return null;
          file=filePaths[0];
        }else{
          file=savedPath(value);
        }
        const name=path.basename(file);
        if(!/\.(png|webp)$/i.test(name))throw Error('Choose a PNG or WebP.');
        const bytes=read(file);
        if(value===null)pending={bytes,name};
        return {name,src:'data:image/'+path.extname(name).slice(1).toLowerCase()+';base64,'+bytes.toString('base64')};
      }
      case 'apply':{
        if(value===null){
          if(!pending)throw Error('Import the sheet again.');
          const {name,bytes}=pending;
          const parsed=path.parse(name);
          value=name;
          for(let i=2;fs.existsSync(path.join(folder,value));i++){
            if(readFileEqual(path.join(folder,value),bytes))break;
            value=parsed.name+' '+i+parsed.ext;
          }
          if(!fs.existsSync(path.join(folder,value)))fs.writeFileSync(path.join(folder,value),bytes,{flag:'wx'});
          pending=null;
        }
        if(value!=='')savedPath(value);
        choose(value||null);
        return list();
      }
    }
  });
  function readFileEqual(file,bytes){
    return fs.statSync(file).size===bytes.length&&fs.readFileSync(file).equals(bytes);
  }
  function reveal(){
    if(!win||win.isDestroyed())return;
    if(win.isMinimized())win.restore();
    win.show();
    // A Windows launcher may override the first ShowWindow call with SW_HIDE.
    if(!win.isVisible())win.show();
    win.focus();
  }
  return function open(){
    if(win){reveal();return;}
    win=new BrowserWindow({title:'Puter · Avatar Studio',show:false,width:810,height:610,minWidth:740,minHeight:570,
      icon:path.join(__dirname,'../public',process.platform==='win32'?'puter-app.ico':'puter-favicon.png'),
      backgroundColor:'#161616',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'studio-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
    win.setMenu(null);
    win.once('ready-to-show',reveal);
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    win.on('closed',()=>{win=null;pending=null;});
    win.loadFile(path.join(__dirname,'studio.html'));
  };
};
