const {app,BrowserWindow,ipcMain,globalShortcut,Menu,Notification}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process')
const {validate,followups}=require('./core.js')
const load=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
const jxa=load('notes.js')+'\n'+load('mac.js')
const dist=path.join(__dirname,'../dist')
const isMac=process.platform==='darwin'
let win,quitting=false
function wake(){
  if(!win||win.isDestroyed())return
  if(win.isMinimized())win.restore()
  win.show()
  win.focus()
  win.webContents.send('wake')
}
function run(req){
  validate(req)
  return new Promise((resolve,reject)=>{
    if(!isMac)return reject(Error('请在 macOS 上连接系统「提醒事项」。'))
    const child=spawn('/usr/bin/osascript',['-l','JavaScript','-'],{timeout:60000})
    let out='',err=''
    child.stdout.setEncoding('utf8').on('data',s=>out+=s)
    child.stderr.setEncoding('utf8').on('data',s=>err+=s)
    child.on('error',reject)
    child.stdin.on('error',reject)
    child.on('close',code=>{
      if(code===0){
        try{return resolve(JSON.parse(out))}catch{}
      }
      if(err.includes('同名清单'))return reject(Error('请在「提醒事项」的 iCloud 下新建名为「轻记」的清单，确保没有同名清单，然后刷新。'))
      if(err.includes('已移走'))return reject(Error('这条待办已移走，请刷新。'))
      reject(Error('无法访问清单。请检查系统设置 → 隐私与安全性 → 自动化，允许轻记控制「提醒事项」后刷新。'+(err.match(/\(-\d+\)/)?.[0]||'')))
    })
    child.stdin.end(jxa+'\nfunction run(){return JSON.stringify(operate('+JSON.stringify(req)+'))}\n')
  })
}
let queue=Promise.resolve()
function request(q){
  const work=queue.then(()=>run(q))
  queue=work.catch(()=>{})
  return work
}
const sent=new Map()
let monitoring=false,polling=false
async function poll(){
  if(!monitoring||polling)return
  polling=true
  try{
    const rows=await request({op:'list'})
    for(const item of followups(rows,Date.now(),sent)){
      const note=new Notification({title:'轻记 · 还没完成',body:item.title})
      note.on('click',wake)
      note.show()
    }
  }catch{ /* A transient Reminders error should not permanently stop follow-ups. */ }
  finally{polling=false}
}
ipcMain.handle('operate',async (_,req)=>{
  try{
    const rows=await request(req)
    monitoring=true
    if(rows===null)return {error:'已写入，请刷新清单。'}
    return {rows}
  }catch(e){return {error:e.message}}
})
ipcMain.on('hide',()=>win.hide())
ipcMain.handle('login',(_,toggle)=>{
  if(!isMac)return false
  if(toggle===true)app.setLoginItemSettings({openAtLogin:!app.getLoginItemSettings().openAtLogin})
  return app.getLoginItemSettings().openAtLogin
})
let sharing,starting=false
function stopSharing(){sharing?.stop();sharing=null}
app.on('before-quit',stopSharing)
ipcMain.on('stopSharing',stopSharing)
ipcMain.handle('share',async()=>{
  if(starting)return {error:'正在生成，请稍候。'}
  starting=true
  stopSharing()
  try{
    const {share}=require('./share.cjs')
    sharing=await share(fs.readFileSync(path.join(dist,'Qingji.scriptable')))
    return {code:sharing.code}
  }catch{
    return {error:'无法生成下载码。请检查私人 Wi-Fi 及本地网络权限，或使用 iCloud Drive。'}
  }finally{starting=false}
})
ipcMain.handle('install',async()=>{
  try{
    const root=path.join(os.homedir(),'Library','Mobile Documents')
    const dir=(await fs.promises.readdir(root)).find(s=>/^iCloud~dk~simonbs~Scriptable$/i.test(s))
    if(!dir)return '未找到 Scriptable 文件夹。请先在手机打开 Scriptable 并开启 iCloud Drive，同步后重试。'
    await fs.promises.copyFile(path.join(dist,'Qingji.js'),path.join(root,dir,'Documents','轻记.js'),fs.constants.COPYFILE_EXCL)
    return '已复制。等 iCloud 同步后，在手机 Scriptable 中点「轻记」。'
  }catch(e){
    return e.code==='EEXIST'?'已存在「轻记.js」，未覆盖。':'复制失败。也可手动导入 Qingji.scriptable 文件。'
  }
})
if(!app.requestSingleInstanceLock())app.quit()
else {
  app.on('second-instance',wake)
  app.on('activate',wake)
  app.on('before-quit',()=>quitting=true)
  app.on('will-quit',()=>globalShortcut.unregisterAll())
  app.whenReady().then(()=>{
    const shortcut=['K','J'].find(k=>globalShortcut.register('CommandOrControl+Shift+'+k,wake))
    const label=shortcut?'⇧⌘'+shortcut:'快捷键被占用'
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label:'轻记',submenu:[{label:'显示轻记',click:wake},{role:'hide'},{role:'quit'}]},
      {label:'编辑',submenu:['undo','redo','cut','copy','paste','selectAll'].map(role=>({role}))}
    ]))
    win=new BrowserWindow({
      width:560,height:650,minWidth:380,minHeight:480,show:false,title:'轻记',
      backgroundColor:'#fafbf7',titleBarStyle:'hiddenInset',trafficLightPosition:{x:16,y:26},
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
        nodeIntegration:false,additionalArguments:['--qingji-key='+label]}
    })
    if(isMac)win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true})
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',e=>e.preventDefault())
    win.on('hide',()=>{stopSharing();win.webContents.send('dismiss')})
    win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}})
    win.once('ready-to-show',wake)
    win.loadFile(path.join(dist,'Qingji.html'))
    if(isMac)setInterval(poll,30000)
  })
}
