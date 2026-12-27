import {createApp,defineComponent,markRaw,h,nextTick} from 'vue'
import {render} from './ui.generated.js'
import {buckets,fit,demo,scales,project} from './math.ts'
import {movementFields,setKind,parseText,detect,tokens,readWorkbook,width,fromTextFile,checkRows,maxFile,workbook,mappingError,csv,download,safeName} from './io.ts'
import {buildPlot,preview,initial,fonts,methodOf,coordUnit,color,coverage} from './plot.ts'
import {toneMap,toneMapError,toneFields,gridTimes,isToneSheet,readTones,toneHeader,toneDemo,toneSettings,toneModes,tonePresets,toneScales,ruleNames,toneTables,
  cleanTone,normalizeTones,included,toneSeries,toneTable,status,degree,domainHz,manualKey,val} from './tone.ts'
import type {ToneSample,Rules} from './tone.ts'
import {tonePlot} from './toneplot.ts'
import {AreaGrid} from './area-grid.ts'
import {address,parseBox,convert,suggestFirst,suggestSides,findSimilar,tint,restoreRecipe,recipe,matrixExample,type Spec} from './areas.ts'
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
  {title:'三元音',vowels:'iau   uai   iou   uei',file:'三元音示例.xlsx'},
  {title:'单字调',vowels:'阴平  阳平  上声  去声',file:'单字调示例.xlsx'}
]
const app=defineComponent({
  components:{Icon,AreaGrid},render,
  data(){
    return {
      tone:false,classicMap:toneMap([[]]),toneLong:false,q:toneSettings(),toneRules:{} as Rules,toneManual:{} as Rules,tFocus:-1,statPage:0,
      areaMode:false,areaTarget:0,previousRef:'',areaDrafts:{} as Record<number,{spec:Spec,who:string}>,
      toneModes,tonePresets,toneScales,ruleNames,toneTables,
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
    sourceRows():string[][]{return this.sheets[this.sheetIndex]?.rows||[]},
    picking():boolean{return this.tone&&this.areaMode&&!!this.sheets.length},
    draft(){return this.areaDrafts[this.sheetIndex]},
    spec():Spec{return this.draft.spec},
    areaInfo(){return markRaw(convert(this.sourceRows,this.spec,this.draft.who))},
    tm(){return this.picking?toneMap(this.rows):this.classicMap},
    mapKey():string{return JSON.stringify([this.sheetIndex,this.activeMap,...(this.picking?[this.draft]:[])])},
    areaTitle():string{return this.areaTarget===-2?'调类名称':this.areaTarget===-1?'相对时间':'第 '+(this.areaTarget+1)+' 次发音'},
    canSaveAreas():boolean{return !this.areaInfo.error&&this.spec.blocks.every(x=>!!parseBox(x.ref))},
    activeMap():any{return this.tone?this.tm:this.mapping},
    tFields(){return toneFields(this.tm)},
    toneTimes(){return gridTimes(this.tm,this.rows[0]||[])},
    toneInput():ToneSample[]{return this.tone&&!this.mapError?markRaw(readTones(this.rows,this.tm)):[]},
    toneCounts(){const ok=this.toneInput.filter(p=>!p.issue);return {n:ok.length,tracks:new Set(ok.map(p=>p.track)).size,
      labels:new Set(ok.map(p=>p.label)).size,who:new Set(ok.map(p=>p.who)).size,errors:this.toneInput.length-ok.length}},
    toneTracks(){const seen=new Set<string>()
      return this.toneInput.filter(p=>{
        if(seen.has(p.track)||this.q.scope&&p.label!==this.q.scope)return false
        seen.add(p.track);return true
      })
    },
    normalized(){return markRaw(normalizeTones(this.toneInput,this.q,this.toneRules))},
    toneRefs(){return [...this.normalized.refs.values()].filter(r=>!this.who||r.who===this.who)},
    tVisible(){
      const rows=this.normalized.points.filter(p=>!this.who||p.who===this.who)
      if(!this.filters.some(f=>f.value))return rows
      const tracks=new Set(rows.filter(p=>this.filters.every(f=>!f.value||this.rows[p.row-1]?.[f.col]===f.value)).map(p=>p.track))
      return rows.filter(p=>tracks.has(p.track))
    },
    tFiltered(){const chosen=new Set(this.selected);return this.tVisible.filter(p=>!p.label||chosen.has(p.label))},
    tonePlotData(){return markRaw(toneSeries(this.tFiltered,this.q,this.normalized.refs,!this.who&&this.speakers.length>1,this.keys))},
    tCounts(){return new Map([...buckets(this.tVisible.filter(included),p=>p.label)].map(([key,g])=>[key,new Set(g.map(p=>p.track)).size]))},
    tWarnings():string[]{
      const notes=[...this.normalized.warnings,...this.tonePlotData.problems]
      if(this.q.scale==='t'&&this.toneRefs.some(r=>r.count<2)&&this.q.domain!=='manual')notes.push('仅一个调类参与定界，建议导入完整调系')
      if(this.q.scale==='t'&&this.tFiltered.some(p=>included(p)&&Number.isFinite(p.t)&&!degree(p.t,this.q.stave)))notes.push('调域外的值保留原状，不折算为五度')
      if(this.q.mode===2&&this.q.band==='ci'&&!(this.q.order==='hz'&&!this.tonePlotData.equal&&this.q.scale!=='hz'))notes.push('逐点 95% 置信区间，假设观测独立')
      return notes
    },
    toneReview(){if(!this.tone||!this.mapOK)return [];return this.tFiltered.filter(p=>p.issue||p.flag||p.rule!=='use'||this.toneRules[p.id])},
    toneDetail(){
      if(this.tFocus<0)return this.tFiltered
      const first=this.normalized.points[this.tFocus]
      return first?this.tFiltered.filter(p=>p.label===first.label&&p.at===first.at&&(!this.tonePlotData.separate||p.who===first.who)):this.tFiltered
    },
    tDetailRows(){return this.toneDetail.slice(this.rawPage*20,this.rawPage*20+20)},
    tTable(){return toneTable(this.statView,this.tonePlotData.series,this.q,this.tFiltered,this.toneRefs,this.toneManual,this.tonePlotData.equal)},
    hasPoints():boolean{return this.tone?this.tonePlotData.plotted>0:this.points.length>0},
    toneHead():string{return this.tone?this.q.scale==='t'?(this.q.stave==='lines'?'五线值 1–5':'T 值 0–5'):toneScales[this.q.scale]:''},
    pasteExample():string{
      if(this.tone)return (this.sheets.length?this.tm.long:this.toneLong)?[toneHeader(true),['S01','去声','动','1','T01','240','0%','198'],['S01','去声','动','1','T01','240','100%','101']].map(r=>r.join('\t')).join('\n'):toneDemo().slice(0,3).map(r=>r.join('\t')).join('\n')
      const kind=this.sheets.length?this.mapping.kind:this.startKind
      return (kind==='mono'?demo():demoTracks(kind)).slice(0,4).map(r=>r.join('\t')).join('\n')
    },
    rows():string[][]{return this.picking?this.areaInfo.rows:this.sourceRows},
    dynamic():boolean{return !this.tone&&this.mapping.kind!=='mono'},
    fields(){return this.tone?this.tFields:movementFields(this.mapping)},
    sampleName():string{return this.mapping.kind==='time'?'时间位置':'目标点'},
    colCount():number{return width(this.rows)},
    headers():string[]{return Array.from({length:this.colCount},(_,i)=>this.activeMap.header?this.rows[0][i]||'第 '+(i+1)+' 列':'第 '+(i+1)+' 列')},
    mapError():string{if(this.picking&&this.areaInfo.error)return this.areaInfo.error;if(this.tone)return toneMapError(this.tm,this.rows);return mappingError(this.mapping,this.colCount)||(this.rows.length<=Number(this.mapping.header)?'当前表只有列名，请填入发音记录后再导入。':'')},
    mapOK():boolean{return (this.tone||!!this.records.length)&&this.savedMap===this.mapKey},
    mapped():Token[]{return this.mapError?[]:this.mapOK?this.records:tokens(this.rows,this.mapping)},
    mapCounts():number[]{const ok=this.mapped.filter(t=>!t.issue);return [ok.length,uniq(ok.map(t=>t.label)).length,uniq(ok.map(t=>t.who)).length,this.mapped.length-ok.length]},
    mapSamples():number{return new Set(this.mapped.filter(t=>!t.issue).map(t=>t.track)).size},
    previewRows():string[][]{const a=+this.activeMap.header+this.page*10;return this.rows.slice(a,a+10)},
    keys():string[]{if(this.tone)return uniq(this.toneInput.map(t=>t.label).filter(Boolean));return uniq(this.records.map(t=>t.label).filter(Boolean))},
    speakers():string[]{if(this.tone)return uniq(this.toneInput.map(t=>t.who).filter(Boolean));return uniq(this.records.map(t=>t.who))},
    groupKeys():string[]{return this.keys.filter(k=>this.selected.includes(k))},
    visibleRows():Token[]{
      const rows=this.records.filter(t=>this.visible(t))
      if(!this.dynamic||!this.filters.some(f=>f.value))return rows
      const tracks=new Set(rows.map(t=>t.track))
      return this.records.filter(t=>tracks.has(t.track))
    },
    counts():Map<string,number>{if(this.tone)return this.tCounts;return new Map([...buckets(this.visibleRows.filter(t=>!t.issue&&!this.exSet.has(t.id)),t=>t.label)].map(([k,v])=>[k,this.dynamic?new Set(v.map(t=>t.track)).size:v.length]))},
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
    scene(){if(this.tone)return this.toneScene();return buildPlot(this.groups,this.keys,this.s,this.offsets,150,105,this.motion)},
    svg():string{return preview(this.scene)},
    sheet(){if(this.tone)return this.toneScene(true);return this.tab===3?buildPlot(this.groups,this.keys,exported(this.s,this.opt,this.dynamic),this.offsets,this.opt.w,this.opt.h,this.motion):this.scene},
    printSvg():string{return preview(this.sheet,this.opt.transparent)},
    statMethod():string{return this.statUnit==='current'?this.method:this.statUnit},
    statPoints(){return this.method===this.statMethod?this.points:project(this.base,this.statMethod).out.filter(t=>this.chosen.has(t.id))},
    statMotion(){return this.method===this.statMethod?this.motionData:trajectories(this.statPoints,this.groupKeys)},
    statGroups():Group[]{return this.dynamic?this.statMotion.slices:this.method===this.statMethod?this.groups:this.toGroups(this.statPoints)},
    statTable():any[][]{
      if(this.tone)return this.tTable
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
      if(this.tone)return [...this.tWarnings,this.scene.warn].filter(Boolean).join('。')
      return [this.scene.warn,this.dynamic&&this.motionData.mixed.length?'同一元音有多种取样序列，已按序列分别绘图和统计':'',this.badNorm.size?'部分发音人的数据无法标准化':'',!this.who&&this.speakers.length>1?'已按发音次数合并。跨发音人推断请分组查看':'',this.s.ci?'虚线表示均值置信椭圆，计算假设样本相互独立':''].filter(Boolean).join('。')
    },
    rawRows():Token[]{return this.filtered.slice(this.rawPage*20,this.rawPage*20+20)},
    unit():string{return coordUnit(this.method)},
    styleSummary():string{return this.s.normalize?'Lobanov（逐人 Hz 标准化）':scales[this.s.scale]},
    coverageLabel():string{return (coverage(this.s)*100).toFixed(1)+'%'},
    exportDisabled():boolean{return !this.hasPoints||!this.sheet.marks.some((m:any)=>m.group!=null||m.clip)},
    tableMode():boolean{return this.drawerMode==='原始数据'}
  },
  watch:{
    tab(){this.tip=null;this.fitScreen=false;this.msg=''},
    selected(){this.resetPage()},who(){this.resetPage()},
    statView(){this.statPage=0},
    toneReview(){if(this.tone)this.reviewPage=Math.min(this.reviewPage,Math.max(0,Math.ceil(this.toneReview.length/5)-1))},
    reviewRows(){if(!this.tone)this.reviewPage=Math.min(this.reviewPage,Math.max(0,Math.ceil(this.reviewRows.length/5)-1))}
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
    tint,
    chooseArea(){
      this.areaTarget=0
      if(!this.draft)this.areaDrafts[this.sheetIndex]={spec:suggestFirst(this.sourceRows),who:''}
      this.areaMode=true
    },
    chooseClassic(long:boolean){
      this.areaMode=false;this.toneLong=long
      if(this.sheets.length){this.classicMap.long=long;this.refreshToneMapping()}
    },
    areaRef(i:number){return i===-2?this.spec.names:i===-1?this.spec.time:this.spec.blocks[i]?.ref||''},
    focusArea(i:number,jump=false){
      this.areaTarget=i
      this.previousRef=this.areaRef(i)
      const a=parseBox(this.areaRef(i))
      if(a&&jump)(this.$refs.areaGrid as any)?.jump(a)
    },
    setArea(value:string,index?:number,typed=false){
      const i=index??this.areaTarget
      const a=parseBox(value),v=a?address(a):value.trim().toUpperCase()
      if(i===-2)this.spec.names=v
      else if(i===-1)this.spec.time=v
      else{
        const first=this.spec.blocks[i]
        if(!first)return
        const old=parseBox(typed?this.previousRef:first.ref)
        first.ref=v;first.enabled=true
        if(i===0&&a&&a.r+a.c!==a.b+a.d){
          const side=suggestSides(this.sourceRows,a,this.spec.byRow)
          const last=old?suggestSides(this.sourceRows,old,this.spec.byRow):null
          if(!this.spec.names||this.spec.names===last?.names)this.spec.names=side.names
          if(!this.spec.time||this.spec.time===last?.time)this.spec.time=side.time
        }
      }
    },
    flipAreas(){
      const a=parseBox(this.spec.blocks[0].ref)
      if(a)Object.assign(this.spec,suggestSides(this.sourceRows,a,this.spec.byRow))
      this.areaTarget=0
    },
    removeArea(i:number){
      this.spec.blocks.splice(i,1)
      if(!this.spec.blocks.length)this.spec.blocks.push({ref:'',enabled:true})
      this.areaTarget=Math.min(i,this.spec.blocks.length-1)
    },
    addArea(){
      let i=this.spec.blocks.findIndex(b=>!b.ref)
      if(i<0){
        if(this.spec.blocks.length>=1000){this.notice('发音区域已达 1000 块，请分批导入。');return}
        i=this.spec.blocks.push({ref:'',enabled:true})-1
      }
      this.areaTarget=i
      nextTick(()=>document.getElementById('block'+i)?.focus())
    },
    similarAreas(){
      try{
        const found=findSimilar(this.sourceRows,this.spec)
        if(!found.length){this.notice('未找到更多相同结构的 F0 区域，可手动添加。');return}
        this.spec.blocks.push(...found)
        this.toast=''
      }catch(e:any){this.notice(e.message)}
    },
    saveAreas(){
      if(this.canSaveAreas)download('单字调选区.vparea',recipe(this.spec),'application/json')
    },
    loadAreas(text:string){
      if(!this.picking)throw Error('请先打开数据，在单字调中选择自定义区域。')
      const spec=restoreRecipe(text)
      this.draft.spec=spec;this.focusArea(0,true)
      this.notice('选区配置已加载。请核对发音人和工作表。')
    },
    included,status,degree,domainHz,manualKey,val,
    toneCol(i:number){return !this.tm.long?i>=this.tm.from&&i<=this.tm.to:this.tm.f0===i},
    chooseTool(tone:boolean){
      if(!this.sheets.length)this.chosenKind=true
      if(this.tone===tone)return
      this.tone=tone;this.chosenKind=true
      if(this.sheets.length){
        if(tone){this.classicMap=toneMap(this.sourceRows);this.focusCol='label'}
        else{this.mapping=detect(this.rows);this.focusCol=this.dynamic?'at':'label'}
        this.page=0;this.edited=true
      }
    },
    refreshToneMapping(){
      this.focusCol='label';this.edited=true;this.page=0
      if(this.tm.long)this.tm.ratio=inferRatio(this.rows,this.tm.at,this.tm.header)
    },
    chooseColumn(i:number){
      if(this.tone&&!this.tFields.some(f=>f[0]===this.focusCol))this.focusCol='label'
      this.activeMap[this.focusCol]=i;this.mapField(this.focusCol)
    },
    toneScene(print=false){
      let q=this.q,model=this.tonePlotData,style=this.s,w=150,h=105
      if(print){
        w=this.opt.w;h=this.opt.h
        style=exported(this.s,{...this.opt,preset:'current'})
        const k=this.opt.preset
        if(k!=='current'){
          q={...q,mode:k==='individual'?0:k==='average'?1:2,band:k==='ci'?'ci':'sd',individual:false}
          model=toneSeries(this.tFiltered,q,this.normalized.refs,!this.who&&this.speakers.length>1,this.keys)
        }
      }
      return tonePlot(model.series,q,style,this.toneManual,this.offsets,w,h,model.panels)
    },
    generateTone(){
      if(this.mapError||!this.toneInput.length){this.notice(this.mapError||'没有取样记录。');return false}
      if(this.savedMap&&!confirm('重新匹配将重置筛选、调域设置和排除记录，继续吗？'))return false
      this.toast='';this.records=markRaw([]);this.savedMap=this.mapKey
      this.q=toneSettings();this.toneRules={};this.toneManual={}
      this.s={...initial(),labelSize:11.5,tickSize:9.5,stroke:1.12,radius:1.85,trackOpacity:35}
      this.opt=options()
      this.who=this.toneInput.find(p=>!p.issue)?.who||this.speakers[0]||''
      this.selected=this.keys.slice();this.filters=[];this.excluded=[];this.kept=[];this.offsets={}
      this.drawer=false;this.zoom=this.exportZoom=100;this.statView='points';this.resetPage()
      this.exportName=safeName((this.who==='未指定'?this.projectName:this.who)+'_tones')
      if(!this.hasPoints){this.q.scale='hz';this.q.mode=1}
      this.resetUndo();this.dirty=false;this.tab=this.hasPoints?1:2
      if(!this.hasPoints)this.notice('没有有效的基频，请检查数据匹配。')
      else if(this.q.scale==='hz')this.notice('调域不足，暂时显示 Hz。')
      else if(this.speakers.length>1)this.notice('已先显示 '+this.who+'，可在左侧切换发音人。')
      return true
    },
    toneMode(i:number){
      this.q.mode=i;this.q.individual=false
      if(i===3)this.q.scale='t'
      this.commit()
    },
    toneScale(){
      if(this.q.mode===3&&this.q.scale!=='t')this.q.mode=1
      this.commit()
    },
    setToneRule(id:number,mode:string){
      if(mode)this.toneRules[id]=mode
      else delete this.toneRules[id]
      this.commit()
    },
    toneInfo(id:number){
      const p=this.normalized.points[id<0?-id-1:id]
      if(!p)return
      const group=this.tonePlotData.series.find(s=>s.label===p.label&&(!this.tonePlotData.separate||s.who===p.who))
      const mean=id<0?group?.summary.find(s=>s.at===p.at):undefined
      return {t:p,mean,who:group?.who}
    },
    locateTone(id:number){
      this.tab=1;this.tip=null;this.drawer=true;this.fitScreen=false
      this.tFocus=id<0?-1-id:-1;this.located=id<0?-1:id
      this.rawPage=id<0?0:Math.max(0,Math.floor(this.tFiltered.findIndex(t=>t.id===id)/20))
      nextTick(()=>document.getElementById('rec'+(id<0?this.tFocus:id))?.scrollIntoView({block:'nearest'}))
    },
    restoreTone(obj:any,sty:any,opt:any){
      const rows=checkRows(obj.rows),tm=obj.map
      if(!tm||toneMapError(tm,rows)||!readTones(rows,tm).length)throw Error('单字调数据或列匹配无效。')
      if(!this.loadSheets(String(obj.source||'单字调项目'),[{name:String(obj.sheet||'Sheet1'),rows}],0,'tone'))return
      this.classicMap={...toneMap(rows),...Object.fromEntries(Object.keys(toneMap(rows)).filter(k=>typeof tm[k]==='number'||typeof tm[k]==='string'||typeof tm[k]==='boolean').map(k=>[k,tm[k]]))}
      if(!this.generateTone())throw Error('无法恢复单字调数据。')
      this.s=sty;this.opt=opt;this.q=cleanTone(obj.tone)
      this.who=this.speakers.includes(obj.who)||obj.who===''?obj.who:this.who
      this.selected=allowed(obj.selected,this.keys)
      for(const [id,v] of Object.entries(obj.rules||{}))if(/^\d+$/.test(id)&&+id<this.toneInput.length&&typeof v==='string'&&['ref','omit','use'].includes(v))this.toneRules[id]=v
      for(const [key,v] of Object.entries(obj.manual||{}))if(key.startsWith('[')&&typeof v==='string')this.toneManual[key]=v.slice(0,16)
      this.filters=Array.isArray(obj.filters)?obj.filters.filter((f:any)=>f&&Number.isInteger(f.col)&&f.col>=0&&f.col<this.colCount&&typeof f.value==='string').map((f:any)=>({col:f.col,value:f.value})):[]
      for(const [key,a] of Object.entries(obj.offsets||{}))if(/^t\d+_\d+$/.test(key)&&Array.isArray(a)&&a.length===2&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<10))this.offsets[key]=a
      this.exportName=safeName((this.who&&this.who!=='未指定'?this.who:this.projectName)+'_tones')
      this.resetUndo();this.dirty=false;this.notice('单字调项目已打开')
    },
    fmt,coordUnit,clamp,
    atText(v:number){return pointName(v,this.mapping.kind)},
    changeKind(kind:Kind){
      if(this.mapping.kind===kind)return
      setKind(this.mapping,this.rows,kind)
      this.focusCol=this.dynamic?'at':'label';this.edited=true
    },
    mapField(k:string){
      this.edited=true
      if(this.tone){if(k==='at')this.tm.ratio=inferRatio(this.rows,this.tm.at,this.tm.header);return}
      if(k==='at'&&this.mapping.kind==='time')this.mapping.ratio=inferRatio(this.rows,this.mapping.at,this.mapping.header)
    },
    resetPage(){this.statPage=0;this.tFocus=-1;this.rawPage=0;this.reviewPage=0;this.located=-1},
    visible(t:Token){return (!this.who||t.who===this.who)&&this.filters.every(f=>!f.value||this.rows[t.id]?.[f.col]===f.value)},
    toGroups(ps:any[]):Group[]{const map=buckets(ps,p=>p.label);return this.groupKeys.filter(k=>map.has(k)).map(k=>fit(map.get(k)!))},
    dot(c:string){return color(this.keys.indexOf(c),this.s)},
    toggleAll(){this.selected=this.selected.length===this.keys.length?[]:this.keys.slice();this.changed()},
    colorSet(i:number,v:string){this.s.colors[i]=v;this.changed()},
    filterOptions(c:number){if(this.tone)return uniq(this.rows.slice(+this.tm.header).map(r=>r[c]||'').filter(Boolean));return uniq(this.records.map(t=>this.rows[t.id][c]||'').filter(Boolean))},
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
        if(e.key.toLowerCase()==='s'&&this.mapOK){e.preventDefault();this.saveOpen();return}
        if(['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return
        if(e.key.toLowerCase()==='z'&&this.tab===1){e.preventDefault();this.undo(e.shiftKey)}
      }
    },
    pick(kind='data'){
      this.fetchKind=kind
      const input=this.$refs.file as HTMLInputElement
      input.accept=kind==='areas'?'.vparea':kind==='style'?'.vpstyle,.json':kind==='project'?'.vplot,.json':'.xlsx,.csv,.tsv,.txt,.vplot,.vpstyle,.json'
      input.value='';input.click()
    },
    changeFile(e:any){const file=e.target.files[0];if(file)this.importFile(file)},
    async importFile(file:File){
      if(this.loading)return
      this.loading=true
      try{
        if(file.size>maxFile)throw Error('文件超过 32 MB，请删去多余内容或分成多个文件。')
        const ext=file.name.toLowerCase().split('.').pop(),data=new Uint8Array(await file.arrayBuffer())
        if(ext==='vparea'){
          if(file.size>256000||this.tab!==0)throw Error('请在数据页载入有效的选区配置。')
          this.loadAreas(fromTextFile(data));return
        }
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
    loadSheets(name:string,sheets:Sheet[],index=0,preferred?:Kind|'tone'){
      if(this.dirty&&!confirm('当前项目有未保存的更改。继续打开新数据吗？'))return false
      this.close();this.tab=0;this.filename=name;this.sheets=markRaw(sheets);this.sheetIndex=index
      this.records=markRaw([]);this.savedMap=''
      const useArea=!preferred&&this.areaMode&&this.tone
      this.areaDrafts={};this.areaMode=false
      this.classicMap=toneMap(this.sourceRows)
      this.tone=preferred?preferred==='tone':this.chosenKind?this.tone:isToneSheet(this.tm)
      if(this.tone&&this.chosenKind&&!preferred&&!isToneSheet(this.tm))this.tm.long=this.toneLong
      this.mapping=detect(this.rows,this.tone?undefined:(preferred as Kind)??(this.chosenKind?this.startKind:undefined))
      if(!preferred&&this.mapping.f1>=0&&this.mapping.f2>=0&&this.mapping.label>=0&&!isToneSheet(this.tm))this.tone=false
      if(useArea&&(this.chosenKind||!isToneSheet(this.tm)&&!(this.mapping.f1>=0&&this.mapping.f2>=0))){this.tone=true;this.chooseArea()}
      else if(!preferred&&!isToneSheet(this.tm)&&(!this.chosenKind||this.tone)&&!(this.mapping.f1>=0&&this.mapping.f2>=0)){
        const spec=suggestFirst(this.sourceRows)
        if(spec.blocks[0].ref){this.tone=true;this.areaDrafts[index]={spec,who:''};this.chooseArea()}
      }
      this.startKind='mono';this.chosenKind=false;this.focusCol=this.dynamic?'at':'label'
      this.page=0;this.dirty=false;this.edited=false;this.s=initial();this.opt=options();this.offsets={};this.projectName=safeName(name.replace(/\.[^.]+$/,''))
      return true
    },
    sheetChange(){
      this.classicMap=toneMap(this.sourceRows);this.mapping=detect(this.sourceRows)
      if(this.areaMode)this.chooseArea()
      if(!this.picking){
        if(isToneSheet(this.classicMap))this.tone=true
        else if(this.mapping.f1>=0&&this.mapping.f2>=0)this.tone=false
      }
      this.focusCol=this.dynamic?'at':'label';this.page=0;this.edited=true
    },
    newProject(){
      if(this.dirty&&!confirm('要关闭当前项目吗？未保存的更改将丢失。'))return
      this.areaDrafts={};this.areaTarget=0
      this.tab=0;this.dirty=false;this.records=markRaw([]);this.sheets=markRaw([]);this.savedMap='';this.chosenKind=this.tone;this.close()
    },
    demoRun(index:number){
      const {title,file}=examples[index]
      if(index===3){
        if(this.loadSheets(file,[{name:'Sheet1',rows:toneDemo()}],0,'tone')&&this.generate())this.notice('单字调模拟数据已打开。左侧可切换发音人。')
        return
      }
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
    template(){
      if(this.tone&&this.areaMode){download('单字调分块示例.xlsx',workbook(matrixExample()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');return}
      if(this.tone){download((this.toneLong?'单字调长表模板':'单字调宽表模板')+'.xlsx',workbook([toneHeader(this.toneLong)]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');return}
      download(templateNames[this.startKind]+'.xlsx',workbook([headerFor(this.startKind)]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')},
    generate(){
      if(this.mapOK){this.tab=1;return true}
      if(this.tone)return this.generateTone()
      if(this.mapError||!this.mapped.length){this.notice(this.mapError||'表中没有发音记录。');return false}
      if(this.savedMap&&!confirm('重新匹配后将重置筛选、排除记录和标签位置，继续吗？'))return false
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
      this.filters=[];this.excluded=[];this.kept=[];this.toneRules={};this.toneManual={};this.q=toneSettings();this.offsets={};this.zoom=100;this.exportZoom=100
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
    snapshot(){return JSON.stringify({s:this.s,offsets:this.offsets,...(this.tone?{q:this.q,toneRules:this.toneRules,toneManual:this.toneManual}:{})})},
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
      if(this.tone){
        const item=this.toneInfo(+id)
        this.tip=item?{...item,x:Math.max(4,Math.min(innerWidth-273,e.clientX+14)),y:Math.max(4,Math.min(innerHeight-182,e.clientY+16))}:null
        return
      }
      const tok=this.byId.get(+id)
      if(tok)this.tip={t:tok,x:Math.max(4,Math.min(innerWidth-265,e.clientX+14)),y:Math.max(4,Math.min(innerHeight-172,e.clientY+16))}
    },
    pointerUp(){if(this.drag){this.drag=null;this.commit()}},
    pointClick(e:any){if(e.target.dataset.token!=null)this.tone?this.locateTone(+e.target.dataset.token):this.locate(+e.target.dataset.token)},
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
      const name=safeName(this.projectName)+'_'+(this.tone?toneTables[this.statView]:this.dynamic?({tokens:'个体动程',means:'平均轨迹',points:'逐点统计'})[this.statView]:'统计')
      if(asCsv)download(name+'.csv',csv(this.statTable),'text/csv;charset=utf-8')
      else download(name+'.xlsx',workbook(this.statTable),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    },
    async copyStats(){
      const text=this.statTable.map(row=>row.map(c=>typeof c==='string'&&/^[=+@-]/.test(c)?"'"+c:c).join('\t')).join('\n')
      try{await navigator.clipboard.writeText(text);this.notice('表格已复制')}
      catch{this.paste=text;this.show('copy');nextTick(()=>(this.$refs.copy as HTMLTextAreaElement)?.select())}
    },
    exportRows(){
      if(this.tone){
        download(safeName(this.projectName)+'_基频明细.xlsx',workbook(toneTable('details',[],this.q,this.tFiltered,[],{},false)))
        return
      }
      const header=[...this.headers,'F1 ('+this.unit+')','F2 ('+this.unit+')','状态']
      const table=this.filtered.map(t=>{const p=this.pointMap.get(t.id);return [...this.headers.map((_,c)=>this.rows[t.id][c]||''),p?.y??'',p?.x??'',this.rowInfo(t)]})
      download(safeName(this.projectName)+'_转换数据.xlsx',workbook([header,...table]))
    },
    saveOpen(kind='project'){
      if(!this.mapOK){this.notice('请先在数据页确认列匹配并生成图形。');return}
      this.saveKind=kind;this.saveName=kind==='project'?this.projectName:'我的绘图样式';this.show('save')
    },
    save(){
      if(!this.saveName.trim()){this.msg='请输入文件名称。';return}
      const isProject=this.saveKind==='project'
      const obj:any={app:'Vowel Plotter',version:this.tone?3:this.dynamic?2:1,kind:this.saveKind,style:sanitizeStyle(this.s),output:sanitize(options(),this.opt)}
      if(isProject)Object.assign(obj,{rows:this.rows,source:this.filename,sheet:this.sheets[this.sheetIndex].name,map:this.activeMap,selected:this.selected,who:this.who,filters:this.filters,kept:this.kept,excluded:this.excluded,offsets:this.offsets})
      else{delete obj.style.scale;delete obj.style.normalize;delete obj.style.hzTicks;for(const k of ['xmin','xmax','ymin','ymax','xstep','ystep'])delete obj.style[k]}
      if(this.tone){
        obj.tone=cleanTone(this.q,!isProject)
        if(isProject){obj.rules=this.toneRules;obj.manual=this.toneManual}
      }
      const data=JSON.stringify(obj)
      if(new Blob([data]).size>maxFile){this.msg='项目文件过大，请先将原始数据分成较小的表格。';return}
      download(safeName(this.saveName)+(isProject?'.vplot':'.vpstyle'),data,'application/json')
      if(isProject){this.dirty=false;this.projectName=safeName(this.saveName)}
      this.close();this.notice(isProject?'已生成项目文件，含当前工作表数据':'已生成样式模板，不含样本或发音人信息')
    },
    restore(obj:any){
      if(obj?.app!=='Vowel Plotter'||![1,2,3].includes(obj.version))throw Error('请使用本程序的项目文件或样式模板。')
      const sty=sanitizeStyle(obj.style),opt=sanitize(options(),obj.output)
      if(obj.version===3){
        opt.preset=tonePresets.some(p=>p[0]===obj.output?.preset)?obj.output.preset:'current'
        if(obj.kind==='project'){this.restoreTone(obj,sty,opt);return}
        if(obj.kind==='style'){
          if(!this.tone||!this.mapOK)throw Error('先打开单字调数据，再应用此样式。')
          const f=cleanTone(obj.tone,true)
          for(const k of ['band','nodes','labels','smooth','dashes','shapes','individual','annotations'])this.q[k]=f[k]
          this.s=sty;this.opt=opt;this.commit();this.close();this.notice('已应用单字调样式');return
        }
      }
      if(obj.kind==='style'){
        if(this.tone)throw Error('元音样式仅可用于元音图。')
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
      if(!this.loadSheets(String(obj.source||'本地项目'),[{name:String(obj.sheet||'Sheet1'),rows}],0,m.kind))return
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
