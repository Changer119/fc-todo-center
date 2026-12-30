const $ = s => document.querySelector(s)
const paths={
  settings:'M9 3h6l.6 2.7 2 1.2 2.6-.7 2 4.2-2 1.8v1.3l1.6 1.8-2.4 3.9-2.4-.7-1.9 1.1-.6 2.4h-5L9 19.4l-2-1.2-2.5.6-2.4-4L4 13v-2L2.2 9l2.4-3.8 2.5.9L9 5z M15.5 12a3.5 3.5 0 1 0-7 0a3.5 3.5 0 1 0 7 0',
  refresh:'M20 10A8 8 0 1 0 19 16M20 4v6h-6',
  up:'M12 20V4M5 11l7-7 7 7',
  repeat:'M3 11V9a3 3 0 0 1 3-3h14l-3-3m3 3-3 3M21 13v2a3 3 0 0 1-3 3H4l3 3m-3-3 3-3',
  sort:'M4 6h16M4 12h11M4 18h6',
  cloud:'M6 19a5 5 0 0 1-1-9.9A7 7 0 0 1 18.5 8 5.6 5.6 0 0 1 18 19Z',
  spark:'M10 3Q11 11 18 12Q11 13 10 21Q9 13 2 12Q9 11 10 3M19 2v6m-3-3h6',
  close:'M6 6l12 12M6 18L18 6',
  circle:'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 1 1 19 0',
  tick:'M8 12l3 3 5-6',
  clock:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v5l3 2',
  sprout:'M12 21v-7Q12 4 22 4Q22 14 12 14Q12 7 2 7Q2 16 12 16M6 21h12',
  edit:'M5 15L16 4q1-1 2 0l2 2q1 1 0 2L9 19l-5 1zM14 6l4 4'
}
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="'+(name==='sprout'?1.3:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
const mac=!!window.desktop, ios=!!window.phone, demo=!mac&&!ios
const host=window.desktop||window.phone
document.body.classList.toggle('mac',mac)
const {recommend,delta,at,intervals,validate}=Qingji
const input=$('#title')
let rows=[], done=false, ascending=true, editing=null, custom=null, repeat=0, busy=false, loaded=false
let toastTimer
function toast(msg){
  $('#toast').textContent=msg
  $('#toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2300)
}
const pad=n=>String(n).padStart(2,'0')
function when(t) {
  if(!t)return '未设置时间'
  const d=new Date(t), now=new Date()
  const label=['今天','明天','后天'].find((_,i)=>at(now,i,0)===at(d,0,0))
  return (label||((d.getMonth()+1)+'月'+d.getDate()+'日'))+' '+pad(d.getHours())+':'+pad(d.getMinutes())
}
const interval=n=>!n?'仅一次':'每'+(n===1440?'天':n>=60?n/60+'小时':n+'分钟')
function update() {
  const now=new Date()
  $('#date').textContent=(now.getMonth()+1)+' 月 '+now.getDate()+' 日  ·  星期'+'日一二三四五六'[now.getDay()]
  const auto=recommend(input.value,now)
  $('#time span').textContent=custom?when(custom):auto.source+' '+when(auto.due)
  $('#repeat span').textContent=interval(repeat)
  $('#repeat').classList.toggle('on',!!repeat)
  $('#editing').hidden=!editing
}
function draw() {
  update()
  $('#pending b').textContent=rows.filter(r=>!r.done).length
  $('#pending').classList.toggle('selected',!done)
  $('#finished').classList.toggle('selected',done)
  const box=$('#tasks')
  box.replaceChildren()
  const visible=rows.filter(r=>r.done===done).sort((a,b)=>((a.due||Infinity)-(b.due||Infinity))*(ascending?1:-1))
  if(!visible.length) {
    const empty=document.createElement('div')
    empty.className='empty'
    empty.innerHTML=icon('sprout')+'<strong></strong><span></span>'
    empty.querySelector('strong').textContent=!loaded?'等待连接清单':done?'还没有已完成的待办':'眼下没有待办'
    empty.querySelector('span').textContent=!loaded?'连接后可以在这里查看待办':done?'勾选完成后，会收在这里':'有新想法，随手记下来吧'
    box.append(empty)
  }
  for(const r of visible) {
    const item=document.createElement('div')
    item.className='task'+(done?' done':'')
    const check=document.createElement('button')
    check.className='check'
    check.setAttribute('aria-label',done?'恢复待办':'标为完成')
    check.innerHTML=icon('circle') 
    if(done) check.querySelector('path').setAttribute('d',paths.circle+paths.tick)
    check.onclick=async()=>{
      if(await send({op:'toggle',id:r.id,done:!r.done})){
        if(editing===r.id) reset()
        toast(r.done?'已恢复':'已完成')
      }
    }
    const details=document.createElement(done?'div':'button')
    details.className='details'
    const late=!done&&r.due&&r.due<Date.now()
    details.innerHTML='<div class="caption"></div><div class="meta'+(late?' overdue':'')+'">'+icon('clock')+(late?'已过期 · ':'')+when(r.due)+(r.repeat?'　'+icon('repeat')+interval(r.repeat):'')+'</div>'
    details.querySelector('.caption').textContent=r.title
    item.append(check,details)
    if(!done){
      const edit=document.createElement('button')
      edit.className='more'
      edit.setAttribute('aria-label','编辑待办')
      edit.innerHTML=icon('edit')
      details.onclick=edit.onclick=()=>{
        if(input.value.trim()&&editing!==r.id){toast('请先保存当前内容');return}
        if(r.title.length>240){toast('请在系统提醒事项中编辑长文本');return}
        editing=r.id;input.value=r.title;custom=r.due>Date.now()?r.due:null;repeat=r.repeat
        update();window.scrollTo(0,0);input.focus()
      }
      item.append(edit)
    }
    box.append(item)
  }
}
function simulate(req){
  const key='qingji.demo'
  const data=JSON.parse(localStorage.getItem(key)||'[]')
  if(req.op!=='list') {
    const r=req.id?data.find(x=>x.id===req.id):{id:crypto.randomUUID(),done:false}
    if(!r)throw Error('找不到待办，请刷新')
    if(!req.id)data.push(r)
    if(req.op==='put')Object.assign(r,{title:req.title,due:req.due,repeat:req.repeat})
    else r.done=req.done
    localStorage.setItem(key,JSON.stringify(data))
  }
  return data
}
async function send(req){
  if(busy)return false
  busy=true
  $('#save').disabled=true
  const error=$('#status')
  try {
    validate(req)
    rows=demo?simulate(req):await host.request(req)
    loaded=true
    error.hidden=true
    draw()
    return true
  }catch(e){
    error.textContent=e.message||'读取失败，请刷新'
    error.hidden=false
    if(!loaded)draw()
    return false
  }finally{busy=false;$('#save').disabled=false}
}
function reset(){
  custom=null;repeat=0;input.value='';editing=null;update()
}
$('#cancelEdit').onclick=()=>{ reset();input.focus() }
$('form').onsubmit=async e=>{
  e.preventDefault()
  if(busy){toast('正在读取清单，请稍后再试');return}
  const title=input.value.trim()
  if(!title){input.focus();toast('先写下要做的事');return}
  const due=custom||recommend(title).due
  input.readOnly=true
  const success=await send({op:'put',id:editing,title,due,repeat})
  input.readOnly=false
  if(success){
    reset();done=false;draw();toast('已保存 · '+when(due))
    if(!ios)input.focus()
  }
}
input.oninput=update
input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('form').requestSubmit()}
}
const panel=$('#panel')
function modal(title){
  input.blur()
  $('#heading').textContent=title
  panel.replaceChildren()
  $('#overlay').hidden=false
  $('#close').focus()
}
function closeModal(){if(mac)host.stopSharing();$('#overlay').hidden=true;if(!ios)input.focus()}
$('#close').onclick=closeModal
$('#overlay').onclick=e=>{if(e.target===$('#overlay'))closeModal()}
document.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){
    if(!$('#overlay').hidden)closeModal()
    else if(editing)reset()
    else if(mac)host.hide()
  }
}
function choices(items,fn){
  const box=document.createElement('div')
  box.className='choices'
  items.forEach(([title,value,on])=>{
    const btn=document.createElement('button')
    btn.textContent=title
    if(on)btn.className='on'
    btn.onclick=()=>{fn(value);update();closeModal()}
    box.append(btn)
  })
  panel.append(box)
}
$('#time').onclick=()=>{
  modal('什么时候提醒？')
  const now=new Date()
  choices([['自动推荐',null,!custom],['10 分钟后',delta(now,10)],['半小时后',delta(now,30)],['1 小时后',delta(now,60)],['2 小时后',delta(now,120)],['明早 9 点',at(now,1,9)]],value=>custom=value)
  const picker=document.createElement('input')
  picker.type='datetime-local'
  picker.setAttribute('aria-label','自定义日期和时间')
  const local=d=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
  picker.min=local(now)
  picker.value=local(new Date(custom||recommend(input.value).due))
  const ok=document.createElement('button')
  ok.className='primary';ok.textContent='使用自定义时间'
  ok.onclick=()=>{
    const due=+new Date(picker.value)
    if(!(due>Date.now()&&due<Date.now()+366*86400000)){toast('请选择一年内的未来时间');return}
    custom=due;closeModal();update()
  }
  panel.append(picker,ok)
}
$('#repeat').onclick=()=>{
  modal('未完成时，再次提醒')
  choices(intervals.map(n=>[interval(n),n,n===repeat]),n=>repeat=n)
  panel.insertAdjacentHTML('beforeend','<p>首次提醒由系统「提醒事项」负责。之后仅在 Mac 版轻记运行时，在 Mac 上按间隔通知。完成后停止。</p>')
}
$('#settings').onclick=()=>{
  modal('轻记设置')
  panel.innerHTML=demo?'<p>本地试用版只保存在当前浏览器，不会发送通知或同步。安装轻记后，使用 iCloud「提醒事项」。</p>':'<p>在系统「提醒事项」的 iCloud 账户下新建名为「轻记」的清单，两台设备登录同一 Apple 账户并开启同步。请允许提醒事项发送通知。</p>'
  if(mac){
    panel.insertAdjacentHTML('beforeend','<p>全局唤醒　'+host.hotkey+'<br>保存　回车　 · 　收起　Esc</p><button class="secondary" id="login"></button><button class="primary" id="install">扫码添加到 iPhone</button>')
    const btn=$('#login')
    const label=on=>btn.textContent=on?'关闭登录时启动':'登录时自动启动'
    host.login().then(label)
    btn.onclick=()=>host.login(true).then(label)
    $('#install').onclick=()=>{
      modal('在 iPhone 上使用轻记')
      panel.innerHTML='<p>1. 用 iPhone 相机扫码安装免费 App Scriptable，打开一次。</p><img alt="Scriptable App Store 二维码" src="QR_SRC"><p>2. 两台设备连接同一可信 Wi-Fi，生成轻记下载码。也可直接复制到 iCloud Drive。</p><button class="primary" id="share">生成轻记下载码</button><button class="secondary" id="copy">复制脚本到 iCloud Drive</button><p id="feedback"></p>'
      $('#share').onclick=async()=>{
        $('#share').disabled=true
        const result=await host.share()
        if($('#overlay').hidden||!$('#share')){host.stopSharing();return}
        $('#share').disabled=false
        if(result.error){$('#feedback').textContent=result.error;return}
        modal('扫码下载轻记')
        panel.innerHTML='<img alt="轻记下载二维码"><p>用 iPhone 相机扫码，在 Safari 下载 Qingji.scriptable。打开下载文件，选择用 Scriptable 打开并添加，点「轻记」运行。</p><p>仅在可信网络使用。下载码 5 分钟内有效，关闭本页即失效。下载内容不含待办。</p>'
        panel.querySelector('img').src=result.code
      }
      $('#copy').onclick=async()=>$('#feedback').textContent=await host.install()
    }
  }
  panel.insertAdjacentHTML('beforeend','<p>轻记 0.1 · 时间建议在设备上计算。提醒时间可手动修改，点待办可编辑。</p>')
}
$('#pending').onclick=()=>{done=false;draw()}
$('#finished').onclick=()=>{done=true;draw()}
$('#order').onclick=()=>{ascending=!ascending;$('#order span').textContent=ascending?'按提醒时间':'时间倒序';draw()}
const refresh=()=>send({op:'list'})
$('#refresh').onclick=async()=>{if(await refresh())toast('清单已刷新')}
$('#source').textContent=demo?'本地试用 · 不同步、不通知':'提醒事项 · 轻记'
if(mac){
  $('#keys').textContent=host.hotkey+' 唤醒'
  host.onDismiss(()=>$('#overlay').hidden=true)
  host.onWake(()=>{input.focus();refresh()})
}
if(!ios)input.focus()
draw();refresh()
setInterval(()=>{if(!document.hidden){update();if(loaded)refresh()}},30000)
