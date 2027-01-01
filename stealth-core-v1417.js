// Shared token remains authoritative. Its native eye is managed only while
// stealth is active; local replicas are presentations, never combatants.
import {M as NS,e as isToken,o as isOwned,a as isDead,r as readStats} from "./stats-v120.js";
import {allySide,withinAuraRange} from "./aura-heal-v1417.js";
import {APPEARANCE_KEY,visualToken,appearanceNeedsRepair,maskAppearance,restoreAppearance} from "./stealth-appearance-v1417.js";
import {isDeadAtThreshold} from "./aura-core-v1417.js";
export const STEALTH_KEY=NS+"/stealth-v1",STEALTH_NATIVE_KEY=NS+"/stealth-native-v1",STEALTH_PROXY_KEY=NS+"/stealth-proxy-v1",STEALTH_CHILD_KEY=NS+"/stealth-child-v1";
const integer=v=>Number.isSafeInteger(v);
const validMarker=m=>m&&typeof m.sourceId==="string"&&typeof m.manualVisible==="boolean"&&typeof m.revision==="string"&&m.revision.length>0;
const hasRecord=(t,key)=>Object.hasOwn(t?.metadata||{},key);
const markerOf=t=>validMarker(t?.metadata?.[STEALTH_NATIVE_KEY])?t.metadata[STEALTH_NATIVE_KEY]:null;
const unique=()=>crypto.randomUUID();
export const hasStealth=items=>items.some(t=>integer(t?.metadata?.[STEALTH_KEY]?.stealth));
export function readStealth(token){
 const row=token?.metadata?.[STEALTH_KEY];
 return {perception:integer(row?.perception)?row.perception:null,stealth:integer(row?.stealth)?row.stealth:null,alliesSee:row?.alliesSee===true,blindSight:row?.blindSight===true,blindRange:typeof row?.blindRange==="number"&&Number.isFinite(row.blindRange)&&row.blindRange>=0?row.blindRange:9};
}
export function isManaged(token){return isToken(token)&&readStealth(token).stealth!==null&&markerOf(token)?.sourceId===token.id}
export function logicalVisible(token){const mark=markerOf(token);return mark&&mark.sourceId===token?.id?mark.manualVisible:token?.visible!==false}
export function logicalToken(token){if(!token)return token;const visual=visualToken(token),visible=logicalVisible(token);return visible===(visual.visible!==false)?visual:{...visual,visible}}
export function parseStealthInput(input){
 const v=String(input).trim();if(!v)return null;
 if(!/^[+-]?\d+$/.test(v)||!integer(Number(v)))throw Error("Informe um número inteiro ou deixe vazio.");
 return Number(v);
}
export function validateStealthPatch(item,actor,patch){
 if(!isToken(item)||!actor||!(actor.role==="GM"||(actor.role==="PLAYER"&&isOwned(logicalToken(item),actor.id)))||!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length)return null;
 const next=readStealth(item);
 for(const [key,v] of Object.entries(patch)){
  if(key==="manualVisible"){if(actor.role!=="GM"||typeof v!=="boolean"||!isManaged(item)||Object.keys(patch).length!==1)return null;next.manualVisible=v;continue}
  if(key==="alliesSee"||key==="blindSight"){if(typeof v!=="boolean")return null}
  else if(key==="blindRange"){if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>100000)return null;}
  else if(key==="perception"||key==="stealth"){if(v!==null&&!integer(v))return null}
  else return null;
  next[key]=v;
 }
 return next;
}
function applyDraft(target,next){
 const previous=markerOf(target);target.metadata??={};
 const {manualVisible,...stats}=next;
 if(stats.perception===null&&stats.stealth===null&&!stats.alliesSee&&!stats.blindSight&&stats.blindRange===9)delete target.metadata[STEALTH_KEY];else target.metadata[STEALTH_KEY]=stats;
 if(stats.stealth!==null){
  const logical=typeof manualVisible==="boolean"?manualVisible:previous?.manualVisible??(target.visible!==false);
  target.metadata[STEALTH_NATIVE_KEY]={sourceId:target.id,manualVisible:logical,revision:previous?.sourceId===target.id&&previous.manualVisible===logical?previous.revision:unique()};
  target.visible=false;maskAppearance(target);
 }else {restoreAppearance(target);if(hasRecord(target,STEALTH_NATIVE_KEY)){if(previous)target.visible=previous.manualVisible;delete target.metadata[STEALTH_NATIVE_KEY]}}
}
export async function applyStealthCommand(OBR,actor,cmd,still=()=>true){
 if(cmd?.op!=="stealth"||!Array.isArray(cmd.ids)||cmd.ids.length!==1||typeof cmd.ids[0]!=="string")return false;
 const id=cmd.ids[0],item=(await OBR.scene.items.getItems([id]))[0],next=validateStealthPatch(item,actor,cmd.patch);
 if(!still()||!next)return false;
 const all=await OBR.scene.items.getItems();if(!still())return false;
 // Determine child visibility from the intended state, without mutating
 // originals. Only independently visible native attachments need snapshots.
 const planned=all.map(t=>t.id===id?{...t,metadata:{...t.metadata,[STEALTH_KEY]:{...next}}}:t);
 const childPlans=planChildVisibility(planned);
 if(JSON.stringify(next)===JSON.stringify(readStealth(item))&&((next.stealth===null&&!hasRecord(item,STEALTH_NATIVE_KEY))||(isManaged(item)&&item.visible===false))&&!childPlans.length&&!appearanceNeedsRepair(item,next.stealth!==null))return true;
 let changed=false;
 await OBR.scene.items.updateItems([...new Set([id,...childPlans.map(p=>p.id)])],drafts=>{
  const target=drafts.find(t=>t.id===id),fresh=validateStealthPatch(target,actor,cmd.patch);
  if(!still()||!fresh)return;
  applyDraft(target,fresh);changed=true;
  for(const p of childPlans){const child=drafts.find(t=>t.id===p.id);if(child&&child.id!==id)applyChildPlan(child,p)}
 });
 return changed;
}
// Native attachment propagation usually hides descendants automatically.
// For explicitly independent attachments retain only their prior eye value.
// This covers attached markers without copying third-party metadata into proxies.
const childMarker=t=>{const m=t?.metadata?.[STEALTH_CHILD_KEY];return m&&typeof m.hostId==="string"&&typeof m.manualVisible==="boolean"?m:null};
export function planChildVisibility(items){
 const byId=new Map(items.map(t=>[t.id,t])),plans=[];
 for(const t of items){
  const old=childMarker(t);if(!old&&!t.disableAttachmentBehavior?.includes("VISIBLE"))continue;
  let host=null,parent=t.attachedTo,visited=new Set([t.id]);
  while(parent&&!visited.has(parent)){visited.add(parent);const p=byId.get(parent);if(!p)break;if(isToken(p)&&readStealth(p).stealth!==null){host=p.id;break}parent=p.attachedTo}
  if(host&&t.disableAttachmentBehavior?.includes("VISIBLE")&&!isManaged(t)){
   if(!old||old.hostId!==host||t.visible!==false)plans.push({id:t.id,hostId:host,manualVisible:old?.manualVisible??(t.visible!==false),expectedParent:t.attachedTo});
  }else if(old)plans.push({id:t.id,hostId:null,manualVisible:old.manualVisible,expectedParent:t.attachedTo});
 }
 return plans;
}
function applyChildPlan(t,p){
 if(t.attachedTo!==p.expectedParent)return false;
 t.metadata??={};
 if(p.hostId){t.metadata[STEALTH_CHILD_KEY]={hostId:p.hostId,manualVisible:p.manualVisible};t.visible=false}
 else{delete t.metadata[STEALTH_CHILD_KEY];if(!isManaged(t))t.visible=p.manualVisible}
 return true;
}
// Used by the elected GM only on scene load/updates. Restore malformed
// orphaned markers as well as intentional clears; re-hide native-eye toggles.
export function planNativeRepairs(items){
 const ids=[];
 for(const t of items){
  const mark=markerOf(t),active=isToken(t)&&readStealth(t).stealth!==null;
  if(active){if(!mark||mark.sourceId!==t.id||t.visible!==false||appearanceNeedsRepair(t,true))ids.push(t.id)}
  else if(hasRecord(t,STEALTH_NATIVE_KEY)||appearanceNeedsRepair(t,false))ids.push(t.id);
 }
 return ids;
}
export async function reconcileNativeStealth(OBR,still=()=>true){
 const items=await OBR.scene.items.getItems();if(!still())return 0;
 const ids=planNativeRepairs(items),childPlans=planChildVisibility(items),set=new Set(ids);if(!ids.length&&!childPlans.length)return 0;let changed=0;
 await OBR.scene.items.updateItems([...new Set([...ids,...childPlans.map(p=>p.id)])],drafts=>{for(const t of drafts){if(!still()||!set.has(t.id)||!planNativeRepairs([t]).length)continue;const info=readStealth(t),mark=markerOf(t);
  if(!isToken(t)||info.stealth===null){let did=restoreAppearance(t);if(hasRecord(t,STEALTH_NATIVE_KEY)){if(mark)t.visible=mark.manualVisible;delete t.metadata[STEALTH_NATIVE_KEY];did=true}if(did)changed++;continue}
  applyDraft(t,info);changed++;
 }for(const p of childPlans){const child=drafts.find(t=>t.id===p.id);if(child&&still()&&applyChildPlan(child,p))changed++}});
 return changed;
}
export async function recoverNativeStealth(OBR,actor,still=()=>true){
 if(actor?.role!=="GM")return false;
 const items=await OBR.scene.items.getItems(),ids=items.filter(t=>hasRecord(t,STEALTH_NATIVE_KEY)||readStealth(t).stealth!==null||hasRecord(t,STEALTH_CHILD_KEY)||hasRecord(t,APPEARANCE_KEY)).map(t=>t.id);
 if(!still())return false;if(!ids.length)return true;
 await OBR.scene.items.updateItems(ids,drafts=>{for(const t of drafts){if(!still())return;const info=readStealth(t),mark=markerOf(t);if(hasRecord(t,STEALTH_NATIVE_KEY)||info.stealth!==null||hasRecord(t,APPEARANCE_KEY))applyDraft(t,{...info,stealth:null});const child=childMarker(t);if(hasRecord(t,STEALTH_CHILD_KEY)){delete t.metadata[STEALTH_CHILD_KEY];if(child&&!mark)t.visible=child.manualVisible}}});
 return true;
}
const isEligible=(token,stats,allowHidden=false)=>isToken(token)&&(allowHidden||logicalVisible(token))&&!isDeadAtThreshold(readStats(stats,token.id));
export function turnStealthOptions(items,stats,players,actor,state,grid){
 const active=items.find(t=>t.id===state?.active&&isToken(t));
 // Only the current NPC/enemy determines GM perception; no other token can lend its roll.
 const perspective=actor?.role==="GM"&&!!active&&!players.includes(active.createdUserId)&&allySide(active,readStats(stats,active.id),players)==="enemies";
 return {activeId:perspective?active.id:null,perspective,grid};
}
export function makeStealthVisibility(items,stats,players,actor,{activeId=null,perspective=false,grid=null}={}){
 const gm=actor?.role==="GM",active=gm&&perspective?items.find(i=>i.id===activeId&&isToken(i)):null;
 if(gm&&!active)return ()=>true;
 if(!hasStealth(items))return target=>isToken(target)&&(logicalVisible(target)||target.id===active?.id);
 const observers=active?[active]:items.filter(t=>typeof actor?.id==="string"&&t.createdUserId===actor.id&&isEligible(t,stats));
 let max=-Infinity;const sides=new Set(),blind=[];
 for(const token of observers){
  if(!isEligible(token,stats,!!active))continue;
  const data=readStealth(token),p=data.perception;if(p!==null)max=Math.max(max,p);if(data.blindSight&&data.blindRange>0)blind.push([token,data.blindRange]);
  sides.add(allySide(token,readStats(stats,token.id),players));
 }
 return target=>{
  if(!isToken(target))return false;
  if(active&&target.id===active.id)return true;
  if(!logicalVisible(target))return false; // independent native/manual hide
  if(!active&&typeof actor?.id==="string"&&target.createdUserId===actor.id)return true;
  const info=readStealth(target);if(info.stealth===null)return true;
  return max>=info.stealth||blind.some(([observer,range])=>withinAuraRange(observer,target,range,grid))||(info.alliesSee&&sides.has(allySide(target,readStats(stats,target.id),players)));
 };
}
export function indexedInitiativeRows(state,items,gm){
 const byId=new Map(items.map(t=>[t.id,t])),out=[];
 for(const [id,entry]of Object.entries(state.entries||{})){const item=byId.get(id);if(isToken(item)&&(gm||logicalVisible(item)))out.push({id,item:logicalToken(item),...entry})}
 return out.sort((a,b)=>b.value-a.value||a.seq-b.seq);
}
export function proxyId(sourceId){
 const input=NS+"/proxy/"+sourceId,seeds=[2166136261,2246822519,3266489917,668265263];
 let hex=seeds.map(seed=>{let h=seed;for(let i=0;i<input.length;i++){h=Math.imul(h^input.charCodeAt(i),16777619);h^=h>>>13}return(h>>>0).toString(16).padStart(8,"0")}).join("");
 return hex.slice(0,8)+"-"+hex.slice(8,12)+"-4"+hex.slice(13,16)+"-a"+hex.slice(17,20)+"-"+hex.slice(20);
}
export function matchesProxy(proxy,source){const mark=proxy?.metadata?.[STEALTH_PROXY_KEY],native=markerOf(source);return !!(isManaged(source)&&mark?.sourceId===source.id&&mark.revision===native.revision&&proxy.id===proxyId(source.id))}
export async function resolveSelection(OBR,ids,items){
 if(!Array.isArray(ids)||!ids.length)return [];
 const list=Array.isArray(items)?items:await OBR.scene.items.getItems(),byId=new Map(list.map(t=>[t.id,t]));
 const unknown=ids.filter(id=>!byId.has(id));let local=[];
 if(unknown.length&&OBR.scene.local?.getItems)try{local=await OBR.scene.local.getItems(unknown)}catch{}
 const locals=new Map(local.map(t=>[t.id,t])),out=[];
 for(const id of ids){if(byId.has(id))out.push(id);else{const p=locals.get(id),source=byId.get(p?.metadata?.[STEALTH_PROXY_KEY]?.sourceId);if(matchesProxy(p,source))out.push(source.id)}}
 return [...new Set(out)];
}
export function proxyPresentation(source,localIds){
 if(!isManaged(source))return source;
 return localIds.has(source.id)?{...visualToken(source),id:proxyId(source.id),visible:true}:null;
}
