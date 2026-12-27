import {scaleLinear} from 'd3-scale'
import {polygonHull} from 'd3-polygon'
import {ellipse, radius, inverse} from './math.ts'
import type {Group} from './math.ts'
import {layoutSpace,sequenceId} from './placement.ts'
import type {Kind,Series} from './trajectories.ts'
import {pointName} from './trajectories.ts'
export type Motion={kind:Kind,series:Series[]}
export const palette=['#315ffc','#10b5a6','#f26161','#c18913','#9950e9','#227bba','#c65592','#54803b','#845740','#4d58ac','#13847d','#e1732b']
export const fonts=['Charis SIL','Gentium Plus','Andika']
export const initial=()=>({
  scale:'praat',normalize:false,hzTicks:false,mode:'组合图',dots:true,means:true,labels:true,dataEllipse:true,ci:false,links:false,hull:false,grid:true,legend:false,
  individual:false,average:true,nodes:true,arrows:true,annotations:false,ringScope:'ends',ringAt:'',trackOpacity:24,
  coverage:'95',custom:95,confidence:95,fill:7,opacity:44,radius:2,stroke:.85,labelSize:17,tickSize:10,axisSize:11,font:fonts[0],axisFont:fonts[0],
  xmin:'',xmax:'',ymin:'',ymax:'',xstep:'',ystep:'',equal:false,mono:false,colors:[] as string[],shape:'circle',axes:true
})
export type Settings=ReturnType<typeof initial>
export type Shift=Record<string,number[]>
export const cm=(mm:number)=>mm*72/25.4
export function coordUnit(method:string){
  return method==='z'?'z':method==='hz'?'Hz':method==='log'?'log₁₀ Hz':'Bark'
}
export const methodOf=(s:Settings)=>s.normalize?'z':s.scale
export function coverage(s:Settings){
  return s.coverage.startsWith('s')?1-Math.exp(-.5*Number(s.coverage.slice(1))**2):
    (s.coverage==='custom'?s.custom:Number(s.coverage))/100
}
export function color(index:number,s:Settings){return s.mono?'#15171b':s.colors[index]||palette[index%palette.length]}
export const esc=(s:any)=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
export type Mark={kind:'path'|'circle'|'text',x?:number,y?:number,size?:number,name?:string,text?:string,center?:string,angle?:number,fill?:string,alpha?:number,line?:string,weight?:number,dash?:string,d?:string,id?:number,group?:number|string,clip?:boolean}
export type Scene={title?:string,w:number,h:number,marks:Mark[],clip:number[],warn:string,unit:string,centers:Record<string,number[]>}
const rn=(n:number)=>+n.toFixed(3)
const path=(a:number[][],close=false)=>a.map(([x,y],i)=>(i?'L':'M')+rn(x)+' '+rn(y)).join('')+(close?'Z':'')
function extent(lo:number,hi:number,min:any,max:any,step:any,method:string,ax:string,notes:Set<string>){
  let extent:number[]
  if(!Number.isFinite(lo+hi)){lo=0;hi=1}
  if(hi-lo<.0001){lo-=method==='hz'?100:.4;hi+=method==='hz'?100:.4}
  const pad=(hi-lo)*.065
  const want=method==='hz'?(ax==='x'?[500,3000]:[200,1000]):method==='praat'||method==='tm'?(ax==='x'?[6,16]:[2,8]):null
  if(want&&lo>want[0]+.025*(want[1]-want[0])&&hi<want[1]-.025*(want[1]-want[0]))extent=want
  else extent=scaleLinear().domain([lo-pad,hi+pad]).nice(6).domain()
  const a=min!==''&&min!=null?+min:extent[0], b=max!==''&&max!=null?+max:extent[1]
  if(a>=b||!Number.isFinite(a+b)||b-a<1e-7){notes.add('坐标范围无效，已自动取值')}
  else extent=[a,b]
  if(step&&(+step<=0||(extent[1]-extent[0])/step>50))notes.add('刻度间距不合适，已自动取值')
  return extent
}
export function buildPlot(gs:Group[],keys:string[],s:Settings,offsets:Shift,width=150,height=105,motion?:Motion):Scene{
  const w=cm(width),h=cm(height),marks:Mark[]=[],notes=new Set<string>()
  const method=methodOf(s),hzTicks=s.hzTicks&&method!=='z'&&method!=='hz'
  const unit=hzTicks?'Hz':coordUnit(method)
  const text=(x:number,y:number,txt:string,size:number,center='middle',name=s.axisFont,angle=0,group?:number|string)=>{
    marks.push({kind:'text',text:txt,size,center,name,x,y,angle,group,fill:'#131721'})
  }
  const line=(a:number[][],stroke:string,weight:number)=>marks.push({kind:'path',d:path(a),line:stroke,weight})
  let xl=Infinity,xh=-Infinity,yl=Infinity,yh=-Infinity
  const indexByKey=new Map(keys.map((k,i)=>[k,i]))
  const colors=gs.map(g=>color(indexByKey.get(g.label)??0,s))
  const slots=motion?.series.flatMap(set=>set.grid.map((at,i)=>({at,edge:i===0||i===set.grid.length-1})))
  const atRing=(i:number)=>!slots||s.ringScope==='all'||(s.ringScope==='ends'?slots[i].edge:s.ringAt!==''&&slots[i].at===Number(s.ringAt))
  if(slots&&(s.ci||s.dataEllipse)&&!slots.some((_,i)=>atRing(i)))notes.add('当前数据中没有指定的椭圆位置')
  const factors=gs.map((g,i)=>[s.dataEllipse&&atRing(i)?radius(coverage(s),g.n):0,s.ci&&atRing(i)?radius(s.confidence/100,g.n,true):0])
  gs.forEach((g,i)=>{
    if((s.dataEllipse||s.ci)&&atRing(i)&&!g.valid)notes.add('部分组无法拟合椭圆，详见统计')
    if(s.ci&&atRing(i)&&g.valid&&g.n<8)notes.add('小样本的均值置信范围可能很大')
    for(const p of g.points){xl=Math.min(xl,p.x);xh=Math.max(xh,p.x);yl=Math.min(yl,p.y);yh=Math.max(yh,p.y)}
    if(g.valid){
      const k=Math.max(...factors[i])
      xl=Math.min(xl,g.x-k*g.sx);xh=Math.max(xh,g.x+k*g.sx)
      yl=Math.min(yl,g.y-k*g.sy);yh=Math.max(yh,g.y+k*g.sy)
    }
  })
  let [x0,x1]=extent(xl,xh,s.xmin,s.xmax,s.xstep,method,'x',notes)
  let [y0,y1]=extent(yl,yh,s.ymin,s.ymax,s.ystep,method,'y',notes)
  const ax=s.axes,left=ax?Math.min(w*.23,14+s.axisSize+s.tickSize*((method==='hz'||hzTicks)?2.4:1.55)):8
  const top=ax?Math.max(10,s.tickSize):6
  const bottom=h-(ax?Math.min(h*.29,11+s.axisSize+s.tickSize):6)
  const right=w-(s.legend?Math.min(w*.29,32+gs.reduce((n,g)=>Math.max(n,g.label.length),2)*s.tickSize*.64):ax?Math.max(14,1.36*s.tickSize):8)
  const pw=right-left,ph=bottom-top
  if(s.equal){
    const k=Math.max((x1-x0)/pw,(y1-y0)/ph)
    const xp=(pw*k-(x1-x0))/2,yp=(ph*k-(y1-y0))/2
    x0-=xp;x1+=xp;y0-=yp;y1+=yp
  }
  if(x0>xl||x1<xh||y0>yl||y1<yh)notes.add('部分数据或椭圆在坐标范围外')
  const X=scaleLinear().domain([x1,x0]).range([left,right]),Y=scaleLinear().domain([y0,y1]).range([top,bottom])
  function ticks(map:any,step:any,len:number,n:number){
    const [a,b]=map.domain().sort((p:number,q:number)=>p-q)
    if(step>0&&(b-a)/step<=50){
      const out=[]
      for(let i=0,start=Math.ceil(a/step-1e-8)*step;i<52&&start+i*step<=b+1e-7;++i)out.push(start+i*step)
      return out
    }
    return map.ticks(Math.max(2,Math.min(n,Math.floor(len/(s.tickSize*(hzTicks||method==='hz'?3.8:2.4))))))
  }
  const label=(v:number)=>hzTicks?String(Math.round(inverse(v,method))):String(+v.toFixed(5))
  const xt=ticks(X,+s.xstep,pw,6),yt=ticks(Y,+s.ystep,ph,method==='praat'||method==='tm'?4:5)
  for(const x of xt){
    const px=X(x)
    if(s.grid) line([[px,top],[px,bottom]],'#d9dee6',.48)
    if(ax){line([[px,bottom],[px,bottom+3]],'#181c22',.65);text(px,bottom+4+s.tickSize*.55,label(x),s.tickSize)}
  }
  for(const y of yt){
    const py=Y(y)
    if(s.grid)line([[left,py],[right,py]],'#d9dee6',.48)
    if(ax){line([[left-3,py],[left,py]],'#181c22',.65);text(left-6,py,label(y),s.tickSize,'end')}
  }
  if(ax){
    line([[left,top],[left,bottom],[right,bottom]],'#131823',.82)
    text((left+right)/2,h-3-s.axisSize*.55,'F2 ('+unit+')',s.axisSize)
    text(s.axisSize*.65+1,(top+bottom)/2,'F1 ('+unit+')',s.axisSize,'middle',s.axisFont,-90)
  }
  const means=gs.map(g=>[X(g.x),Y(g.y)])
  if(!motion&&s.hull&&means.length>=3){
    const poly=polygonHull(means)
    if(poly)marks.push({kind:'path',d:path(poly,true),line:'#525d70',dash:'3 2',weight:s.stroke,clip:true})
  }
  if(!motion&&s.links&&means.length>1)marks.push({kind:'path',d:path(means),line:'#596579',weight:s.stroke,clip:true})
  const space=motion&&(s.labels||s.annotations)?layoutSpace(left,top,pw,ph):null
  function ring(i:number,j:number){
    const g=gs[i],k=factors[i][j]
    if(k&&g.valid){
      const contour=ellipse(g,k).map(([x,y])=>[X(x),Y(y)])
      space?.trace(contour,4,.55)
      const d=path(contour,true)
      if(s.fill>0)marks.push({kind:'path',d,fill:colors[i],alpha:Math.min(.65,(j===0?1:2)*s.fill/100),clip:true})
      marks.push({kind:'path',d,line:colors[i],weight:s.stroke*(j?1.3:1),dash:j?'3 1.8':undefined,clip:true})
    }
  }
  gs.forEach((g,i)=>ring(i,0))
  if(motion){
    gs.forEach((g,i)=>ring(i,1))
    // Store arrows and open start markers as ordinary vector paths for SVG, PDF and PNG.
    let probeBudget=4500
    function trace(coords:number[][],ink:string,average:boolean,ids?:number[]){
      const weight=average?s.stroke*1.9:!s.average?s.stroke*1.2:s.stroke*.85
      const alpha=average?1:Math.max(s.average?0:.52,s.trackOpacity/100)
      const dot=Math.max(1.2,s.radius*(average?1.25:.83))
      if(space&&(average||probeBudget>0)){
        const cost=average?12:s.average?1:3
        space.trace(coords,cost,average?1.5:.64)
        for(const [x,y] of coords)space.box(x,y,dot,dot,cost)
        if(!average)probeBudget-=coords.length
      }
      const last=coords.length-1
      const stroke={line:ink,weight,alpha,clip:true}
      marks.push({kind:'path',d:path(coords),...stroke})
      if(s.arrows){
        const [x,y]=coords[last]
        let i=last-1
        while(i>0&&Math.hypot(x-coords[i][0],y-coords[i][1])<.2)i--
        const dx=x-coords[i][0],dy=y-coords[i][1],len=Math.hypot(dx,dy)
        if(len>.2){
          const ux=dx/len,uy=dy/len
          const offset=s.nodes?Math.min(dot*.9,len*.24):0
          const size=Math.min(Math.max(4,weight*2.8+2.5),Math.max(2.5,len-offset))
          const px=x-offset*ux,py=y-offset*uy
          const corner=(side:number)=>[px-size*(ux+side*.48*uy),py-size*(uy-side*.48*ux)]
          marks.push({kind:'path',d:path([[px,py],corner(1),[px-.79*size*ux,py-.79*size*uy],corner(-1)],true),fill:ink,alpha,clip:true})
        }
      }
      if(s.nodes)coords.forEach(([x,y],j)=>{
        const id=ids?.[j]
        if(j===0){
          const r=dot*1.17
          const rim=Array.from({length:24},(_,k)=>[x+r*Math.cos(k*Math.PI/12),y+r*Math.sin(k*Math.PI/12)])
          marks.push({kind:'path',d:path(rim,true),fill:'#ffffff',...stroke,weight:Math.min(weight,1.4),id})
        }else marks.push({kind:'circle',x,y,size:dot*(j===last?1:.78),alpha,fill:ink,clip:true,id})
      })
    }
    if(s.individual)for(const set of motion.series){
      const ink=color(indexByKey.get(set.label)??0,s)
      for(const tr of set.tracks)trace(tr.map(p=>[X(p.x),Y(p.y)]),ink,false,tr.map(p=>p.id))
    }
    if(s.average)for(const set of motion.series){
      const ink=color(indexByKey.get(set.label)??0,s)
      trace(set.slices.map(g=>[X(g.x),Y(g.y)]),ink,true,set.tracks.length===1?set.tracks[0].map(p=>p.id):undefined)
    }
    if(!s.average&&!s.individual)notes.add('请开启平均轨迹或个体轨迹')
  }
  if(!motion&&s.dots)gs.forEach((g,i)=>{
    for(const p of g.points){
      const x=X(p.x),y=Y(p.y),r=s.radius,body={fill:colors[i],alpha:s.opacity/100,clip:true,id:p.id}
      if(s.shape==='circle')marks.push({kind:'circle',x,y,size:r,...body})
      else marks.push({kind:'path',d:path(s.shape==='square'?[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]]:[[x,y-r*1.3],[x-r*1.2,y+r],[x+r*1.2,y+r]],true),...body})
    }
  })
  const previous:number[][]=[]
  const slotByLabel=indexByKey
  // Penalize collisions with nearby points, numeric centers and the two ellipse contours.
  function suggest(g:Group,i:number,ww:number):number[]{
    const [mx,my]=means[i],sz=s.labelSize,hh=sz*.44
    const scatter=(motion?s.individual:s.dots)?g.points.slice(0,240).map(p=>[X(p.x),Y(p.y)]):[]
    const rx=g.sx*pw/(x1-x0),ry=g.sy*ph/(y1-y0)
    let min=Infinity,result=[0,0]
    const collides=(p:number[],x:number,y:number,d:number)=>Math.abs(x-p[0])<ww+d&&Math.abs(y-p[1])<hh+d
    const q=(x:number,y:number)=>{
      const u=(mx-x)/rx,v=(y-my)/ry
      return Math.sqrt((u*u-2*u*v*g.rho+v*v)/(1-g.rho**2))
    }
    for(const sign of [1,-1])for(const side of [-.56,.58,0,-.95,.97])for(const reach of [1,1.36,1.8]){
      let dx=sign*(ww+4)*reach*(Math.abs(side)>.9?.7:1),dy=side*sz*reach
      const x=mx+dx,y=my+dy
      let score=reach*1.8+(sign===1?0:.34)+Math.abs(side+.56)
      if(x-ww<left||x+ww>right||y-hh<top||y+hh>bottom)score+=150
      if(previous.some(([px,py,width])=>Math.abs(px-x)<width+ww&&Math.abs(py-y)<sz))score+=180
      if(means.some(p=>collides(p,x,y,3)))score+=12
      for(const p of scatter)if(collides(p,x,y,s.radius))score+=1.5
      if(g.valid){
        const values=[q(x-ww*.79,y-hh),q(x+ww*.79,y-hh),q(x-ww*.79,y+hh),q(x+ww*.79,y+hh),q(x,y)]
        for(const k of factors[i])if(k>0&&Math.min(...values)<k&&Math.max(...values)>k)score+=6
      }
      if(score<min){min=score;result=[dx,dy]}
    }
    return result
  }
  const centers:Record<string,number[]>={}
  let legendRow=0
  gs.forEach((g,i)=>{
    if(!motion)ring(i,1)
    const slot=String(slotByLabel.get(g.label))
    if(centers[slot])return
    centers[slot]=means[i]
    const [x,y]=means[i]
    if(!motion&&s.means)marks.push({kind:'circle',x,y,size:Math.max(2.1,s.radius*1.65),fill:colors[i],clip:true})
    if(s.labels&&x>=left&&x<=right&&y>=top&&y<=bottom){
      const ww=Math.min(pw*.48,s.labelSize*(Math.max(1,Array.from(g.label.replace(/\p{Mark}/gu,'')).length)*.28+.04))
      const key=String(slotByLabel.get(g.label)),off=offsets[key]
      const [dx,dy]=off?[off[0]*pw,off[1]*ph]:space?space.place(x,y,ww,s.labelSize*.49):s.means?suggest(g,i,ww):[0,0]
      const tx=Math.min(right-ww,Math.max(left+ww,x+dx)),ty=Math.min(bottom-s.labelSize*.53,Math.max(top+s.labelSize*.53,y+dy))
      space?.box(tx,ty,ww+1,s.labelSize*.5,255)
      previous.push([tx,ty,ww]);text(tx,ty,g.label,s.labelSize,'middle',s.font,0,+key)
    }
    if(s.legend){
      const py=top+s.tickSize*(legendRow++*1.55+.8)
      if(py<=h-4){
        marks.push({kind:'circle',x:right+12,y:py,size:2.8,fill:colors[i]})
        text(right+19,py,g.label,s.tickSize,'start',s.font)
      }else notes.add('图例过长，请增大图高或减少分组')
    }
  })
  if(motion&&s.annotations&&space){
    const fs=Math.max(6,s.tickSize*.83)
    let idx=0
    for(const set of motion.series){
      const root='a'+indexByKey.get(set.label)+'_'+sequenceId(set.key)+'_'
      const coords=means.slice(idx,idx+set.grid.length)
      const ink=colors[idx]
      const annotationInk='#'+[1,3,5].map(k=>Math.round(parseInt(ink.slice(k,k+2),16)*.68).toString(16).padStart(2,'0')).join('')
      coords.forEach(([x,y],i)=>{
        if(x<left||x>right||y<top||y>bottom)return
        const tag=pointName(set.grid[i],motion.kind),key=root+i,off=offsets[key]
        const rx=Math.min(pw*.48,tag.length*fs*.31),ry=fs*.55
        const [dx,dy]=off?[off[0]*pw,off[1]*ph]:space.place(x,y,rx,ry,true)
        const tx=Math.min(right-rx,Math.max(left+rx,x+dx)),ty=Math.min(bottom-ry,Math.max(top+ry,y+dy))
        space.box(tx,ty,rx+.75,ry,255)
        centers[key]=[x,y]
        text(tx,ty,tag,fs,'middle',s.axisFont,0,key)
        marks[marks.length-1].fill=annotationInk
      })
      idx+=set.grid.length
    }
  }
  if(!gs.length)notes.add('当前筛选条件下没有可绘制的记录')
  if(!motion&&!s.dots&&!s.labels&&!s.means&&!s.dataEllipse&&!s.ci&&!s.hull&&!s.links)notes.add('请至少开启一个图层')
  return {w,h,marks,clip:[left,top,pw,ph],warn:[...notes].join('。'),unit,centers}
}
export function wrapSVG(sc:Scene,body:string,transparent=false,interactive=false,extra=''){
  const [x,y,w,h]=sc.clip
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+rn(sc.w*25.4/72)+'mm" height="'+rn(sc.h*25.4/72)+'mm" viewBox="0 0 '+sc.w+' '+sc.h+'" role="img" aria-label="'+esc(sc.title||'F2 × F1')+'"><defs><clipPath id="graph"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/></clipPath>'+extra+'</defs>'+(transparent?'':'<rect width="100%" height="100%" fill="#ffffff"/>')+body+'</svg>'
}
export function svgMark(m:Mark,interactive=false){
  const attrib=(m.clip?' clip-path="url(#graph)"':'')+' fill="'+(m.fill||'none')+'"'+(m.line?' stroke="'+m.line+'" stroke-width="'+m.weight+'" stroke-linejoin="round"':'')+(m.dash?' stroke-dasharray="'+m.dash+'"':'')+(m.alpha!=null?' opacity="'+rn(m.alpha)+'"':'')+(m.id!=null&&interactive?' data-token="'+m.id+'"':'')
  if(m.kind==='circle')return '<circle cx="'+rn(m.x!)+'" cy="'+rn(m.y!)+'" r="'+rn(m.size!)+'"'+attrib+'/>'
  if(m.kind==='path')return '<path d="'+m.d+'"'+attrib+'/>'
  return '<text transform="translate('+rn(m.x!)+' '+rn(m.y!)+') rotate('+m.angle+')" y="'+rn(m.size!*.32)+'" font-family="'+esc(m.name)+', serif" text-anchor="'+m.center+'" font-size="'+m.size+'"'+attrib+(interactive&&m.group!=null?' data-label="'+m.group+'"':'')+'>'+esc(m.text)+'</text>'
}
export const preview=(s:Scene,transparent=false)=>wrapSVG(s,s.marks.map(m=>svgMark(m,true)).join(''),transparent,true)
