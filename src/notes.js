// Store only the extra follow-up setting in the native reminder's notes.
function readInterval(body) {
  const m=String(body||'').match(/(?:^|\n)轻记 · 每 (15|30|60|120|1440) 分钟复提醒$/)
  return m?Number(m[1]):0
}
function writeInterval(body,n) {
  const clean=String(body||'').replace(/(?:^|\n)轻记 · 每 (15|30|60|120|1440) 分钟复提醒$/,'')
  return n?clean+(clean?'\n':'')+'轻记 · 每 '+n+' 分钟复提醒':clean
}
function oneList(lists) {
  if(lists.length!==1) throw Error('请在系统「提醒事项」的 iCloud 下新建一个名为「轻记」的清单，确保没有同名清单，然后点右上角刷新。')
  return lists[0]
}
