import {strict as assert} from 'node:assert'
import {demoTracks,trajectories,parseAt,inferRatio,distances,spanMs,trackLayers,pointName} from '../src/trajectories.ts'
import {tokens,detect,parseText,mappingError,setKind} from '../src/io.ts'
import {initial,buildPlot,preview} from '../src/plot.ts'
import {project,transform} from '../src/math.ts'
import {options,exported,sanitizeStyle} from '../src/prefs.ts'
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y)
const get=rows=>tokens(rows,detect(rows))
const read=s=>get(parseText(s))
const zh='发音人,样本编号,元音,时间位置（%）,F1,F2,总时长(ms)\n'
const text=zh+'A,1,iau,80%,400,800,200\nB,1,iau,0.2,300,2400,180\nA,1,iau,20%,300,2200,200\nA,1,iau,50%,800,1400,200\nB,1,iau,0.80,410,810,180\nB,1,iau,0.50,810,1410,180\nA,1,ai,80%,350,2300,240\nA,1,ai,20%,750,1350,240'
const items=read(text)
assert.deepEqual(items.map(t=>t.at),[80,20,20,50,80,50,80,20])
assert.ok(items.every(t=>!t.issue))
const agg=trajectories(project(items,'hz').out,['iau','ai'])
assert.equal(agg.n,3);assert.equal(agg.series.length,2);assert.equal(agg.slices.length,5)
assert.equal(agg.series[0].tracks[0][0].f1,300);assert.equal(agg.slices[0].n,2);assert.equal(agg.slices[0].x,2300)
assert.equal(agg.slices[4].n,1)
const track=agg.series[0].tracks[0]
close(distances(track)[0],Math.hypot(1400,100))
close(distances(track)[1],Math.hypot(800,500)+Math.hypot(600,400))
close(spanMs(track),120);assert.ok(Number.isNaN(spanMs([...track,{...track[2],duration:130}])))
const bark=trajectories(project(items,'praat').out,['iau','ai'])
close(bark.slices[0].x,(transform(2200,'praat')+transform(2400,'praat'))/2)
const grid=trajectories(project(items.filter((_,i)=>i!==3),'hz').out,['iau','ai'])
assert.equal(grid.series.length,3);assert.deepEqual(grid.mixed,['iau'])
assert.ok(grid.slices.every(g=>g.n===1))
const invalid=read(zh+'A,2,uai,20,305,805,190\nA,2,uai,20,315,805,190\nA,2,uai,80,305,805,190\nA,3,ai,80,310,2340,220\nA,4,ai,110,310,2310,180\nA,,ai,70,320,2300,120')
assert.ok(invalid.every(t=>t.issue));assert.ok(invalid[0].issue.includes('重复'))
const badfq=read(zh+'A,2,au,0,300,2400,200\nA,2,au,50,NaN,1810,200\nA,2,au,100,300,820,200')
assert.equal(project(badfq,'hz').out.length,0)
assert.equal(parseAt('0.2','time',true),20);assert.equal(parseAt('0.2','time',false),.2)
assert.equal(parseAt('４０％','time',true),40);assert.equal(parseAt('T03','target',false),3)
assert.equal(pointName(0,'time'),'0%');assert.ok(Number.isNaN(parseAt('-1','target',false)))
assert.equal(inferRatio([['Time'],['0.30'],['0.8']],0,true),true)
assert.equal(detect([['Token','Vowel','Target','F1','F2']]).kind,'target')
assert.equal(detect([['样本编号','元音','位置','F1','F2']]).kind,'mono')
assert.equal(detect([['Token','Vowel','Time (%)','F1','F2']]).kind,'time')
const kids=read('发音人,样本编号,元音,目标点,F1,F2\nB,003,ia,T10,782,1380\nB,003,ia,T2,336,2290')
assert.equal(trajectories(project(kids,'hz').out,['ia']).slices[0].y,336)
for(const kind of ['target','time']){
  const rows=demoTracks(kind),m=detect(rows),data=get(rows),labels=[...new Set(data.map(t=>t.label))]
  assert.equal(m.kind,kind);assert.equal(mappingError(m,rows[0].length),'')
  assert.ok(mappingError({...m,code:-1},rows[0].length))
  assert.ok(mappingError({...m,at:m.f2},rows[0].length))
  assert.equal(setKind({...m},rows,'mono').at,-1)
  const tr=trajectories(project(data,'praat').out,labels)
  assert.equal(tr.n,36);assert.ok(tr.slices.every(g=>g.n===12&&g.valid))
  const make=s=>buildPlot(tr.slices,labels,{...initial(),...trackLayers('平均轨迹'),...s},{},150,105,{series:tr.series,kind})
  const plot=make({})
  assert.equal(plot.marks.filter(m=>m.group!=null).length,3)
  assert.equal(plot.marks.filter(m=>m.clip&&m.kind==='path'&&m.line&&!m.d.endsWith('Z')).length,3)
  assert.equal(make({individual:true,average:false}).marks.filter(m=>m.id!=null).length,data.length)
  assert.equal(make({ci:true}).marks.filter(m=>m.dash).length,6)
  assert.equal(make({ci:true,ringScope:'all'}).marks.filter(m=>m.dash).length,tr.slices.length)
  assert.equal(make({ci:true,ringScope:'at',ringAt:kind==='time'?'50':'2'}).marks.filter(m=>m.dash).length,3)
  assert.ok(!preview(plot).includes('NaN'))
  assert.ok(sanitizeStyle({...initial(),...trackLayers('个体轨迹')}).individual)
  assert.ok(exported(initial(),{...options(),preset:'confidence'},true).ci)
}
console.log('Passed: both trajectory modes, sorting and grouping, matching positions, per-speaker isolation, bad data, optional durations, metrics, plotting, ellipses and presets.')
