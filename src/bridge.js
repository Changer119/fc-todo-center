let receiver,queued,reply
window.receive=fn=>{
  if(queued){const msg=queued;queued=null;fn(msg)}
  else receiver=fn
}
window.phone={request(msg){
  return new Promise((resolve,reject)=>{
    reply={resolve,reject}
    if(receiver){const fn=receiver;receiver=null;fn(msg)}
    else queued=msg
  })
}}
window.resolveRequest=result=>{
  const p=reply
  reply=null
  if(result.error)p.reject(Error(result.error))
  else p.resolve(result.rows)
}
