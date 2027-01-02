import {M as NS,S as STATS,j as normalizeStats,playerIds} from "./stats-v120.js";
import {STEALTH_NATIVE_KEY,STEALTH_PROXY_KEY,isManaged,logicalVisible,makeStealthVisibility,turnStealthOptions,readStealth,matchesProxy,proxyId} from "./stealth-core-v1417.js";
import {visualToken} from "./stealth-appearance-v1417.js";
import {proxyNativeEdit,applyGmProxyNativeEdit} from "./stealth-proxy-transform-v1424.js";
import {remapGmNativeSelection} from "./stealth-gm-native-selection-v1425.js";
const clone=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const posEqual=(a,b)=>a&&b&&Math.abs(a.x-b.x)<.001&&Math.abs(a.y-b.y)<.001;
const positionOK=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=1e7&&Math.abs(p.y)<=1e7;
export function canMoveProxy(source,actor,permissions){
 return isManaged(source)&&source.visible===false&&!source.locked&&visualToken(source).disableHit!==true&&
 (actor?.role==="GM"||(actor?.role==="PLAYER"&&source.createdUserId===actor.id&&logicalVisible(source)&&Array.isArray(permissions)&&permissions.includes(source.layer+"_UPDATE")));
}
export function buildLocalProxy(source,actor,permissions){
 const i=clone(visualToken(source)),m=source.metadata[STEALTH_NATIVE_KEY],move=canMoveProxy(source,actor,permissions);
 i.id=proxyId(source.id);delete i.attachedTo;delete i.disableAttachmentBehavior;
 i.visible=true;i.locked=!move;i.disableHit=!move&&actor.role!=="GM"||visualToken(source).disableHit===true;i.disableAutoZIndex=true;
 i.zIndex=Number.isFinite(source.zIndex)?source.zIndex:0;
 // Never copy attributes, auras, private metadata or initiative IDs into local
 // replicas. Existing metadata is looked up on the shared original instead.
 i.metadata={[STEALTH_PROXY_KEY]:{sourceId:source.id,revision:m.revision}};
 return i;
}
const visualSignature=t=>JSON.stringify([t.image,t.grid,t.name,t.text,t.textItemType,t.layer,t.description,t.createdUserId]);
const transformMatches=(a,b)=>posEqual(a.position,b.position)&&same(a.scale,b.scale)&&(a.rotation??0)===(b.rotation??0);
export function planLocalProxies(items,stats,players,actor,permissions,local,pending=new Set(),options={}){
 const view=makeStealthVisibility(items,stats,players,actor,options),desired=new Map(),remove=[],add=[],update=[];
 // A token is only rendered once its authoritative hidden flag is confirmed.
 for(const t of items)if(isManaged(t)&&t.visible===false&&view(t)){const p=buildLocalProxy(t,actor,permissions);desired.set(p.id,{source:t,proxy:p})}
 const kept=new Set();
 for(const p of local){
  if(!p.metadata?.[STEALTH_PROXY_KEY])continue;
  const want=desired.get(p.id);
  if(!want||!matchesProxy(p,want.source)||kept.has(p.id)||visualSignature(p)!==visualSignature(want.proxy)){remove.push(p.id);continue}
  kept.add(p.id);
  if((!pending.has(want.source.id)&&!transformMatches(p,want.proxy))||p.locked!==want.proxy.locked||p.disableHit!==want.proxy.disableHit||p.visible!==true||p.zIndex!==want.proxy.zIndex||p.disableAutoZIndex!==true)update.push({proxy:want.proxy,preservePosition:pending.has(want.source.id)});
 }
 for(const [id,want]of desired)if(!kept.has(id)||remove.includes(id))add.push(want.proxy);
 return {remove:[...new Set(remove)],add,update,desired};
}
export function startStealthProxyRuntime(OBR,{fingerprint,onPresentationChange=()=>{}}){
 let disposed=false,generation=0,ready=false,actor=null,permissions=[],knownPlayers=new Set(),sources=new Map(),present=new Set(),expected=new Map(),queue=Promise.resolve(),queued=false,applying=false,stealthPresent=false,lastStats="",gridCache=null;
 const pending=new Map(),motionChannel=NS+"/collision-result",noticeChannel=NS+"/stealth-notification";
 const copySet=()=>new Set(present);
 function emitPresent(next,force=false){const changed=next.size!==present.size||[...next].some(id=>!present.has(id));present=next;if(changed||force)onPresentationChange(copySet())}
 const clearPending=id=>{const p=pending.get(id);if(p){clearTimeout(p.timeout);pending.delete(id)}return p};
 function clearState(){for(const id of pending.keys())clearPending(id);sources.clear();expected.clear();emitPresent(new Set())}
 const sameScene=g=>!disposed&&ready&&g===generation;
 function serial(fn){const stamp=generation;const run=queue.then(()=>sameScene(stamp)?fn(stamp):false);queue=run.catch(e=>console.warn("[Castelo Celeste] furtividade local",e));return run}
 async function sync(stamp){
  if(!sameScene(stamp)||!await OBR.scene.isReady())return;
  const items=await OBR.scene.items.getItems();if(!sameScene(stamp))return;
  const local=await OBR.scene.local.getItems(t=>!!t.metadata?.[STEALTH_PROXY_KEY]);if(!sameScene(stamp))return;
  // Common case: no stealth and no stale replicas → avoid metadata/permission work.
  stealthPresent=items.some(isManaged);if(!stealthPresent&&!local.length){clearState();return}
  const [meta,perm,party,grid]=await Promise.all([OBR.scene.getMetadata(),OBR.room.getPermissions().catch(()=>[]),OBR.party.getPlayers(),items.some(t=>readStealth(t).blindSight)&&OBR.scene.grid?(gridCache||Promise.all([OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType(),OBR.scene.grid.getMeasurement()]).then(([dpi,scale,type,measurement])=>(gridCache={dpi,scale,type,measurement})).catch(()=>null)):null]);
  if(!sameScene(stamp)||!actor)return;
  permissions=Array.isArray(perm)?perm:[];for(const id of playerIds(party,actor))knownPlayers.add(id);
  const stats=normalizeStats(meta[STATS]),plan=planLocalProxies(items,stats,[...knownPlayers],actor,permissions,local,new Set(pending.keys()),turnStealthOptions(items,stats,[...knownPlayers],actor,meta[NS],grid));
  sources=new Map([...plan.desired.values()].map(w=>[w.source.id,w.source]));
  for(const [id,p] of pending)if(!sources.has(id)||!canMoveProxy(sources.get(id),actor,permissions)||sources.get(id).metadata[STEALTH_NATIVE_KEY].revision!==p.revision)clearPending(id);
  expected=new Map([...plan.desired.values()].map(w=>[w.source.id,w.proxy]));
  applying=true;
  try{
   if(plan.remove.length)await OBR.scene.local.deleteItems(plan.remove);
   if(!sameScene(stamp))return;
   if(plan.update.length){
    const ops=new Map(plan.update.map(w=>[w.proxy.id,w]));
    await OBR.scene.local.updateItems([...ops.keys()],drafts=>{for(const p of drafts){const w=ops.get(p.id);if(!w||!sameScene(stamp))continue;const q=w.proxy;if(!w.preservePosition)p.position={...q.position};p.scale={...q.scale};p.rotation=q.rotation??0;p.locked=q.locked;p.disableHit=q.disableHit;p.visible=true;p.zIndex=q.zIndex;p.disableAutoZIndex=true}});
   }
   if(!sameScene(stamp))return;
   if(plan.add.length)await OBR.scene.local.addItems(plan.add);
   if(!sameScene(stamp))return;
   const actual=await OBR.scene.local.getItems(t=>!!t.metadata?.[STEALTH_PROXY_KEY]);if(!sameScene(stamp))return;
   // Never tell renderers a proxy exists unless SDK creation actually succeeded.
   emitPresent(new Set(actual.filter(p=>matchesProxy(p,sources.get(p.metadata[STEALTH_PROXY_KEY]?.sourceId))).map(p=>p.metadata[STEALTH_PROXY_KEY].sourceId)),plan.add.length>0||plan.remove.length>0);
   if(actor?.role==="GM"&&(plan.add.length||plan.remove.length)){const selection=await OBR.player.getSelection();if(sameScene(stamp))mapGmSelection(selection)}
  }finally{applying=false}
 }
 function schedule(){if(disposed||!ready||queued)return;queued=true;queueMicrotask(()=>{queued=false;serial(sync).catch(console.warn)})}
 async function finishMotion(id,requestId,ok){
  const p=pending.get(id);if(!p||p.requestId!==requestId)return;
  const queuedPosition=ok?p.queued:null;clearPending(id);
  await serial(async stamp=>{
   await sync(stamp);
   if(!sameScene(stamp)||!queuedPosition)return;
   const source=sources.get(id);if(source&&canMoveProxy(source,actor,permissions)&&!posEqual(source.position,queuedPosition))await sendMove(source,queuedPosition,stamp);
  });
 }
 async function sendMove(source,position,stamp){
  if(!sameScene(stamp)||!canMoveProxy(source,actor,permissions)||!positionOK(position)||posEqual(source.position,position))return;
  const previous=pending.get(source.id);if(previous){if(!posEqual(previous.position,position))previous.queued={...position};return}
  const requestId=crypto.randomUUID(),p={requestId,position:{...position},revision:source.metadata[STEALTH_NATIVE_KEY].revision,queued:null};
  p.timeout=setTimeout(()=>finishMotion(source.id,requestId,false).catch(console.warn),4500);pending.set(source.id,p);
  try{await OBR.broadcast.sendMessage(NS+"/command",{op:"stealth-proxy-move",ids:[source.id],requestId,expected:fingerprint(source),position:{...position}},{destination:"ALL"})}
  catch{clearPending(source.id);schedule()}
 }
 let selectionEpoch=0;
 function mapGmSelection(selection){
  if(!ready||actor?.role!=="GM"||!Array.isArray(selection)||!selection.length)return;
  const allowed=new Map([...expected.entries()].filter(([id])=>present.has(id)).map(([id,p])=>[p.id,id]));
  if(!selection.some(id=>allowed.has(id)))return;
  const stamp=generation,seq=++selectionEpoch,actorId=actor.id;
  remapGmNativeSelection(OBR,selection,allowed,()=>sameScene(stamp)&&selectionEpoch===seq&&actor?.role==="GM"&&actor.id===actorId&&[...allowed.entries()].every(([pid,id])=>expected.get(id)?.id===pid&&present.has(id))).catch(console.warn);
 }
 let previousLocalSig="";
 function localChanged(list){
  if(disposed||!ready||applying)return;
  const local=list.filter(t=>!!t.metadata?.[STEALTH_PROXY_KEY]);
  const sig=JSON.stringify(local.map(t=>[t.id,t.metadata[STEALTH_PROXY_KEY],t.position,t.rotation,t.scale,t.locked,t.disableHit,t.visible,t.zIndex,t.disableAutoZIndex]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
  if(sig===previousLocalSig)return;previousLocalSig=sig;
  const seen=new Set();
  for(const p of local){
   const id=p.metadata[STEALTH_PROXY_KEY]?.sourceId,source=sources.get(id),want=expected.get(id);
   if(!source||!want||!matchesProxy(p,source)||seen.has(id)){schedule();continue}seen.add(id);
   if(!same(p.scale,want.scale)||(p.rotation??0)!==(want.rotation??0)||p.locked!==want.locked||p.disableHit!==want.disableHit||p.visible!==true){
    if(actor?.role==="GM"&&proxyNativeEdit(source,want,p)){
     serial(async stamp=>{try{await applyGmProxyNativeEdit(OBR,source,want,p,()=>sameScene(stamp)&&actor?.role==="GM")}finally{schedule()}}).catch(console.warn);
    }else schedule();
    continue
   }
   if(p.zIndex!==want.zIndex||p.disableAutoZIndex!==true)schedule();
   // A moved replica can only request a position change, and never change
   // another token's transform via a local mutation.
   if(!posEqual(p.position,want.position)){
    if(canMoveProxy(source,actor,permissions)&&positionOK(p.position)){
     const previous=pending.get(id);
     if(previous){if(!posEqual(previous.position,p.position))previous.queued={...p.position}}
     else sendMove(source,p.position,generation).catch(console.warn);
    }else schedule();
   }
  }
  if([...expected.keys()].some(id=>!seen.has(id)))schedule();
 }
 async function reset(){
  const stamp=++generation;ready=false;clearState();previousLocalSig="";stealthPresent=false;lastStats="";gridCache=null;
  if(!await OBR.scene.isReady()||disposed||stamp!==generation)return;
  // Fail closed on privilege/scene transitions: retire old local presentations first.
  const stale=await OBR.scene.local.getItems(t=>!!t.metadata?.[STEALTH_PROXY_KEY]);if(disposed||stamp!==generation)return;
  if(stale.length)await OBR.scene.local.deleteItems(stale.map(t=>t.id));if(disposed||stamp!==generation)return;
  const [id,role,connectionId]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId()]);
  if(disposed||stamp!==generation)return;actor={id,role,connectionId};ready=true;schedule();
 }
 async function leaderIs(connectionId){
  if(!actor)return false;
  const party=await OBR.party.getPlayers();const first=[actor,...party].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
  return first?.connectionId===connectionId;
 }
 const listeners=[
  OBR.scene.onReadyChange(()=>reset().catch(console.warn)),OBR.scene.items.onChange(schedule),
  OBR.scene.onMetadataChange(meta=>{if(!stealthPresent)return;const stat=meta?.[STATS]||{};const sig=JSON.stringify([meta?.[NS]?.active??null,Object.entries(stat).map(([id,row])=>[id,row?.pc,row?.pv,row?.pvMax])]);if(sig!==lastStats){lastStats=sig;schedule()}}),OBR.scene.local.onChange(localChanged),OBR.party.onChange(schedule),
  OBR.player.onChange(p=>{selectionEpoch++;if(!actor||p.id!==actor.id||p.role!==actor.role||p.connectionId!==actor.connectionId)reset().catch(console.warn);else mapGmSelection(p.selection)}),
  OBR.room.onPermissionsChange?.(schedule),OBR.scene.grid?.onChange?.(()=>{gridCache=null;schedule()}),
  OBR.broadcast.onMessage(motionChannel,async({data,connectionId})=>{
   if(data?.actorId!==actor?.id||typeof data?.requestId!=="string")return;
   const found=[...pending].find(([,p])=>p.requestId===data.requestId);if(!found||!await leaderIs(connectionId))return;
   await finishMotion(found[0],data.requestId,data.ok===true);
   if(data.ok!==true)OBR.notification.show("Movimento furtivo rejeitado; posição restaurada.","WARNING").catch(()=>{});
  }),
  OBR.broadcast.onMessage(noticeChannel,async({data,connectionId})=>{if(data?.actorId===actor?.id&&await leaderIs(connectionId))OBR.notification.show("Não foi possível aplicar a configuração de furtividade.","WARNING").catch(()=>{})})
 ];
 reset().catch(console.warn);
 return {getPresent:copySet,refresh:schedule,dispose:async()=>{disposed=true;generation++;ready=false;clearState();for(const un of listeners)if(typeof un==="function")un();await queue;if(await OBR.scene.isReady()){const local=await OBR.scene.local.getItems(t=>!!t.metadata?.[STEALTH_PROXY_KEY]);if(local.length)await OBR.scene.local.deleteItems(local.map(t=>t.id))}}};
}
