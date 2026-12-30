const {ipcRenderer,contextBridge}=require('electron')
contextBridge.exposeInMainWorld('desktop',{
  hotkey:process.argv.find(x=>x.startsWith('--qingji-key=')).split('=')[1],
  request:async req=>{
    const result=await ipcRenderer.invoke('operate',req)
    if(result.error)throw Error(result.error)
    return result.rows
  },
  hide:()=>ipcRenderer.send('hide'),
  login:toggle=>ipcRenderer.invoke('login',toggle),
  share:()=>ipcRenderer.invoke('share'),
  stopSharing:()=>ipcRenderer.send('stopSharing'),
  install:()=>ipcRenderer.invoke('install'),
  onDismiss:fn=>ipcRenderer.on('dismiss',()=>fn()),
  onWake:fn=>ipcRenderer.on('wake',()=>fn())
})
