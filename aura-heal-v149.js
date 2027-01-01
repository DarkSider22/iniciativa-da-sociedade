import {M as NS,r as readStat,e as isToken,a as isDead,j as readStats} from "./stats-v120.js";
import {getAuras,auraGeometry,pathCommands,readAllegiance} from "./aura-core-v145c.js";
export const HEAL_LEDGER=NS+"/aura-healing-v1";
export const STAT_KEY=NS+"/stats-v1";
const EPS=1e-8;
// Faction is independent of the checkbox controlling public character stats.
// Explicit GM allegiance always overrides automatic classification. A player
// owner is an ally even when the token's stats are deliberately private.
export function allySide(token,stat,players=[]){
 const side=readAllegiance(token);
 if(side!=="auto")return side;
 return isToken(token)&&(stat?.pc===true||players.includes(token.createdUserId))?"players":"enemies";
}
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
export function auraEffects(items,stats,grid,players=[],sourceId=null){
 const out=new Map();
 if(!grid?.dpi||!Array.isArray(items))return out;
 // Scan enabled sources before deriving ANY target geometry. Non-carrier
 // turns (common case) return immediately; scenes without effects avoid all target geometry work.
 const sources=[];
 for(const token of items){
  if((sourceId!==null&&token.id!==sourceId)||!isToken(token)||!Array.isArray(token.metadata?.[NS+"/auras-v1"]))continue;
  const effects=getAuras(token).filter(a=>a.enabled&&a.effects.enabled&&(a.effects.defense||a.effects.healing));if(!effects.length)continue;
  const stat=readStat(stats,token.id);if(isDead(stat))continue;
  const polygon=footprint(token,grid);if(!polygon)continue;
  sources.push({token,effects,side:allySide(token,stat,players),polygon});
 }
 if(!sources.length)return out;
 const sourcePolygons=new Map(sources.map(source=>[source.token.id,source.polygon]));
 const targets=[];
 for(const token of items){
  if(!isToken(token))continue;
  const polygon=sourcePolygons.get(token.id)||footprint(token,grid);if(!polygon)continue;
  const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]);
  targets.push({token,polygon,side:allySide(token,readStat(stats,token.id),players),bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]})
 }
 for(const source of sources){
  const {effects,side}=source;
  for(const aura of effects){
   const geometry=auraGeometry(source.token,aura,grid);if(!geometry)continue;
   for(const target of targets){
    const same=source.token.id===target.token.id;
    if(same&&!aura.effects.self)continue;
    const ally=side===target.side;
    if(!same&&((aura.effects.targets==="allies"&&!ally)||(aura.effects.targets==="enemies"&&ally)))continue;
    const [left,top,right,bottom]=target.bounds,pad=EPS*Math.max(1,geometry.rx,geometry.ry);if(right<geometry.center.x-geometry.rx-pad||left>geometry.center.x+geometry.rx+pad||bottom<geometry.center.y-geometry.ry-pad||top>geometry.center.y+geometry.ry+pad)continue;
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
 // Mark even if no aura or eligible injured targets, preventing backwards replay.
 let ledger=Object.fromEntries(Object.entries(old).filter(([key,v])=>Number.isSafeInteger(v)));
 ledger[id]=next.round;
 const patch={[HEAL_LEDGER]:ledger};
 const stats=readStats(meta?.[STAT_KEY]);
 // Only the active carrier emits this pulse. All qualifying targets receive
 // the sum of this carrier's healing auras, with one atomic scene update.
 const effects=auraEffects(items,stats,grid,players,id);
 let updated=null;
 for(const [targetId,effect] of effects){
  const base=readStat(stats,targetId),healing=effect.healing||0;
  if(!healing||base.pv===null||base.pvMax===null||base.pv>=base.pvMax||isDead(base))continue;
  const pv=base.pv>=base.pvMax-healing?base.pvMax:base.pv+healing;
  if(Number.isSafeInteger(pv)&&pv>base.pv){if(!updated)updated={...stats};updated[targetId]={...base,pv}}
 }
 if(updated)patch[STAT_KEY]=updated;
 return patch;
}
