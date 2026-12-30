const {test}=require('node:test')
const assert=require('node:assert/strict')
const {recommend,followups,validate,at,delta}=require('../src/core.js')
const fs=require('node:fs')
const vm=require('node:vm')
const {PNG}=require('pngjs')
const jsQR=require('jsqr')
const {share,lanAddress}=require('../src/share.cjs')
const now=new Date(2026,0,31,11,0)
test('中文相对时间优先于模型',()=>{
  for (const [phrase,minutes] of [['半小时后',30],['两小时后',120],['十五分钟后',15],['1个小时半后',90],['10分钟后',10],['3天后',4320]])
    assert.equal(recommend(phrase+'买水果',now).due,delta(now,minutes))
})
test('跨月和 24 小时制',()=>{
  for(const [s,d,h,m] of [['明天下午三点半',1,15,30],['后天 19:05',2,19,5],['今晚八点',0,20,0],['明早',1,9,0],['明天中午十二点',1,12,0],['下午两点十分',0,14,10],['9:30',1,9,30]])
    assert.equal(recommend(s+'开会',now).due,at(now,d,h,m),s)
})
test('本地模型区分场景，陌生事项使用一小时',()=>{
  for(const [title,n] of [['记得关火',10],['给妈妈回电话',30],['修改方案',120],['绘画',60]])
    assert.equal(recommend(title,now).due,delta(now,n))
  assert.equal(recommend('去买牛奶',now).due,at(now,0,18,30))
  assert.equal(recommend('预约体检',now).due,at(now,1,9))
})
test('无效写入被拒绝',()=>{
  const base={op:'put',due:Date.now()+600000,repeat:15,title:'买水果'}
  validate(base)
  for(const wrong of [{title:' '},{due:1},{op:'delete'},{repeat:1},{id:[]}]){
    assert.throws(()=>validate({...base,...wrong}))
  }
})
test('循环提醒间隔去重，休眠不补发多条，完成后停止',()=>{
  const sent=new Map()
  const r={id:'a',due:+now,repeat:15,done:false}
  const count=n=>followups([r,{...r,id:'b',repeat:0}],delta(now,n),sent).length
  assert.deepEqual([0,14,15,16,30,130].map(count),[0,0,1,0,1,1])
  r.done=true
  assert.equal(count(150),0)
  assert.equal(sent.size,0)
})
test('只选择唯一轻记清单，保留既有备注',()=>{
  const ctx={}
  vm.runInNewContext(fs.readFileSync('src/notes.js','utf8'),ctx)
  assert.throws(()=>ctx.oneList([]))
  assert.throws(()=>ctx.oneList([{},{}]))
  const notes=ctx.writeInterval('原始备注',30)
  assert.equal(ctx.readInterval(notes),30)
  assert.equal(ctx.writeInterval(notes,0),'原始备注')
})
function decode(data){
  const {data:p,width,height}=PNG.sync.read(data)
  return jsQR(p,width,height).data
}
test('安装码指向 Scriptable 的 App Store 页面',()=>{
  assert.equal(decode(fs.readFileSync('dist/Scriptable.png')),'https://apps.apple.com/app/id1405459188')
})
test('局域网码只提供安装文件，关闭后不可访问',async t=>{
  assert.equal(lanAddress({en0:[{family:'IPv4',address:'192.168.3.2'}]}),'192.168.3.2')
  const file=fs.readFileSync('dist/Qingji.scriptable')
  const {stop,code}=await share(file,'127.0.0.1')
  t.after(stop)
  const url=decode(Buffer.from(code.split(',')[1],'base64'))
  const resp=await fetch(url)
  assert.match(resp.headers.get('content-disposition'),/Qingji.scriptable/)
  assert.deepEqual(Buffer.from(await resp.arrayBuffer()),file)
  assert.equal((await fetch(new URL('/other',url))).status,404)
  assert.equal((await fetch(url,{method:'POST'})).status,404)
  stop()
  await assert.rejects(fetch(url))
})
