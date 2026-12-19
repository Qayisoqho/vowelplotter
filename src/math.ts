// Coordinates always store F2 in x and F1 in y. Transform every token before aggregation.
export type Token = {id:number,row:number,label:string,who:string,code:string,f1:number,f2:number,issue:string,track?:string,at?:number,duration?:number}
export type Point = Token & {x:number,y:number}
export type Group = ReturnType<typeof fit>
export const scales: Record<string,string> = {praat:"Bark (Praat)",tm:"Bark (Traunmüller)",hz:"Hz",log:"Log₁₀ Hz"}
export function transform(f:number,method:string){
  if(method==='praat')return 7*Math.asinh(f/650)
  if(method==='tm'){
    const z=26.81*f/(1960+f)-.53
    return z<2?z+.15*(2-z):z>20.1?z+.22*(z-20.1):z
  }
  return method==='log'?Math.log10(f):f
}
export function inverse(b:number,method:string){
  if(method==='praat')return 650*Math.sinh(b/7)
  if(method==='tm'){
    const z=b<2?(b-.3)/.85:b>20.1?(b+4.422)/1.22:b
    return 1960*(z+.53)/(26.28-z)
  }
  return method==='log'?10**b:b
}
export function buckets<T>(items:T[],by:(r:T)=>string){
  const out=new Map<string,T[]>()
  for(const r of items){const k=by(r);if(!out.has(k))out.set(k,[]);out.get(k)!.push(r)}
  return out
}
export function fit(points:Point[]){
  let x=0,y=0,n=0,a=0,b=0,c=0
  for(const p of points){
    const dx=p.x-x, dy=p.y-y
    n++; x+=dx/n;y+=dy/n
    a+=dx*(p.x-x);b+=dx*(p.y-y);c+=dy*(p.y-y)
  }
  const sx=n>1?Math.sqrt(Math.max(0,a)/(n-1)):NaN,sy=n>1?Math.sqrt(Math.max(0,c)/(n-1)):NaN
  const rho=a>0&&c>0?Math.max(-1,Math.min(1,b/Math.sqrt(a*c))):NaN
  const valid=n>=3 && sx>0 && sy>0 && 1-rho*rho>1e-10
  const issue=n<3?'少于 3 个有效样本':!valid?'数据共线或缺少变异':''
  const flagged:number[]=[]
  if(valid&&n>=8) for(const p of points){
    const u=(p.x-x)/sx,v=(p.y-y)/sy
    if((u*u-2*rho*u*v+v*v)/(1-rho*rho)>-2*Math.log(.01))flagged.push(p.id)
  }
  return {label:points[0]?.label||'',points,n,x,y,sx,sy,rho,cov:n>1?b/(n-1):NaN,valid,issue,flagged}
}
export function project(tokens:Token[],method:string){
  const clean=tokens.filter(t=>!t.issue)
  const out:Point[]=[], failed:number[]=[]
  if(method!=='z'){
    for(const t of clean)out.push({...t,x:transform(t.f2,method),y:transform(t.f1,method)})
  }else for(const group of buckets(clean,t=>t.who).values()){
    const hz=group.map(t=>({...t,x:t.f2,y:t.f1}))
    const g=fit(hz)
    for(const p of hz){
      if(!g.sx||!g.sy){failed.push(p.id);continue}
      out.push({...p,x:(p.x-g.x)/g.sx,y:(p.y-g.y)/g.sy})
    }
  }
  return {out,failed}
}
// p = 2: chi-square quantile and the exact Hotelling T² mean region.
// F(2,n−2) quantile = (n−2)/2 * [(1-p)^(-2/(n−2)) − 1].
export function radius(prob:number,n:number,mean=false){
  if(!(prob>0&&prob<1)||n<3)return NaN
  const q=-2*Math.log1p(-prob)
  return Math.sqrt(mean?(n-1)/n*Math.expm1(q/(n-2)):q)
}
export function ellipse(g:Group,k:number,steps=144){
  if(!g.valid||!(k>0))return []
  const points:number[][]=[]
  for(let i=0;i<steps;i++){
    const a=i*2*Math.PI/steps,u=k*Math.cos(a),v=k*Math.sin(a)
    points.push([g.x+g.sx*u,g.y+g.sy*(g.rho*u+Math.sqrt(1-g.rho*g.rho)*v)])
  }
  return points
}
export function demo(){
  let seed=919
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const specs:[string,number,number,number,number,number][]=[
    ['i',3.02,14.08,.25,.36,-.46],['e',4.99,13.02,.35,.43,-.35],['a',7.01,10.65,.32,.41,-.21],
    ['o',5.01,8.74,.27,.39,.38],['u',3.32,7.29,.26,.42,.43]]
  const rows=[['Token','Speaker','Phone','F1_Hz','F2_Hz']]
  for(let i=1;i<=24;i++)for(const [tag,y,x,sy,sx,r] of specs){
    const rad=Math.sqrt(-2*Math.log(rand())),a=2*Math.PI*rand()
    const u=rad*Math.cos(a),v=rad*Math.sin(a)
    const f1=rows.length===67?610:Math.round(inverse(y+sy*(r*u+Math.sqrt(1-r*r)*v),'praat'))
    const f2=rows.length===67?1650:Math.round(inverse(x+sx*u,'praat'))
    rows.push(['T'+String(rows.length).padStart(3,'0'),'S01',tag,String(f1),String(f2)])
  }
  // The first two repetitions are also the worked example in the input guide.
  const first=[[308,2396],[493,2031],[750,1424],[512,1022],[318,815],[286,2412],[505,2014],[771,1490],[491,975],[336,844]]
  first.forEach(([a,b],i)=>{rows[i+1][3]=String(a);rows[i+1][4]=String(b)})
  return rows
}
