import {strict as assert} from 'node:assert'
import {transform,inverse,fit,radius,ellipse,project,buckets,demo} from '../src/math.ts'
import {buildPlot,initial,preview} from '../src/plot.ts'
import {tokens,detect,parseText,mappingError} from '../src/io.ts'
import {sanitizeStyle} from '../src/prefs.ts'
function close(x,y,tolerance=1e-9){assert.ok(Math.abs(x-y)<tolerance,'got '+x+' expected '+y)}
for(const f of [100,200,300,900,1500,2000,3000,7500])for(const m of ['hz','praat','tm','log'])close(inverse(transform(f,m),m),f)
close(transform(300,'praat'),3.1258431985277015)
close(transform(2400,'praat'),14.120762018860265)
close(transform(500,'tm'),26.81*500/2460-.53)
close(radius(.95,24),2.447746830680816)
close(radius(.95,10,true),Math.sqrt(2*9/(10*8)*4.458970107524511))
const measurements=[[2,1],[3,2],[5,2],[6,3]].map(([x,y])=>({x,y,label:'a'}))
const g=fit(measurements)
close(g.x,4);close(g.y,2);close(g.sx,Math.sqrt(10/3));close(g.sy,Math.sqrt(2/3));close(g.cov,4/3)
assert.equal(fit(measurements.slice(0,2)).valid,false)
assert.equal(fit([{x:1,y:2},{x:2,y:4},{x:3,y:6}]).valid,false)
for(const mean of [false,true]){
 const r=radius(.95,4,mean)
 for(const [x,y] of ellipse(g,r)){
   const a=x-4,b=y-2
   close((2*a*a-8*a*b+10*b*b)*.75,r*r)
 }
}
const data=demo(),m=detect(data)
assert.equal(mappingError(m,5),'')
const raw=tokens(data,m)
const gs=[...buckets(project(raw,'praat').out,p=>p.label).values()].map(fit)
assert.deepEqual(gs.flatMap(g=>g.flagged),[67])
assert.deepEqual(gs.map(g=>g.n),[24,24,24,24,24])
const sc=buildPlot(gs,gs.map(g=>g.label),initial(),{})
assert.ok(sc.centers[0][0]<sc.centers[4][0]&&sc.centers[0][1]<sc.centers[2][1])
const norm=fit(project(raw,'z').out);close(norm.x,0);close(norm.y,0);close(norm.sx,1);close(norm.sy,1)
for(const text of ['元音,F1,F2\na,801,1352','IPA\tF1 (Hz)\tF2 (Hz)\na\t801\t1352','a 801 1352','Vowel;F1;F2\na;801,0;1352,0']){
 const a=parseText(text),ts=tokens(a,detect(a))
 assert.equal(ts.length,1);assert.equal(ts[0].f1,801);assert.equal(ts[0].f2,1352)
}
const safe=sanitizeStyle({colors:['url(https://bad.invalid)'],font:'<img>',tickSize:-100})
assert.equal(safe.font,initial().font);assert.equal(safe.colors[0],'');assert.equal(safe.tickSize,5)
const bad=fit([{x:12,y:4,label:'</text><script>alert(1)</script>'}])
assert.ok(!preview(buildPlot([bad],[bad.label],initial(),{})).includes('<script>'))
console.log('Passed: scales, inverses, sample covariance, both ellipse models, Lobanov, reversed axes, grouped demo data, input formats, escaping.')
