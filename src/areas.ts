import {col,width} from './io.ts'
import {toneNumber} from './tone.ts'

// Zero-based inclusive corners. Only the UI and saved recipes use Excel A1 addresses.
export type Box={r:number,c:number,b:number,d:number}
export type Area={ref:string,enabled:boolean}
export type Spec={byRow:boolean,names:string,time:string,blocks:Area[]}
type Rows=string[][]
export const emptySpec=():Spec=>({byRow:false,names:'',time:'',blocks:[{ref:'',enabled:true}]})
export const swatches=['#285bd6','#00816e','#9a53c1','#b4600a','#bd416f','#17779b','#5b6b29']
export const tint=(i:number)=>i===-2?'#555c85':i===-1?'#846111':swatches[i%swatches.length]
export function rect(r:number,c:number,b=r,d=c):Box{
  return {r:Math.min(r,b),c:Math.min(c,d),b:Math.max(r,b),d:Math.max(c,d)}
}
export function address({r,c,b,d}:Box){
  return col(c)+(r+1)+(r===b&&c===d?'':':'+col(d)+(b+1))
}
export function parseBox(text:string):Box|null{
  const a=text.normalize('NFKC').toUpperCase().trim().split(/\s*:\s*/)
  if(a.length>2)return null
  const cells=a.map(s=>{
    const m=/^\$?([A-Z]{1,3})\$?([1-9]\d{0,5})$/.exec(s)
    if(!m)return null
    const c=[...m[1]].reduce((v,x)=>v*26+x.charCodeAt(0)-64,0)-1,r=+m[2]-1
    return c<512&&r<100001?{c,r}:null
  })
  const [p,q=p]=cells
  return p&&q?rect(p.r,p.c,q.r,q.c):null
}
export const inside=(a:Box,n:number,w:number)=>a.r>=0&&a.c>=0&&a.b<n&&a.d<w
const overlap=(a:Box,b:Box)=>a.c<=b.d&&b.c<=a.d&&a.r<=b.b&&b.r<=a.b
const cell=(rows:Rows,r:number,c:number)=>(rows[r]?.[c]||'').trim().normalize('NFC')
const dims=(a:Box,byRow:boolean)=>byRow?[a.b-a.r+1,a.d-a.c+1]:[a.d-a.c+1,a.b-a.r+1]
const line=(rows:Rows,a:Box)=>Array.from({length:a.b-a.r+a.d-a.c+1},(_,i)=>cell(rows,a.r+(a.r===a.b?0:i),a.c+(a.c===a.d?0:i)))
const isLine=(a:Box,n:number)=>(a.r===a.b||a.c===a.d)&&a.b-a.r+a.d-a.c+1===n
const shift=(a:Box,y:number,x:number)=>({r:a.r+y,b:a.b+y,c:a.c+x,d:a.d+x})
function times(raw:string[]){
  const s=raw.map(x=>x.normalize('NFKC').trim())
  const values=s.map(x=>/^(?:\d+\.?\d*|\.\d+)\s*%?$/.test(x)?Number(x.replace('%','').trim()):NaN)
  const factor=!s.some(x=>x.includes('%'))&&values.every(x=>x<=1)?100:1
  const t=values.map(x=>+(factor*x).toFixed(7))
  if(s.some(x=>x.includes('%'))&&s.some(x=>!x.includes('%')&&parseFloat(x)!==0))return []
  return t.some((x,i)=>!Number.isFinite(x)||x<0||x>100||i&&x<=t[i-1])?[]:t
}
function sides(a:Box,byRow:boolean){
  const top=rect(a.r-1,a.c,a.r-1,a.d),left=rect(a.r,a.c-1,a.b,a.c-1)
  return byRow?{names:left,time:top}:{names:top,time:left}
}
function plausible(v:string){const f=toneNumber(v);return f>=30&&f<=1600}
export function suggestSides(rows:Rows,a:Box,byRow:boolean){
  const s=sides(a,byRow),[k,n]=dims(a,byRow)
  const labels=k<=512&&s.names.r>=0&&s.names.c>=0?line(rows,s.names):[]
  const raw=n<=508&&s.time.r>=0&&s.time.c>=0?line(rows,s.time):[]
  const named=heading.test(plain(cell(rows,a.r-1,a.c-1)))
  return {names:labels.length&&labels.every(Boolean)&&(named||!labels.every(plausible))&&new Set(labels).size===k?address(s.names):'',
    time:raw.length>=2&&times(raw).length?address(s.time):''}
}
const plain=(s:string)=>s.normalize('NFKC').replace(/\s/g,'')
const heading=/^(?:原始|raw)?(?:f0|基频|pitch)(?:\(?hz\)?)?$/i
const derived=/归一|平均|均值|标准差|对数|时长|五度|调值|汇总|方差|统计|log|mean|average|std|duration|norm|zscore|^sd$/i
// Only for the automatic search. The user's explicit selection has no pitch cut-off.
function resemblesHz(rows:Rows,a:Box){
  let n=0,ok=0
  for(let r=a.r;r<=a.b;r++)for(let c=a.c;c<=a.d;c++){
    const x=cell(rows,r,c)
    if(!x||x==='0')continue
    n++;if(plausible(x))ok++
  }
  return ok>0&&ok>=.75*n
}
export function suggestFirst(rows:Rows){
  const spec=emptySpec()
  for(let r=0;r<Math.min(rows.length,100);r++)for(let c=0;c<rows[r].length;c++){
    if(!heading.test(plain(cell(rows,r,c))))continue
    for(const byRow of [false,true]){
      let k=0,n=0
      const read=(i:number,vertical:boolean)=>cell(rows,r+(vertical?i:0),c+(vertical?0:i))
      while(k<512&&read(k+1,byRow)&&!derived.test(read(k+1,byRow))&&!heading.test(plain(read(k+1,byRow))))k++
      while(k&&n<508&&read(n+1,!byRow)&&/^[\d.%\s]+$/.test(plain(read(n+1,!byRow))))n++
      if(!k||n<2||k*n>200000)continue
      const a=rect(r+1,c+1,r+(byRow?k:n),c+(byRow?n:k)),s=suggestSides(rows,a,byRow)
      if(s.names&&s.time&&resemblesHz(rows,a))return {byRow,...s,blocks:[{ref:address(a),enabled:true}]}
    }
  }
  return spec
}
export function bounds(s:Spec){
  return [s.names,s.time,...s.blocks.map(b=>b.ref)].map((v,j)=>({box:parseBox(v),i:j-2,enabled:j<2||s.blocks[j-2].enabled}))
    .filter(item=>!!item.box)
}
const ready=(r:Rows,a:Box)=>r[a.r]?.[a.c]!==undefined
const same=(a:string[],b:string[])=>a.length===b.length&&a.every((v,i)=>v===b[i])
// Follow the positions of the two axes relative to the seed. No fixed stride, label or point count.
export function findSimilar(rows:Rows,s:Spec){
  const seed=parseBox(s.blocks[0].ref),names=parseBox(s.names),time=parseBox(s.time),w=width(rows)
  if(!seed||!inside(seed,rows.length,w))throw Error('请先框选第一次发音的 F0 数值。')
  const [k,n]=dims(seed,s.byRow)
  if(n<2||n>508||k>512||k*n>200000)throw Error('请检查数据方向和第一个区域的大小。')
  if(!names&&!time)throw Error('请先指定调类或时间区域，作为查找依据。')
  if(names&&(!isLine(names,k)||!inside(names,rows.length,w))||time&&(!isLine(time,n)||!inside(time,rows.length,w)))throw Error('请核对调类和时间的地址。')
  const labels=names?line(rows,names):[],raw=time?line(rows,time):[]
  if(names&&labels.some(x=>!x)||time&&!times(raw).length)throw Error('请核对调类名称和相对时间。')
  const occupied=bounds(s).map(x=>x.box!)
  const found:Area[]=[]
  function test(y:number,x:number){
    const a=shift(seed,y,x),tag=plain(cell(rows,a.r-1,a.c-1))
    if(derived.test(tag))return
    if(names){
      const b=shift(names,y,x)
      if(!inside(b,rows.length,w)||!ready(rows,b)||cell(rows,b.r,b.c)!==labels[0]||!same(labels,line(rows,b)))return
    }
    if(time){
      const b=shift(time,y,x)
      if(!inside(b,rows.length,w)||!ready(rows,b)||cell(rows,b.r,b.c)!==raw[0]||!same(raw,line(rows,b)))return
    }
    if(occupied.some(other=>overlap(a,other))||!resemblesHz(rows,a))return
    if(found.length+s.blocks.length>=1000||(found.length+s.blocks.length+1)*k*n>200000)throw Error('相似区域过多，请分批选择。')
    occupied.push(a);found.push({ref:address(a),enabled:true})
  }
  for(let y=seed.b-seed.r+1;seed.b+y<rows.length;y++)test(y,0)
  for(let x=seed.d-seed.c+1;seed.d+x<w;x++)test(0,x)
  return found
}

