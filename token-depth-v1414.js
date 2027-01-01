// Native same-layer depth ordering. No transforms, selection, hit testing,
// attachment or visibility are changed by this feature.
import {COLLISION_KEY,CATEGORIES,deriveToken} from "./collision-core-v1411.js";
import {STEALTH_PROXY_KEY,STEALTH_CHILD_KEY} from "./stealth-core-v149.js";
export const DEPTH_KEY="br.sociedade.iniciativa.v1/token-depth-v1";
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const markerOf=t=>{const m=t?.metadata?.[DEPTH_KEY];return m&&typeof m.sourceId==="string"&&(m.prior===null||typeof m.prior==="boolean")?m:null};
const nativeFlag=t=>typeof t.disableAutoZIndex==="boolean"?t.disableAutoZIndex:null;
const z=t=>finite(t.zIndex)?t.zIndex:0;
const candidate=(t,entries)=>t?.type==="IMAGE"&&typeof t.id==="string"&&!t.attachedTo&&!t.metadata?.[STEALTH_PROXY_KEY]&&!t.metadata?.[STEALTH_CHILD_KEY]&&
 (["CHARACTER","MOUNT"].includes(t.layer)||(t.layer==="PROP"&&(Object.hasOwn(entries||{},t.id)||t.metadata?.[COLLISION_KEY]?.combat===true)));
const fields=t=>[t.id,t.type,t.layer,t.attachedTo,t.metadata?.[STEALTH_PROXY_KEY],t.metadata?.[STEALTH_CHILD_KEY],t.metadata?.[COLLISION_KEY]?.category,t.metadata?.[COLLISION_KEY]?.combat,t.image?.width,t.image?.height,t.grid?.dpi,t.scale?.x,t.scale?.y,t.zIndex,t.disableAutoZIndex,t.metadata?.[DEPTH_KEY]];
const inputKey=t=>JSON.stringify(fields(t));
export function depthSignature(items,entries){
 return JSON.stringify(items.filter(t=>candidate(t,entries)||markerOf(t)).map(fields));
}
function slots(group){
 const a=group.map(x=>z(x.item)).sort((a,b)=>a-b);
 for(let i=1;i<a.length;i++)if(a[i]<=a[i-1])a[i]=a[i-1]+Math.max(1,Math.abs(a[i-1])*Number.EPSILON);
 return a.every(finite)?a:a.map((_,i)=>i);
}
/** Use the existing native z-index range and stable within-size relative
 * ordering. Only duplicates need unique nearby slots. Locked combatants
 * receive these cosmetic values without changing their lock or position. */
