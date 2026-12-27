// node qa/areas.cjs [HTML]. Optional extra XLSX + JSON expected raw block arrays via stdin.
const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict')
const app=path.resolve(process.argv[2]||'dist/Vowel Plotter.html')
const demo=path.resolve(path.dirname(app),'示例与模板','单字调分块示例.xlsx')
const extra=process.argv[3],expected=extra?JSON.parse(fs.readFileSync(0,'utf8')):null
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true})
  const p=await browser.newPage({offline:true,viewport:{width:1366,height:800},acceptDownloads:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url())||r.url().startsWith('file:')&&!r.isNavigationRequest())errors.push(r.url())})
  p.on('dialog',d=>d.accept())
  p.setDefaultTimeout(4900)
  const L=s=>p.locator(s),click=s=>p.getByText(s,{exact:true}).first().click()
  const shot=async name=>{await p.screenshot({path:path.join(__dirname,'area-'+name+'.png')})}
  const open=async()=>{await p.goto(url.pathToFileURL(app).href);await L('.start').waitFor()}
  const input=async f=>{await L('input[type=file]').setInputFiles(f)}
  const pick=()=>L('.mapactions .primary').click()
  const cell=a=>L('[data-cell="'+a+'"]')
  async function drag(from,to){
    const a=await cell(from).boundingBox(),b=await cell(to).boundingBox()
    await p.mouse.move(a.x+40,a.y+16);await p.mouse.down()
    await p.mouse.move(b.x+45,b.y+16,{steps:6});await p.mouse.up()
  }
  const download=async f=>{
    const [d]=await Promise.all([p.waitForEvent('download'),f()])
    const data=fs.readFileSync(await d.path())
    await d.delete();return data
  }
  const areas=()=>L('.areaItem input[type=text]').evaluateAll(v=>v.map(x=>x.value))
  const count=()=>L('.plotSVG [data-token]').count()
  async function project(){
    await L('.topRight .outline').click()
    return JSON.parse((await download(()=>L('.modal .primary').click())).toString())
  }
  try{
    await open()
    await L('.family button').last().click();await click('自定义区域')
    assert.ok((await download(()=>click('下载分块示例'))).length>300)
    await input(demo);await L('.areaScroll').waitFor()
    assert.deepEqual(await areas(),['B2:E12'])
    await L('.areaRemove').first().click()
    await drag('B2','E12');assert.deepEqual(await areas(),['B2:E12'])
    await L('#axis-2').focus();await drag('B1','E1')
    assert.equal(await L('#axis-2').inputValue(),'B1:E1')
    await L('#axis-1').focus();await drag('A2','A12')
    assert.equal(await L('#axis-1').inputValue(),'A2:A12')
    await L('.areaAdd').click()
    const second=L('#block1')
    await second.pressSequentially('b16:e26');await second.press('Enter')
    assert.deepEqual(await areas(),['B2:E12','B16:E26'])
    await second.fill('B2:E12');assert.equal(await L('.mapactions .primary').isDisabled(),true)
    assert.match(await L('.areaWarning').innerText(),/重叠/)
    await second.fill('A1:ZZ111');assert.equal(await L('.mapactions .primary').isDisabled(),true)
    await L('.areaRemove').last().click()
    await click('查找相似区域');assert.deepEqual(await areas(),['B2:E12','B16:E26','B30:E40'])
    await L('.areaItem input[type=checkbox]').nth(1).uncheck()
    assert.match(await L('.areaCounts').innerText(),/88 个有效点/)
    await L('.areaItem input[type=checkbox]').nth(1).check()
    await L('input[aria-label=发音人]').fill('Test-ABC')
    const config=await download(()=>click('保存选区'))
    assert.equal(config.includes('Test-ABC'),false)
    assert.deepEqual(Object.keys(JSON.parse(config)),['app','kind','version','byRow','names','time','blocks'])
    await L('.toneFormats button').first().click();await click('自定义区域')
    assert.equal((await areas()).length,3)
    await open();await input(demo);await L('.areaScroll').waitFor()
    await input({name:'areas.vparea',buffer:config,mimeType:'application/json'})
    await L('#block2').waitFor()
    assert.equal(await L('input[aria-label=发音人]').inputValue(),'')
    await L('.areaEdit button').last().click()
    await cell('B30').waitFor()
    await drag('E40','B30')
    assert.equal(await L('#block2').inputValue(),'B30:E40')
    await pick();await click('个体曲线');assert.equal(await count(),132)
    await L('nav button').first().click();await L('#block1').waitFor()
    assert.equal((await areas()).length,3)
    await open();await L('.family button').last().click();await click('自定义区域')
    await click('粘贴表格')
    await L('textarea').fill('类别,0%,33%,100%\nT1,198,0,190\nT2,120,154,172')
    await click('预览数据')
    await L('select[aria-label=数据方向]').selectOption({index:1})
    await drag('B2','D3')
    assert.equal(await L('#axis-2').inputValue(),'A2:A3')
    assert.equal(await L('#axis-1').inputValue(),'B1:D1')
    assert.match(await L('.areaCounts').innerText(),/5 个有效点/)
    await pick();assert.equal(await count(),5)
    const trans=await project()
    assert.deepEqual(trans.rows[0].slice(4),['0%','33%','100%'])
    assert.equal(trans.rows[1][5],'0')
    console.log('Offline layout: drag, reverse drag, manual entry, axis selection, non-overlap, undo selection, skip, reuse, transpose and gaps passed.')
    await open()
    await input(extra||demo)
    await L('.areaBar .link').click()
    if(extra){
      assert.deepEqual(await areas(),expected.map(e=>e.ref))
      assert.match(await L('.areaWarning').innerText(),/F1/)
      if(await L('select[aria-label=工作表] option').count()>1){
        await L('select[aria-label=工作表]').selectOption({index:1})
        assert.deepEqual(await areas(),[''])
        await L('select[aria-label=工作表]').selectOption({index:0})
        assert.deepEqual(await areas(),expected.map(e=>e.ref))
      }
    }
    await L('input[aria-label=发音人]').fill('S01');await L('.areaTitle').click()
    await shot('selection')
    for(const width of [320,390,768,800,1024,1366]){
      await p.setViewportSize({width,height:width<780?820:width<1300?720:800})
      await p.waitForTimeout(80)
      const overflow=await p.evaluate(()=>['body','#app','.mapform','.mapview','.areaSettings','.areaItem','.areaList','.toneFormats'].filter(s=>{const el=document.querySelector(s);return el.scrollWidth>el.clientWidth+2}))
      assert.deepEqual(overflow,[],'overflow '+width+' px '+overflow.join())
      if([390,1024].includes(width))await shot(String(width))
    }
    await pick();await L('.plotSVG svg').waitFor()
    assert.equal(await count(),44)
    await shot('plot')
    await click('个体曲线')
    const n=extra?expected.length:3
    assert.equal(await count(),44*n)
    const obj=await project()
    assert.equal(obj.rows.length,1+n*4)
    assert.equal(obj.rows[0].length,15)
    assert.deepEqual(obj.rows[0].slice(4),Array.from({length:11},(_,i)=>(i*10)+'%'))
    if(extra){
      for(let i=0;i<n;i++)for(let j=0;j<4;j++){
        const r=obj.rows[1+4*i+j]
        assert.deepEqual(r.slice(0,3),['S01','T'+(j+1),String(i+1)])
        assert.deepEqual(r.slice(4).map(Number),expected[i].data.map(line=>line[j]))
      }
    }
    await open()
    await input({name:'areas.vplot',buffer:Buffer.from(JSON.stringify(obj)),mimeType:'application/json'})
    await L('.plotSVG svg').waitFor();assert.equal(await count(),44*n)
    await click('平均调型');assert.equal(await count(),44)
    await L('nav').getByText('统计',{exact:true}).click()
    await click('测量明细')
    assert.ok((await download(()=>click('导出 Excel'))).length>3000)
    assert.deepEqual(errors,[])
    console.log(n+' blocks, '+(n*4)+' tracks, '+n*44+' samples, 44 means, save/reopen, Excel and mobile passed. No external requests.')
  }catch(e){await shot('failure');console.log(errors);throw e}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
