const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const library=require('../desktop/library.cjs');

test('the packaged Thor sheet installs once without changing the active avatar',async t=>{
  const {folder,preferences,remove,rename}=setup(t);
  let saves=0;
  const install=()=>library.installThor(folder,preferences,()=>saves++);
  install();
  const file=path.join(folder,'Thor.png');
  const bytes=fs.readFileSync(file);
  assert.equal(bytes.readUInt32BE(16),1536);
  assert.equal(bytes.readUInt32BE(20),2288);
  assert.equal(bytes[25],6); // RGBA
  assert.equal(preferences.avatar,'Pet.webp');
  rename({file:'Thor.png',name:'Thunder'});
  install();
  assert.ok(!fs.existsSync(file));
  await remove('Thunder.png');
  install();
  assert.ok(!fs.existsSync(file));
  assert.equal(saves,1);
});

test('Thor respects an existing import and avoids duplicating an identical sheet',t=>{
  const {folder,list}=setup(t);
  const install=()=>library.installThor(folder,{},()=>{});
  install();
  install();
  assert.equal(list().files.length,3);
  const file=path.join(folder,'Thor.png');
  fs.writeFileSync(file,'my own avatar');
  install();
  assert.equal(fs.readFileSync(file,'utf8'),'my own avatar');
  assert.ok(list().files.includes('Thor (Puter).png'));
});

function setup(t,trashItem){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'puter-library-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const folder=path.join(root,'avatars');
  fs.mkdirSync(folder);
  const source=path.join(root,'Pet.webp');
  fs.writeFileSync(source,'source');
  fs.copyFileSync(source,path.join(folder,'Pet.webp'));
  fs.writeFileSync(path.join(folder,'Other.png'),'second');
  const preferences={avatar:'Pet.webp'};
  const api=library({
    folder,preferences,
    sheets:()=>fs.readdirSync(folder).filter(f=>/\.(png|webp)$/i.test(f)),
    choose:file=>{preferences.avatar=file;},
    trashItem:trashItem|| (async file=>fs.renameSync(file,path.join(root,'trashed')))
  });
  return {...api,folder,preferences,source};
}

test('renaming a saved avatar preserves the extension and follows the active pet',t=>{
  const {rename,source,folder}=setup(t);
  const result=rename({file:'Pet.webp',name:'  Snowball 🐾  '});
  assert.equal(result.current,'Snowball 🐾.webp');
  assert.equal(result.selected,result.current);
  assert.ok(!result.files.includes('Pet.webp'));
  assert.equal(fs.readFileSync(path.join(folder,result.current),'utf8'),'source');
  assert.equal(fs.readFileSync(source,'utf8'),'source');
  const inactive=rename({file:'Other.png',name:'other'});
  assert.equal(inactive.selected,'other.png');
  assert.equal(inactive.current,result.current);
});

test('unsafe names and collisions leave saved avatars untouched',t=>{
  const {rename,list,folder}=setup(t);
  fs.writeFileSync(path.join(folder,'Taken.webp'),'taken');
  const before=list();
  for(const name of ['',null,'  ','..','../escape','a\\b','CON','LPT2','a:b','x?','end.','a'.repeat(256),'TAKEN','Taken']){
    assert.throws(()=>rename({file:'Pet.webp',name}));
  }
  assert.deepEqual(list(),before);
  assert.equal(fs.readFileSync(path.join(folder,'Taken.webp'),'utf8'),'taken');
});

test('built-in, pending, missing, outside and non-file entries cannot be renamed or deleted',async t=>{
  const {rename,remove,folder}=setup(t);
  fs.mkdirSync(path.join(folder,'directory.png'));
  for(const file of ['',null,undefined,'gone.png','../Pet.webp','directory.png']){
    assert.throws(()=>rename({file,name:'New'}));
    await assert.rejects(remove(file));
  }
});

test('trashing saved copies preserves the original file and restores the CRT only when active',async t=>{
  const {remove,source,folder}=setup(t);
  const result=await remove('Other.png');
  assert.equal(result.current,'Pet.webp');
  assert.equal(result.selected,result.current);
  assert.deepEqual(await remove('Pet.webp'),{files:[],current:'',selected:''});
  assert.equal(fs.existsSync(path.join(folder,'Pet.webp')),false);
  assert.equal(fs.readFileSync(source,'utf8'),'source');
});

test('a failed trash operation keeps the active sheet and selection',async t=>{
  const {remove,list}=setup(t,async()=>{throw Error('Trash unavailable');});
  const before=list();
  await assert.rejects(remove('Pet.webp'),/Trash unavailable/);
  assert.deepEqual(list(),before);
});
