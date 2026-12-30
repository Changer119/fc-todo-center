const fs=require('node:fs')
const qr=require('qrcode')
const {Resvg}=require('@resvg/resvg-js')
fs.mkdirSync('dist',{recursive:true})
const read=name=>fs.readFileSync('src/'+name,'utf8')
const svg=name=>'data:image/svg+xml;base64,'+Buffer.from(read(name+'.svg')).toString('base64')
const save=(name,data)=>fs.writeFileSync('dist/'+name,data)
const icon=read('icon.svg')
for(const size of [16,32,64,128,256,512,1024]){
  save(size+'.png',new Resvg(icon,{fitTo:{mode:'width',value:size}}).render().asPng())
}
async function build(){
  const url='https://apps.apple.com/app/id1405459188'
  const png=await qr.toBuffer(url,{width:528,margin:4,errorCorrectionLevel:'M',color:{dark:'#104937'}})
  save('Scriptable.png',png)
  const page=(phone=false)=>read('index.html').replace('/*STYLE*/',()=>read('style.css'))
    .replace('ICON_SRC',svg('icon')).replace('BIRD_SRC',svg('bird'))
    .replace('/*CORE*/',()=>read('core.js'))
    .replace('/*UI*/',()=> (phone?read('bridge.js')+'\n':'')+read('ui.js'))
    .replace('QR_SRC','data:image/png;base64,'+png.toString('base64'))
  save('Qingji.html',page())
  const script='// Variables used by Scriptable.\n// These must be at the very top of the file. Do not edit.\n// icon-color: teal; icon-glyph: check-circle;\nconst HTML = '+JSON.stringify(page(true))+'\n'+read('notes.js')+'\n'+read('phone.js')
  save('Qingji.js',script)
  save('Qingji.scriptable',JSON.stringify({name:'轻记',script,icon:{color:'teal',glyph:'check-circle'},always_run_in_app:true,share_sheet_inputs:[]}))
}
build().catch(e=>{console.error(e);process.exitCode=1})
