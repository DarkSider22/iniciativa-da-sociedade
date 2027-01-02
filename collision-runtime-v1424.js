import {setupVisibleToken,canActOnStage} from "./quick-setup-staging-v1411.js";
import {
 COLLISION_KEY,COLLISION_SCENE_KEY,MOVEMENT_DISTANCE_KEY,readDistanceTracker,syncDistanceTracker,trackAcceptedDistance,readCollision,readSceneRule,scaleToMeters,
 deriveToken,resizeForCategory,physicalResize,validateBatch,validateEndTurn,isCollisionEditable,normalizeCommandSettings,snapFootprintPosition,nativeGridCorner,alignedPosition,overlaps,MOVEMENT_PATH_KEY
} from "./collision-core-v1411.js";
import {isManaged,logicalToken,logicalVisible,STEALTH_NATIVE_KEY,STEALTH_PROXY_KEY} from "./stealth-core-v1417.js";

// Only existing shared originals may be relayed. The native room permission is
// authoritative; proxy locks are only a local affordance, never authorization.
const proxyLayers=new Set(["CHARACTER","MOUNT","PROP"]);
const finiteNumber=n=>typeof n==="number"&&Number.isFinite(n);
const validPoint=p=>p!==null&&typeof p==="object"&&Object.keys(p).length===2&&finiteNumber(p.x)&&finiteNumber(p.y)&&Math.abs(p.x)<=1e7&&Math.abs(p.y)<=1e7;
const boundedString=(s,max)=>typeof s==="string"&&s.length>0&&s.length<=max;
const isLocalProxy=item=>!!item?.metadata?.[STEALTH_PROXY_KEY];
const editable=(item,actor,inInitiative)=>!!item&&!isLocalProxy(item)&&isCollisionEditable(logicalToken(item),actor,inInitiative);
// A canonical, bounded fingerprint of the shared transform and relevant
// collision geometry; callers never send an image URL or stats payload.
export function proxyMoveFingerprint(item){
 const c=readCollision(item),m=item?.metadata?.[STEALTH_NATIVE_KEY];
 const data=JSON.stringify([item?.id,item?.createdUserId,item?.layer,item?.position?.x,item?.position?.y,item?.scale?.x,item?.scale?.y,item?.rotation??0,item?.locked===true,item?.disableHit===true,item?.visible!==false,m?.sourceId,m?.manualVisible,m?.revision,c.category,c.height,c.altitude,c.disabled,c.allowOverlap,c.swarm,c.combat,item?.image?.width,item?.image?.height,item?.grid?.dpi,item?.grid?.offset?.x,item?.grid?.offset?.y]);
 // Broadcast only a compact freshness checksum, not attributes or full geometry.
 return [2166136261,2246822519,3266489917,668265263].map(seed=>{let h=seed;for(let i=0;i<data.length;i++){h=Math.imul(h^data.charCodeAt(i),16777619);h^=h>>>13}return(h>>>0).toString(16).padStart(8,"0")}).join("");
}
const validProxyTarget=(item,actor)=>!!item&&!isLocalProxy(item)&&item.type==="IMAGE"&&proxyLayers.has(item.layer)&&item.visible===false&&isManaged(item)&&!item.locked&&logicalToken(item).disableHit!==true&&validPoint(item.position)&&finiteNumber(item.scale?.x)&&finiteNumber(item.scale?.y)&&item.scale.x!==0&&item.scale.y!==0&&finiteNumber(item.rotation??0)&&(actor?.role==="GM"||(actor?.role==="PLAYER"&&actor.id===item.createdUserId&&logicalVisible(item)));

