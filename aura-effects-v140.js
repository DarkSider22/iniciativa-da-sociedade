import {M as NS,r as readStat,e as isToken,a as isDead,isPlayerCharacter,j as readStats} from "./stats-v120.js";
import {getAuras,auraGeometry,pathCommands} from "./aura-core-v140.js";
export const HEAL_LEDGER=NS+"/aura-healing-v1";
export const STAT_KEY=NS+"/stats-v1";
const EPS=1e-8;
function contains(geom,point){
 const x=(point.x-geom.center.x)/geom.rx,y=(point.y-geom.center.y)/geom.ry;
 if(geom.shape==="square")return Math.max(Math.abs(x),Math.abs(y))<=1+EPS;
 if(geom.shape==="diamond")return Math.abs(x)+Math.abs(y)<=1+EPS;
 if(geom.shape==="circle")return x*x+y*y<=1+EPS;
 // Match the actual six-sided displayed polygon, including its orientation.
 const polygon=pathCommands("hex",1,1).filter(p=>p[0]!==5);
 for(let i=0;i<polygon.length;i++){const [,ax,ay]=polygon[i],[,bx,by]=polygon[(i+1)%polygon.length];if((bx-ax)*(y-ay)-(by-ay)*(x-ax)<-EPS)return false}
 return true;
}
export function auraEffects(items,stats,grid,players=[]){
 const out=new Map();
 if(!grid?.dpi||!Array.isArray(items))return out;
 const targets=items.filter(isToken).map(token=>({token,stat:readStat(stats,token.id),geom:auraGeometry(token,{radius:0,shape:"circle",origin:"center"},grid)})).filter(t=>t.geom);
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
    if(!contains(geometry,target.geom.center))continue;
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
