// Occupancy grid in physical plot space. Tracks, outlines and prior captions are
// obstacles. Use the same deterministic layout for the screen and all exports.
export function layoutSpace(left:number,top:number,w:number,h:number){
  const step=1.35,nx=Math.ceil(w/step),ny=Math.ceil(h/step)
  const cells=new Uint8Array(nx*ny)
  const X=(x:number)=>Math.floor((x-left)/step)
  const Y=(y:number)=>Math.floor((y-top)/step)
  function box(x:number,y:number,rx:number,ry:number,value:number){
    const lo=Math.max(0,X(x-rx)),hi=Math.min(nx-1,X(x+rx))
    const t=Math.max(0,Y(y-ry)),b=Math.min(ny-1,Y(y+ry))
    for(let i=t;i<=b;i++)for(let j=lo;j<=hi;j++){
      const k=i*nx+j
      if(value>cells[k])cells[k]=value
    }
  }
  function trace(coords:number[][],value:number,pad=1){
    for(let i=1;i<coords.length;i++){
      const [x0,y0]=coords[i-1],[x1,y1]=coords[i]
      const dx=x1-x0,dy=y1-y0
      const count=Math.max(1,Math.min(nx+ny,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/step)))
      for(let k=0;k<=count;k++){
        box(x0+dx*(k/count),y0+dy*(k/count),pad,pad,value)
      }
    }
  }
  function place(x:number,y:number,rx:number,ry:number,small=false){
    let best=Infinity,result=[0,0]
    // Vary the distance from the measured point, not its coordinates.
    for(const gap of [4,7,10,14,19,25,32]){
      for(const [ax,ay] of [[1,-.56],[-1,-.56],[1,.56],[-1,.56],[0,-1],[0,1],[1,0],[-1,0],[.8,-1],[-.8,-1],[.8,1],[-.8,1]]){
        const dx=ax*(rx+gap),dy=ay*(ry+gap),px=x+dx,py=y+dy
        if(px-rx<left||px+rx>left+w||py-ry<top||py+ry>top+h)continue
        let score=(gap-4)*(small?.89:.51)+Math.hypot(dx,dy)*.17
        const l=X(px-rx),r=X(px+rx),t=Y(py-ry),b=Y(py+ry)
        for(let i=t;i<=b&&score<best;i++)for(let j=l;j<=r;j++){
          const z=cells[i*nx+j]||0
          if(z===255){score+=300;break}
          score+=z*.23
        }
        if(score<best){best=score;result=[dx,dy]}
      }
      if(best<=gap*.5+1.5)break
    }
    return result
  }
  return {trace,box,place}
}
export function sequenceId(key:string){
  let hash=2166136261
  for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619)
  return hash>>>0
}
