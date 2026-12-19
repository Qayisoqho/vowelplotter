import {createApp,defineComponent,markRaw,h,nextTick} from 'vue'
import {render} from './ui.generated.js'
import {buckets,fit,demo,scales,project} from './math.ts'
import {movementFields,setKind,parseText,detect,tokens,readWorkbook,width,fromTextFile,checkRows,maxFile,workbook,mappingError,csv,download,safeName} from './io.ts'
import {buildPlot,preview,initial,fonts,methodOf,coordUnit,color,coverage} from './plot.ts'
import {loadFonts,output} from './output.ts'
import {modes,options,presets,exported,clamp,sanitizeStyle,sanitize,limits} from './prefs.ts'
import {trajectories,pointName,kindNames,kinds,trackModes,trackLayers,trackPresets,headerFor,sheetNames,templateNames,demoTracks,inferRatio,distances,spanMs} from './trajectories.ts'
import type {Kind} from './trajectories.ts'
import type {Sheet,Mapping} from './io.ts'
import type {Token,Group} from './math.ts'
declare const ICONS:Record<string,any>
declare const DEMO_BOOKS:Record<string,string>
const icons=ICONS
const Icon=defineComponent({props:{name:{type:String,required:true},size:{default:19}},setup(p){return ()=>h('svg',{width:p.size,height:p.size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true,class:'icon'},(icons[p.name]||[]).map(([tag,attrs]:any)=>h(tag,attrs)))}})
const uniq=(a:string[])=>[...new Set(a)]
const allowed=(values:any,keys:any[])=>Array.isArray(values)?keys.filter(k=>values.includes(k)):keys.slice()
const fmt=(v:number,d=2)=>Number.isFinite(v)?v.toFixed(d):'—'
const statsCols=['元音','样本数','F1 均值','F2 均值','F1 标准差','F2 标准差','相关系数']
const layers=[['dots','散点'],['means','均值点'],['labels','音标'],['dataEllipse','分布椭圆'],['ci','均值置信椭圆'],['links','中心连线'],['hull','凸包'],['legend','图例']]
const motionLayers=[['individual','个体轨迹'],['average','平均轨迹'],['nodes','取样点'],['arrows','动程箭头'],['labels','音标'],['annotations','位置标记'],['dataEllipse','分布椭圆'],['ci','均值置信椭圆'],['legend','图例']]
const ranges=[['radius','点半径',.2,'pt'],['opacity','散点不透明度',1,'%'],['stroke','线宽',.1,'pt'],['fill','椭圆填充',1,'%'],['labelSize','音标字号',1,'pt'],['tickSize','刻度字号',1,'pt'],['axisSize','轴标题字号',1,'pt']]
const tabs=['数据','绘图','统计','导出']
const examples=[
  {title:'单元音',vowels:'i   e   a   o   u',file:sheetNames.mono+'.xlsx'},
  {title:'双元音',vowels:'ai   au   ei   ou',file:'双元音示例.xlsx'},
  {title:'三元音',vowels:'iau   uai   iou   uei',file:'三元音示例.xlsx'}
]
const app=defineComponent({
  components:{Icon},render,
  data(){
    return {
      tabs,tab:0,modes,scales,fonts,layers,ranges,limits,presets,statsCols,
      startKind:'mono' as Kind,chosenKind:false,examples,demoKind:'target' as 'time'|'target',kinds,kindNames,trackModes,trackPresets,motionLayers,statView:'points',
      modal:'',paste:'',saveKind:'project',saveName:'',projectName:'',toast:'',msg:'',loading:false,dragging:false,
      filename:'',sheets:[] as Sheet[],sheetIndex:0, mapping:detect([['']]),savedMap:'',focusCol:'label',page:0,
      records:markRaw([] as Token[]),who:'',selected:[] as string[],filters:[] as any[],excluded:[] as number[],kept:[] as number[],
      s:initial(),opt:options(),offsets:{} as Record<string,number[]>,zoom:100,exportZoom:100,fitScreen:false,
      drawer:false,drawerMode:'原始数据',rawPage:0,located:-1,statUnit:'current',checkView:'pending',reviewPage:0,
      history:[] as any[],future:[] as any[],before:'',tip:null as any,drag:null as any,exportName:'vowels',busy:false,
      dirty:false,modeHelp:false,customExpanded:false,stopToast:0,edited:false,fetchKind:'',timer:0
    }
  },
  computed:{
    pasteExample():string{
      const kind=this.sheets.length?this.mapping.kind:this.startKind
      return (kind==='mono'?demo():demoTracks(kind)).slice(0,4).map(r=>r.join('\t')).join('\n')
    },
    rows():string[][]{return this.sheets[this.sheetIndex]?.rows||[]},
    dynamic():boolean{return this.mapping.kind!=='mono'},
    fields(){return movementFields(this.mapping)},
    sampleName():string{return this.mapping.kind==='time'?'时间位置':'目标点'},
    colCount():number{return width(this.rows)},
    headers():string[]{return Array.from({length:this.colCount},(_,i)=>this.mapping.header?this.rows[0][i]||'第 '+(i+1)+' 列':'第 '+(i+1)+' 列')},
    mapError():string{return mappingError(this.mapping,this.colCount)||(this.rows.length<=Number(this.mapping.header)?'当前表只有列名，请填入发音记录后再导入。':'')},
    mapOK():boolean{return !!this.records.length&&this.savedMap===JSON.stringify([this.sheetIndex,this.mapping])},
    mapped():Token[]{return this.mapError?[]:this.mapOK?this.records:tokens(this.rows,this.mapping)},
    mapCounts():number[]{const ok=this.mapped.filter(t=>!t.issue);return [ok.length,uniq(ok.map(t=>t.label)).length,uniq(ok.map(t=>t.who)).length,this.mapped.length-ok.length]},
    mapSamples():number{return new Set(this.mapped.filter(t=>!t.issue).map(t=>t.track)).size},
    previewRows():string[][]{const a=+this.mapping.header+this.page*10;return this.rows.slice(a,a+10)},
    keys():string[]{return uniq(this.records.map(t=>t.label).filter(Boolean))},
    speakers():string[]{return uniq(this.records.map(t=>t.who))},
    groupKeys():string[]{return this.keys.filter(k=>this.selected.includes(k))},
    visibleRows():Token[]{
      const rows=this.records.filter(t=>this.visible(t))
      if(!this.dynamic||!this.filters.some(f=>f.value))return rows
      const tracks=new Set(rows.map(t=>t.track))
      return this.records.filter(t=>tracks.has(t.track))
    },
    counts():Map<string,number>{return new Map([...buckets(this.visibleRows.filter(t=>!t.issue&&!this.exSet.has(t.id)),t=>t.label)].map(([k,v])=>[k,this.dynamic?new Set(v.map(t=>t.track)).size:v.length]))},
    byId():Map<number,Token>{return new Map(this.records.map(t=>[t.id,t]))},
    exSet():Set<number>{return new Set(this.excluded)},
    keepSet():Set<number>{return new Set(this.kept)},
    base():Token[]{return this.records.filter(t=>!this.exSet.has(t.id))},
    method():string{return methodOf(this.s)},
    projected(){return project(this.base,this.method)},
    badNorm():Set<number>{return new Set(this.projected.failed)},
    filtered():Token[]{const ks=new Set(this.selected);return this.visibleRows.filter(t=>!t.label||ks.has(t.label))},
    chosen():Set<number>{return new Set(this.filtered.map(t=>t.id))},
    points(){return this.projected.out.filter(p=>this.chosen.has(p.id))},
    pointMap(){return new Map(this.points.map(p=>[p.id,p]))},
    motionData(){return trajectories(this.points,this.groupKeys)},
    motion(){return this.dynamic?{kind:this.mapping.kind,series:this.motionData.series}:undefined},
    positions(){return [...new Set(this.points.map(p=>p.at!))].sort((a,b)=>a-b)},
    groups():Group[]{return this.dynamic?this.motionData.slices:this.toGroups(this.points)},
    scene(){return buildPlot(this.groups,this.keys,this.s,this.offsets,150,105,this.motion)},
    svg():string{return preview(this.scene)},
    sheet(){return this.tab===3?buildPlot(this.groups,this.keys,exported(this.s,this.opt,this.dynamic),this.offsets,this.opt.w,this.opt.h,this.motion):this.scene},
    printSvg():string{return preview(this.sheet,this.opt.transparent)},
    statMethod():string{return this.statUnit==='current'?this.method:this.statUnit},
    statPoints(){return this.method===this.statMethod?this.points:project(this.base,this.statMethod).out.filter(t=>this.chosen.has(t.id))},
    statMotion(){return this.method===this.statMethod?this.motionData:trajectories(this.statPoints,this.groupKeys)},
    statGroups():Group[]{return this.dynamic?this.statMotion.slices:this.method===this.statMethod?this.groups:this.toGroups(this.statPoints)},
    statTable():any[][]{
      const u=coordUnit(this.statMethod),round=(v:number)=>Number.isFinite(v)?+v.toFixed(5):''
      const base=statsCols.map((k,i)=>i>1&&i<6?k+' ('+u+')':k)
      const stats=(g:Group)=>[g.n,...[g.y,g.x,g.sy,g.sx,g.rho].map(round)]
      if(!this.dynamic)return [base,...this.statGroups.map(g=>[g.label,...stats(g)])]
      const hasDur=this.mapping.kind==='time'&&this.mapping.duration>=0
      const mixed=this.statMotion.mixed.length>0
      const distancesCols=['首尾位移 ('+u+')','动程长度 ('+u+')']
      const table:any[][]=[]
      if(this.statView==='tokens')table.push(['元音','发音人','样本编号','取样序列',...distancesCols,...(hasDur?['观测时长 (ms)','平均速率 ('+u+'/s)']:[])])
      else if(this.statView==='means')table.push(['元音','发音次数','取样序列',...distancesCols])
      else table.push(['元音',...(mixed?['取样序列']:[]),this.sampleName,'发音次数',...base.slice(2)])
      for(const set of this.statMotion.series){
        const grid=set.grid.map(v=>this.atText(v)).join('→')
        if(this.statView==='tokens')for(const tr of set.tracks){
          const [disp,len]=distances(tr),ms=spanMs(tr)
          table.push([set.label,tr[0].who,tr[0].code,grid,round(disp),round(len),...(hasDur?[round(ms),round(1000*len/ms)]:[])])
        }
        else if(this.statView==='means')table.push([set.label,set.tracks.length,grid,...distances(set.slices).map(round)])
        else set.slices.forEach((g,i)=>table.push([g.label,...(mixed?[grid]:[]),this.atText(set.grid[i]),...stats(g)]))
      }
      return table
    },
    statDisplayed(){return this.statTable.slice(1)},
    ellipseIssues(){
      const missing=new Set<string>()
      for(const g of this.groups)if(!g.valid)missing.add(g.label+'　'+g.issue)
      return [...missing]
    },
    warnings():Map<number,string>{
      const a=new Map<number,string>()
      for(const t of this.filtered){
        if(t.issue)a.set(t.id,t.issue)
        else if(this.badNorm.has(t.id))a.set(t.id,'无法归一化')
      }
      this.groups.forEach(g=>g.flagged.forEach(i=>a.set(i,'偏离组内分布')))
      return a
    },
    pending():Token[]{return this.filtered.filter(t=>this.warnings.has(t.id)&&!this.exSet.has(t.id)&&!this.keepSet.has(t.id))},
    reviewed():Token[]{return this.filtered.filter(t=>this.exSet.has(t.id)||this.keepSet.has(t.id))},
    reviewRows():Token[]{return this.checkView==='pending'?this.pending:this.reviewed},
    plotWarnings():string{
      return [this.scene.warn,this.dynamic&&this.motionData.mixed.length?'同一元音有多种取样序列，已按序列分别绘图和统计':'',this.badNorm.size?'部分发音人的数据无法标准化':'',!this.who&&this.speakers.length>1?'已按发音次数合并。跨发音人推断请分组查看':'',this.s.ci?'虚线表示均值置信椭圆，计算假设样本相互独立':''].filter(Boolean).join('。')
    },
    rawRows():Token[]{return this.filtered.slice(this.rawPage*20,this.rawPage*20+20)},
    unit():string{return coordUnit(this.method)},
    styleSummary():string{return this.s.normalize?'Lobanov（逐人 Hz 标准化）':scales[this.s.scale]},
    coverageLabel():string{return (coverage(this.s)*100).toFixed(1)+'%'},
    exportDisabled():boolean{return !this.points.length||!this.sheet.marks.some((m:any)=>m.group!=null||m.clip)},
    tableMode():boolean{return this.drawerMode==='原始数据'}
  },
  watch:{
    tab(){this.tip=null;this.fitScreen=false;this.msg=''},
    selected(){this.resetPage()},who(){this.resetPage()},
    reviewRows(){this.reviewPage=Math.min(this.reviewPage,Math.max(0,Math.ceil(this.reviewRows.length/5)-1))}
  },
  mounted(){
    window.addEventListener('keydown',this.keyboard)
    window.addEventListener('beforeunload',e=>{if(this.dirty){e.preventDefault();e.returnValue=true}})
    window.addEventListener('pointerup',this.pointerUp)
    window.addEventListener('pointercancel',this.pointerUp)
    window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();this.dragging=true}})
    window.addEventListener('dragleave',e=>{if(!e.relatedTarget)this.dragging=false})
    window.addEventListener('drop',e=>{e.preventDefault();this.dragging=false;if(e.dataTransfer?.files[0])this.importFile(e.dataTransfer.files[0])})
    window.addEventListener('paste',e=>{
      if(this.modal||['INPUT','TEXTAREA'].includes((e.target as HTMLElement)?.tagName))return
      const s=e.clipboardData?.getData('text/plain')
      if(s&&/[\t,;\n]/.test(s)){e.preventDefault();this.loadPaste(s)}
    })
    window.addEventListener('resize',()=>{this.tip=null})
  },
  methods:{
    fmt,coordUnit,clamp,
    atText(v:number){return pointName(v,this.mapping.kind)},
    changeKind(kind:Kind){
      if(this.mapping.kind===kind)return
      setKind(this.mapping,this.rows,kind)
      this.focusCol=this.dynamic?'at':'label';this.edited=true
    },
    mapField(k:string){
      this.edited=true
      if(k==='at'&&this.mapping.kind==='time')this.mapping.ratio=inferRatio(this.rows,this.mapping.at,this.mapping.header)
    },
    resetPage(){this.rawPage=0;this.reviewPage=0;this.located=-1},
    visible(t:Token){return (!this.who||t.who===this.who)&&this.filters.every(f=>!f.value||this.rows[t.id]?.[f.col]===f.value)},
    toGroups(ps:any[]):Group[]{const map=buckets(ps,p=>p.label);return this.groupKeys.filter(k=>map.has(k)).map(k=>fit(map.get(k)!))},
    dot(c:string){return color(this.keys.indexOf(c),this.s)},
    toggleAll(){this.selected=this.selected.length===this.keys.length?[]:this.keys.slice();this.changed()},
    colorSet(i:number,v:string){this.s.colors[i]=v;this.changed()},
    filterOptions(c:number){return uniq(this.records.map(t=>this.rows[t.id][c]||'').filter(Boolean))},
    notice(s:string){this.toast=s;clearTimeout(this.stopToast);this.stopToast=window.setTimeout(()=>this.toast='',3900)},
    show(s:string){this.modal=s;this.msg='';this.tip=null;nextTick(()=>{if(s==='paste')(this.$refs.paste as HTMLTextAreaElement)?.focus()})},
    showExamples(){
      this.demoKind=this.startKind==='time'?'time':'target'
      this.show('examples')
      nextTick(()=>document.querySelector<HTMLButtonElement>('.exampleRow')?.focus({preventScroll:true}))
    },
    close(){
      const examplesOpen=this.modal==='examples'
      this.modal='';this.msg=''
      if(examplesOpen)nextTick(()=>(this.$refs.examplesButton as HTMLButtonElement)?.focus({preventScroll:true}))
    },
    keyboard(e:KeyboardEvent){
      if(e.key==='Escape'){if(this.modal)this.close();else if(this.fitScreen)this.fitScreen=false;else this.drawer=false;return}
      if(e.ctrlKey||e.metaKey){
        if(this.modal)return
        if(e.key.toLowerCase()==='s'&&this.records.length){e.preventDefault();this.saveOpen();return}
        if(['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return
        if(e.key.toLowerCase()==='z'&&this.tab===1){e.preventDefault();this.undo(e.shiftKey)}
      }
    },
    pick(kind='data'){
      this.fetchKind=kind
      const input=this.$refs.file as HTMLInputElement
      input.accept=kind==='style'?'.vpstyle,.json':kind==='project'?'.vplot,.json':'.xlsx,.csv,.tsv,.txt,.vplot,.vpstyle,.json'
      input.value='';input.click()
    },
    changeFile(e:any){const file=e.target.files[0];if(file)this.importFile(file)},
    async importFile(file:File){
      if(this.loading)return
      this.loading=true
      try{
        if(file.size>maxFile)throw Error('文件超过 32 MB，请删去多余内容或分成多个文件。')
        const ext=file.name.toLowerCase().split('.').pop(),data=new Uint8Array(await file.arrayBuffer())
        if(ext==='vplot'||ext==='vpstyle'||ext==='json'){this.restore(JSON.parse(fromTextFile(data)));return}
        if(!['xlsx','csv','tsv','txt'].includes(ext!))throw Error('请使用 XLSX、CSV、TSV 或 TXT 文件。')
        const sheets=ext==='xlsx'?readWorkbook(data):[{name:'表格',rows:parseText(fromTextFile(data))}]
        this.loadSheets(file.name,sheets)
      }catch(e:any){this.notice('读取失败。'+e.message)}finally{this.loading=false}
    },
    loadPaste(text:string){
      try{if(!text.trim())throw Error('请先粘贴数据。');this.loadSheets('粘贴的数据',[{name:'表格',rows:parseText(text)}]);this.paste=''}
      catch(e:any){if(this.modal)this.msg=e.message;else this.notice(e.message)}
    },
    loadSheets(name:string,sheets:Sheet[],index=0,preferred?:Kind){
      if(this.dirty&&!confirm('当前项目有未保存的更改。继续打开新数据吗？'))return false
      this.close();this.tab=0;this.filename=name;this.sheets=markRaw(sheets);this.sheetIndex=index
      this.records=markRaw([]);this.savedMap='';this.mapping=detect(this.rows,preferred??(this.chosenKind?this.startKind:undefined));this.startKind='mono';this.chosenKind=false;this.focusCol=this.dynamic?'at':'label'
      this.page=0;this.dirty=false;this.edited=false;this.s=initial();this.opt=options();this.offsets={};this.projectName=safeName(name.replace(/\.[^.]+$/,''))
      return true
    },
    sheetChange(){this.mapping=detect(this.rows);this.focusCol=this.dynamic?'at':'label';this.page=0;this.edited=true},
    newProject(){
      if(this.dirty&&!confirm('要关闭当前项目吗？未保存的更改将丢失。'))return
      this.tab=0;this.dirty=false;this.records=markRaw([]);this.sheets=markRaw([]);this.close()
    },
    demoRun(index:number){
      const {title,file}=examples[index]
      const kind:Kind=index===0?'mono':this.demoKind
      try{
        const sheets:Sheet[]=kind==='mono'?[{name:'Sheet1',rows:demo()}]:
          readWorkbook(Uint8Array.from(atob(DEMO_BOOKS[file]),c=>c.charCodeAt(0)))
        const pos=kind==='mono'?0:sheets.findIndex(sh=>sh.name===kindNames[kind])
        if(pos<0)throw Error('找不到相应工作表。')
        if(this.loadSheets(file,sheets,pos,kind)&&this.generate()){
          this.notice('已载入'+title+'模拟数据。'+(kind==='mono'?'可在「数据」页查看列匹配。':'可在「数据」页切换取样方式。'))
        }
      }catch(e:any){this.notice('示例读取失败。'+e.message)}
    },
    template(){download(templateNames[this.startKind]+'.xlsx',workbook([headerFor(this.startKind)]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')},
    generate(){
      if(this.mapOK){this.tab=1;return true}
      if(this.mapError||!this.mapped.length){this.notice(this.mapError||'表中没有发音记录。');return false}
      if(this.records.length&&!confirm('重新匹配后将重置筛选、排除记录和标签位置，继续吗？'))return false
      const prev=this.savedMap?JSON.parse(this.savedMap)[1]?.kind:null
      if(prev!==this.mapping.kind){
        this.opt.preset='current'
        const style=this.dynamic?trackLayers(trackModes[1]):initial()
        Object.assign(this.s,style)
      }
      this.statView='points'
      this.records=markRaw(this.mapped)
      this.savedMap=JSON.stringify([this.sheetIndex,this.mapping])
      this.who=this.records.find(t=>!t.issue)?.who||this.speakers[0]||'';this.selected=this.keys.slice()
      this.exportName=safeName((this.who==='未指定'?this.projectName:this.who)+'_vowels')
      this.filters=[];this.excluded=[];this.kept=[];this.offsets={};this.zoom=100;this.exportZoom=100
      this.resetPage();this.drawer=false;this.statUnit='current';this.checkView='pending';this.resetUndo();this.dirty=false
      this.tab=this.points.length?1:2
      if(this.speakers.length>1)this.notice('已先显示 '+this.who+'，可在左侧切换发音人。')
      if(!this.points.length)this.notice('当前没有有效测量，请在统计页检查数据。')
      return true
    },
    navigate(i:number){
      if(i&&!this.mapOK){
        if(!this.sheets.length){this.notice('请先导入表格或使用示例数据。');return}
        if(!this.generate())return
      }
      this.tab=i
    },
    changed(){this.dirty=true;this.resetPage()},
    snapshot(){return JSON.stringify({s:this.s,offsets:this.offsets})},
    resetUndo(){this.history=[];this.future=[];this.before=this.snapshot()},
    commit(){
      const now=this.snapshot()
      if(this.before!==now){this.history.push(this.before);if(this.history.length>60)this.history.shift();this.future=[];this.before=now;this.dirty=true}
    },
    undo(redo=false){
      const [from,to]=redo?[this.future,this.history]:[this.history,this.future]
      if(!from.length)return
      to.push(this.snapshot())
      const snap=from.pop();Object.assign(this,JSON.parse(snap));this.before=snap;this.dirty=true
    },
    setMode(mode:string){
      if(this.dynamic){Object.assign(this.s,trackLayers(mode));this.commit();return}
      const combo=mode==='组合图'
      Object.assign(this.s,{mode,dots:combo||mode==='散点图',means:mode!=='散点图',labels:mode!=='散点图',dataEllipse:combo||mode==='椭圆图',ci:false,links:false,hull:false})
      this.commit()
    },
    resetAxes(){Object.assign(this.s,{xmin:'',xmax:'',ymin:'',ymax:'',xstep:'',ystep:''})},
    scaleChange(){this.resetAxes();this.statUnit='current';this.commit()},
    zoomBy(n:number,printing=false){const k=printing?'exportZoom':'zoom';this[k]=n?Math.min(300,Math.max(40,this[k]+n)):100},
    getPos(e:PointerEvent){
      const el=(this.$refs.plot as HTMLElement)?.querySelector('svg')
      if(!el)return {x:0,y:0}
      const p=el.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(el.getScreenCTM()!.inverse())
    },
    pointerDown(e:PointerEvent){
      const el=e.target as SVGElement, k=el.dataset.label
      if(k!=null){
        e.preventDefault();const pt=this.getPos(e)
        const m=this.scene.marks.find(m=>String(m.group)===k)!
        this.drag={k,dx:m.x!-pt.x,dy:m.y!-pt.y}
        ;(this.$refs.plot as HTMLElement).setPointerCapture(e.pointerId)
      }
    },
    pointerMove(e:PointerEvent){
      if(this.drag){
        const pt=this.getPos(e),{k,dx,dy}=this.drag
        const [,,w,h]=this.scene.clip
        // Read the unshifted mean from the display model, even if its dot is hidden.
        const center=this.scene.centers[k]
        if(center)this.offsets[k]=[(pt.x+dx-center[0])/w,(pt.y+dy-center[1])/h]
        return
      }
      const id=(e.target as SVGElement).dataset.token
      if(id==null){this.tip=null;return}
      const tok=this.byId.get(+id)
      if(tok)this.tip={t:tok,x:Math.max(4,Math.min(innerWidth-265,e.clientX+14)),y:Math.max(4,Math.min(innerHeight-172,e.clientY+16))}
    },
    pointerUp(){if(this.drag){this.drag=null;this.commit()}},
    pointClick(e:any){if(e.target.dataset.token!=null)this.locate(+e.target.dataset.token)},
    locate(id:number){
      this.tab=1;this.tip=null;this.drawer=true;this.drawerMode='原始数据';this.fitScreen=false
      this.rawPage=Math.max(0,Math.floor(this.filtered.findIndex(t=>t.id===id)/20));this.located=id
      nextTick(()=>document.getElementById('rec'+id)?.scrollIntoView({block:'center'}))
    },
    review(id:number,action:string){
      const track=this.byId.get(id)?.track
      const all=this.dynamic&&track&&action!=='keep'&&(action==='exclude'||this.exSet.has(id))
      const ids=new Set(all?this.records.filter(t=>t.track===track).map(t=>t.id):[id])
      this.excluded=this.excluded.filter(i=>!ids.has(i));this.kept=this.kept.filter(i=>!ids.has(i))
      if(action==='exclude')this.excluded=this.excluded.concat([...ids])
      if(action==='keep')this.kept.push(id)
      this.dirty=true
    },
    rowInfo(t:Token){return this.exSet.has(t.id)?'已排除':t.issue||this.warnings.get(t.id)&&!this.keepSet.has(t.id)?(t.issue||'待复核'):'纳入'},
    downloadStats(asCsv=false){
      const name=safeName(this.projectName)+'_'+(this.dynamic?({tokens:'个体动程',means:'平均轨迹',points:'逐点统计'})[this.statView]:'统计')
      if(asCsv)download(name+'.csv',csv(this.statTable),'text/csv;charset=utf-8')
      else download(name+'.xlsx',workbook(this.statTable),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    },
    async copyStats(){
      const text=this.statTable.map(row=>row.map(c=>typeof c==='string'&&/^[=+@-]/.test(c)?"'"+c:c).join('\t')).join('\n')
      try{await navigator.clipboard.writeText(text);this.notice('表格已复制')}
      catch{this.paste=text;this.show('copy');nextTick(()=>(this.$refs.copy as HTMLTextAreaElement)?.select())}
    },
    exportRows(){
      const header=[...this.headers,'F1 ('+this.unit+')','F2 ('+this.unit+')','状态']
      const table=this.filtered.map(t=>{const p=this.pointMap.get(t.id);return [...this.headers.map((_,c)=>this.rows[t.id][c]||''),p?.y??'',p?.x??'',this.rowInfo(t)]})
      download(safeName(this.projectName)+'_转换数据.xlsx',workbook([header,...table]))
    },
    saveOpen(kind='project'){
      if(!this.mapOK){this.notice('请先在数据页确认列匹配并生成元音图。');return}
      this.saveKind=kind;this.saveName=kind==='project'?this.projectName:'我的绘图样式';this.show('save')
    },
    save(){
      if(!this.saveName.trim()){this.msg='请输入文件名称。';return}
      const isProject=this.saveKind==='project'
      const obj:any={app:'Vowel Plotter',version:this.dynamic?2:1,kind:this.saveKind,style:sanitizeStyle(this.s),output:sanitize(options(),this.opt)}
      if(isProject)Object.assign(obj,{rows:this.rows,source:this.filename,sheet:this.sheets[this.sheetIndex].name,map:this.mapping,selected:this.selected,who:this.who,filters:this.filters,kept:this.kept,excluded:this.excluded,offsets:this.offsets})
      else{delete obj.style.scale;delete obj.style.normalize;delete obj.style.hzTicks;for(const k of ['xmin','xmax','ymin','ymax','xstep','ystep'])delete obj.style[k]}
      const data=JSON.stringify(obj)
      if(new Blob([data]).size>maxFile){this.msg='项目文件过大，请先将原始数据分成较小的表格。';return}
      download(safeName(this.saveName)+(isProject?'.vplot':'.vpstyle'),data,'application/json')
      if(isProject){this.dirty=false;this.projectName=safeName(this.saveName)}
      this.close();this.notice(isProject?'已生成项目文件，含当前工作表数据':'已生成样式模板，不含样本或发音人信息')
    },
    restore(obj:any){
      if(obj?.app!=='Vowel Plotter'||![1,2].includes(obj.version))throw Error('请使用本程序的项目文件或样式模板。')
      const sty=sanitizeStyle(obj.style),opt=sanitize(options(),obj.output)
      if(obj.kind==='style'){
        if(!this.mapOK)throw Error('先绘制数据，再选择样式模板。')
        for(const k of ['scale','normalize','hzTicks','xmin','xmax','ymin','ymax','xstep','ystep'])sty[k]=this.s[k]
        if(this.dynamic!==(obj.version===2)){
          for(const k of ['mode','individual','average','nodes','arrows','annotations','ringScope','ringAt','dots','means','labels','dataEllipse','ci','links','hull'])sty[k]=this.s[k]
          opt.preset='current'
        }
        this.s=sty;this.opt=opt;this.commit();this.close();this.notice('已应用模板。数据和频率尺度保持原样。');return
      }
      if(obj.kind!=='project')throw Error('未知文件类型。')
      const rows=checkRows(obj.rows)
      if(!obj.map||typeof obj.map.header!=='boolean')throw Error('项目列设置不完整。')
      const m:Mapping={header:obj.map.header,unit:obj.map.unit,f1:obj.map.f1,f2:obj.map.f2,label:obj.map.label,who:obj.map.who,code:obj.map.code,
        kind:obj.version===1?'mono':obj.map.kind,at:obj.version===1?-1:obj.map.at,ratio:obj.version===1?false:obj.map.ratio,duration:obj.version===1?-1:obj.map.duration}
      if(mappingError(m,width(rows))||(obj.version===2&&m.kind==='mono'))throw Error('项目列设置不完整。')
      if(!(m.kind==='mono'?presets:trackPresets).some(p=>p[0]===opt.preset))opt.preset='current'
      const check=tokens(rows,m)
      if(!check.length)throw Error('项目没有数据行。')
      if(!this.loadSheets(String(obj.source||'本地项目'),[{name:String(obj.sheet||'Sheet1'),rows}]))return
      this.mapping=m;this.focusCol=this.dynamic?'at':'label';this.generate();this.s=sty;this.opt=opt
      this.who=this.speakers.includes(obj.who)||obj.who===''?obj.who:this.who
      this.selected=allowed(obj.selected,this.keys)
      const valid=this.records.map(t=>t.id)
      this.excluded=allowed(obj.excluded||[],valid);this.kept=allowed(obj.kept||[],valid)
      if(this.dynamic){
        const dropped=new Set(this.records.filter(t=>this.exSet.has(t.id)).map(t=>t.track))
        this.excluded=this.records.filter(t=>dropped.has(t.track)).map(t=>t.id)
      }
      this.filters=Array.isArray(obj.filters)?obj.filters.filter((f:any)=>f&&Number.isInteger(f.col)&&f.col>=0&&f.col<this.colCount&&typeof f.value==='string').map((f:any)=>({col:f.col,value:f.value})):[]
      for(const [key,a] of Object.entries(obj.offsets||{})){
        if(!/^(?:\d+|a\d+_\d+_\d+)$/.test(key))continue
        if(Array.isArray(a)&&a.length===2&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<10))this.offsets[key]=a
      }
      this.resetUndo();this.dirty=false;this.notice('项目已打开')
    },
    resize(key:string,e:any){
      const ratio=this.opt.w/this.opt.h
      const val=clamp(key,e.target.value)
      this.opt[key]=val;e.target.value=val
      if(this.opt.locked){
        if(key==='w')this.opt.h=clamp('h',+(val/ratio).toFixed(2))
        else this.opt.w=clamp('w',+(val*ratio).toFixed(2))
      }
      this.dirty=true
    },
    async exportChart(){
      if(this.exportDisabled||this.busy)return
      this.busy=true
      try{await new Promise(r=>setTimeout(r,30));this.notice(await output(this.sheet,safeName(this.exportName),this.opt))}
      catch(e:any){this.notice('导出失败。'+e.message)}
      finally{this.busy=false}
    }
  }
})
loadFonts()
createApp(app).mount('#app')
