// Registra passagens de tokens por áreas persistentes. Estado estritamente local;
// a geometria compartilhada não inclui identidades dos alvos.
import {areaHitsFootprint,highlightedCells,tokenFootprint} from "./spell-area-core-v1423.js";
import {e as isToken} from "./stats-v120.js";
import {MOVEMENT_PATH_KEY} from "./collision-core-v1411.js";
const EPS=1e-7;
const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
export function sweptFootprint(before,after){
 const points=[...(before||[]),...(after||[])].filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)).sort((a,b)=>a.x-b.x||a.y-b.y);
 if(points.length<3)return [];
 const half=pts=>{const out=[];for(const p of pts){while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=EPS)out.pop();out.push(p)}out.pop();return out};
 return [...half(points),...half([...points].reverse())];
}
export function overlapConvex(a,b){
 if(a.length<3||b.length<3)return false;
 for(const p of [a,b])for(let i=0;i<p.length;i++){
  const q=p[i],r=p[(i+1)%p.length],dx=r.x-q.x,dy=r.y-q.y,n=Math.hypot(dx,dy);if(n<EPS)continue;
  const values=t=>t.map(v=>(-dy*v.x+dx*v.y)/n),va=values(a),vb=values(b);
  if(Math.min(Math.max(...va),Math.max(...vb))-Math.max(Math.min(...va),Math.min(...vb))<=EPS)return false;
 }
 return true;
}
function segmentCrosses(area,previous,next,grid,cells){
 if(!previous||!next||!isToken(previous)||!isToken(next)||previous.id!==next.id)return false;
 const p=tokenFootprint(previous,grid),q=tokenFootprint(next,grid);
 if(!p||!q||!previous.position||!next.position)return false;
 if(Math.hypot(previous.position.x-next.position.x,previous.position.y-next.position.y)<EPS)return false;
 const swept=sweptFootprint(p,q);
 return cells?cells.some(cell=>overlapConvex(swept,cell)):areaHitsFootprint(area,swept);
}
// Use the collision engine's accepted route only when it matches both
// committed endpoints and carries a fresh nonce. Native movement has no route.
export function crossesArea(area,previous,next,grid,cells){
 const trace=next?.metadata?.[MOVEMENT_PATH_KEY],old=previous?.metadata?.[MOVEMENT_PATH_KEY];
 const same=(a,b)=>a&&b&&Math.abs(a.x-b.x)<.01&&Math.abs(a.y-b.y)<.01;
 if(trace&&trace.id===next.id&&typeof trace.nonce==="string"&&trace.nonce!==old?.nonce&&Array.isArray(trace.points)&&trace.points.length>=2&&trace.points.length<=128&&same(trace.points[0],previous.position)&&same(trace.points.at(-1),next.position)&&trace.points.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&Math.abs(p.x)<1e8&&Math.abs(p.y)<1e8)){
  const tokens=trace.points.map((p,i)=>i===0?previous:i===trace.points.length-1?next:{...previous,position:p});
  return tokens.slice(1).some((t,i)=>segmentCrosses(area,tokens[i],t,grid,cells));
 }
 return segmentCrosses(area,previous,next,grid,cells);
}
export class AreaPassages{
 constructor(){this.areas=new Map();this.previous=new Map();this.turn=null}
 set(owner,area,ctx){if(!area?.persistent){this.clear(owner);return;}
  this.areas.set(owner,{area,cells:highlightedCells(area,ctx.lattice),hits:new Set()});
  // Start at actual token positions. Existing area marks remain unaffected.
  this.previous=new Map(ctx.items.filter(isToken).map(t=>[t.id,t]));
 }
 clear(owner){this.areas.delete(owner)}
 reset(){this.areas.clear();this.previous.clear();this.turn=null}
 clearHits(){for(const rec of this.areas.values())rec.hits.clear()}
 advance(state){
  const now=state?.active?{id:state.active,round:Number(state.round)||0}:null;
  if(this.turn&&(!now||now.id!==this.turn.id||now.round!==this.turn.round)){
   for(const rec of this.areas.values())rec.hits.delete(this.turn.id)
  }
  this.turn=now;
 }
 observe(items,grid){
  const next=new Map(items.filter(isToken).map(t=>[t.id,t]));let changed=false;
  for(const [id,t] of next){
   const before=this.previous.get(id);if(!before)continue;
   for(const rec of this.areas.values()){
    if(rec.hits.has(id))continue;
    if(crossesArea(rec.area,before,t,grid,rec.cells)){rec.hits.add(id);changed=true}
   }
  }
  for(const rec of this.areas.values())for(const id of rec.hits)if(!next.has(id)){rec.hits.delete(id);changed=true}
  this.previous=next;return changed
 }
 ids(owner,context){const hits=this.areas.get(owner)?.hits;if(!hits)return [];
  return context.items.filter(t=>hits.has(t.id)&&context.visible(t)).map(t=>t.id)
 }
}
