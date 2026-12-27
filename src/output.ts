import {PDFDocument,rgb,pushGraphicsState,popGraphicsState,rectangle,clip,endPath} from 'pdf-lib'
import openType from 'opentype.js'
import {svgMark,wrapSVG} from './plot.ts'
import type {Mark,Scene} from './plot.ts'
import {download} from './io.ts'
declare const FONT_BYTES: Record<string,string>
const faces:Record<string,any>={}
function bytes(base64:string){
  const str=atob(base64),buf=new Uint8Array(str.length)
  for(let i=0;i<buf.length;i++)buf[i]=str.charCodeAt(i)
  return buf
}
function css(names:string[]){return [...new Set(names)].map(n=>'@font-face{font-family:"'+n+'";src:url(data:font/ttf;base64,'+FONT_BYTES[n]+') format("truetype");font-display:swap}').join('')}
export function loadFonts(){
  const e=document.createElement('style')
  e.textContent=css(Object.keys(FONT_BYTES));document.head.appendChild(e)
}
function pathOf(m:Mark){
  const n=m.name!
  const face=faces[n]??(faces[n]=openType.parse(bytes(FONT_BYTES[n]).buffer))
  if(![...m.text!].every(c=>face.charToGlyphIndex(c)>0)||/\p{Mark}/u.test(m.text!))return null
  const size=m.size!,w=face.getAdvanceWidth(m.text,size)
  const start=m.center==='middle'?-w/2:m.center==='end'?-w:0
  const p=face.getPath(m.text,start,size*.32,size)
  if(m.angle===-90){
    for(const cmd of p.commands)for(const key of ['','1','2'])if('x'+key in cmd){
      const x=cmd['x'+key];cmd['x'+key]=cmd['y'+key];cmd['y'+key]=-x
    }
  }
  return p.toPathData(3)
}
// Unsupported font scripts and combining marks use the browser's own text shaping.
// Only these labels are embedded as lossless images. All plot geometry stays vector.
function rasterText(m:Mark){
  const c=document.createElement('canvas'),ctx=c.getContext('2d')!
  const resolution=12
  const font=m.size+'px "'+m.name+'", "Microsoft YaHei", sans-serif'
  ctx.font=font
  const w=ctx.measureText(m.text!).width+2*m.size!,h=m.size!*2.5
  c.width=Math.min(12000,Math.ceil((m.angle?h:w)*resolution))
  c.height=Math.min(12000,Math.ceil((m.angle?w:h)*resolution))
  if(c.width*c.height>24000000)throw Error('标签过长，请缩短名称后导出。')
  ctx.translate(c.width/2,c.height/2);ctx.scale(resolution,resolution)
  if(m.angle)ctx.rotate(-Math.PI/2)
  ctx.fillStyle=m.fill!;ctx.font=font;ctx.textAlign='center';ctx.fillText(m.text!,0,m.size!*.32)
  const dx=m.center==='middle'?0:(m.center==='start'?1:-1)*(w/2-m.size!)
  return {url:c.toDataURL(),w:c.width/resolution,h:c.height/resolution,x:m.x!-c.width/(2*resolution)+dx,y:m.y!-c.height/(2*resolution)}
}
function saveSvg(sc:Scene,outline:boolean,transparent:boolean){
  let fallback=0
  const names:string[]=[]
  const body=sc.marks.map(m=>{
    if(m.kind!=='text'||!outline){
      if(m.name)names.push(m.name)
      return svgMark(m)
    }
    const d=pathOf(m)
    if(d)return '<path transform="translate('+m.x+' '+m.y+')" fill="'+m.fill+'" d="'+d+'"/>'
    const p=rasterText(m);fallback++
    return '<image x="'+p.x+'" y="'+p.y+'" width="'+p.w+'" height="'+p.h+'" xlink:href="'+p.url+'"/>'
  }).join('')
  return {source:wrapSVG(sc,body,transparent,false,names.length?'<style>'+css(names)+'</style>':''),fallback}
}
function hex(s:string){return rgb(+('0x'+s.slice(1,3))/255,+('0x'+s.slice(3,5))/255,+('0x'+s.slice(5,7))/255)}
async function savePdf(sc:Scene,transparent:boolean){
  const pdf=await PDFDocument.create(),page=pdf.addPage([sc.w,sc.h])
  pdf.setCreator('Vowel Plotter');pdf.setTitle(sc.title||'F2 × F1')
  if(!transparent)page.drawRectangle({x:0,y:0,width:sc.w,height:sc.h,color:rgb(1,1,1)})
  let fallback=0,clipped=false
  const [x,y,w,h]=sc.clip
  for(const m of sc.marks){
    if(m.clip&&!clipped){page.pushOperators(pushGraphicsState(),rectangle(x,sc.h-y-h,w,h),clip(),endPath());clipped=true}
    if(!m.clip&&clipped){page.pushOperators(popGraphicsState());clipped=false}
    const style={color:m.fill?hex(m.fill):undefined,opacity:m.alpha??1}
    if(m.kind==='circle')page.drawCircle({x:m.x!,y:sc.h-m.y!,size:m.size,...style})
    if(m.kind==='path')page.drawSvgPath(m.d!,{x:0,y:sc.h,...style,borderColor:m.line?hex(m.line):undefined,borderOpacity:m.alpha??1,borderWidth:m.weight,borderDashArray:m.dash?.split(' ').map(Number)})
    if(m.kind==='text'){
      const d=pathOf(m)
      if(d)page.drawSvgPath(d,{x:m.x!,y:sc.h-m.y!,...style})
      else{
        const p=rasterText(m);fallback++
        page.drawImage(await pdf.embedPng(p.url),{x:p.x,y:sc.h-p.y-p.h,width:p.w,height:p.h})
      }
    }
  }
  if(clipped)page.pushOperators(popGraphicsState())
  return {data:await pdf.save(),fallback}
}
function dpiChunk(dpi:number){
  const b=new Uint8Array(21),view=new DataView(b.buffer)
  b.set([0,0,0,9,112,72,89,115])
  view.setUint32(8,Math.round(dpi/.0254));view.setUint32(12,Math.round(dpi/.0254));b[16]=1
  let crc=-1
  for(const v of b.slice(4,17)){crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  view.setUint32(17,crc^-1)
  return b
}
async function savePng(sc:Scene,dpi:number,clear:boolean){
  const width=Math.round(sc.w*dpi/72),height=Math.round(sc.h*dpi/72)
  if(width*height>66000000||Math.max(width,height)>16000)throw Error('像素过多，请缩小尺寸或降低分辨率。')
  const {source}=saveSvg(sc,true,clear)
  const str=source.replace(/width="[\d.]+mm" height="[\d.]+mm"/,'width="'+width+'" height="'+height+'"')
  const img=new Image(),url=URL.createObjectURL(new Blob([str],{type:'image/svg+xml;charset=utf-8'}))
  try{
    img.src=url;await img.decode()
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
    canvas.getContext('2d')!.drawImage(img,0,0,width,height)
    const png=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('无法创建 PNG')),'image/png'))
    const data=new Uint8Array(await png.arrayBuffer())
    const view=new DataView(data.buffer),parts:any[]=[data.slice(0,33),dpiChunk(dpi)]
    for(let i=33;i<data.length;){const end=i+view.getUint32(i)+12;if(view.getUint32(i+4)!==0x70485973)parts.push(data.slice(i,end));i=end}
    return new Blob(parts,{type:'image/png'})
  }finally{URL.revokeObjectURL(url)}
}
export async function output(sc:Scene,name:string,opt:any){
  await document.fonts.ready
  let n=0
  if(opt.format==='SVG'){
    const {source,fallback}=saveSvg(sc,opt.outline,opt.transparent)
    n=fallback;download(name+'.svg',source,'image/svg+xml;charset=utf-8')
  }else if(opt.format==='PDF'){
    const {data,fallback}=await savePdf(sc,opt.transparent)
    n=fallback;download(name+'.pdf',data,'application/pdf')
  }else download(name+'.png',await savePng(sc,+opt.dpi,opt.transparent))
  return n?'已导出。'+n+' 个特殊文字标签使用高清位图嵌入。':'已生成 '+opt.format+' 文件'
}