export type Summary={name:string,valid:number,total:number,curves:number}
export function convert(rows:Rows,s:Spec,who:string){
  const result={error:'',warning:'',labels:[] as Summary[],points:0,valid:0,count:0,rows:[] as Rows}
  const bad=(error:string)=>({...result,error,rows:[],labels:[]})
  const w=width(rows)
  const blocks=s.blocks.map((item,i)=>({...item,i})).filter(item=>item.enabled)
  if(!blocks.length)return bad('请选择至少一个发音区域。')
  if(!blocks[0].ref)return bad('请在表中拖选第一块 F0 数值，略过调类和时间。')
  const seed=parseBox(blocks[0].ref)
  if(!seed||!inside(seed,rows.length,w))return bad('第 '+(blocks[0].i+1)+' 次的地址无效或超出工作表。')
  const [k,n]=dims(seed,s.byRow)
  if(n<2||n>508||k>512)return bad('每条曲线请选 2–508 个点，每块最多 512 个调类。请核对排列方向。')
  if(k*n*blocks.length>200000)return bad('超过 20 万个取样点，请分批导入。')
  const names=parseBox(s.names),time=parseBox(s.time)
  if(s.names&&(!names||!isLine(names,k)||!inside(names,rows.length,w)))return bad('调类名称应是连续的 '+k+' 个单元格。')
  if(s.time&&(!time||!isLine(time,n)||!inside(time,rows.length,w)))return bad('相对时间应是连续的 '+n+' 个单元格。')
  const ts=time?times(line(rows,time)):Array.from({length:n},(_,i)=>+(100*i/(n-1)).toFixed(7))
  if(!ts.length)return bad('相对时间须递增，使用 0–1 小数或 0–100 百分数。可清空后等距取样。')
  const labels=names?line(rows,names):Array.from({length:k},(_,i)=>'T'+(i+1))
  if(labels.some(x=>!x)||new Set(labels).size!==k)return bad('调类名称有空白或重复。请重选，或清空后按 T1、T2… 编号。')
  result.points=n;result.count=blocks.length
  result.rows.push(['发音人','调类','次数','样本编号',...ts.map(x=>x+'%')])
  result.labels=labels.map(name=>({name,total:n*blocks.length,valid:0,curves:0}))
  const used:Box[]=[]
  for(const {ref,i} of blocks){
    const a=parseBox(ref),prefix='第 '+(i+1)+' 次'
    if(!a||!inside(a,rows.length,w))return bad(prefix+'的地址无效或超出工作表。')
    if(a.b-a.r!==seed.b-seed.r||a.d-a.c!==seed.d-seed.c)return bad(prefix+'的行列数与第一块不同，请重新选择。')
    if(names&&overlap(names,a)||time&&overlap(time,a))return bad(prefix+'包含了表头或时间，请只选 F0 数值。')
    if(used.some(b=>overlap(b,a)))return bad(prefix+'与前面的区域重叠，请检查选区。')
    used.push(a)
    const tag=cell(rows,a.r-1,a.c-1)
    if(!result.warning&&(derived.test(plain(tag))||/^(?:原始|raw)?f[1-9]$/i.test(plain(tag))))
      result.warning=col(a.c-1)+a.r+' 标为「'+tag.slice(0,25)+'」，请确认第 '+(i+1)+' 次为 F0。'
    const prev=result.valid
    for(let j=0;j<k;j++){
      const series=s.byRow?rect(a.r+j,a.c,a.r+j,a.d):rect(a.r,a.c+j,a.b,a.c+j)
      const data=line(rows,series)
      const count=data.reduce((v,x)=>v+Number(toneNumber(x)>0),0)
      result.valid+=count;result.labels[j].valid+=count;result.labels[j].curves+=Number(count>0)
      result.rows.push([who.trim()||'未指定',labels[j],String(i+1),address(series),...data])
    }
    if(result.valid===prev)return bad(prefix+'没有可用的 F0 数值，请重选或取消勾选。')
  }
  return result
}

