import {toneDemo,toneHeader} from './src/tone.ts'
import {matrixExample} from './src/areas.ts'
import fs from 'node:fs'
import {demo} from './src/math.ts'
import {demoTracks,headerFor,sheetNames,templateNames} from './src/trajectories.ts'
import {workbook,csv} from './src/io.ts'
const dir='dist/示例与模板'
fs.mkdirSync(dir,{recursive:true})
const rows=demo().map((r,i)=>i?r.map((v,j)=>j>=3?Number(v):v):r)
fs.writeFileSync(dir+'/vowels_demo.xlsx',workbook(rows))
fs.writeFileSync(dir+'/元音数据模板.xlsx',workbook([['Speaker','Vowel','F1_Hz','F2_Hz','Token']]))
const multi=[['发音人','元音','F1','F2','样本编号','位置']]
for(const [j,who] of ['A','B'].entries())for(let i=0;i<rows.length-1;i++){
  const [id,sp,v,f1,f2]=rows[1+(i+j*7)%120],k=['i','e','a','o','u'].indexOf(v)
  multi.push([who,['ɪ','ɛː','ɑ̃','ɔ','ʊ'][k],Math.round(f1*(1+j*.08)),Math.round(f2*(1+j*.12)),who+'-'+id,i%2?'首音节':'非首音节'])
}
fs.writeFileSync(dir+'/多发音人模拟数据.csv',csv(multi))
for(const kind of ['target','time']){
  const example=demoTracks(kind).map((r,i)=>i?r.map((v,j)=>j>=3?Number(v):v):r)
  fs.writeFileSync(dir+'/'+sheetNames[kind]+'.xlsx',workbook(example))
  fs.writeFileSync(dir+'/'+templateNames[kind]+'.xlsx',workbook([headerFor(kind)]))
}

// Keep both two-sheet examples with the portable distribution.
for(const file of ['双元音示例.xlsx','三元音示例.xlsx'])fs.copyFileSync('assets/'+file,dir+'/'+file)

const tones=toneDemo().map((r,i)=>i?r.map((v,j)=>j>=5?Number(v):v):r)
fs.writeFileSync(dir+'/单字调示例.xlsx',workbook(tones))
fs.writeFileSync(dir+'/单字调分块示例.xlsx',workbook(matrixExample()))
for(const long of [false,true])fs.writeFileSync(dir+(long?'/单字调长表模板.xlsx':'/单字调宽表模板.xlsx'),workbook([toneHeader(long)]))
