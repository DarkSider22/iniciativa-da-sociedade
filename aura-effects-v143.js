import {M as NS,r as readStat,e as isToken,a as isDead,isPlayerCharacter,j as readStats} from "./stats-v120.js";
import {getAuras,auraGeometry,pathCommands} from "./aura-core-v143.js";
export const HEAL_LEDGER=NS+"/aura-healing-v1";
export const STAT_KEY=NS+"/stats-v1";
const EPS=1e-8;
// Work in the normalized coordinate system of the actual drawn aura.
function footprint(token,grid){
 const g=auraGeometry(token,{radius:0,shape:"square",origin:"edge"},grid);
 if(!g||!(g.rx>0&&g.ry>0))return null;
 const rot=(token.rotation||0)*Math.PI/180,c=Math.cos(rot),s=Math.sin(rot);
 return [[-g.rx,-g.ry],[g.rx,-g.ry],[g.rx,g.ry],[-g.rx,g.ry]].map(([x,y])=>[g.center.x+x*c-y*s,g.center.y+x*s+y*c]);
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
function overlapConvex(a,b){
 // The separating-axis theorem covers square, diamond and hexagon against a
 // rotated target footprint, without missing overlap when no corner is inside.
 for(const polygon of [a,b])for(let i=0;i<polygon.length;i++){
  const current=polygon[i],next=polygon[(i+1)%polygon.length],axis=[next[1]-current[1],current[0]-next[0]];
  const aa=a.map(v=>dot(v,axis)),bb=b.map(v=>dot(v,axis));
  if(Math.max(...aa)<Math.min(...bb)-EPS||Math.max(...bb)<Math.min(...aa)-EPS)return false;
 }
 return true;
}
function circleOverlap(poly){
 // In normalized space the ellipse is a unit circle. Test containment of the
 // center or minimum distance to each polygon edge; exact, not sampled.
 let inside=true,sign=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],cross=a[0]*b[1]-a[1]*b[0];
  if(Math.abs(cross)>EPS){const side=Math.sign(cross);if(sign&&side!==sign)inside=false;sign=side}
 }
 if(inside)return true;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],d=[b[0]-a[0],b[1]-a[1]],len=dot(d,d),t=len?Math.max(0,Math.min(1,-dot(a,d)/len)):0;
  const nearest=[a[0]+t*d[0],a[1]+t*d[1]];if(dot(nearest,nearest)<=1+EPS)return true;
 }
 return false;
}
export function intersectsAura(geom,polygon){
 if(!geom||!polygon||!(geom.rx>0&&geom.ry>0))return false;
 const points=polygon.map(([x,y])=>[(x-geom.center.x)/geom.rx,(y-geom.center.y)/geom.ry]);
 if(geom.shape==="circle")return circleOverlap(points);
 const boundary=pathCommands(geom.shape,1,1).filter(p=>p[0]!==5).map(([,x,y])=>[x,y]);
 return overlapConvex(points,boundary);
}
export function auraEffects(items,stats,grid,players=[]){
 const out=new Map();
 if(!grid?.dpi||!Array.isArray(items))return out;
 const targets=items.filter(isToken).map(token=>({token,stat:readStat(stats,token.id),polygon:footprint(token,grid)})).filter(t=>t.polygon);
 for(const source of targets){
  if(isDead(source.stat))continue;
  const effects=getAuras(source.token).filter(a=>a.enabled&&a.effects.enabled&&(a.effects.defense||a.effects.healing));
  if(!effects.length)continue;
  const side=isPlayerCharacter(source.token,source.stat,players);
  for(const aura of effects){
   const geometry=auraGeometry(source.token,aura,grid);if(!geometry)continue;
   for(const target of targets){
    const same=source.token.id===target.token.id;
    if(same&&!aura.effects.self)continue;
    const ally=side===isPlayerCharacter(target.token,target.stat,players);
    if(!same&&((aura.effects.targets==="allies"&&!ally)||(aura.effects.targets==="enemies"&&ally)))continue;
    if(!intersectsAura(geometry,target.polygon))continue;
    const current=out.get(target.token.id)||{defense:0,healing:0};
    current.defense=Math.max(current.defense,aura.effects.defense);
    current.healing=Math.min(Number.MAX_SAFE_INTEGER,current.healing+aura.effects.healing);
    out.set(target.token.id,current);
   }
  }
 }
 return out;
}
export function effectiveStat(base,effect){
 const value=effect?.defense||0;if(!value||base.defense===null)return base;
 const defense=base.defense+value;return {...base,defense:Number.isSafeInteger(defense)?defense:base.defense};
}
export function healOnTurn(meta,previous,next,command,items,grid,players=[]){
 // Reset/clear defines a genuinely new combat and starts a new ledger.
 if(command.op==="reset"||command.op==="clear")return {[HEAL_LEDGER]:{}};
 const entered=next.active&&next.entries?.[next.active]&&
  (previous.active!==next.active||previous.round!==next.round)&&
  ((command.op==="advance"&&command.direction===1)||command.op==="set");
 if(!entered)return {};
 const old=meta?.[HEAL_LEDGER]||{},id=next.active;
 const seen=Object.hasOwn(old,id)&&Number.isSafeInteger(old[id])?old[id]:0;
 if(seen>=next.round)return {};
 // Mark even if full, dead, or no healing aura, preventing backwards replay.
 let ledger=Object.fromEntries(Object.entries(old).filter(([key,v])=>Number.isSafeInteger(v)));
 ledger[id]=next.round;
 const patch={[HEAL_LEDGER]:ledger};
 const stats=readStats(meta?.[STAT_KEY]),base=readStat(stats,id);
 if(base.pv===null||base.pvMax===null||base.pv>=base.pvMax||isDead(base))return patch;
 const healing=auraEffects(items,stats,grid,players).get(id)?.healing||0;
 if(healing<=0)return patch;
 const pv=base.pv>=base.pvMax-healing?base.pvMax:base.pv+healing;
 if(Number.isSafeInteger(pv)&&pv>base.pv)patch[STAT_KEY]={...stats,[id]:{...base,pv}};
 return patch;
}
