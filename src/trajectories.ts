import {buckets,fit} from './math.ts'
import type {Token,Point,Group} from './math.ts'

export type Kind='mono'|'target'|'time'
export const kindNames={mono:'单元音',target:'手动目标点',time:'相对时间取样'}
export const kinds=Object.keys(kindNames) as Kind[]
export const trackModes=['个体轨迹','平均轨迹','轨迹与椭圆']
export const trackPresets=[['current','当前画布'],['individual','个体轨迹'],['average','平均轨迹'],['rings','平均轨迹和分布椭圆'],['confidence','平均轨迹和置信椭圆']]
export function pointName(at:number,kind:Kind){
  return !Number.isFinite(at)?'—':kind==='time'?at+'%':'T'+at
}
export function trackLayers(mode:string){
  return {mode,individual:mode==='个体轨迹',average:mode!=='个体轨迹',labels:true,nodes:true,
    arrows:true,annotations:false,dataEllipse:mode==='轨迹与椭圆',ci:false,hull:false,links:false}
}
export function parseAt(raw:string,kind:Kind,ratio:boolean){
  const v=raw.normalize('NFKC').trim().replace(/\s/g,'').replace(',','.')
  if(kind==='target'){
    const n=Number(v.match(/^(?:t|p|目标点|第)?(\d+)(?:\.0+)?(?:点)?$/i)?.[1])
    return Number.isSafeInteger(n)&&n>=0?n:NaN
  }
  if(!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(v))return NaN
  const n=Number(v.replace('%',''))*(ratio&&!v.endsWith('%')?100:1)
  return n>=0&&n<=100?+n.toFixed(8):NaN
}
export function inferRatio(rows:string[][],col:number,header:boolean){
  if(col<0)return false
  let max=0
  for(let i=Number(header);i<rows.length;i++){
    const v=(rows[i][col]||'').normalize('NFKC')
    if(v.includes('%'))continue
    const n=parseAt(v,'time',false)
    if(n>1)return false
    if(n>max)max=n
  }
  return max>0
}
// Keep the original row order for review. Never bridge a bad point or silently average duplicates.
export function validateTracks(rows:Token[],kind:Kind){
  for(const set of buckets(rows,t=>t.track!).values()){
    const seen=new Map<number,Token>()
    for(const p of set){
      if(!Number.isFinite(p.at))continue
      const prev=seen.get(p.at)
      if(prev){
        const issue=pointName(p.at!,kind)+' 重复，请核对编号'
        prev.issue ||= issue
        p.issue ||= issue
      }
      seen.set(p.at!,p)
    }
    const bad=set.find(p=>p.issue)
    if(bad)for(const p of set)p.issue ||= '同次发音的第 '+bad.row+' 行有误'
    else if(set.length<2)set[0].issue='同次发音至少需要两个点'
  }
}
export type Series={label:string,grid:number[],tracks:Point[][],slices:Group[],key:string}
export function trajectories(points:Point[],labels:string[]){
  const byLabel=buckets(points,p=>p.label)
  const series:Series[]=[]
  const mixed:string[]=[]
  for(const label of labels){
    const grids=new Map<string,Series>()
    for(const track of buckets(byLabel.get(label)||[],p=>p.track!).values()){
      if(track.length<2)continue
      track.sort((a,b)=>a.at!-b.at!)
      const grid=track.map(p=>p.at!)
      const key=grid.join(',')
      let set=grids.get(key)
      if(!set){
        set={label,grid,key,slices:[],tracks:[]}
        grids.set(key,set)
      }
      set.tracks.push(track)
    }
    if(grids.size>1)mixed.push(label)
    for(const set of [...grids.values()].sort((a,b)=>b.tracks.length-a.tracks.length)){
      set.slices=set.grid.map((_,i)=>fit(set.tracks.map(t=>t[i])))
      series.push(set)
    }
  }
  return {series,mixed,slices:series.flatMap(t=>t.slices),n:series.reduce((sum,t)=>sum+t.tracks.length,0)}
}
export function distances(pts:{x:number,y:number}[]){
  const dist=(i:number,j:number)=>Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y)
  let length=0
  for(let i=1;i<pts.length;i++)length+=dist(i-1,i)
  return [dist(0,pts.length-1),length]
}
export function spanMs(track:Point[]){
  const durations=new Set(track.map(t=>t.duration).filter(t=>Number.isFinite(t)&&Number(t)>0))
  if(durations.size!==1||track.some(t=>t.duration!==undefined&&!(t.duration>0)))return NaN
  return [...durations][0]*(track.at(-1)!.at!-track[0].at!)/100
}

export const sheetNames={mono:'vowels_demo',target:'targets_demo',time:'time_demo'}
export const templateNames={mono:'元音数据模板',target:'手动目标点模板',time:'相对时间取样模板'}
export function headerFor(kind:Kind){
  return kind==='mono'?['Speaker','Vowel','F1_Hz','F2_Hz','Token']:
    ['Speaker','Token','Vowel',kind==='target'?'Target':'Time_pct','F1_Hz','F2_Hz',...(kind==='time'?['Duration_ms']:[])]
}
export function demoTracks(kind:Kind){
  const specs:Record<string,number[][]>=kind==='target'?{
    'ai':[[710,1540],[342,2330]],'au':[[755,1190],[384,810]],'iau':[[282,2650],[833,1470],[295,680]]
  }:{
    'iau':[[318,2420],[388,2265],[525,2000],[674,1730],[806,1340],[661,1020],[390,845]],
    'ei':[[520,2225],[496,2310],[464,2400],[417,2510],[357,2625],[312,2700],[279,2810]],
    'ou':[[543,828],[506,771],[470,731],[423,692],[370,655],[324,624],[275,603]]
  }
  const rows=[headerFor(kind)]
  let seed=1421
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)-.5
  let seq=0
  for(const [label,values] of Object.entries(specs)){
    for(let r=0;r<12;r++){
      const id='T'+String(++seq).padStart(3,'0')
      const dx=rand()*108,dy=rand()*54
      const duration=String(180+Math.round(rand()*58))
      values.forEach(([f1,f2],i)=>{
        const pos=kind==='target'?i+1:20+i*10
        const a=r?Math.round(f1+dy+rand()*39):f1,b=r?Math.round(f2+dx+rand()*71):f2
        rows.push(['S01',id,label,String(pos),String(a),String(b),...(kind==='time'?[duration]:[])])
      })
    }
  }
  return rows
}
