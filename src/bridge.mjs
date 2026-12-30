import {createRequire} from 'node:module';
const {version}=createRequire(import.meta.url)('../package.json');
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync,readdirSync,statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EventEmitter } from 'node:events';

export class Bridge extends EventEmitter {
  pending = new Map(); seq = 0; ready = false;
  async connect() {
    const entry = process.env.CODEX_JS || path.join(process.env.APPDATA || '', 'npm/node_modules/@openai/codex/bin/codex.js');
    const desktopDir=path.join(process.env.LOCALAPPDATA||'', 'OpenAI/Codex/bin');
    const bundled=existsSync(desktopDir)?readdirSync(desktopDir).map(d=>path.join(desktopDir,d,'codex.exe')).filter(p=>existsSync(p)).sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs)[0]:null;
    const macBin=process.platform==='darwin'&&[
      '/Applications/Codex.app/Contents/Resources/codex',
      '/Applications/ChatGPT.app/Contents/Resources/codex',
      path.join(os.homedir(),'Applications/Codex.app/Contents/Resources/codex'),
      '/opt/homebrew/bin/codex','/usr/local/bin/codex',path.join(os.homedir(),'.local/bin/codex')
    ].find(file=>existsSync(file));
    const executable=process.env.CODEX_BIN||(!process.env.CODEX_JS&&(bundled||macBin));
    this.child = executable ? spawn(executable,['app-server'],{windowsHide:true,stdio:['pipe','pipe','pipe']}) : existsSync(entry) ? spawn(process.execPath, [entry, 'app-server'], { windowsHide:true, stdio:['pipe','pipe','pipe'] }) : spawn('codex', ['app-server'], { windowsHide:true, stdio:['pipe','pipe','pipe'] });
    this.child.stderr.on('data', () => {});
    this.child.on('error', e => this.disconnect(e.message));
    this.child.on('exit', () => this.disconnect('Codex disconnected. Restart Puter to reconnect.'));
    createInterface({ input:this.child.stdout }).on('line', line => {
      let msg; try { msg = JSON.parse(line); } catch { return; }
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id); clearTimeout(p.timer);
        if(msg.error){const error=new Error(msg.error.message);error.remote=true;error.code=msg.error.code;p.reject(error);}else p.resolve(msg.result);
      } else if (msg.id !== undefined && msg.method) {
        // This prototype never grants unattended elevated permissions.
        this.child.stdin.write(JSON.stringify({id:msg.id,error:{code:-32601,message:'Puter cannot approve actions; use Codex directly.'}})+'\n');
        this.emit('approval', msg.params);
      } else this.emit('notification', msg);
    });
    await this.call('initialize', {clientInfo:{name:'puter_companion',title:'Puter',version}});
    this.child.stdin.write(JSON.stringify({method:'initialized',params:{}})+'\n');
    this.ready = true;
  }
  disconnect(message) {
    this.ready = false;
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error(message)); }
    this.pending.clear(); this.emit('disconnected', message);
  }
  call(method, params = {}) {
    return new Promise((resolve,reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => {this.pending.delete(id); reject(new Error(`Codex timed out: ${method}`));}, 45000);
      this.pending.set(id,{resolve,reject,timer});
      this.child.stdin.write(JSON.stringify({id,method,params})+'\n', e => { if(e){ clearTimeout(timer); this.pending.delete(id); reject(e); } });
    });
  }
  close() { this.child?.kill(); }
}
