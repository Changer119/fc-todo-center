// Share ONLY the bundled, task-free Scriptable installer on the selected LAN interface.
const {createServer}=require('node:http')
const {networkInterfaces}=require('node:os')
const {randomBytes}=require('node:crypto')
const QR=require('qrcode')

function lanAddress(interfaces=networkInterfaces()) {
  return Object.entries(interfaces).filter(([name])=>/^en\d+$/.test(name))
    .sort(([a],[b])=>a.localeCompare(b))
    .flatMap(([,addresses])=>addresses)
    .find(x=>!x.internal&&x.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address))?.address
}
async function share(file,address=lanAddress(),ttl=300000){
  if(!address)throw Error('请将 Mac 和手机连接到同一私人 Wi-Fi 后重试。')
  const route='/'+randomBytes(16).toString('hex')+'/Qingji.scriptable'
  const server=createServer((req,res)=>{
    if(req.url!==route || !['GET','HEAD'].includes(req.method)){
      res.writeHead(404).end()
      return
    }
    res.writeHead(200,{
      'Content-Type':'application/octet-stream',
      'X-Content-Type-Options':'nosniff',
      'Content-Disposition':'attachment; filename="Qingji.scriptable"',
      'Content-Length':file.length,'Cache-Control':'no-store','Connection':'close'
    })
    res.end(file)
  })
  server.maxConnections=4
  server.requestTimeout=10000
  server.headersTimeout=10000
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,address,resolve)
  })
  const stop=()=>{clearTimeout(timer);server.close();server.closeAllConnections()}
  const timer=setTimeout(stop,ttl)
  const url='http://'+address+':'+server.address().port+route
  try{return {stop,code:await QR.toDataURL(url,{width:540,margin:4})}}
  catch(e){stop();throw e}
}
module.exports={share,lanAddress}
