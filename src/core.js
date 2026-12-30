// Small, local nearest-example model. No task text leaves the device for inference.
(function (root) {
  const minute = 60000, day = 1440
  const classes = [
    [10, '马上 立刻 紧急 赶紧 现在 快点 烧水 关火 关煤气 拿外卖 抢票 倒计时'],
    [30, '回电话 打电话 回消息 回复微信 回复邮件 联系客户 回复客户 取快递 送文件 开会 吃药 喝水'],
    [120, '写报告 提交报告 整理文档 做方案 修改方案 看合同 签合同 审核文件 发邮件 交作业 报销 开发功能 测试程序'],
    ['evening', '下班 买菜 买牛奶 买水果 买面包 超市购物 取衣服 洗衣服 倒垃圾 散步 健身 跑步 运动 读书'],
    ['tomorrow', '预约体检 预约挂号 复诊 续费 交房租 还信用卡 缴水电费 订机票 安排行程 计划旅行 办理证件']
  ]
  function vector(s) {
    s = s.toLowerCase().replace(/[\s，。！？、]/g,'')
    const v = new Map()
    for (let i=0; i<s.length; i++) for (const n of [1,2]) {
      if(i+n<=s.length) {
        const k=s.slice(i,i+n)
        v.set(k,(v.get(k)||0)+n)
      }
    }
    return v
  }
  const norm = v => Math.hypot(...v.values()) || 1
  const examples = classes.flatMap(([label,words]) => words.split(' ').map(word => [label,vector(word)]))
  function classify(text) {
    const v = vector(text)
    let score=0, best=60
    for(const [label,x] of examples) {
      let dot=0
      for (const [k,w] of x) dot+=w*(v.get(k)||0)
      const similarity = dot/(norm(x)*norm(v))
      if (dot>=5 && similarity>score) { score=similarity; best=label }
    }
    return best
  }
  function number(s) {
    if (/^\d+$/.test(s)) return Number(s)
    const d = v=>'零一二三四五六七八九'.indexOf(v.replace('两','二'))
    const [a,b] = s.split('十')
    return b===undefined ? d(a) : (a?d(a):1)*10+(b?d(b):0)
  }
  const delta = (now,n) => Math.ceil((+now+n*minute)/minute)*minute
  function at(now,days,h,m=0) {
    const next=new Date(now)
    next.setDate(next.getDate()+days)
    next.setHours(h,m,0,0)
    return +next
  }
  function recommend(text, now=new Date()) {
    const relative=text.match(/(半|[零一二两三四五六七八九十\d]+)\s*(?:个)?(分钟|小时|天|分)(半)?(?:之|以)?后/)
    if(relative) {
      const amount=(relative[1]==='半'?0.5:number(relative[1]))+(relative[3]?0.5:0)
      const n=amount*({分钟:1,分:1,小时:60,天:day})[relative[2]]
      if(n>0&&n<=365*day) return {due:delta(now,n),source:'识别'}
    }
    const date = text.match(/今天|明天|后天|今晚|明早|明晚/)
    const part = text.match(/凌晨|早上|上午|中午|下午|晚上|傍晚|今晚|明早|明晚/)
    const clock = text.match(/([零一二两三四五六七八九十\d]{1,3})(?:点钟?|[:：])(?:(半|[零一二三四五六七八九十\d]{1,3})分?)?/)
    if(date||part||clock) {
      let days=date? (date[0]==='后天'?2:date[0].startsWith('明')?1:0):0
      const p=part?.[0]||''
      let h=clock?number(clock[1]):({凌晨:1,中午:12,下午:15,晚上:20,傍晚:18,今晚:20,明晚:20})[p]??9
      const m=!clock?.[2]?0:clock[2]==='半'?30:number(clock[2])
      if(/下午|晚上|傍晚|晚/.test(p)&&h<12 || p==='中午'&&h<6) h+=12
      if(p==='凌晨'&&h===12) h=0
      if(h>=0&&h<24&&m>=0&&m<60){
        let due=at(now,days,h,m)
        if(due<=+now) {
          if(date) return {due:delta(now,10),source:'已过，改'}
          due=at(now,1,h,m)
        }
        return {due,source:'识别'}
      }
    }
    const n=classify(text)
    return {due:n==='tomorrow'?at(now,1,9):n==='evening'?at(now,at(now,0,18,30)>+now?0:1,18,30):delta(now,n),source:'推荐'}
  }
  const intervals = [0,15,30,60,120,day]
  function validate(req) {
    if(!req || !['list','put','toggle'].includes(req.op)) throw Error('未知操作')
    if(req.id!=null && (typeof req.id!=='string'||!req.id)) throw Error('无效标识')
    if(req.op==='toggle' && (!req.id||typeof req.done!=='boolean')) throw Error('无效状态')
    if(req.op==='put' && (typeof req.title!=='string'||!req.title.trim()||req.title.length>240||
       !intervals.includes(req.repeat)||!Number.isSafeInteger(req.due)||req.due<=Date.now()||
       req.due>Date.now()+366*day*minute)) throw Error('请填写待办，并选择一年内的未来时间')
  }
  function followups(rows, now, sent) {
    const result=[], active=new Set()
    for(const r of rows) {
      if(!r.done && r.due && intervals.includes(r.repeat) && r.repeat) {
        const key=JSON.stringify([r.id,r.due,r.repeat])
        active.add(key)
        const slot=Math.floor((now-r.due)/(r.repeat*minute))
        if(slot>=1 && slot>(sent.get(key)||0)) { result.push(r); sent.set(key,slot) }
      }
    }
    for(const key of sent.keys()) if(!active.has(key)) sent.delete(key)
    return result
  }
  const api={recommend,validate,followups,delta,at,intervals}
  if(typeof module!=='undefined'&&module.exports) module.exports=api
  else root.Qingji=api
})(globalThis)
