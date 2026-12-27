const {chromium}=require('playwright')
const path=require('node:path'),url=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict')
const entry=path.resolve(process.argv[2]||'dist/Vowel Plotter.html')
const work=path.resolve(__dirname,'demohome','test')
const lone=path.join(work,'standalone')
fs.mkdirSync(lone,{recursive:true})
const copy=path.join(lone,'离线独立版.html')
fs.copyFileSync(entry,copy)
const samples=path.join(path.dirname(entry),'示例与模板')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true})
 try{
  const p=await b.newPage({offline:true,acceptDownloads:true,viewport:{width:1366,height:800}})
  const requests=[],issues=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('dialog',d=>d.accept())
  p.on('request',r=>{if(/^https?:/.test(r.url())||r.url().startsWith('file:')&&!r.isNavigationRequest())requests.push(r.url())})
  p.setDefaultTimeout(4800)
  const L=s=>p.locator(s)
  const go=async()=>{await p.goto(url.pathToFileURL(copy).href);await L('.start').waitFor()}
  const open=()=>p.getByRole('button',{name:'使用示例数据'}).click()
  const pick=t=>L('.exampleDialog').getByRole('button',{name:t,exact:true}).click()
  const nav=t=>L('nav').getByText(t,{exact:true}).click()
  const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);await p.screenshot({path:path.join(work,name+'.png')})}
  const chart=async()=>{await L('.plotSVG svg').waitFor();return L('.plotSVG').innerHTML()}
  const project=async()=>{
   await L('.topRight .outline').click()
   const [dl]=await Promise.all([p.waitForEvent('download'),L('.modal .primary').click()])
   return JSON.parse(fs.readFileSync(await dl.path(),'utf8'))
  }
  try{
   await go();await open()
   const closeButton=L('.exampleDialog [aria-label="关闭"]')
   assert.ok(await closeButton.locator('svg > *').count()>0)
   await closeButton.click()
   await open();await shot('desktop')
   for(const w of [320,390,768]){
     await p.setViewportSize({width:w,height:740})
     assert.equal(await L('.exampleRow').count(),4)
     assert.ok(await L('.exampleDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1))
     if(w===390)await shot('mobile')
   }
   await p.keyboard.press('Escape');assert.equal(await L('.exampleDialog').count(),0)
   assert.ok(await L('.startlinks button').last().evaluate(el=>el===document.activeElement))
   await p.setViewportSize({width:1366,height:800})
   await L('.startMode button').last().click();await open();await pick('单元音')
   await chart();assert.equal(await L('.plotSVG [data-token]').count(),120)
   await nav('数据');await L('.fileline .ico').click()
   for(const title of ['双元音','三元音'])for(const time of [false,true]){
     const kind=time?'相对时间取样':'手动目标点',points=time?7:title==='双元音'?2:3
     await go()
     if(time&&title==='双元音')await L('.startMode button').last().click()
     if(!time)await L('.startMode button').first().click()
     await open()
     if(time&&title==='三元音')await pick(kind)
     assert.equal(await L('.exampleMethods [aria-pressed="true"]').innerText(),kind)
     await pick(title)
     const expected=await chart()
     assert.equal(await L('.plotSVG [data-label]').count(),4)
     const data=await project()
     assert.equal(data.sheet,kind);assert.equal(data.rows.length,48*points+1)
     await nav('数据')
     assert.equal(await L('.fileline option').count(),2)
     await L('.fileline select').selectOption({index:time?0:1})
     await L('.mapform .primary').click();await chart()
     assert.equal(await L('.kindLink').innerText(),time?'手动目标点':'相对时间取样')
     await go()
     await L('input[type=file]').setInputFiles(path.join(samples,title+'示例.xlsx'))
     await L('.fileline select').selectOption({label:kind})
     await L('.mapform .primary').click()
     assert.equal((await chart())===expected,true,'SVG mismatch')
     const imported=await project()
     assert.deepEqual(data.rows,imported.rows);assert.deepEqual(data.map,imported.map)
     console.log(title,kind,data.rows.length-1,'points, identical SVG, rows, mapping and sheet switch passed')
   }
   assert.deepEqual(issues,[]);assert.deepEqual(requests,[])
   console.log('Standalone, mobile, cancel and all 5 vowel configurations passed, no external file or network request.')
  }catch(e){await shot('failure');console.error((await L('body').innerText()).slice(-340),issues);throw e}
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