export function planTokenDepth(items,{dpi,entries={}}){
 if(!finite(dpi)||dpi<=0)return [];
 const groups=new Map(),managed=new Set(),ops=[];
 for(const item of items){
  if(!candidate(item,entries))continue;
  const t=deriveToken(item,dpi,1.5,null,[],Object.hasOwn(entries,item.id));
  if(!t||!CATEGORIES.includes(t.category))continue;
  const group=groups.get(item.layer)||[];group.push(t);groups.set(item.layer,group);
 }
 for(const group of groups.values()){
  if(new Set(group.map(t=>t.rank)).size<2)continue;
  const levels=slots(group);
  // Stable sort preserves SDK order on equal native z values, then writes
  // distinct slots so later updates needn't depend on that tie breaker.
  const order=[...group].sort((a,b)=>b.rank-a.rank||z(a.item)-z(b.item));
  order.forEach(({item},i)=>{
   managed.add(item.id);
   const old=markerOf(item);
   const restore=old?.prior??nativeFlag(item);
   // Only claim a flag that we changed or inherited from a staged clone.
   // A pre-existing true flag belongs to the host/user, not this extension.
   const nextMarker=old?{sourceId:item.id,prior:old.prior}:nativeFlag(item)===true?null:{sourceId:item.id,prior:restore};
   if(item.zIndex!==levels[i]||item.disableAutoZIndex!==true||JSON.stringify(old)!==JSON.stringify(nextMarker)){
    ops.push({id:item.id,before:inputKey(item),zIndex:levels[i],flag:true,marker:nextMarker});
   }
  });
 }
 for(const item of items){
  const old=markerOf(item);
  if(!old||managed.has(item.id))continue;
  // If an item left a mixed-size group, restore only our own native flag.
  // Preserve a newer explicit outside edit instead of blindly replacing it.
  ops.push({id:item.id,before:inputKey(item),zIndex:item.zIndex,flag:item.disableAutoZIndex===true?old.prior:nativeFlag(item),marker:null});
 }
 return ops;
}
export function applyDepthPlan(drafts,plans,still=()=>true){
 const byId=new Map(plans.map(p=>[p.id,p]));let writes=0;
 for(const t of drafts){
  const p=byId.get(t.id);if(!p||!still()||inputKey(t)!==p.before)continue;
  if(finite(p.zIndex)&&t.zIndex!==p.zIndex)t.zIndex=p.zIndex;
  if(p.flag===null){if(Object.hasOwn(t,"disableAutoZIndex"))delete t.disableAutoZIndex}
  else if(t.disableAutoZIndex!==p.flag)t.disableAutoZIndex=p.flag;
  if(p.marker){t.metadata??={};t.metadata[DEPTH_KEY]=p.marker}
  else if(t.metadata&&Object.hasOwn(t.metadata,DEPTH_KEY))delete t.metadata[DEPTH_KEY];
  writes++;
 }
 return writes;
}
export function startTokenDepth(OBR,{namespace,enqueue=fn=>fn(),debounceMs=40}){
 let generation=0,world=0,ready=false,disposed=false,timer=null,queued=false,rerun=false,lastItems="",lastEntries="",lastRole="",lastParty="",entries={};
 const sceneOK=stamp=>ready&&!disposed&&generation===stamp;
 const readEntries=meta=>meta?.[namespace]?.entries||{};
 const entriesKey=e=>JSON.stringify(Object.keys(e).sort());
 const roleKey=p=>JSON.stringify([p?.id,p?.role,p?.connectionId]);
 const partyKey=party=>JSON.stringify((party||[]).filter(p=>p.role==="GM").map(roleKey).sort());
 async function leader(){
  const [id,role,connectionId,party]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.party.getPlayers()]);
  lastRole=roleKey({id,role,connectionId});lastParty=partyKey(party);
  if(role!=="GM")return false;
  return [{id,role,connectionId},...party].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0]?.connectionId===connectionId;
 }
 function schedule(){
  if(!ready||disposed)return;
  if(queued){rerun=true;return}
  clearTimeout(timer);timer=setTimeout(run,debounceMs);
 }
 function run(){
  timer=null;if(!ready||disposed)return;
  if(queued){rerun=true;return}queued=true;const stamp=generation;
  Promise.resolve().then(()=>enqueue(async()=>{
   if(!sceneOK(stamp)||!await OBR.scene.isReady()||!await leader()||!sceneOK(stamp))return;
   const version=world,[items,meta,dpi]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.scene.grid.getDpi()]);
   const still=()=>sceneOK(stamp)&&world===version;
   if(!still())return;
   const current=readEntries(meta),ops=planTokenDepth(items,{dpi,entries:current});
   if(!ops.length)return;
   if(!await leader()||!still())return;
   await OBR.scene.items.updateItems(ops.map(p=>p.id),drafts=>applyDepthPlan(drafts,ops,still));
  })).catch(e=>console.warn("[Castelo Celeste] ordenação visual",e)).finally(()=>{
   queued=false;if(rerun){rerun=false;schedule()}
  });
 }
 async function reset(){
  const stamp=++generation;ready=false;world++;clearTimeout(timer);timer=null;lastItems="";lastEntries="";entries={};
  if(disposed||!await OBR.scene.isReady()||stamp!==generation)return;
  const [items,meta]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata()]);
  if(disposed||stamp!==generation)return;
  entries=readEntries(meta);lastEntries=entriesKey(entries);lastItems=depthSignature(items,entries);ready=true;schedule();
 }
 const listeners=[
  OBR.scene.onReadyChange(()=>reset().catch(console.warn)),
  OBR.scene.items.onChange(items=>{if(!ready)return;const next=depthSignature(items,entries);if(next===lastItems)return;lastItems=next;world++;schedule()}),
  OBR.scene.onMetadataChange(meta=>{const next=readEntries(meta),key=entriesKey(next);if(key===lastEntries)return;entries=next;lastEntries=key;world++;schedule()}),
  OBR.scene.grid.onChange(()=>{world++;schedule()}),
  OBR.party.onChange(party=>{const next=partyKey(party);if(next===lastParty)return;lastParty=next;world++;schedule()}),
  OBR.player.onChange(p=>{const next=roleKey(p);if(next===lastRole)return;lastRole=next;world++;schedule()})
 ];
 reset().catch(console.warn);
 return {dispose(){disposed=true;ready=false;generation++;world++;clearTimeout(timer);for(const un of listeners)un?.()}};
}
