import Papa from 'papaparse'
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate'
import type { Token } from './math.ts'
import type {Kind} from './trajectories.ts'
import {parseAt,inferRatio,validateTracks,kinds} from './trajectories.ts'
export type Sheet={name:string,rows:string[][]}
export type Mapping={label:number,f1:number,f2:number,who:number,code:number,unit:string,header:boolean,kind:Kind,at:number,ratio:boolean,duration:number}
export const maxFile=32*1024*1024
export const fields=[['label','元音',true],['f1','第一共振峰 F1',true],['f2','第二共振峰 F2',true],['who','发音人',false],['code','样本编号',false]]
export function checkRows(rows:string[][]){
  if(!Array.isArray(rows)||!rows.length||rows.length>100001)throw Error('数据为空或超过 10 万行，请分批处理。')
  let n=0
  for(const r of rows){
    if(!Array.isArray(r)||r.length>512||r.some(c=>typeof c!=='string')||(n+=r.length)>2000000)throw Error('表格格式异常或列数过多，请简化表格。')
  }
  if(!rows.some(r=>r.some(c=>c.trim())))throw Error('没有找到数据。')
  return rows
}
export function parseText(text:string){
  text=text.replace(/^\uFEFF/,'').trimEnd()
  const first=text.split(/\r?\n/,1)[0]
  if(!/[\t,;|]/.test(first)&&/\s+/.test(first.trim())){
    return checkRows(text.split(/\r\n|\n|\r/).map(s=>s.trim().split(/\s+/)))
  }
  const p=Papa.parse(text,{delimiter:first.includes('\t')?'\t':first.includes(';')?';':'',delimitersToGuess:['\t',',',';','|'],skipEmptyLines:false})
  if(p.errors.some(e=>e.type==='Quotes')) throw Error('引号未配对，请检查 CSV 文件。')
  return checkRows(p.data)
}
export function fromTextFile(bytes:Uint8Array){
  if(bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes)
  if(bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes)
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{return new TextDecoder('gb18030').decode(bytes)}
}
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s()[\]_（）：:.-]/g,'')
function num(v:string){
  v=v.normalize('NFKC').trim().replace(/(?:khz|hz|赫兹)$/i,'').trim()
  if(/^\d+,\d+$/.test(v))v=v.replace(',','.')
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)?Number(v):NaN
}
export function width(rows:string[][]){return rows.reduce((a,r)=>Math.max(a,r.length),0)}
export function movementCols(rows:string[][]){
  const names=rows[0].map(norm)
  const target=names.findIndex(x=>/^(?:targets?|target(?:order|number|no|index|id|point)|order|point(?:id|no|index|order)?|landmark|目标点(?:序号|编号|顺序)?|目标音(?:序号|编号)?|点序号|取点顺序|取样序号|序号|顺序)$/.test(x))
  const time=names.findIndex(x=>/^(?:(?:relative|rel|norm|normalized|normalised)?time(?:pct|percent|percentage|point|ratio|index)?|t(?:ime)?pct|percentage|percent|pct|相对时长|时间|时间点|时点|时间位置|取样时间|取样时点|采样时点|相对时间(?:点|位置)?|时间百分比|时间比例|相对位置|归一化时间)%?$/.test(x))
  const duration=names.findIndex(x=>/^(?:(?:vowel)?(?:duration|dur)ms|(?:元音|总|元音总)?时长(?:ms|毫秒))$/.test(x))
  return {target,time,duration}
}
export function movementFields(m:Mapping){
  if(m.kind==='mono')return fields
  return [...fields.slice(0,4),['code','样本编号',true],['at',m.kind==='target'?'目标点序号':'相对时间',true],...(m.kind==='time'?[['duration','总时长 (ms)',false]]:[])]
}
export function setKind(m:Mapping,rows:string[][],kind:Kind){
  const cols=movementCols(rows)
  m.kind=kind
  m.at=kind==='mono'?-1:cols[kind]
  m.ratio=kind==='time'&&inferRatio(rows,m.at,m.header)
  m.duration=kind==='time'?cols.duration:-1
  return m
}
export function detect(rows:string[][],preferred?:Kind):Mapping{
  const names=rows[0].map(norm)
  const idx=(re:RegExp)=>names.findIndex(x=>re.test(x))
  const label=idx(/^(vowels?|vowelid|vowellabel|phone|phoneme|ipa|symbol|label|segment|音标|元音|元音类别|元音音标|元音类型|韵母|音素|音位|音类|元音符号)$/)
  const f=(v:string)=>idx(new RegExp('^(?:f0?'+v+'|formant'+v+'|第'+(v==='1'?'一':'二')+'共振峰|共振峰'+v+')(?:mean|mid|50%?|平均值)?(?:k?hz|赫兹|频率)?$'))
  const f1=f('1'),f2=f('2')
  const who=idx(/^(speaker|spk|spkr|speakerid|speakername|subject|发音人|说话人|发音人编号|说话者|被试|参与者)$/)
  const token=idx(/^(token|tokenid|tokennumber|样本编号|样本号|发音编号|样本id|发音序号|sample|sampleid|recordingid|utteranceid|轨迹编号)$/)
  const code=token>=0?token:idx(/^(id|word|词条|词|编号|文件名|file|filename)$/)
  const cols=movementCols(rows)
  const kind=preferred??(cols.target>=0&&!['序号','顺序','order','point'].includes(names[cols.target])?'target':cols.time>=0&&!['time','时间','时间点','时点'].includes(names[cols.time])?'time':code>=0&&cols.time>=0?'time':code>=0&&cols.target>=0&&['order','point'].includes(names[cols.target])?'target':'mono')
  const simple=[f1,f2,label,who,code].every(i=>i<0)&&rows[0].length>=3&&rows[0].slice(-2).every(c=>Number.isFinite(num(c)))
  const base=simple?{header:false,who:rows[0].length===4?0:-1,label:names.length-3,f1:names.length-2,f2:names.length-1,code:-1,unit:'Hz'}:
    {header:true,label,f1,f2,who,code,unit:names[f1]?.includes('khz')?'kHz':'Hz'}
  return setKind({...base,kind,at:-1,ratio:false,duration:-1},rows,kind)
}
export function mappingError(m:Mapping,count:number){
  if(!kinds.includes(m.kind)||typeof m.ratio!=='boolean')return '取样方式无效。'
  const ids=[m.label,m.f1,m.f2,m.who,m.code]
  if(m.kind!=='mono'){
    if(m.code<0)return '请指定样本编号，同一次发音共用一个编号。'
    if(m.at<0)return m.kind==='target'?'请指定目标点序号。':'请指定相对时间列。'
    ids.push(m.at)
    if(m.kind==='time')ids.push(m.duration)
  }
  if(ids.slice(0,3).some(i=>i<0)) return '请指定元音、F1 和 F2 三列。'
  if(ids.some(i=>!Number.isInteger(i)||i>=count||i< -1)||!['Hz','kHz'].includes(m.unit))return '列号或单位无效。'
  const present=ids.filter(i=>i>=0)
  return new Set(present).size===present.length?'':'请为每个字段选择不同的列。'
}
export function tokens(rows:string[][],m:Mapping){
  const out:Token[]=[]
  for(let i=m.header?1:0;i<rows.length;i++){
    const r=rows[i]
    if(!r.some(c=>c.trim()))continue
    const get=(j:number)=>(r[j]??'').trim()
    const label=get(m.label).normalize('NFC'),who=get(m.who)||'未指定',code=get(m.code)||String(i+1)
    const mult=m.unit==='kHz'?1000:1
    const f1=num(get(m.f1))*mult,f2=num(get(m.f2))*mult
    const issue=!label?'缺少元音': !Number.isFinite(f1)||!Number.isFinite(f2)?'缺失或非数值':f1<=0||f2<=0?'频率须为正数':f1>=f2?'F1 不小于 F2':f2>1e6?'频率超出可用范围':''
    const t:Token={id:i,row:i+1,label,who,code,f1,f2,issue}
    if(m.kind!=='mono'){
      t.code=get(m.code)
      t.track=JSON.stringify([who,label,t.code])
      t.at=parseAt(get(m.at),m.kind,m.ratio)
      if(m.duration>=0&&m.kind==='time'&&get(m.duration))t.duration=num(get(m.duration))
      if(!t.code)t.issue='缺少样本编号'
      else if(m.who>=0&&!get(m.who))t.issue='缺少发音人'
      else if(!Number.isFinite(t.at))t.issue=m.kind==='target'?'请填写非负整数序号':'时间须在 0% 到 100% 之间'
    }
    out.push(t)
  }
  if(m.kind!=='mono')validateTracks(out,m.kind)
  return out
}
export function csv(rows:any[][]){return '\uFEFF'+Papa.unparse(rows,{escapeFormulae:/^[=@+\t\r]|^-(?![0-9])/})}
export function download(fileName:string,data:any,type='application/octet-stream'){
  const blob=data instanceof Blob?data:new Blob([data],{type})
  const el=document.createElement('a'),href=URL.createObjectURL(blob)
  el.href=href;el.download=fileName; document.body.appendChild(el);el.click();el.remove()
  setTimeout(()=>URL.revokeObjectURL(href),30000)
}
export const safeName=(s:string)=>String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,100)||'vowels'
const nodes=(el:any,t:string):Element[]=>Array.from(el.getElementsByTagNameNS('*',t))
function parseXML(buf:Uint8Array){
  if(!buf)throw Error('工作簿结构不完整。请重新保存为 XLSX 或 CSV。')
  const xml=fromTextFile(buf)
  if(/<!DOCTYPE/i.test(xml)) throw Error('无法读取带外部实体声明的工作簿。')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(nodes(doc,'parsererror').length)throw Error('工作簿的 XML 无法解析。')
  return doc
}
export function readWorkbook(data:Uint8Array){
  let size=0
  const zip=unzipSync(data,{filter:e=>{
    if(!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(e.name))return false
    size+=e.originalSize
    if(size>64*1024*1024)throw Error('工作簿展开后过大，请只保留必要的工作表。')
    return true
  }})
  const wb=parseXML(zip['xl/workbook.xml']),rels=parseXML(zip['xl/_rels/workbook.xml.rels'])
  const links=new Map(nodes(rels,'Relationship').map(e=>[e.getAttribute('Id'),e.getAttribute('Target')||'']))
  const txt=(e:Element)=>nodes(e,'t').map(t=>t.textContent||'').join('')
  const shared=zip['xl/sharedStrings.xml']?nodes(parseXML(zip['xl/sharedStrings.xml']),'si').map(txt):[]
  const sheets:Sheet[]=[]
  for(const s of nodes(wb,'sheet')){
    const id=s.getAttribute('r:id')||Array.from(s.attributes).find(a=>a.localName==='id')?.value||''
    const target=links.get(id)||''
    const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'')
    if(!zip[path])continue
    const xml=parseXML(zip[path]), rows:string[][]=[]
    let budget=0
    for(const r of nodes(xml,'row')){
      const row:string[]=[]
      const ri=Number(r.getAttribute('r'))||rows.length+1
      if(ri>100001)throw Error('工作表超过 10 万行，请移除未使用的空行或分批处理。')
      for(const cell of nodes(r,'c')){
        const type=cell.getAttribute('t')
        const v=nodes(cell,'v')[0]?.textContent??''
        const value=type==='s'?shared[Number(v)]??'':type==='inlineStr'?txt(cell):v
        if(!value)continue
        let pos=0
        for(const x of cell.getAttribute('r')?.match(/[A-Z]+/)?.[0]||'')pos=pos*26+x.charCodeAt(0)-64
        if(pos>512)throw Error('列数过多，请保留需分析的列。')
        while(row.length<pos-1)row.push('')
        row[pos?pos-1:row.length]=value
      }
      if(!row.length)continue
      if((budget+=row.length)>2000000)throw Error('表格过大，请分批处理。')
      while(rows.length<ri-1)rows.push([])
      rows.push(row)
    }
    if(rows.length)sheets.push({name:s.getAttribute('name')||'Sheet1',rows:checkRows(rows)})
  }
  if(!sheets.length)throw Error('未找到非空工作表，请将公式转成数值或导出为 CSV。')
  return sheets
}
export function col(n:number){let s='';for(++n;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode((n-1)%26+65)+s;return s}
function xmlText(s:any){return String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
export function workbook(rows:any[][]){
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const ct='application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const relation=(t:string,p:string)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+t+'" Target="'+p+'"/></Relationships>'
  const files:Record<string,Uint8Array>={}
  function add(path:string,body:string){files[path]=strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+body)}
  add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+ct+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+ct+'worksheet+xml"/></Types>')
  add('_rels/.rels',relation('officeDocument','xl/workbook.xml'))
  add('xl/_rels/workbook.xml.rels',relation('worksheet','worksheets/sheet1.xml'))
  add('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>')
  const body=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{
    const tag='<c r="'+col(j)+(i+1)+'"'
    return Number.isFinite(v)?tag+'><v>'+v+'</v></c>':tag+' t="inlineStr"><is><t xml:space="preserve">'+xmlText(v??'')+'</t></is></c>'
  }).join('')+'</row>').join('')
  add('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><cols><col min="1" max="'+Math.max(1,rows[0]?.length||1)+'" width="19" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>')
  return zipSync(files)
}
