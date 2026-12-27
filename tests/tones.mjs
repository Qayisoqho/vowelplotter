import assert from 'node:assert/strict'
import {readTones,gridTimes,toneMap,toneDemo,toneSettings,toneHeader,normalizeTones,toneSeries,toneMapError,toneTable,positions,t95,degree,cleanTone,isToneSheet} from '../src/tone.ts'
import {initial,preview} from '../src/plot.ts'
import {tonePlot} from '../src/toneplot.ts'
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const get=rows=>readTones(rows,toneMap(rows))
const demo=toneDemo(),dm=toneMap(demo)
assert(isToneSheet(dm))
assert.equal(demo.length,97)
assert.deepEqual(gridTimes(dm,demo[0]),[0,10,20,30,40,50,60,70,80,90,100])
assert.equal(get(demo).length,1056)
assert.ok(get(demo).every(t=>!t.issue&&!t.flag))
for(const n of [9,10,11,21]){
 const row=toneHeader(false,n),r=[row,['S','1','字','2','01','123',...Array(n).fill('181')]]
 const pts=get(r)
 assert.equal(pts.length,n)
 assert.equal(pts[0].at,0);assert.equal(pts[n-1].at,100)
 const seq=[['Tone',...Array.from({length:n},(_,i)=>'F0_'+(i+1))],['H',...Array(n).fill('140')]]
 assert.equal(get(seq).length,n)
 assert.equal(get(seq)[n-1].at,100)
}
const wide=[['Speaker','Tone','Word','0%','50%','100%'],['A','降','甲','200','120','60'],['A','平','乙','140','140','140'],['A','升','丙','100','142','181'],['B','降','甲','400','240','120'],['B','平','乙','280','280','280'],['B','升','丙','200','284','362']]
const rows=get(wide),q=toneSettings()
const norm=(opts={},rules={})=>normalizeTones(rows,{...q,...opts},rules)
const a=norm(),b=norm({edge:'last',scope:'降'}),c=norm({edge:'last',scope:'降',edgeAction:'omit'})
assert.equal(a.refs.get('A').n,9)
assert.equal(b.refs.get('B').n,8)
assert.equal(b.points[2].rule,'ref')
assert.equal(b.points[5].rule,'use')
assert.equal(c.points[2].rule,'omit')
assert.equal(b.points[1].at,50)
close(a.points[3].t,5*Math.log(140/60)/Math.log(200/60))
close(b.points[3].t,5*Math.log(1.4)/Math.log(2))
assert.equal(degree(a.points[3].t,'zones'),'4')
assert.equal(degree(b.points[3].t,'zones'),'3')
assert(b.points[2].t<0)
assert.equal(degree(b.points[2].t,'zones'),'')
for(let i=0;i<9;i++){
 close(a.points[i].lz,a.points[i+9].lz)
 close(a.points[i].t,a.points[i+9].t)
 close(a.points[i+9].st-a.points[i].st,12)
}
const z=a.points.slice(0,9).map(p=>p.lz)
close(z.reduce((s,v)=>s+v,0),0)
close(z.reduce((s,v)=>s+v*v,0)/8,1)
close(a.points[3].t,5*(z[3]-Math.min(...z))/(Math.max(...z)-Math.min(...z)))
const d=norm({edge:'custom',custom:'５０％、100%',target:rows[0].track},{2:'use'})
assert.equal(d.refs.get('A').n,8);assert.equal(d.refs.get('B').n,9)
assert.equal(d.points[1].rule,'ref');assert.equal(d.points[2].rule,'use')
assert.deepEqual(positions('0%, 10， ５５％；90'),[0,10,55,90])
assert.deepEqual([0,.999,1,2,3,4,5,5.001].map(n=>degree(n,'zones')),['1','1','2','3','4','5','5',''])
assert.deepEqual([0,1.25,2.5,3.75,5].map(n=>degree(n,'lines')),['1','2','3','4','5'])
close(t95(1),12.7062);close(t95(31),2.039513,0.00001)
const long=[['Speaker','Token','Tone','Time_pct','F0_Hz','Duration_ms'],['A','02','H','1','150',''],['A','02','H','0','180','200'],['A','02','H','.5','--undefined--',''],['A','03','H','100%','0','']]
const f=get(long)
assert.deepEqual(f.map(p=>p.at),[100,0,50,100])
assert.equal(f[0].duration,200)
assert.equal(f.filter(p=>p.issue).length,2)
assert.equal(get([...long,long[1]]).filter(p=>p.issue).length,4)
assert.ok(toneMapError({...dm,to:dm.from},demo))
assert.ok(toneMapError({...dm,to:Infinity},demo))
const bad=normalizeTones(f,q,{}),ser=toneSeries(bad.points,q,bad.refs,false,['H']).series
assert.equal(ser[0].summary[1].n,0)
assert.equal(ser[0].summary[2].at,100)
assert.equal(ser[0].n,1)
const draw=tonePlot(ser,q,initial(),{},{})
assert(!draw.marks.some(m=>m.clip&&m.kind==='path'&&m.line))
assert.equal(draw.marks.filter(m=>m.id!=null).length,2)
const mix=get([['Speaker','Tone','0%','100%'],['A','H','100','300'],['A','H','200','400'],['B','H','300','500']])
function calc(opts){
 const config={...q,scale:'hz',domain:'means',...opts}
 const {points,refs}=normalizeTones(mix,config,{})
 const model=toneSeries(points,config,refs,true,['H'])
 const g=model.series[0].summary[0]
 return {refs,g,model}
}
const equal=calc({})
close(equal.g.value,225)
close(equal.g.sd,150/Math.sqrt(2))
close(equal.g.ci,12.7062*75)
assert.equal(equal.g.count,2)
assert.equal(equal.g.n,3)
close(calc({pool:'tokens'}).g.value,200)
close(calc({pool:'panels'}).g.value,150)
close(10**equal.refs.get('A').lo,Math.sqrt(100*200))
close(10**calc({order:'hz'}).refs.get('A').lo,150)
close(calc({domain:'manual',lo:100,hi:400,scale:'t',pool:'panels',order:'hz'}).g.value,5*Math.log(1.5)/Math.log(4))
assert.ok(Number.isNaN(calc({domain:'manual',lo:100,hi:100,scale:'t'}).g.value))
const config={...q,pool:'panels',mode:2,individual:true,smooth:true}
const model=toneSeries(a.points,config,a.refs,true,['降','平','升'])
const chart=preview(tonePlot(model.series,config,initial(),{}, {},150,105,true))
assert(!/NaN|Infinity/.test(chart))
assert(chart.includes('Tone contours'))
assert.equal(model.series.length,6)
assert.equal(toneTable('points',model.series,config,[],[],{},false).length,19)
assert.equal(cleanTone({...config,scope:'S1'},true).scope,'')
console.log('Passed tone grids, timestamps, missing points, reference rules, normalization, speakers, aggregation order, intervals, panels and statistics.')
