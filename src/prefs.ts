import {initial, fonts} from './plot.ts'
import {scales} from './math.ts'
import {trackModes,trackLayers,trackPresets} from './trajectories.ts'
import type {Settings} from './plot.ts'
export const modes=['点位图','散点图','椭圆图','组合图']
export const presets=[['current','当前画布'],['means','仅均值点和音标'],['scatter','仅散点'],['ellipse','均值和分布椭圆'],['ci','均值和置信椭圆']]
export const options=()=>({format:'SVG',preset:'current',print:'current',w:150,h:105,locked:true,dpi:600,outline:true,transparent:false})
export const limits:Record<string,number[]>={
  trackOpacity:[3,100],radius:[.4,6],stroke:[.2,4],opacity:[5,100],fill:[0,60],confidence:[50,99.99],custom:[1,99.99],
  tickSize:[5,22],axisSize:[5,26],labelSize:[6,40],w:[45,500],h:[40,500],dpi:[72,1200]
}
export const optionsList: Record<string,string[]>={
  scale:Object.keys(scales),mode:[...modes,...trackModes,'自定义'],ringScope:['ends','all','at'],coverage:['s1','s1.5','s2','90','95','99','custom'],
  font:fonts,axisFont:fonts,shape:['circle','square','triangle'],format:['SVG','PDF','PNG'],
  preset:[...presets,...trackPresets].map(a=>a[0]),print:['current','mono','color']
}
export const validColor=(c:any)=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)
export function clamp(key:string,value:any){
  const [lo,hi]=limits[key]
  return Math.min(hi,Math.max(lo,Number(value)||lo))
}
export function sanitize<T extends Record<string,any>>(template:T,loaded:any):T{
  const out:any={...template}
  if(!loaded)return out
  for(const k of Object.keys(template)){
    const v=loaded[k]
    if(v===undefined)continue
    if(optionsList[k]){if(optionsList[k].includes(v))out[k]=v}
    else if(k==='colors'){if(Array.isArray(v))out[k]=v.slice(0,1000).map((c:any)=>validColor(c)?c:'')}
    else if(limits[k]){if(Number.isFinite(v))out[k]=clamp(k,v)}
    else if(typeof template[k]==='boolean'){if(typeof v==='boolean')out[k]=v}
    else if(typeof template[k]==='string'&&(v===''||Number.isFinite(+v)&&Math.abs(+v)<1e7))out[k]=v===''?'':String(+v)
  }
  return out
}
export function sanitizeStyle(s:any){return sanitize(initial(),s)}
export function exported(s:Settings,o:ReturnType<typeof options>,motion=false){
  const copy={...s}
  if(o.print!=='current'){copy.mono=o.print==='mono';if(copy.mono){copy.grid=false;copy.fill=0}}
  if(motion&&o.preset!=='current'){
    const style=trackLayers(o.preset==='individual'?trackModes[0]:trackModes[1])
    Object.assign(copy,style,{annotations:s.annotations,arrows:s.arrows,nodes:s.nodes,dataEllipse:o.preset==='rings',ci:o.preset==='confidence'})
  }else if(o.preset!=='current'){
    const points=o.preset==='scatter'
    Object.assign(copy,{dots:points,means:!points,labels:!points,dataEllipse:o.preset==='ellipse',ci:o.preset==='ci',hull:false,links:false})
  }
  return copy
}