// Layout recipes carry only addresses and orientation, never sample or speaker data.
export function recipe(s:Spec){
  return JSON.stringify({app:'Vowel Plotter',kind:'areas',version:1,byRow:s.byRow,names:s.names,time:s.time,
    blocks:s.blocks.map(x=>({ref:x.ref,enabled:x.enabled}))},null,2)
}
export function restoreRecipe(text:string):Spec{
  const o=JSON.parse(text)
  const ref=(v:any)=>typeof v==='string'&&v.length<=32&&!!parseBox(v)
  if(o?.app!=='Vowel Plotter'||o.kind!=='areas'||o.version!==1||typeof o.byRow!=='boolean'||
    o.names!==''&&!ref(o.names)||o.time!==''&&!ref(o.time)||!Array.isArray(o.blocks)||!o.blocks.length||o.blocks.length>1000||
    !o.blocks.every((b:any)=>ref(b?.ref)&&typeof b.enabled==='boolean'))throw Error('请选择有效的 .vparea 选区配置。')
  return {byRow:o.byRow,names:o.names,time:o.time,blocks:o.blocks.map((b:Area)=>({ref:b.ref,enabled:b.enabled}))}
}
export function matrixExample(){
  const out:(string|number)[][]=[]
  for(let rep=0;rep<3;rep++){
    if(rep)out.push([],[])
    out.push(['原始 F0','T1','T2','T3','T4'])
    for(let i=0;i<11;i++){
      const x=i/10,a=rep-1
      out.push([x,...[180-2*x+a*4,119+65*x*x+a*3,100+170*(x-.4)**2+a*2,204-88*x+a*4].map(y=>+y.toFixed(1))])
    }
  }
  return out
}
