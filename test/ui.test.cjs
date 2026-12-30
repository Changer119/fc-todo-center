const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chromium}=require('@playwright/test')
const fs=require('node:fs')
const vm=require('node:vm')
const script=JSON.parse(fs.readFileSync('dist/Qingji.scriptable')).script
const opts=fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{}
test('桌面输入、重复提醒、完成、恢复、持久化与编辑',async t=>{
  const browser=await chromium.launch(opts)
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:560,height:650}})
  p.setDefaultTimeout(3500)
  await p.route('http://127.0.0.1/',r=>r.fulfill({path:'dist/Qingji.html',contentType:'text/html'}))
  await p.goto('http://127.0.0.1/')
  await p.fill('textarea','明天下午三点开会')
  assert.match(await p.innerText('#time'),/明天 15:00/)
  await p.click('#repeat')
  await p.getByText('每30分钟',{exact:true}).click()
  await p.focus('textarea');await p.keyboard.press('Enter')
  assert.match(await p.innerText('.meta'),/每30分钟/)
  await p.reload()
  await p.click('.check');await p.click('#finished')
  assert.equal(await p.innerText('.caption'),'明天下午三点开会')
  await p.click('.check');await p.click('#pending')
  await p.click('.more')
  await p.fill('textarea','<img src=x>完成会议记录')
  await p.click('#time')
  await p.getByText('10 分钟后',{exact:true}).click()
  await p.click('#save')
  assert.equal(await p.locator('.caption').count(),1)
  assert.equal(await p.locator('.caption img').count(),0)
  assert.match(await p.innerText('.caption'),/<img src=x>/)
  for(const width of [320,375,390,430,560]){
    await p.setViewportSize({width,height:720})
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
})
test('iPhone 导入包在模拟 Scriptable 接口下完成真实 WebView 消息往返',async t=>{
  const browser=await chromium.launch(opts)
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:390,height:780}})
  p.setDefaultTimeout(4000)
  const items=[]
  let finish,ready
  const loaded=new Promise(res=>ready=res)
  const closed=new Promise(res=>finish=res)
  class WebView{
    async loadHTML(html){await p.setContent(html);ready()}
    present(){return closed}
    evaluateJavaScript(js,cb){
      return cb?p.evaluate(()=>new Promise(resolve=>window.receive(resolve))):p.evaluate(js)
    }
  }
  class Reminder{
    static async all(){return items.slice()}
    constructor(){this.isCompleted=false}
    save(){if(!this.identifier){this.identifier='test';items.push(this)}}
  }
  const env={WebView,Reminder,Calendar:{forReminders:async()=>[{title:'轻记'}]},Script:{complete(){}}}
  const running=vm.runInNewContext('(async()=>{'+script+'})()',env)
  await loaded
  await p.waitForSelector('.empty strong:text("眼下没有待办")')
  await p.fill('textarea','明天下午三点开会')
  await p.click('#save')
  await p.waitForSelector('.task')
  assert.equal(items.length,1)
  assert.equal(items[0].dueDate.getHours(),15)
  assert.equal(items[0].calendar.title,'轻记')
  await p.click('.check')
  await p.waitForSelector('.task',{state:'detached'})
  assert.equal(items[0].isCompleted,true)
  finish()
  await running
})
test('macOS 自动化适配器模拟读写和完成',()=>{
  const items=[]
  function Reminder(props){return {id:()=>String(items.indexOf(this)),properties(){return {...this,id:this.id()}},...props}}
  const reminders=()=>items
  reminders.push=r=>items.push(r)
  const app={Reminder,lists:{whose:()=>()=>[{reminders}]}}
  const env={Application:()=>app}
  vm.runInNewContext(['notes','mac'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n'),env)
  const [row]=env.operate({op:'put',title:'回复消息',repeat:15,due:Date.now()+1800000})
  assert.equal(row.repeat,15)
  assert.equal(row.title,'回复消息')
  assert.equal(env.operate({op:'toggle',id:row.id,done:true})[0].done,true)
})
