// Scene-scoped, monotonically increasing bonuses. The shared scene metadata
// is distinct from base stats; only the elected GM persists it.
import {M as NS,e as isToken} from "./stats-v120.js";
import {getAuras,AURA_KEY} from "./aura-core-v1419.js";
import {auraEffects} from "./aura-heal-v1420.js";
// Rule fixed pending official clarification by STR/Jambô; range is a source-only fallback.
export const DEFENSE_POLICY="scene";
export const DEFENSE_LEDGER=NS+"/aura-defense-scene-v1";
export function readDefenseLedger(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).filter(([id,n])=>typeof id==="string"&&id.length>0&&id.length<=128&&Number.isSafeInteger(n)&&n>0&&n<=1000));
}
export function mergeDefenseLedger(previous,exposures){
 const base=readDefenseLedger(previous), additions=readDefenseLedger(exposures);
 let next=base;for(const [id,n]of Object.entries(additions)){
  if(n>(Object.hasOwn(next,id)?next[id]:0))next={...next,[id]:n};
 }
 return next;
}
export function defenseExposure(items,stats,grid,players=[]){
 const result=auraEffects(items,stats,grid,players);
 return Object.fromEntries([...result].filter(([,effect])=>effect.defense>0).map(([id,effect])=>[id,effect.defense]));
}
export function pruneDefenseLedger(raw,items){
 const recorded=readDefenseLedger(raw);if(!Array.isArray(items))return recorded;
 const ids=new Set(items.filter(isToken).map(t=>t.id));return Object.fromEntries(Object.entries(recorded).filter(([id])=>ids.has(id)));
}
export function ledgerEffects(raw){
 return new Map(Object.entries(readDefenseLedger(raw)).map(([id,defense])=>[id,{defense,healing:0}]));
}
export function equalDefenseLedgers(a,b){
 const x=readDefenseLedger(a),y=readDefenseLedger(b);return Object.keys(x).length===Object.keys(y).length&&Object.entries(x).every(([id,n])=>Object.hasOwn(y,id)&&y[id]===n);
}

// Detailed source identities keep equal-valued overlapping auras distinct.
export function defenseExposureDetails(items,stats,grid,players=[]){
 const exposure={};
 if(DEFENSE_POLICY!=="scene"||!Array.isArray(items)||!items.some(t=>Array.isArray(t.metadata?.[AURA_KEY])&&getAuras(t).some(a=>a.enabled&&a.effects.defense>0)))return exposure;
 auraEffects(items,stats,grid,players,null,(source,aura,target)=>{
  if(DEFENSE_POLICY!=="scene")return;
  const key=JSON.stringify([source.id,aura.id,target.id]);
  exposure[key]=aura.effects.defense;
 });
 return exposure;
}
export function readDetailed(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {};
 const entries=[];
 for(const [key,value]of Object.entries(raw)){
  if(!Number.isSafeInteger(value)||value<1||value>1000)continue;
  try{const p=JSON.parse(key);if(!Array.isArray(p)||p.length!==3||!p.every(v=>typeof v==="string"&&v.length>0&&v.length<=128))continue;entries.push([JSON.stringify(p),value])}catch{}
 }
 return Object.fromEntries(entries);
}
export function exposureTargets(raw){
 const out={};for(const [key,value]of Object.entries(readDetailed(raw))){
  const target=JSON.parse(key)[2];out[target]=Math.max(Object.hasOwn(out,target)?out[target]:0,value);
 }
 return out;
}

export function readDefenseState(raw){
 return {grants:readDetailed(raw?.grants),blocked:readDetailed(raw?.blocked)};
}
export function sameDefenseState(a,b){
 const aa=readDefenseState(a),bb=readDefenseState(b);
 const same=(x,y)=>Object.keys(x).length===Object.keys(y).length&&Object.entries(x).every(([k,v])=>Object.hasOwn(y,k)&&y[k]===v);
 return same(aa.grants,bb.grants)&&same(aa.blocked,bb.blocked);
}
// Keep historical grants even if the carrier moves, loses the aura or is removed.
export function captureDefenseState(previous,details,items){
 const state=readDefenseState(previous),current=readDetailed(details);
 const ids=new Set(items.filter(isToken).map(t=>t.id));
 const grants={},blocked={};
 for(const [key,n]of Object.entries(state.grants)){
  const [source,aura,target]=JSON.parse(key);
  if(ids.has(target))grants[key]=n;
 }
 for(const [key,n]of Object.entries(state.blocked))if(current[key]===n)blocked[key]=n;
 for(const [key,n]of Object.entries(current))if(!Object.hasOwn(blocked,key))grants[key]=Math.max(Object.hasOwn(grants,key)?grants[key]:0,n);
 return {grants,blocked};
}
export function resetDefenseState(details){
 // End of scene: clear receipts. An already-active overlapping aura isn't
 // counted again until it is reactivated, changed, or the target re-enters.
 return {grants:{},blocked:readDetailed(details)};
}
export function sceneDefenseEffects(state,items,stats,grid,players=[]){
 if(DEFENSE_POLICY==="range")return auraEffects(items,stats,grid,players);
 return ledgerEffects(exposureTargets(readDefenseState(state).grants));
}
