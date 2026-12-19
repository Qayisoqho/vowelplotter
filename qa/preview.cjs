const {chromium}=require('playwright')
const path=require('path'),url=require('url'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true})
try{
const p=await b.newPage({viewport:{width:1440,height:900},offline:true})
p.on('pageerror',e=>console.error('Browser',e.stack))
p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text().slice(0,280))})
p.on('dialog',d=>d.accept())
p.setDefaultTimeout(3200)
await p.goto(url.pathToFileURL(path.resolve('dist/Vowel Plotter.html')).href)
const click=s=>p.getByText(s,{exact:true}).first().click()
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:'qa/'+name+'.png'});console.log(name,await p.locator('body').innerText().then(x=>x.slice(0,145)))}
await shot('start')
await click('使用示例数据');await shot('examples');await p.locator('.exampleRow').first().click();await p.locator('.toast').click({timeout:1000}).catch(()=>{})
await shot('plot')
for(const name of ['统计','导出','数据','绘图']){await click(name);await shot(name)}
await click('保存项目');await shot('save');await p.keyboard.press('Escape')
await p.setViewportSize({width:1280,height:720});await shot('small')
await p.setViewportSize({width:390,height:850});await shot('phone')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
