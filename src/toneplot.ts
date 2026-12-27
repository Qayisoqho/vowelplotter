import {scaleLinear} from 'd3-scale'
import {buckets} from './math.ts'
import {color,cm} from './plot.ts'
import type {Scene,Settings,Mark,Shift} from './plot.ts'
import {atMs,included,val,manualKey} from './tone.ts'
import type {ToneSettings,ToneSeries,Rules} from './tone.ts'

const finite=Number.isFinite
const rn=(x:number)=>+x.toFixed(3)
const path=(a:number[][])=>a.map(([x,y],i)=>(i?'L':'M')+rn(x)+' '+rn(y)).join('')
// Hermite interpolation with sign-limited harmonic tangents. No synthetic samples
// enter statistics and missing observations split the line before interpolation.
export function curve(coords:number[][],smooth:boolean){
  if(!smooth||coords.length<3)return path(coords)
  const slope=coords.slice(1).map(([x,y],i)=>(y-coords[i][1])/(x-coords[i][0]))
  if(slope.some((m,i)=>!finite(m)||coords[i+1][0]<=coords[i][0]))return path(coords)
  const tangent=coords.map((_,i)=>i===0?slope[0]:i===slope.length?slope[i-1]:slope[i]*slope[i-1]<=0?0:2/(1/slope[i]+1/slope[i-1]))
  let d=path(coords.slice(0,1))
  for(let i=1;i<coords.length;i++){
    const [x,y]=coords[i-1],[u,v]=coords[i],h=(u-x)/3
    d+='C'+[x+h,y+h*tangent[i-1],u-h,v-h*tangent[i],u,v].map(rn).join(' ')
  }
  return d
}
function split<T>(pts:T[],ok:(v:T)=>boolean){
  const chunks:T[][]=[];let segment:T[]=[]
  for(const p of pts){
    if(ok(p)){if(!segment.length)chunks.push(segment);segment.push(p)}
    else segment=[]
  }
  return chunks
}
const dashList=['','5 2.5','1.4 2.2','6 2 1.5 2','8 3.5','3 1.8']
const textWidth=(t:string,size:number)=>[...t].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.58)*size,0)
export function tonePlot(series:ToneSeries[],q:ToneSettings,s:Settings,manual:Rules,offsets:Shift,width=150,height=105,panels=false):Scene{
  const w=cm(width),h=cm(height),marks:Mark[]=[],notes=new Set<string>(),centers:Shift={}
  const axes=s.axes,units={t:q.stave==='lines'?'Tone level':'T',hz:'F0 (Hz)',lz:'LZ',log:'log10 F0 (Hz)',st:'ST (re 100 Hz)'}
  const unit=units[q.scale],isT=q.scale==='t',zones=isT&&q.stave==='zones',ms=q.time==='ms'
  const individual=q.mode===0||q.individual,average=q.mode!==0
  const band=(s:{sd:number,ci:number})=>q.mode===2?(q.band==='ci'?s.ci:s.sd):0
  const sets=panels?[...buckets(series,s=>s.who).values()]:[series]
  const cols=Math.ceil(Math.sqrt(sets.length||1)),rows=Math.ceil(sets.length/cols)||1
  const cellW=w/cols,cellH=h/rows
  const factor=Math.min(1,cellW/275,cellH/202)
  const font=s.tickSize*factor,az=s.axisSize*factor,labelSize=s.labelSize*factor
  if(cellW<180||cellH<122)notes.add('单图较小，请增大导出尺寸或分批绘制')
  const ink='#202735',grid='#d5dce8'
  function text(x:number,y:number,txt:string,size=font,center='middle',angle=0,group?:string,fill=ink){
    marks.push({kind:'text',text:txt,size,center,name:group?s.font:s.axisFont,x,y,angle,group,fill})
  }
  const line=(a:number[][],stroke:string,weight:number,dash?:string)=>marks.push({kind:'path',d:path(a),line:stroke,weight,dash})
  const data:Mark[]=[],r=Math.max(.35,s.radius*factor)
  let xmin=0,xmax=ms?0:100,ymin=isT?(zones?0:1):Infinity,ymax=isT?5:-Infinity
  const measure=(x:number,y:number,d=0)=>{
    if(!finite(x)||!finite(y))return
    xmax=Math.max(xmax,x)
    ymin=Math.min(ymin,y-(d||0));ymax=Math.max(ymax,y+(d||0))
  }
  const speakers=[...new Set(series.map(set=>set.who))]
  const overlay=q.pool==='overlay'&&speakers.length>1
  const textFor=(set:ToneSeries)=>(overlay?set.who+' · ':'')+set.label+(q.annotations&&manual[manualKey(set)]?' '+manual[manualKey(set)]:'')
  let longest=0
  for(const set of series){
    if(q.labels)longest=Math.max(longest,textWidth(textFor(set),labelSize))
    if(average)for(const a of set.summary)measure(atMs(a,q),a.value,band(a))
    if(individual)for(const tr of set.tracks)for(const p of tr)if(included(p))measure(atMs(p,q),val(p,q))
  }
  if(!finite(ymin+ymax)){ymin=0;ymax=1}
  if(ymax-ymin<1e-9){ymax+=.5;ymin-=.5}
  if(!isT||ymin<(zones?0:1)||ymax>5){
    const pad=.06*(ymax-ymin)
    ;[ymin,ymax]=scaleLinear().domain([ymin-pad,ymax+pad]).nice(6).domain()
  }
  if(ms)xmax=scaleLinear().domain([0,xmax||100]).nice(6).domain()[1]
  const yScale=scaleLinear().domain([ymin,ymax]),xScale=scaleLinear().domain([xmin,xmax])
  const yt=isT&&ymax-ymin<12?Array.from({length:Math.floor(ymax)-Math.ceil(ymin)+1},(_,i)=>Math.ceil(ymin)+i):yScale.ticks(6)
  const xt=ms?xScale.ticks(6):Array.from({length:cellW>305?11:6},(_,i)=>i*(cellW>305?10:20))
  const tick=(num:number)=>String(+num.toPrecision(6))
  const zonesShown=zones&&axes&&q.mode===3
  const zoneSpace=zonesShown?font*1.6:0
  const left=axes?Math.min(cellW*.28,az+zoneSpace+Math.max(1.4,...yt.map(n=>tick(n).length*.54))*font+12*factor):9*factor
  const right=Math.min(cellW*.34,Math.max(17*factor,longest+11*factor,zones&&axes?font*2.1:0))
  const bottom=axes?Math.min(cellH*.22,font+az+14*factor):9*factor
  const top=(panels?az+13*factor:12*factor)
  const pw=cellW-left-right,ph=cellH-top-bottom
  function node(x:number,y:number,slot:number,size:number,fill:string,alpha:number,id?:number){
    const mark:Mark={kind:'circle',x,y,size,fill,alpha,id,clip:true}
    if((q.shapes||s.mono)&&slot%4){
      const coords=slot%4===1?[[-1,-1],[1,-1],[1,1],[-1,1]]:slot%4===2?[[0,-1.32],[1.24,1],[-1.24,1]]:[[0,-1.35],[1.2,0],[0,1.35],[-1.2,0]]
      mark.kind='path';mark.d=path(coords.map(([u,v])=>[x+u*size,y+v*size]))+'Z'
    }
    data.push(mark)
  }
  const filled:Mark[]=[],tags:Mark[]=[]
  for(const [panel,group] of sets.entries()){
    const l=panel%cols*cellW+left,t=Math.floor(panel/cols)*cellH+top,b=t+ph,e=l+pw
    const X=xScale.range([l,e]),Y=yScale.range([b,t])
    if(panels&&group.length)text((l+e)/2,t-az,group[0].who,az)
    if(zonesShown){
      const neutral=s.mono?'#303030':'#4369a5'
      for(let n=1;n<=5;n++){
        const above=Y(n),below=Y(n-1)
        if(n%2)marks.push({kind:'path',d:path([[l,above],[e,above],[e,below],[l,below]])+'Z',fill:neutral,alpha:.048})
        if(below-above>font*1.15)text(l-2.15*font,(above+below)/2,n+'度',font*.8,'middle',0,undefined,s.mono?'#484848':'#495e80')
      }
    }
    if(s.grid)for(const n of xt)line([[X(n),b],[X(n),t]],grid,.42*factor)
    for(const n of yt){
      const y=Y(n)
      if(s.grid||q.mode===3&&n>=(zones?0:1)&&n<=5)line([[l,y],[e,y]],grid,(isT?.65:.45)*factor)
      if(axes)text(l-5*factor,y,tick(n),font,'end')
    }
    if(axes){
      line([[l,t],[l,b],[e,b]],ink,.75*factor)
      text(l-left+az*.8,(t+b)/2,unit,az,'middle',-90)
      for(const n of xt)text(X(n),b+font*.88,tick(n))
      text((l+e)/2,b+bottom-az*.75,ms?'Time (ms)':'Time (%)',az)
    }
    const toLabel:{key:string,txt:string,x:number,y:number,col:string}[]=[]
    for(const set of group){
      const slot=set.slot,col=color(slot,s),speakerIndex=speakers.indexOf(set.who)
      const dash=overlay?dashList[speakerIndex%dashList.length]:q.dashes||s.mono?dashList[slot%dashList.length]:''
      const lineWeight=Math.max(.2,s.stroke*factor)
      if(q.mode===2){
        for(const list of split(set.summary,a=>finite(a.value+band(a)+atMs(a,q)))){
          if(list.length<2)continue
          const hi=list.map(p=>[X(atMs(p,q)),Y(p.value+band(p))])
          const lo=list.map(p=>[X(atMs(p,q)),Y(p.value-band(p))]).reverse()
          filled.push({kind:'path',fill:col,d:path([...hi,...lo])+'Z',alpha:s.mono?.085:.14,clip:true})
        }
      }
      if(individual)for(const tr of set.tracks){
        for(const list of split(tr,p=>included(p)&&finite(val(p,q)+atMs(p,q)))){
          const a=list.map(p=>[X(atMs(p,q)),Y(val(p,q))])
          const alpha=Math.max(.03,s.trackOpacity/100)
          if(a.length>1)data.push({kind:'path',d:curve(a,q.smooth),line:col,weight:lineWeight*(average?.68:.88),dash,alpha,clip:true})
          if(q.nodes||a.length===1)list.forEach((p,i)=>node(a[i][0],a[i][1],slot,average?r*.68:r,col,Math.min(1,alpha+.14),p.id))
        }
      }
      if(average){
        const index=new Map<number,number>()
        for(const tr of set.tracks)for(const p of tr)if(included(p)&&finite(val(p,q)+atMs(p,q))&&!index.has(p.at))index.set(p.at,p.id)
        for(const list of split(set.summary,a=>finite(a.value+atMs(a,q)))){
          const a=list.map(p=>[X(atMs(p,q)),Y(p.value)])
          if(a.length>1)data.push({kind:'path',d:curve(a,q.smooth),line:col,weight:lineWeight*1.28,dash,clip:true})
          if(q.nodes||a.length===1)list.forEach((p,i)=>node(a[i][0],a[i][1],slot,r,col,1,-1-index.get(p.at)!))
        }
      }
      const end=set.summary.filter(p=>finite(atMs(p,q)+p.value)).at(-1)
      if(q.labels&&end)toLabel.push({key:'t'+slot+'_'+(overlay?speakerIndex:panel),txt:textFor(set),x:X(atMs(end,q)),y:Y(end.value),col})
    }
    // Reserve a separate label column and spread converging endpoints vertically.
    toLabel.sort((u,v)=>u.y-v.y)
    const sep=Math.min(labelSize*1.32,ph/Math.max(1,toLabel.length))
    if(sep<labelSize)notes.add('调类名称较密，请减小字号或拖动名称')
    let prev=t-sep
    for(const [i,item] of toLabel.entries()){
      const {key,txt,x,y,col}=item,off=offsets[key]
      const sz=Math.min(labelSize,(right-7*factor)/Math.max(1,textWidth(txt,1)))
      const half=textWidth(txt,sz)/2
      const dx=e+5*factor+half,dy=Math.min(b-(toLabel.length-i-1)*sep,Math.max(y,prev+sep))
      prev=dy
      centers[key]=[dx,dy]
      const tx=off?Math.min(e+right-half,Math.max(l+half,dx+off[0]*w)):dx
      const ty=off?Math.min(b,Math.max(t,dy+off[1]*h)):dy
      if(!off&&(Math.abs(ty-y)>sz*.38||x<e-3*factor))tags.push({kind:'path',d:path([[x+2*factor,y],[e+3*factor,ty]]),line:col,weight:.45*factor,alpha:.55,dash:'1.4 1.2'})
      tags.push({kind:'text',x:tx,y:ty,angle:0,center:'middle',size:sz,text:txt,group:key,fill:'#'+[1,3,5].map(i=>Math.round(parseInt(col.slice(i,i+2),16)*.77).toString(16).padStart(2,'0')).join(''),name:s.font})
    }
  }
  for(const layer of [filled,data,tags])for(const m of layer)marks.push(m)
  return {w,h,marks,clip:[0,0,w,h],warn:[...notes].join('。'),unit,centers,title:'F0 · Tone contours'}
}
