// This code runs in macOS JavaScript for Automation, via osascript stdin.
function operate(q) {
  const app=Application('com.apple.reminders')
  const list=oneList(app.lists.whose({name:'轻记'})())
  const reminders=list.reminders()
  function row(r) {
    const p=r.properties()
    return {id:r.id(),title:p.name,done:!!p.completed,due:+(p.dueDate||p.remindMeDate)||null,repeat:readInterval(p.body)}
  }
  if(q.op==='list')return reminders.map(row)
  const item=q.id?reminders.find(r=>r.id()===q.id):null
  if(q.id&&!item) throw Error('这条待办已移走，请刷新。')
  if(q.op==='toggle')item.completed=q.done
  else {
    const due=new Date(q.due)
    const body=writeInterval(item?item.body():'',q.repeat)
    if(item){
      item.name=q.title
      item.body=body
      item.dueDate=due
      item.remindMeDate=due
    }else{
      list.reminders.push(app.Reminder({name:q.title,body:body,dueDate:due,remindMeDate:due}))
    }
  }
  // A post-write refresh must not turn a successful add into a retry.
  try{return list.reminders().map(row)}catch(e){return null}
}
