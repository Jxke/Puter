const fs=require('node:fs');
const path=require('node:path');

// Install once per profile. Renaming or removing Thor must survive a restart.
function installThor(folder,preferences,save){
  if(preferences.thorInstalled)return;
  const source=path.join(__dirname,'skins','Thor.png');
  const files=fs.readdirSync(folder);
  const exists=name=>files.some(file=>file.toLowerCase()===name.toLowerCase());
  let name='Thor.png';
  const existing=files.find(file=>file.toLowerCase()==='thor.png');
  if(existing){
    const target=path.join(folder,existing);
    const stat=fs.lstatSync(target);
    if(stat.isFile()&&stat.size===fs.statSync(source).size&&fs.readFileSync(target).equals(fs.readFileSync(source))){
      name=null;
    }else{
      name='Thor (Puter).png';
      for(let i=2;exists(name);i++)name='Thor (Puter '+i+').png';
    }
  }
  if(name)fs.copyFileSync(source,path.join(folder,name),fs.constants.COPYFILE_EXCL);
  preferences.thorInstalled=true;
  save();
}

// Only saved, regular files can be managed. The original and pending previews
// have no library filename and never become filesystem targets.
module.exports=function library({folder,choose,sheets,preferences,trashItem}){
  function list(){
    const files=sheets();
    return {files,current:files.includes(preferences.avatar)?preferences.avatar:''};
  }
  function savedPath(file){
    if(typeof file!=='string'||path.basename(file)!==file||!/\.(png|webp)$/i.test(file)||!sheets().includes(file)){
      throw Error('Choose a saved avatar.');
    }
    const source=path.join(folder,file);
    if(!fs.lstatSync(source).isFile())throw Error('Choose a saved avatar file.');
    return source;
  }
  function rename({file,name}={}){
    const source=savedPath(file);
    const ext=path.extname(file);
    const stem=typeof name==='string'?name.trim():'';
    if(!stem||/[<>:"/\\|?*\x00-\x1f]|\.$/.test(stem)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(stem)){
      throw Error('Enter a valid avatar name without path or reserved characters.');
    }
    const selected=stem+ext;
    if(Buffer.byteLength(selected)>255)throw Error('Choose a shorter avatar name.');
    if(selected!==file){
      const key=s=>s.normalize().toLowerCase();
      if(sheets().some(other=>other!==file&&key(other)===key(selected))){
        throw Error('An avatar with that filename already exists.');
      }
      fs.renameSync(source,path.join(folder,selected));
      if(preferences.avatar===file)choose(selected);
    }
    return {...list(),selected};
  }
  async function remove(file){
    const source=savedPath(file);
    await trashItem(source);
    if(preferences.avatar===file)choose(null);
    const result=list();
    return {...result,selected:result.current};
  }
  return {list,savedPath,rename,remove};
};
module.exports.installThor=installThor;