const clone=x=>JSON.parse(JSON.stringify(x??null));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fingerprint=item=>JSON.stringify([item?.position,item?.scale,item?.rotation??0,item?.metadata?.[COLLISION_KEY],item?.image?.width,item?.image?.height,item?.grid,item?.layer]);
const transformFingerprint=item=>{const s=readCollision(item);return JSON.stringify([item?.position,item?.scale,item?.rotation??0,s.category,s.height,s.altitude])};
const shapeSource=item=>JSON.stringify([item?.image?.url,item?.image?.width,item?.image?.height,item?.grid,item?.layer]);
const notice=(obr,text)=>obr.notification.show(text,"WARNING").catch(()=>{});
const rawTokens=(items,grid,metadata,statsKey,knownPlayers,namespace)=>{const players=[...knownPlayers],stats=metadata?.[statsKey],entries=metadata?.[namespace]?.entries;return items.filter(item=>!isLocalProxy(item)).map(item=>deriveToken(item,grid.dpi,grid.meters,stats?.[item.id],players,!!entries?.[item.id])).filter(Boolean)};
const defaultGrid={dpi:150,meters:1.5,type:"SQUARE",measurement:"CHEBYSHEV"};
export function startCollisionSystem(OBR, {namespace,statsKey}) {
 let epoch=0,ready=false,leader=false,grid=defaultGrid,meta={},initiative={},tracker=readDistanceTracker({}),accepted=[],latest=[],knownPlayers=new Set,me=null;
 let queue=Promise.resolve(),timer=null,bootPromise=null,rollbackAttempts=new Map(),acceptedMoved=new Set(),proxyResults=new Map(),scheduleVersion=0,permissionVersion=0,partyVersion=0,worldVersion=0,gridVersion=0,appliedGridVersion=0;
 function flushPending(){scheduleVersion++;clearTimeout(timer);timer=null}
 function serial(fn){const stamp=epoch;const run=queue.then(()=>stamp===epoch?fn(stamp):false);queue=run.catch(e=>console.warn("[Castelo Celeste] colisao",e));return run}
 const sameScene=stamp=>stamp===epoch&&ready;
 const enableCollision=()=>readSceneRule(meta).enabled&&grid.type==="SQUARE";
 const derive=items=>rawTokens(items,grid,meta,statsKey,knownPlayers,namespace);
 async function loadGrid(){const [dpi,scale,type,measurement]=await Promise.all([OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType(),OBR.scene.grid.getMeasurement()]);return {dpi,meters:scaleToMeters(scale),type,measurement,corner:await nativeGridCorner(OBR.scene.grid,dpi,type)}}
 async function whoLeads() {
   const [id,role,connectionId,others]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.party.getPlayers()]);
   me={id,role,connectionId};for(const p of [me,...others])if(p.role==="PLAYER")knownPlayers.add(p.id);
   const gm=[me,...others].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   return role==="GM"&&gm?.connectionId===connectionId;
 }
 async function persistDistance(stamp,next){
   if(!sameScene(stamp)||!leader||equal(next,tracker))return;
   tracker=next;try{await OBR.scene.setMetadata({[MOVEMENT_DISTANCE_KEY]:tracker})}catch(err){console.warn("[Castelo Celeste] distância informativa",err)}
 }
 async function resetScene() {
   flushPending();const stamp=++epoch;ready=false;leader=false;accepted=[];latest=[];acceptedMoved.clear();rollbackAttempts.clear();proxyResults.clear();
   const loading=(async()=>{
     if(!await OBR.scene.isReady()||stamp!==epoch)return;
     const [g,m,items,isLeader]=await Promise.all([loadGrid(),OBR.scene.getMetadata(),OBR.scene.items.getItems(),whoLeads()]);
     if(stamp!==epoch)return;grid=g;appliedGridVersion=gridVersion;meta=m;initiative=m?.[namespace]||{};tracker=readDistanceTracker(meta);latest=items;accepted=derive(items);
     ready=true;leader=isLeader;
     if(leader){
       // Correct legacy/off-grid tokens on entering a square scene without
       // charging movement or shifting a locked token or creating a collision.
       await alignExisting(stamp);
       await persistDistance(stamp,syncDistanceTracker(tracker,initiative,accepted));
     }
   })().catch(e=>console.warn("[Castelo Celeste] início da colisão",e));
   bootPromise=loading;await loading;
 }
 async function alignExisting(stamp){
   if(!sameScene(stamp)||!leader||grid.type!=="SQUARE")return;
   const plans=new Map(),working=[...accepted];
   for(let i=0;i<working.length;i++){
     const token=working[i];if(token.item.locked)continue;
     const p=snapFootprintPosition(token,token.item.position,grid);
     if(alignedPosition(p,token.item.position))continue;
     const next={...token,item:{...token.item,position:p},center:{x:p.x+token.geom.centerOffset.x,y:p.y+token.geom.centerOffset.y}};
     if(enableCollision()&&working.some(o=>o.id!==token.id&&overlaps(next,o)))continue;
     plans.set(token.id,{position:p,expected:fingerprint(token.item)});
     working[i]=next;
   }
   if(!plans.size)return;
   await OBR.scene.items.updateItems([...plans.keys()],drafts=>{
     for(const item of drafts){const p=plans.get(item.id);if(p&&!item.locked&&fingerprint(item)===p.expected)item.position={...p.position}}
   });
   if(!sameScene(stamp))return;
   latest=await OBR.scene.items.getItems();accepted=derive(latest);
   // Keep any existing distance total; translate origins for an unchanged
   // position corrected at boot, so returning there still resets the counter.
   const moved=new Map(accepted.map(t=>[t.id,t]));
   const rows={...tracker.rows};
   for(const token of working){
     if(!plans.has(token.id)||!rows[token.id])continue;
     const actual=moved.get(token.id),oldItem=latest.find(i=>i.id===token.id);
     if(!actual||!oldItem||!alignedPosition(actual.item.position,plans.get(token.id).position))continue;
     const row=rows[token.id],prior=token.geom.center;
     if(Math.abs(row.origin.x-prior.x)<.001&&Math.abs(row.origin.y-prior.y)<.001)rows[token.id]={...row,origin:{...row.origin,x:actual.center.x,y:actual.center.y}};
   }
   await persistDistance(stamp,{...tracker,rows});
 }
 function classifyNewSource(previous,current) {
   // A change of layer/source image is a setup operation: it has no safe
   // transform-only rollback. Re-baseline only that changed item; never
   // overwrite a replacement image/grid definition made by a GM.
   const map=new Map(previous.map(t=>[t.id,t]));
   return current.map(t=>{const old=map.get(t.id);return old&&shapeSource(old.item)===shapeSource(t.item)?old:t});
 }
 async function restore(stamp,ids,old,current,reason) {
   if(!ids.length||!sameScene(stamp)||!leader)return;
   const expected=new Map(current.map(t=>[t.id,fingerprint(t.item)])),prior=new Map(old.map(t=>[t.id,t.item]));
   const retryIds=ids.filter(id=>{
     const key=id+"|"+expected.get(id);
     const n=rollbackAttempts.get(key)||0;rollbackAttempts.set(key,n+1);return n<2&&prior.has(id)
   });
   if(!retryIds.length){notice(OBR,"Colisão não corrigida automaticamente. Confira a posição dos tokens.");return}
   let restored=0;
   try{
     await OBR.scene.items.updateItems(retryIds,drafts=>{
       for(const item of drafts) {
         const prev=prior.get(item.id);
         if(!prev||fingerprint(item)!==expected.get(item.id))continue; // another move won the race
         item.position={...prev.position};item.scale={...prev.scale};item.rotation=prev.rotation??0;
         const p=readCollision(prev),n=readCollision(item);
         if(p.category!==n.category||p.height!==n.height||p.altitude!==n.altitude) {
           item.metadata??={};item.metadata[COLLISION_KEY]={...n,category:p.category,height:p.height,altitude:p.altitude};
         }
         restored++;
       }
     });
   }catch(err){notice(OBR,"Falha ao desfazer o movimento inválido.");console.warn("[Castelo Celeste] rollback",err)}
   if(restored&&sameScene(stamp)) {
     notice(OBR,"Movimento bloqueado pela colisão. Posição anterior restaurada.");
     // Notify owner(s) without revealing hidden obstacle IDs or coordinates.
     const owners=[...new Set(current.filter(t=>retryIds.includes(t.id)).map(t=>t.item.createdUserId).filter(id=>knownPlayers.has(id)))];
     if(owners.length)OBR.broadcast.sendMessage(namespace+"/collision-notification",{owners,reason},{destination:"ALL"}).catch(()=>{});
   }
   // Always verify the live result: updateItems may have rejected a stale
   // transform or a concurrent user may have moved again during the write.
   if(sameScene(stamp))schedule(await OBR.scene.items.getItems());
 }
 async function evaluate(stamp,items) {
   if(!sameScene(stamp))return;latest=items;
   if(!leader)return
   const prior=new Map(accepted.map(t=>[t.id,t])),rawInput=derive(items),nativeAuto=new Map();
   // Legacy explicit categories are preserved until the owner/GM actually
   // changes the image's dimensions. Native resizing is evidence of intent to
   // recalculate, not a migration that arbitrarily changes old scenes.
   for(const t of rawInput){
     const prev=prior.get(t.id);
     if(!prev||t.item.locked||!t.settings.category)continue;
     if(Math.abs(t.geom.width-prev.geom.width)>.001||Math.abs(t.geom.height-prev.geom.height)>.001){
       nativeAuto.set(t.id,{...t.item,metadata:{...t.item.metadata,[COLLISION_KEY]:{...readCollision(t.item),category:null}}});
     }
   }
   const raw=nativeAuto.size?derive(items.map(i=>nativeAuto.get(i.id)||i)):rawInput,old=classifyNewSource(accepted,raw);
   const corrections=new Map(),working=new Map(raw.map(t=>[t.id,t])),inputMap=new Map(rawInput.map(t=>[t.id,t.item]));
   // Only combat tokens; preserve locked items/maps. Sequential planning uses
   // already planned footprints, preventing simultaneous new items/repairs
   // from being assigned the same legal square.
   if(grid.type==="SQUARE")for(const t of raw){
     if(t.item.locked)continue;
     const prev=prior.get(t.id),unchanged=prev&&transformFingerprint(prev.item)===transformFingerprint(t.item)&&shapeSource(prev.item)===shapeSource(t.item);
     let p=snapFootprintPosition(t,t.item.position,grid);
     const offgrid=!alignedPosition(p,t.item.position);
     if(!offgrid&&prev&&!nativeAuto.has(t.id))continue;
     const placed=q=>({...t,item:{...t.item,position:q},center:{x:q.x+t.geom.centerOffset.x,y:q.y+t.geom.centerOffset.y}});
     const available=q=>[...working.values()].every(o=>o.id===t.id||!overlaps(placed(q),o));
     if(enableCollision()){
       // Previously blocked stationary off-grid tokens are retried when a
       // neighboring obstacle moves; don't relocate them arbitrarily.
       if(unchanged&&!available(p))continue;
       // New/duplicated tokens may be introduced overlapping their source.
       // Try nearby aligned placements beyond one cell (e.g. 6×6 clone).
       if(!prev&&!available(p)){
         const candidates=[];
         for(let x=-8;x<=8;x++)for(let y=-8;y<=8;y++)if(x||y)candidates.push({x:p.x+x*grid.dpi,y:p.y+y*grid.dpi});
         candidates.sort((a,b)=>Math.hypot(a.x-t.item.position.x,a.y-t.item.position.y)-Math.hypot(b.x-t.item.position.x,b.y-t.item.position.y));
         const legal=candidates.find(available);if(!legal){notice(OBR,"Não há espaço livre para encaixar o novo token.");continue}p=legal;
       }
     }
     if(alignedPosition(p,t.item.position)&&!nativeAuto.has(t.id))continue;
     corrections.set(t.id,{position:p,expected:fingerprint(inputMap.get(t.id)),repair:!!unchanged,newItem:!prev,autoCategory:nativeAuto.has(t.id)});
     working.set(t.id,placed(p));
   }
   const current=corrections.size?derive(items.map(item=>corrections.has(item.id)?{...(nativeAuto.get(item.id)||item),position:corrections.get(item.id).position}:item)):raw;
   for(let i=0;i<old.length;i++){
     const correction=corrections.get(old[i].id);
     if(correction?.repair||correction?.newItem)old[i]=current.find(t=>t.id===old[i].id)||old[i];
   }
   // Keep prior tokens not present in this snapshot out of the collision set;
   // deletion should not trigger rollback against a now-nonexistent object.
   const priorById=new Map(old.map(t=>[t.id,t]));const movedIds=current.filter(t=>{const prior=priorById.get(t.id);return prior&&transformFingerprint(prior.item)!==transformFingerprint(t.item)}).map(t=>t.id);
   const collision=enableCollision()?validateBatch(old,current):{ok:true,rollback:[]};
   if(!collision.ok){
     const ids=[...new Set([...movedIds,...collision.rollback])];
     await restore(stamp,ids,old,rawInput,"colisao");
     // Keep accepted geometry until rollback is confirmed. New tokens and
     // deleted tokens are already baseline in old, so nothing is resurrected.
     accepted=old;return
   }
   if(corrections.size){
     let changed=0;
     await OBR.scene.items.updateItems([...corrections.keys()],drafts=>{
       for(const item of drafts){const c=corrections.get(item.id);if(!c||item.locked||fingerprint(item)!==c.expected)continue;item.position={...c.position};if(c.autoCategory){item.metadata??={};item.metadata[COLLISION_KEY]={...readCollision(item),category:null}}changed++}
     });
     if(changed!==corrections.size){if(sameScene(stamp))schedule(await OBR.scene.items.getItems());return}
   }
   for(const id of movedIds)acceptedMoved.add(id);
   let trackingBase=tracker;
   if([...corrections.values()].some(c=>c.repair)){
     const rows={...tracker.rows};
     for(const t of current){
       if(!corrections.get(t.id)?.repair||!rows[t.id]||!prior.has(t.id))continue;
       const row=rows[t.id],before=prior.get(t.id);
       if(alignedPosition(row.origin,before.center))rows[t.id]={...row,origin:{...row.origin,x:t.center.x,y:t.center.y}};
     }
     trackingBase={...tracker,rows};
   }
   const distance=trackAcceptedDistance(old,current,trackingBase,initiative,grid);accepted=current;rollbackAttempts.clear();await persistDistance(stamp,distance);
 }
 function schedule(items) {
   latest=items;worldVersion++;if(!ready||!leader)return;clearTimeout(timer);
   const stamp=epoch,version=++scheduleVersion;timer=setTimeout(()=>{timer=null;if(stamp!==epoch)return;const snapshot=latest;serial(e=>version===scheduleVersion?evaluate(e,snapshot):false).catch(console.error)},35)
 }
 async function onSceneMeta(next) {
   const stamp=epoch;if(!ready)return;
   const turnBefore=initiative;meta=next;initiative=next?.[namespace]||{};
   if(!leader)return
   if(turnBefore.active!==initiative.active||turnBefore.round!==initiative.round){
     if(!initiative.active)acceptedMoved.clear();
     await persistDistance(stamp,syncDistanceTracker(tracker,initiative,accepted));
   }
 }
 async function leadershipChange() {
   const stamp=epoch;if(!ready)return;
   try{const was=leader,now=await whoLeads();if(stamp!==epoch)return;if(was!==now){await resetScene();return}}
   catch(e){console.warn("[Castelo Celeste] autoridade de colisão",e)}
 }
 async function newGrid(next) {
   if(!ready)return;
   const nextGrid={dpi:next?.dpi,meters:scaleToMeters(next?.scale),type:next?.type,measurement:next?.measurement,corner:await nativeGridCorner(OBR.scene.grid,next?.dpi,next?.type)};
   if(!(nextGrid.dpi>0)||!nextGrid.type||!nextGrid.measurement){await resetScene();return}
   if(!equal(grid,nextGrid)){grid=nextGrid;accepted=derive(latest);acceptedMoved.clear();if(leader)await alignExisting(epoch)}
 }
 function respond(actor,cmd,ok,reason="") {
   if(typeof cmd?.requestId==="string")OBR.broadcast.sendMessage(namespace+"/collision-result",{actorId:actor.id,requestId:cmd.requestId,ok,reason},{destination:"ALL"}).catch(()=>{});
   return ok
 }
 async function applyConfig(stamp,actor,cmd,quickGuard=null) {
   if(!sameScene(stamp)||!leader)return false;
   if(cmd.op==="collision-scene"){
     if(actor.role!=="GM"||typeof cmd.patch!=="object"||!cmd.patch)return respond(actor,cmd,false,"Sem permissão.");
     if(Object.keys(cmd.patch).some(k=>!["enabled","movementEnabled"].includes(k)||typeof cmd.patch[k]!=="boolean"))return respond(actor,cmd,false,"Configuração inválida.");
     const all=await OBR.scene.items.getItems();flushPending();await evaluate(stamp,all);if(!sameScene(stamp))return false;
     // Keep old movement metadata untouched; it is no longer enforced.
     const rule={...meta?.[COLLISION_SCENE_KEY],enabled:readSceneRule(meta).enabled,...(typeof cmd.patch.enabled==="boolean"?{enabled:cmd.patch.enabled}:{})};
     const update={[COLLISION_SCENE_KEY]:rule};meta={...meta,...update};await OBR.scene.setMetadata(update);return respond(actor,cmd,true)
   }
   if(!Array.isArray(cmd.ids)||cmd.ids.length!==1)return respond(actor,cmd,false,"Token inválido.");
   const all=await OBR.scene.items.getItems(),item=all.find(t=>t.id===cmd.ids[0]);
   const allowed=t=>editable(quickGuard&&canActOnStage(t,actor)?setupVisibleToken(t):t,actor,!!initiative.entries?.[t?.id]);
   if(!sameScene(stamp)||!allowed(item))return respond(actor,cmd,false,"Sem permissão para este token.");
   // Flush any pending committed movement before editing a setting or grant.
   flushPending();await evaluate(stamp,all);if(!sameScene(stamp))return false;
   const refreshed=await OBR.scene.items.getItems(),fresh=refreshed.find(t=>t.id===item.id);
   if(!sameScene(stamp)||!fresh||!allowed(fresh))return respond(actor,cmd,false,"O token não está mais disponível.");
   if(cmd.op==="collision-bonus")return respond(actor,cmd,false,"O limite de deslocamento foi desativado.");
   if(quickGuard&&(!quickGuard()||fresh.createdUserId!==actor.id||!["CHARACTER","MOUNT"].includes(fresh.layer)))return false;
   const wantsSize=Object.hasOwn(cmd.patch||{},"category"),requestedCategory=cmd.patch?.category,doResize=wantsSize&&requestedCategory!==null;
   if(wantsSize&&fresh.locked&&actor.role!=="GM")return respond(actor,cmd,false,"Destrave o token antes de alterar o tamanho.");
   const sizeStamp=permissionVersion;
   if(wantsSize&&actor.role!=="GM"){
     const permitted=(await OBR.room?.getPermissions?.()||[]).includes(fresh.layer+"_UPDATE");
     if(!permitted||sizeStamp!==permissionVersion||!sameScene(stamp)||!leader)return respond(actor,cmd,false,"Você não tem permissão nativa para redimensionar este token.");
   }
   const normalized={...cmd,...(doResize?{resize:true}:{})};
   const next=normalizeCommandSettings(actor.role==="GM"?{...logicalToken(fresh),locked:false}:logicalToken(fresh),refreshed,quickGuard?{...actor,role:"GM"}:actor,normalized,!!initiative.entries?.[fresh.id]);if(!next)return respond(actor,cmd,false,"Valor inválido ou não autorizado.");
   const candidate=clone(fresh);candidate.metadata??={};
   if(doResize){
     const resize=resizeForCategory(fresh,grid.dpi,next.category);if(!resize)return respond(actor,cmd,false,"Não foi possível dimensionar o token.");
     Object.assign(candidate,resize);next.category=null; // physical dimensions authoritative
   }
   candidate.metadata[COLLISION_KEY]=next;
   if(grid.type==="SQUARE"&&!candidate.locked&&(doResize||wantsSize)){
     const token=deriveToken(candidate,grid.dpi,grid.meters,meta?.[statsKey]?.[fresh.id],[...knownPlayers],!!initiative.entries?.[fresh.id]);
     if(token)candidate.position=snapFootprintPosition(token,candidate.position,grid);
   }
   const old=derive(refreshed),future=derive(refreshed.map(t=>t.id===fresh.id?candidate:t));
   if(enableCollision()&&!validateBatch(old,future).ok)return respond(actor,cmd,false,"O tamanho ou a altitude invade outro token.");
   const before=fingerprint(fresh);let changed=false;
   await OBR.scene.items.updateItems([fresh.id],items=>{const target=items[0];if(!sameScene(stamp)||!leader||!target||!allowed(target)||fingerprint(target)!==before||(wantsSize&&actor.role!=="GM"&&(target.locked||permissionVersion!==sizeStamp))||(quickGuard&&(!quickGuard()||target.createdUserId!==actor.id||!["CHARACTER","MOUNT"].includes(target.layer))))return;
     target.metadata??={};target.metadata[COLLISION_KEY]=next;
     if(doResize)target.scale={...candidate.scale};if(!alignedPosition(target.position,candidate.position))target.position={...candidate.position};changed=true});
   if(!changed)return respond(actor,cmd,false,"O token mudou durante a edição. Tente novamente.");
   // Revalidate the configuration through the same scene observer.
   schedule(await OBR.scene.items.getItems());return respond(actor,cmd,true)
 }
 async function handleCommand(actor,cmd) {
   if(!cmd?.op?.startsWith?.("collision-")||!["collision-config","collision-bonus","collision-scene"].includes(cmd.op))return false;
   if(bootPromise)await bootPromise;
   return serial(stamp=>applyConfig(stamp,actor,cmd));
 }
 async function guardAdvance(id) {
   if(!ready||!leader||!id)return true;
   return serial(async stamp=>{
     flushPending();const items=await OBR.scene.items.getItems();await evaluate(stamp,items);
     if(!sameScene(stamp)||!leader||!enableCollision())return true;
     const fresh=derive(await OBR.scene.items.getItems()),actor=fresh.find(t=>t.id===id);
     if(!actor?.isPC||!acceptedMoved.has(id))return true; // grandfather overlap on initial scene load
     const check=validateEndTurn(id,fresh);if(!check.ok){notice(OBR,"O token precisa terminar o turno em um espaço desocupado.");return false}
     return true
   })
 }
 async function registerMenu() {
   const user=await OBR.player.getId();
   const select=[{key:"type",value:"IMAGE"}];
   const icon=new URL("./collision-icon-v130b.svg",location.href).href;
   await OBR.contextMenu.create({id:namespace+"/collision-editor",icons:[
     {icon,label:"Tamanho e voo",filter:{roles:["GM"],min:1,max:1,every:select}},
     {icon,label:"Tamanho e voo",filter:{roles:["PLAYER"],min:1,max:1,every:[...select,{key:"createdUserId",value:user},{key:"visible",value:true}]}}
   ],embed:{url:new URL("./collision-editor-v1424.html",location.href).href,height:425}});
 }
 OBR.scene.onReadyChange(()=>resetScene());
 OBR.scene.items.onChange(items=>schedule(items));
 OBR.scene.onMetadataChange(m=>{worldVersion++;serial(()=>onSceneMeta(m)).catch(console.error)});
 OBR.scene.grid.onChange(g=>{worldVersion++;const version=++gridVersion;serial(async()=>{await newGrid(g);appliedGridVersion=version}).catch(console.error)});
 OBR.room?.onPermissionsChange?.(()=>{permissionVersion++});
 OBR.party.onChange(()=>{partyVersion++;leadershipChange()});OBR.player.onChange(p=>{if(!me||p.id!==me.id||p.role!==me.role||p.connectionId!==me.connectionId){partyVersion++;leadershipChange()}});
 OBR.broadcast.onMessage(namespace+"/collision-notification",async ({data,connectionId})=>{
   if(!data?.owners?.includes(me?.id)||me?.role!=="PLAYER")return;
   const others=await OBR.party.getPlayers(),gm=others.filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   if(gm?.connectionId===connectionId)notice(OBR,"Movimento bloqueado pela colisão.");
 });
 registerMenu().catch(console.error);resetScene();
 async function configureNew(actor,cmd,guard){if(bootPromise)await bootPromise;return serial(stamp=>guard()?applyConfig(stamp,actor,cmd,guard):false)}
 // Relaying a local proxy must use the same serialized, GM-authoritative
 // native geometry validator. Validate the complete proposed segment before
 // committing it, and only charge a position that the shared scene accepted.
 async function applyProxyMove(stamp,actor,cmd,guard){
   const partyStamp=partyVersion;
   const live=()=>sameScene(stamp)&&leader&&partyVersion===partyStamp&&guard()===true;
   if(!live()||!boundedString(actor?.id,256)||!boundedString(actor?.connectionId,256)||!["GM","PLAYER"].includes(actor.role))return false;
   const deny=()=>boundedString(cmd?.requestId,128)?respond(actor,cmd,false,"Movimento não autorizado ou desatualizado."):false;
   if(cmd?.op!=="stealth-proxy-move"||!Array.isArray(cmd.ids)||cmd.ids.length!==1||!boundedString(cmd.ids[0],256)||!boundedString(cmd.requestId,128)||!boundedString(cmd.expected,2048)||!validPoint(cmd.position)||Object.keys(cmd).some(k=>!["op","ids","requestId","expected","position"].includes(k)))return deny();
   const requestKey=JSON.stringify([actor.id,actor.connectionId,cmd.requestId]),payload=JSON.stringify([cmd.ids[0],cmd.expected,cmd.position.x,cmd.position.y]),result=proxyResults.get(requestKey);
   if(result!==undefined)return result.payload===payload?respond(actor,cmd,result.ok,result.reason):deny();
   const finish=(ok,reason="")=>{
     if(sameScene(stamp)){proxyResults.set(requestKey,{payload,ok,reason});while(proxyResults.size>512)proxyResults.delete(proxyResults.keys().next().value)}
     return respond(actor,cmd,ok,reason);
   };
   const reject=()=>finish(false,"Movimento não autorizado ou desatualizado.");
   // The background already authenticated the broadcast connection. Recheck
   // after queueing, so a disconnected or re-roled player cannot write.
   let currentActor=false;
   try{currentActor=[me,...await OBR.party.getPlayers()].some(p=>p?.id===actor.id&&p?.connectionId===actor.connectionId&&p?.role===actor.role)}catch{}
   if(!live()||!currentActor)return reject();
   const id=cmd.ids[0];let all=await OBR.scene.items.getItems();
   if(!live())return reject();
   let item=all.find(t=>t.id===id);
   if(!validProxyTarget(item,actor)||proxyMoveFingerprint(item)!==cmd.expected)return reject();
   // Room permission could change during an async SDK call. Fail closed if
   // the version changes or the room permission API is unavailable.
   const permissionStamp=permissionVersion;
   let allowed=actor.role==="GM";
   if(!allowed){try{const permissions=await OBR.room.getPermissions();allowed=Array.isArray(permissions)&&permissions.includes(item.layer+"_UPDATE")}catch{allowed=false}}
   const permitted=()=>live()&&allowed&&(actor.role==="GM"||permissionVersion===permissionStamp);
   if(!permitted())return reject();
   // Flush earlier native moves before comparing current geometry. Requests
   // that fail owner, revision or room permission do not reach corrections.
   all=await OBR.scene.items.getItems();if(!permitted())return reject();
   flushPending();await evaluate(stamp,all);
   if(!permitted())return reject();
   const worldStamp=worldVersion;
   const [freshItems,freshMeta]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata()]);
   // Native item/initiative/permission changes during this snapshot must not
   // be validated against old geometry, even while SDK callbacks are queued.
   const coherent=()=>permitted()&&worldVersion===worldStamp&&appliedGridVersion===gridVersion;
   if(!coherent()||!equal(meta?.[statsKey],freshMeta?.[statsKey])||!equal(initiative,freshMeta?.[namespace]||{})||!equal(readSceneRule(meta),readSceneRule(freshMeta)))return reject();
   all=freshItems;item=all.find(t=>t.id===id);
   if(!validProxyTarget(item,actor)||proxyMoveFingerprint(item)!==cmd.expected)return reject();
   // Native positions come from the original footprint, never the drawing
   // proxy. A non-combat prop snaps but never enters the collision set.
   const token=deriveToken(item,grid.dpi,grid.meters,meta?.[statsKey]?.[id],[...knownPlayers],true);
   if(!token)return reject();
   const position=snapFootprintPosition(token,cmd.position,grid);
   if(!validPoint(position))return reject();
   if(alignedPosition(position,item.position))return finish(true);
   const candidate={...item,position:{...position},metadata:{...item.metadata}};
   delete candidate.metadata[MOVEMENT_PATH_KEY];
   const previous=derive(all),future=derive(all.map(t=>t.id===id?candidate:t));
   if(enableCollision()&&!validateBatch(previous,future).ok)return finish(false,"Movimento bloqueado pela colisão.");
   const expected=proxyMoveFingerprint(item);let changed=false;
   try{await OBR.scene.items.updateItems([id],drafts=>{
     const target=drafts.find(t=>t.id===id);
     if(!coherent()||!validProxyTarget(target,actor)||proxyMoveFingerprint(target)!==expected)return;
     target.position={...position};
     // A local drag relays only one approved segment; never import a client
     // trace or charge a path left on a copied original.
     if(target.metadata)delete target.metadata[MOVEMENT_PATH_KEY];
     changed=true;
   })}catch{return reject()}
   if(!changed||!live())return reject();
   // Revalidate the actual committed shared snapshot. If a concurrent native
   // edit creates a collision, the existing rollback path restores it and
   // never charges the unaccepted proxy segment. No stale queued snapshots.
   const committed=await OBR.scene.items.getItems();
   if(!live())return reject();
   flushPending();await evaluate(stamp,committed);
   if(!live())return reject();
   const actual=(await OBR.scene.items.getItems()).find(t=>t.id===id);
   if(!live()||!actual||!validPoint(actual.position)||!alignedPosition(actual.position,position)||!isManaged(actual))return reject();
   return finish(true);
 }
 async function configureProxyMove(actor,cmd,guard=()=>true){
   if(typeof guard!=="function")return false;if(bootPromise)await bootPromise;
   return serial(stamp=>applyProxyMove(stamp,actor,cmd,guard));
 }
 return {handleCommand,configureNew,configureProxyMove,guardAdvance,dispose:()=>{epoch++;ready=false;proxyResults.clear();flushPending()}};
}
