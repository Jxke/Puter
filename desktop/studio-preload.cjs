const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('studio',(action,value)=>ipcRenderer.invoke('avatar-studio',action,value));
