import {buckets} from './math.ts'
import {movementCols,width} from './io.ts'
import {parseAt,inferRatio} from './trajectories.ts'

export const toneScales={hz:'原始基频 (Hz)',log:'Log₁₀ Hz',st:'半音 (re 100 Hz)',lz:'对数 Z 分数 (LZ)',t:'T 值与五度'}
export const toneUnits={hz:'Hz',log:'log₁₀ Hz',st:'ST',lz:'LZ',t:'T'}
export const toneModes=['个体曲线','平均调型','离散范围','五度格局']
export const tonePresets=[['current','当前画布'],['individual','个体曲线'],['average','平均调型'],['sd','均值与标准差'],['ci','均值与 95% 置信区间']]
export const toneHeader=(long=false,n=11)=>['发音人','调类','例字','次数','样本编号','总时长(ms)',...(long?['相对时间','F0_Hz']:Array.from({length:n},(_,i)=>+(i*100/(n-1)).toFixed(6)+'%'))]
export function toneDemo(){
  const labels=['阴平','阳平','上声','去声']
  const words=['东天风高','同田红蓝','懂铁古好','动电放到']
  const values=[[185,186,187,188,188,188,187,186,185,184,183],
    [130,127,125,126,129,134,141,149,159,169,178],
    [122,115,107,100,95,92,94,100,111,125,141],
    [201,199,192,182,169,155,141,128,117,109,104]]
  const rows=[toneHeader()]
  for(let p=0;p<2;p++)for(let i=0;i<4;i++)for(let k=0;k<12;k++){
    const hz=values[i].map((v,j)=>String(+((v+(k%4-1.5)*2+3.3*Math.sin(k*1.89+i+p+j*.42)+1.65*Math.cos(j+2*k))*(p?1.36:1)).toFixed(1)))
    rows.push(['S0'+(p+1),labels[i],words[i][k%4],String(1+Math.floor(k/4)),'T'+String(i*12+k+1).padStart(3,'0'),String([266,299,345,217][i]+(k*13)%35-p*12),...hz])
  }
  return rows
}
const normal=(s:string)=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/[\s()_【】[\]：:-]/g,'')
export const toneNumber=(s:string)=>{const v=String(s||'').normalize('NFKC').trim().replace(/(?:hz|毫秒|ms|赫兹)$/i,'').trim().replace(',','.')
  return /^[+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(+v)?+v:NaN}
const number=toneNumber
const tidy=(s:string)=>(s||'').normalize('NFC').trim()
const valid=Number.isFinite
const round=(x:number)=>+x.toFixed(7)
function headerAt(s:string){
  const m=normal(s).match(/^(?:(?:f0|pitch|基频|取样点|测量点|采样点|时间点|点|t|p|第)(?:hz)?[.@]?)?(\d+(?:\.\d+)?)(?:%|点|hz)?$/)
  return m?+m[1]:NaN
}
export function toneMap(rows:string[][]){
  const raw=rows[0]||[], names=raw.map(normal)
  const ix=(re:RegExp)=>names.findIndex(x=>re.test(x))
  const label=ix(/^(tones?|toneclass|tonecategory|tonelabel|tonetype|调|调类|声调|声调类别|声调类型|调型|调名|调号|调值)$/)
  const who=ix(/^(speaker|spk|spkr|speakerid|subject|发音人|说话人|发音人编号|受试者|被试|参与者)$/)
  const word=ix(/^(word|syllable|character|hanzi|例字|字|词|音节|词条|字例|汉字|调查字)$/)
  const rep=ix(/^(rep|repetition|repeat|trial|次序|次数|遍次|重复|重复次数|第几次)$/)
  const code=ix(/^(token|tokenid|sample|sampleid|id|filename|file|样本编号|样本号|样本id|发音编号|编号|文件名|录音编号)$/)
  const f0=ix(/^(f0|fo|pitch|fundamentalfrequency|基频|音高|基频值)(?:hz|赫兹)?$/)
  const {time,target,duration}=movementCols(rows)
  const at=time>=0?time:target>=0?target:ix(/^(t|t%|时间点%?|时间百分数|timepoint%?)$/)
  const dur=duration>=0?duration:ix(/^(duration|dur|总时长|时长|调长|调长ms|音节时长ms|音节时长)$/)
  let from=-1,to=-1
  const skip=new Set([label,who,word,rep,code,at,dur])
  for(let i=0;i<names.length;){
    if(skip.has(i)||!valid(headerAt(raw[i]))){i++;continue}
    const start=i++
    while(i<names.length&&!skip.has(i)&&valid(headerAt(raw[i])))i++
    if(i-start>to-from+1){from=start;to=i-1}
  }
  const seq=raw.slice(from,to+1).map(headerAt)
  const sequence=seq.every((v,i)=>v===i||v===i+1)
  const explicit=raw.slice(from,to+1).some(v=>v.normalize('NFKC').includes('%'))
  const pos=!explicit&&sequence?'even':!explicit&&seq.length&&Math.max(...seq)<=1?'ratio':'percent'
  const long=at>=0&&f0>=0||from<0&&f0>=0
  return {label,who,word,rep,code,duration:dur,at,f0,from,to,long,header:true,pos,
    ratio:at>=0&&inferRatio(rows,at,true)}
}
export type ToneMap=ReturnType<typeof toneMap>
export function isToneSheet(m:ToneMap){return m.label>=0&&(m.long?m.f0>=0:m.from>=0&&m.to>m.from)}
export function toneFields(m:ToneMap):any[][]{
  return [['label','调类',true],...(m.long?[['at','相对时间',true],['f0','基频 F0 (Hz)',true]]:[['from','首个基频列',true],['to','末个基频列',true]]),
    ['who','发音人',false],['word','例字',false],['rep','次数',false],['code','样本编号',false],['duration','总时长 (ms)',false]]
}
export function gridTimes(m:ToneMap,raw:string[]){
  if(m.long||m.to<=m.from||m.from<0||m.to>=512)return []
  const num=m.to-m.from+1
  return Array.from({length:num},(_,i)=>{
    if(!m.header||m.pos==='even')return round(100*i/(num-1))
    const key=raw[m.from+i]||''
    return round(headerAt(key)*(m.pos==='ratio'&&!key.normalize('NFKC').includes('%')?100:1))
  })
}
export function toneMapError(m:ToneMap,rows:string[][]){
  if(typeof m.long!=='boolean'||typeof m.header!=='boolean'||typeof m.ratio!=='boolean'||!['percent','even','ratio'].includes(m.pos))return '表格与时间设置无效。'
  const used=new Set<number>(),w=width(rows)
  for(const [k,title,required] of toneFields(m)){
    const c=m[k]
    if(!Number.isInteger(c)||c<(required?0:-1)||c>=w)return '请匹配'+title+'。'
    if(c>=0){
      if(used.has(c))return '请勿重复使用同一列。'
      used.add(c)
    }
  }
  if(!m.long){
    if(m.from>=m.to||[...used].some(c=>c>m.from&&c<m.to))return '请指定连续的基频列，至少两列，不能包含其他字段。'
    const grid=gridTimes(m,rows[0])
    if(grid.some((t,i)=>!valid(t)||t<0||t>100||i>0&&t<=grid[i-1]))return '时间列名须递增且在 0–100% 内，也可以改为按列等距。'
  }else if(m.code<0&&m.word<0&&m.rep<0)return '长表请匹配样本编号，或用例字和次数识别发音。'
  if(rows.length<=+m.header)return '表中只有列名，请填入基频数据。'
  if((rows.length-+m.header)*(m.long?1:m.to-m.from+1)>200000)return '本表超过 20 万个取样点，请分批导入。'
  return ''
}
export type ToneSample={id:number,row:number,col:number,label:string,who:string,code:string,word:string,rep:string,
  track:string,at:number,duration:number,hz:number,raw:string,issue:string,flag:string}
export function readTones(rows:string[][],m:ToneMap){
  const out:ToneSample[]=[]
  if(toneMapError(m,rows))return out
  const times=gridTimes(m,rows[0])
  for(let r=+m.header;r<rows.length;r++){
    const cells=rows[r]
    if(!cells.some(s=>s.trim()))continue
    const get=(k:number)=>tidy(cells[k])
    const who=m.who<0?'未指定':get(m.who),label=get(m.label),word=get(m.word),rep=get(m.rep),id=get(m.code)
    const code=id||[word,rep].filter(Boolean).join('·')||'行 '+(r+1)
    const track=JSON.stringify([who,label,...(m.long?[id,word,rep]:[r])])
    const err=!label?'缺调类':!who?'缺发音人':m.long&&(m.code>=0?!id:!(word||rep))?'缺样本标识':''
    const dur=get(m.duration),duration=number(dur)
    function push(c:number,at:number){
      const raw=get(c),hz=number(raw)
      out.push({id:out.length,row:r+1,col:c,label,who,word,rep,code,track,at,hz,raw,duration,
        issue:err||(!valid(at)?'时间无效':!raw||/^(--undefined--|undefined|na|n\/a|nan|—|\.)$/i.test(raw)?'未测得基频':!(hz>0)?'基频无效':''),
        flag:dur&&!(duration>0)?'时长无效':''})
    }
    if(m.long)push(m.f0,parseAt(get(m.at), 'time',m.ratio))
    else times.forEach((a,j)=>push(m.from+j,a))
  }
  for(const tr of buckets(out,p=>p.track).values()){
    const durations=new Set(tr.map(p=>p.duration).filter(d=>d>0))
    const duration=durations.size===1?[...durations][0]:NaN
    const mapped=new Map<number,ToneSample>()
    for(const p of tr){
      p.duration=duration
      if(durations.size>1)p.flag='时长冲突'
      if(!valid(p.at))continue
      const prev=mapped.get(p.at)
      if(prev)prev.issue=p.issue='同一发音时点重复'
      mapped.set(p.at,p)
    }
    const sorted=[...tr].sort((a,b)=>a.at-b.at)
    for(let i=1;i<sorted.length;i++){
      const p=sorted[i],q=sorted[i-1]
      if(!p.issue&&!q.issue&&(p.hz/q.hz>=1.85||p.hz/q.hz<=1/1.85))p.flag='相邻基频突变'
    }
  }
  return out
}

export const toneSettings=()=>({
  scale:'t',stave:'zones',domain:'all',lo:'',hi:'',order:'log',time:'percent',pool:'equal',
  mode:3,band:'sd',individual:false,nodes:true,labels:true,smooth:false,dashes:false,shapes:false,
  edge:'all',edgeAction:'ref',scope:'',target:'',custom:'',annotations:false
})
export type ToneSettings=ReturnType<typeof toneSettings>
export const ruleNames={use:'正常纳入',ref:'保留不定界',omit:'标为缺失'}
export type Rules=Record<string,string>
export function cleanTone(q:any,stylesOnly=false){
  const out=toneSettings()
  if(!q)return out
  const choices={scale:Object.keys(toneScales),stave:['zones','lines'],domain:['all','means','manual'],order:['log','hz'],
    pool:['equal','tokens','panels','overlay'],time:['percent','ms'],mode:[0,1,2,3],band:['sd','ci'],
    edge:['all','first','last','both','custom'],edgeAction:['omit','ref']}
  for(const k of Object.keys(out)){
    if(stylesOnly&&!['band','nodes','labels','smooth','dashes','shapes','individual','annotations'].includes(k))continue
    const v=q[k]
    if(choices[k]){if(choices[k].includes(v))out[k]=v}
    else if(typeof out[k]==='boolean'){if(typeof v==='boolean')out[k]=v}
    else if(typeof v==='string'&&v.length<=2048||['lo','hi'].includes(k)&&valid(v))out[k]=String(v)
  }
  return out
}
const avg=(a:number[])=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN
const sd=(a:number[],m=avg(a))=>a.length>1?Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1)):NaN
const extent=(a:number[])=>a.reduce(([l,h],x)=>[Math.min(l,x),Math.max(h,x)],[Infinity,-Infinity])
const log=Math.log10
export function score(z:number,lo:number,hi:number){
  return valid(lo)&&valid(hi)&&lo<hi&&hi-lo>1e-12?5*(z-lo)/(hi-lo):NaN
}
export function degree(t:number,stave:string){
  if(!valid(t)||t< -1e-9||t>5+1e-9)return ''
  return String(Math.min(5,stave==='lines'?Math.round(1+.8*t):Math.floor(Math.max(0,t)+1e-10)+1))
}
export function positions(s:string){return s.normalize('NFKC').split(/[,、;，\s]+/).filter(Boolean).map(t=>parseAt(t,'time',false))}
export type Ref={who:string,n:number,count:number,mean:number,sd:number,lo:number,hi:number}
export type TonePoint=ToneSample&{rule:string,log:number,lz:number,st:number,t:number}
export function normalizeTones(data:ToneSample[],q:ToneSettings,rules:Rules){
  const refs=new Map<string,Ref>(),warnings=new Set<string>()
  const custom=positions(q.custom)
  if(q.edge==='custom'&&(!custom.length||custom.some(n=>!valid(n))))warnings.add('请填写要处理的时点，例如 0、90、100')
  const ids=new Set<number>()
  if(q.edge!=='all')for(const tr of buckets(data,p=>p.track).values()){
    if(q.scope&&tr[0].label!==q.scope||q.target&&tr[0].track!==q.target)continue
    const [first,last]=extent(tr.filter(p=>valid(p.at)).map(p=>p.at))
    for(const p of tr){
      if(q.edge==='custom'?custom.includes(p.at):
        (q.edge!=='last'&&p.at===first)||(q.edge!=='first'&&p.at===last))ids.add(p.id)
    }
  }
  const points:TonePoint[]=data.map(p=>({...p,rule:p.issue?'invalid':rules[p.id]||(ids.has(p.id)?q.edgeAction:'use'),
    log:p.hz>0?log(p.hz):NaN,st:p.hz>0?12*Math.log2(p.hz/100):NaN,lz:NaN,t:NaN}))
  for(const [who,group] of buckets(points,p=>p.who)){
    const base=group.filter(p=>p.rule==='use')
    const logs=base.map(p=>p.log),mean=avg(logs),sigma=sd(logs,mean)
    let [lo,hi]=extent(logs)
    if(q.domain==='manual'){
      lo=+q.lo>0?log(+q.lo):NaN;hi=+q.hi>0?log(+q.hi):NaN
      if(!(lo<hi))warnings.add('请填写有效的调域，满足 0 < 下限 < 上限')
    }else if(q.domain==='means'){
      const positions=buckets(base,p=>JSON.stringify([p.label,p.at]))
      const means=[...positions.values()].map(g=>q.order==='hz'?log(avg(g.map(p=>p.hz))):avg(g.map(p=>p.log)))
      ;[lo,hi]=extent(means)
    }
    refs.set(who,{who,n:base.length,count:new Set(base.map(p=>p.label)).size,mean,sd:sigma,lo:valid(lo)?lo:NaN,hi:valid(hi)?hi:NaN})
    for(const p of group)if(!p.issue){
      p.lz=sigma>1e-12?(p.log-mean)/sigma:NaN;p.t=score(p.log,lo,hi)
    }
  }
  return {points,refs,warnings:[...warnings]}
}
// Two-sided 95% Student quantiles. For df > 30 use the expansion about the normal quantile.
export function t95(df:number){
  if(df<=0)return NaN
  if(df<=30)return [0,12.7062,4.30265,3.18245,2.77645,2.57058,2.44691,2.36462,2.306,2.26216,2.22814,2.20099,2.17881,2.16037,2.14479,2.13145,2.11991,2.10982,2.10092,2.09302,2.08596,2.07961,2.07387,2.06866,2.0639,2.05954,2.05553,2.05183,2.04841,2.04523,2.04227][df]
  const z=1.95996398
  return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df**2)+(3*z**7+19*z**5+17*z**3-15*z)/(384*df**3)
}
export function included(p:TonePoint){return p.rule==='use'||p.rule==='ref'}
export function status(p:TonePoint){
  return p.issue|| (p.rule==='omit'?'已排除':p.rule==='ref'?'保留不定界':p.flag||'纳入')
}
export function val(p:{t:number},q:ToneSettings,k=q.scale):number{
  return k==='t'&&q.stave==='lines'?1+.8*p.t:p[k]
}
export function atMs(p:{at:number,duration:number},q:ToneSettings){return q.time==='ms'?p.at*p.duration/100:p.at}
type Stat={at:number,n:number,count:number,hz:number,log:number,st:number,lz:number,t:number,duration:number,value:number,sd:number,ci:number}
export type ToneSeries={label:string,who:string,tracks:TonePoint[][],summary:Stat[],n:number,duration:number,guess:string,slot:number}
export function candidate(stats:Stat[],q:ToneSettings){
  const values=stats.filter(g=>valid(g.t))
  if(values.length<2)return ''
  const digits=values.map(g=>degree(g.t,q.stave))
  if(digits.some(d=>!d))return ''
  const start=digits[0],end=digits[digits.length-1]
  let delta=0,mid=''
  for(const d of digits){
    const distance=Math.max(+d-Math.max(+start,+end),Math.min(+start,+end)- +d)
    if(distance>delta){delta=distance;mid=d}
  }
  return start+mid+end
}
function summarize(pts:TonePoint[],at:number,q:ToneSettings,refs:Map<string,Ref>,equal:boolean):Stat{
  const by=buckets(pts,p=>p.who)
  const speakers=[...by.values()].map(group=>{
    const hz=avg(group.map(p=>p.hz)),ref=refs.get(group[0].who)!
    const l=q.order==='hz'?log(hz):avg(group.map(p=>p.log))
    const duration=avg(group.map(p=>p.duration).filter(valid))
    return {hz,log:l,lz:ref.sd>1e-12?(l-ref.mean)/ref.sd:NaN,t:score(l,ref.lo,ref.hi),st:12*(l-log(100))/log(2),duration,n:group.length}
  })
  // Apply nonlinear averaging within each speaker, never mix unnormalised speaker references.
  function combine(k:string){
    let sum=0,n=0
    for(const sp of speakers)if(valid(sp[k])){
      const w=equal?1:sp.n
      sum+=sp[k]*w;n+=w
    }
    return n?sum/n:NaN
  }
  const inputs=equal?speakers:pts
  const samples=inputs.map(p=>val(p,q)).filter(valid)
  const g={at,n:pts.length,count:samples.length,hz:combine('hz'),duration:combine('duration'),log:combine('log'),lz:combine('lz'),t:combine('t'),st:combine('st')}
  const value=val(g,q),dev=sd(samples)
  // A t interval about an arithmetic mean of transformed measurements would not
  // describe a back-transformed Hz mean. Only draw it for matching estimands.
  const ci=q.order==='hz'&&!equal&&q.scale!=='hz'?NaN:t95(samples.length-1)*dev/Math.sqrt(samples.length)
  return {...g,value,sd:dev,ci}
}
export function toneSeries(visible:TonePoint[],q:ToneSettings,refs:Map<string,Ref>,all:boolean,keys:string[]){
  const panels=all&&q.pool==='panels',separate=panels||all&&q.pool==='overlay',equal=all&&q.pool==='equal'
  const problems=new Set<string>()
  const series:ToneSeries[]=[]
  const usable=(p:TonePoint)=>included(p)&&(q.time!=='ms'||valid(p.duration))&&valid(val(p,q))
  let plotted=0
  for(const p of visible){
    if(!included(p))continue
    if(q.time==='ms'&&!valid(p.duration))problems.add('毫秒轴只显示时长有效的发音')
    if(!valid(val(p,q)))problems.add('部分发音人无法归一化，请检查参考点或切换到 Hz')
    if(usable(p))plotted++
  }
  for(const part of separate?buckets(visible,p=>p.who).values():[visible]){
    for(const [label,items] of buckets(part,p=>p.label)){
      if(!label)continue
      const tracks=[...buckets(items,p=>p.track).values()].map(g=>g.sort((a,b)=>a.at-b.at))
      const actual=tracks.filter(tr=>tr.some(usable))
      const summary:Stat[]=[]
      for(const g of buckets(items.filter(p=>valid(p.at)),p=>String(p.at)).values()){
        summary.push(summarize(g.filter(usable),g[0].at,q,refs,equal))
      }
      summary.sort((a,b)=>a.at-b.at)
      const lengths=actual.map(tr=>tr[0]).filter(p=>valid(p.duration))
      const duration=equal?avg([...buckets(lengths,p=>p.who).values()].map(g=>avg(g.map(p=>p.duration)))):avg(lengths.map(p=>p.duration))
      const who=separate||!all?items[0].who:'全部'
      series.push({label,who,tracks,summary,n:actual.length,duration,guess:candidate(summary,q),slot:keys.indexOf(label)})
    }
  }
  if(!plotted)problems.add('当前没有可绘制的点，请检查数据、筛选和纵轴尺度')
  if(q.mode===2&&q.band==='ci'&&q.order==='hz'&&!equal&&q.scale!=='hz')problems.add('先平均 Hz 时，请切换到 Hz 查看置信区间，或先换算再平均')
  if(q.mode===2&&!series.some(g=>g.summary.some(p=>p.count>1)))problems.add('离散范围至少需要两个有效观测值')
  return {series,plotted,equal,panels,separate,problems:[...problems]}
}

