import {defineComponent,h,markRaw,type PropType} from 'vue'
import {col,width} from './io.ts'
import {address,rect,bounds,tint,type Box,type Spec} from './areas.ts'

const hCell=30,wCell=106,top=31,gutter=55
const limit=(v:number,n:number)=>Math.max(0,Math.min(v,n-1))
const display=(s:string)=>s.length>10&&/^-?\d+\.\d+$/.test(s)?String(+Number(s).toFixed(5)):s

// Render only visible cells. Header labels and outlines share the sheet's scroll origin.
export const AreaGrid=defineComponent({
  props:{rows:{type:Array as PropType<string[][]>,required:true},spec:{type:Object as PropType<Spec>,required:true},target:{type:Number,required:true}},
  emits:['select'],
  data(){return {x:0,y:0,w:0,h:0,observer:null as ResizeObserver|null,
    anchor:{r:0,c:0},cursor:{r:0,c:0},dragging:false,outline:false,frame:0,px:0,py:0}},
  computed:{
    n(){return this.rows.length},m(){return width(this.rows)},
    marks(){return bounds(this.spec)},
    live(){return rect(this.anchor.r,this.anchor.c,this.cursor.r,this.cursor.c)}
  },
  mounted(){
    this.observer=markRaw(new ResizeObserver(()=>this.readScroll()))
    this.observer.observe(this.$el);this.readScroll()
    const a=this.marks.find(x=>x.i===this.target)?.box
    if(a)this.jump(a)
  },
  beforeUnmount(){this.observer?.disconnect();cancelAnimationFrame(this.frame)},
  methods:{
    readScroll(){
      const e=this.$el as HTMLElement
      this.x=e.scrollLeft;this.y=e.scrollTop;this.w=e.clientWidth;this.h=e.clientHeight
    },
    jump(a:Box){
      const e=this.$el as HTMLElement
      this.cursor=this.anchor={r:a.r,c:a.c};this.outline=false
      e.scrollTop=Math.max(0,(a.r-2)*hCell)
      e.scrollLeft=Math.max(0,(a.c-1)*wCell)
      this.readScroll()
    },
    track(){
      const el=this.$el as HTMLElement,b=el.getBoundingClientRect()
      const x=this.px-b.left-el.clientLeft,y=this.py-b.top-el.clientTop
      const r=limit(Math.floor((Math.max(0,y-top)+el.scrollTop)/hCell),this.n)
      const c=limit(Math.floor((Math.max(0,x-gutter)+el.scrollLeft)/wCell),this.m)
      if(r!==this.cursor.r||c!==this.cursor.c)this.cursor={r,c}
      return {x,y}
    },
    pan(){
      if(!this.dragging)return
      const {x,y}=this.track(),el=this.$el as HTMLElement
      const dx=x<gutter?-12:x>this.w-5?12:0,dy=y<top?-8:y>this.h-5?8:0
      if(dx||dy)el.scrollBy(dx,dy)
      this.frame=requestAnimationFrame(()=>this.pan())
    },
    begin(e:PointerEvent){
      if(e.button!==0||!e.isPrimary||this.dragging)return
      const el=this.$el as HTMLElement,b=el.getBoundingClientRect()
      const x=e.clientX-b.left,y=e.clientY-b.top
      if(x<gutter||y<top||x>=el.clientWidth||y>=el.clientHeight||x+el.scrollLeft>gutter+wCell*this.m||y+el.scrollTop>top+hCell*this.n)return
      el.focus({preventScroll:true})
      el.setPointerCapture(e.pointerId);this.px=e.clientX;this.py=e.clientY
      this.track()
      if(!e.shiftKey)this.anchor=this.cursor
      this.outline=this.dragging=true;this.pan()
    },
    move(e:PointerEvent){if(this.dragging&&e.isPrimary){this.px=e.clientX;this.py=e.clientY;this.track()}},
    stop(){
      this.dragging=false;this.outline=false;cancelAnimationFrame(this.frame)
    },
    end(e:PointerEvent){
      if(!this.dragging||!e.isPrimary)return
      this.move(e);this.stop();this.$emit('select',address(this.live))
    },
    key(e:KeyboardEvent){
      const {r,c}=this.cursor
      if(e.key==='Escape'){this.stop();return}
      if(e.key==='Enter'){e.preventDefault();this.$emit('select',address(this.live));this.stop();return}
      if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
      e.preventDefault()
      this.cursor={r:limit(r+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0),this.n),
        c:limit(e.key==='Home'?0:e.key==='End'?this.m-1:c+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0),this.m)}
      if(!e.shiftKey)this.anchor=this.cursor
      this.outline=true
      const el=this.$el as HTMLElement,l=this.cursor.c*wCell,t=this.cursor.r*hCell
      el.scrollLeft=Math.max(l+wCell+gutter-this.w,Math.min(l,this.x))
      el.scrollTop=Math.max(t+hCell+top-this.h,Math.min(t,this.y))
    }
  },
  render(){
    const x0=Math.max(0,Math.floor(this.x/wCell)-1),y0=Math.max(0,Math.floor(this.y/hCell)-1)
    const x1=Math.min(this.m,x0+Math.ceil(this.w/wCell)+3),y1=Math.min(this.n,y0+Math.ceil(this.h/hCell)+3)
    const list=[]
    for(let r=y0;r<y1;r++){
      const cells=[]
      for(let c=x0;c<x1;c++){
        const v=this.rows[r]?.[c]||''
        cells.push(h('span',{key:c,'data-cell':col(c)+(r+1),title:col(c)+(r+1)+'  '+v,
          class:!v?'':isNaN(+v)?'isText':'isNumber'},display(v)))
      }
      list.push(h('div',{key:r,class:'areaLine',style:{top:top+r*hCell+'px',left:gutter+x0*wCell+'px'}},cells))
    }
    const marks=this.marks.filter(a=>a.enabled&&a.box!.r<y1&&a.box!.c<x1&&a.box!.b>=y0&&a.box!.d>=x0)
    if(this.outline)marks.push({box:this.live,enabled:true,i:this.target})
    const overlays=marks.map(({i,box:a},j)=>h('div',{key:'m'+j,class:['areaMark',{current:i===this.target,axis:i<0}],style:{
      color:tint(i),left:gutter+a!.c*wCell+'px',top:top+a!.r*hCell+'px',width:(a!.d-a!.c+1)*wCell+'px',height:(a!.b-a!.r+1)*hCell+'px'}}))
    const active=this.outline?this.live:this.marks.find(x=>x.i===this.target)?.box
    const heads=[]
    for(let c=x0;c<x1;c++)heads.push(h('b',{key:'c'+c,class:['areaCol',{on:active&&c>=active.c&&c<=active.d}],
      style:{top:this.y+'px',left:gutter+c*wCell+'px'}},col(c)))
    for(let r=y0;r<y1;r++)heads.push(h('b',{key:'r'+r,class:['areaRow',{on:active&&r>=active.r&&r<=active.b}],
      style:{top:top+r*hCell+'px',left:this.x+'px'}},r+1))
    heads.push(h('b',{class:'areaCorner',style:{top:this.y+'px',left:this.x+'px'}},''))
    return h('div',{class:'areaScroll',tabindex:0,role:'region','aria-label':'工作表选区，方向键移动，按住 Shift 扩展，回车确认',
      onScroll:this.readScroll,onPointerdown:this.begin,onPointermove:this.move,onPointerup:this.end,
      onPointercancel:this.stop,onLostpointercapture:this.stop,onKeydown:this.key},
      [h('div',{class:'areaPaper',style:{height:top+hCell*this.n+'px',width:gutter+wCell*this.m+'px'}},[...list,...overlays,...heads]),
        this.outline?h('div',{class:'areaLive'},address(this.live)):null])
  }
})
