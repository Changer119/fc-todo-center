// Scriptable host. WebView messages are data, never source code.
async function operate(q) {
  const list=oneList((await Calendar.forReminders()).filter(x=>x.title==='轻记'))
  const items=await Reminder.all([list])
  function row(r) {
    return {id:r.identifier,title:r.title,done:r.isCompleted,due:+r.dueDate||null,repeat:readInterval(r.notes)}
  }
  if(q.op==='list')return items.map(row)
  const r=q.id?items.find(x=>x.identifier===q.id):new Reminder()
  if(!r)throw Error('这条待办已移走，请刷新。')
  if(q.op==='toggle')r.isCompleted=q.done
  else {
    if(!q.id)r.calendar=list
    r.title=q.title
    r.notes=writeInterval(r.notes,q.repeat)
    r.dueDateIncludesTime=true
    r.dueDate=new Date(q.due)
  }
  await r.save()
  if(!q.id)items.push(r)
  return items.map(row)
}
const view=new WebView()
await view.loadHTML(HTML)
let closed=false
async function listen(){
  while(!closed){
    const q=await view.evaluateJavaScript('window.receive(completion)',true)
    if(!q||closed)break
    let result
    try{ result={rows:await operate(q)} }
    catch(e){result={error:String(e.message||e)}}
    if(!closed)await view.evaluateJavaScript('window.resolveRequest('+JSON.stringify(result)+');true')
  }
}
const windowClosed=view.present(false).then(()=>{closed=true})
await Promise.race([listen(),windowClosed])
Script.complete()