export const toneTables={points:'逐点统计',wide:'调型表',summary:'调值概览',refs:'发音人调域',details:'测量明细'}
const rnd=(x:number)=>valid(x)?+x.toFixed(6):''
export const domainHz=(n:number)=>rnd(10**n)
export const manualKey=(s:ToneSeries)=>JSON.stringify([s.who,s.label])
export function toneTable(view:string,series:ToneSeries[],q:ToneSettings,raw:TonePoint[],refs:Ref[],manual:Rules,equal:boolean){
  const out:any[][]=[]
  const axis=q.scale==='t'&&q.stave==='lines'?'五线值':toneUnits[q.scale]
  if(view==='wide'){
    const times=[...new Set(series.flatMap(s=>s.summary.map(p=>p.at)))].sort((a,b)=>a-b)
    out.push(['调类','发音人','统计量','发音次数','平均时长 (ms)',...times.map(n=>n+'%')])
    for(const s of series){
      const positions=new Map(s.summary.map(p=>[p.at,p]))
      const line=times.map(a=>positions.get(a))
      for(const [key,title] of [['value','平均值 ('+axis+')'],['sd','标准差 ('+axis+')'],['degree','五度'],['n','有效发音数'],...(equal?[['count','有效人数']]:[])]){
        out.push([s.label,s.who,title,s.n,rnd(s.duration),...line.map(p=>!p?'':key==='degree'?degree(p.t,q.stave):rnd(p[key]))])
      }
    }
  }else if(view==='details'){
    out.push(['原表行号','列号','发音人','调类','例字','次数','样本编号','相对时间 (%)','总时长 (ms)','原始值','F0 (Hz)','Log10 Hz','半音 (100 Hz)','LZ','T','五度','状态','提示'])
    for(const p of raw)out.push([p.row,p.col+1,p.who,p.label,p.word,p.rep,p.code,rnd(p.at),rnd(p.duration),p.raw,rnd(p.hz),rnd(p.log),rnd(p.st),rnd(p.lz),rnd(p.t),degree(p.t,q.stave),status(p),p.flag])
  }else if(view==='refs'){
    out.push(['发音人','参考点数','参考调类数','Log10 均值','Log10 样本标准差','调域下限 (Hz)','调域上限 (Hz)','调域依据','计算顺序'])
    for(const r of refs)out.push([r.who,r.n,r.count,rnd(r.mean),rnd(r.sd),domainHz(r.lo),domainHz(r.hi),({all:'有效参考点',means:'调类平均曲线',manual:'手动指定'})[q.domain],q.order==='hz'?'先平均 Hz':'先逐点换算'])
  }else if(view==='summary'){
    out.push(['调类','发音人','候选调值','人工标调','发音次数','平均时长 (ms)','首有效点 (%)','起点 T','末有效点 (%)','终点 T','最低 T','最低点 (%)','最高 T','最高点 (%)'])
    for(const s of series){
      const v=s.summary.filter(g=>valid(g.t)),a=v[0],b=v[v.length-1]
      const low=v.reduce((x,y)=>x.t<=y.t?x:y,a),high=v.reduce((x,y)=>x.t>=y.t?x:y,a)
      out.push([s.label,s.who,s.guess,manual[manualKey(s)]||'',s.n,rnd(s.duration),...[a?.at,a?.t,b?.at,b?.t,low?.t,low?.at,high?.t,high?.at].map(rnd)])
    }
  }else{
    out.push(['调类','发音人','相对时间 (%)','有效发音数',...(equal?['有效人数']:[]),'均值 ('+axis+')','五度','标准差 ('+axis+')','95% 下限','95% 上限','F0 均值 (Hz)','Log10 Hz','半音 (100 Hz)','LZ','T','平均时长 (ms)'])
    for(const s of series)for(const g of s.summary)out.push([s.label,s.who,g.at,g.n,...(equal?[g.count]:[]),rnd(g.value),degree(g.t,q.stave),...[g.sd,g.value-g.ci,g.value+g.ci,g.hz,g.log,g.st,g.lz,g.t,g.duration].map(rnd)])
  }
  return out
}
