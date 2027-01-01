import {
 COLLISION_KEY,COLLISION_SCENE_KEY,COLLISION_MOVE_KEY,readCollision,readSceneRule,scaleToMeters,
 deriveToken,resizeForCategory,validateBatch,validateEndTurn,isCollisionEditable,normalizeCommandSettings,
 readMovementLedger,syncMovementTurn,movementRow,validateMovementBatch,movementDistance
} from "./collision-core-v130b.js";

const clone=x=>JSON.parse(JSON.stringify(x??null));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fingerprint=item=>JSON.stringify([item?.position,item?.scale,item?.rotation??0,item?.metadata?.[COLLISION_KEY],item?.image?.width,item?.image?.height,item?.grid,item?.layer]);
const transformFingerprint=item=>JSON.stringify([item?.position,item?.scale,item?.rotation??0,readCollision(item).category,readCollision(item).height,readCollision(item).altitude]);
const shapeSource=item=>JSON.stringify([item?.image?.url,item?.image?.width,item?.image?.height,item?.grid,item?.layer]);
const notice=(obr,text)=>obr.notification.show(text,"WARNING").catch(()=>{});
const rawTokens=(items,grid,metadata,statsKey,knownPlayers,namespace)=>items.map(item=>deriveToken(item,grid.dpi,grid.meters,metadata?.[statsKey]?.[item.id],[...knownPlayers],!!metadata?.[namespace]?.entries?.[item.id])).filter(Boolean);
const defaultGrid={dpi:150,meters:1.5,type:"SQUARE",measurement:"CHEBYSHEV"};
export function startCollisionSystem(OBR, {namespace,statsKey}) {
 let epoch=0,ready=false,leader=false,grid=defaultGrid,meta={},initiative={},ledger=readMovementLedger({}),accepted=[],latest=[],knownPlayers=new Set,me=null;
 let queue=Promise.resolve(),timer=null,bootPromise=null,rollbackAttempts=new Map(),acceptedMoved=new Set();
 function serial(fn){const stamp=epoch;const run=queue.then(()=>stamp===epoch?fn(stamp):false);queue=run.catch(e=>console.warn("[Castelo Celeste] colisao",e));return run}
 const sameScene=stamp=>stamp===epoch&&ready;
 const enableCollision=()=>readSceneRule(meta).enabled&&grid.type==="SQUARE";
 const enableMovement=()=>meta?.[COLLISION_SCENE_KEY]?.movementEnabled===true&&grid.type==="SQUARE";
 const derive=items=>rawTokens(items,grid,meta,statsKey,knownPlayers,namespace);
 async function loadGrid(){const [dpi,scale,type,measurement]=await Promise.all([OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType(),OBR.scene.grid.getMeasurement()]);return {dpi,meters:scaleToMeters(scale),type,measurement}}
 async function whoLeads() {
   const [id,role,connectionId,others]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.party.getPlayers()]);
   me={id,role,connectionId};for(const p of [me,...others])if(p.role==="PLAYER")knownPlayers.add(p.id);
   const gm=[me,...others].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   return role==="GM"&&gm?.connectionId===connectionId;
 }
 async function writeLedger(stamp,next) {
   if(!sameScene(stamp)||!leader)return false;
   if(equal(next,ledger))return true;
   ledger=clone(next);
   try{await OBR.scene.setMetadata({[COLLISION_MOVE_KEY]:ledger});return true}
   catch{notice(OBR,"Deslocamento atualizado localmente, mas não foi possível sincronizar o saldo.");return false}
 }
 async function resetScene() {
   clearTimeout(timer);timer=null;const stamp=++epoch;ready=false;leader=false;accepted=[];latest=[];acceptedMoved.clear();rollbackAttempts.clear();
   const loading=(async()=>{
     if(!await OBR.scene.isReady()||stamp!==epoch)return;
     const [g,m,items,isLeader]=await Promise.all([loadGrid(),OBR.scene.getMetadata(),OBR.scene.items.getItems(),whoLeads()]);
     if(stamp!==epoch)return;grid=g;meta=m;initiative=m?.[namespace]||{};ledger=readMovementLedger(meta);latest=items;accepted=derive(items);
     ready=true;leader=isLeader;
     if(leader&&enableMovement()){const next=syncMovementTurn(ledger,initiative);await writeLedger(stamp,next)}
   })().catch(e=>console.warn("[Castelo Celeste] início da colisão",e));
   bootPromise=loading;await loading;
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
     notice(OBR,reason==="deslocamento"?"Deslocamento disponível excedido. Movimento desfeito.":"Movimento bloqueado pela colisão. Posição anterior restaurada.");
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
   if(!leader){accepted=derive(items);return}
   const current=derive(items),old=classifyNewSource(accepted,current);
   // Keep prior tokens not present in this snapshot out of the collision set;
   // deletion should not trigger rollback against a now-nonexistent object.
   const movedIds=current.filter(t=>old.some(p=>p.id===t.id&&transformFingerprint(p.item)!==transformFingerprint(t.item))).map(t=>t.id);
   const collision=enableCollision()?validateBatch(old,current):{ok:true,rollback:[]};
   // Sync initiative on every accepted snapshot; metadata events are serialized.
   const synced=syncMovementTurn(ledger,initiative);
   const movement=enableMovement()&&collision.ok?validateMovementBatch(old,current,synced,initiative,grid):{ok:true,ledger:synced,rollback:[]};
   if(!collision.ok||!movement.ok){
     const ids=[...new Set([...movedIds,...collision.rollback,...movement.rollback])];
     await restore(stamp,ids,old,current,movement.ok?"colisao":"deslocamento");
     // Keep accepted geometry until rollback is confirmed. New tokens and
     // deleted tokens are already baseline in old, so nothing is resurrected.
     accepted=old;return
   }
   for(const id of movedIds)acceptedMoved.add(id);
   accepted=current;rollbackAttempts.clear();
   if(enableMovement())await writeLedger(stamp,movement.ledger);
 }
 function schedule(items) {
   latest=items;clearTimeout(timer);
   const stamp=epoch;timer=setTimeout(()=>{timer=null;if(stamp!==epoch)return;const snapshot=latest;serial(e=>evaluate(e,snapshot)).catch(console.error)},35)
 }
 async function onSceneMeta(next) {
   const stamp=epoch;if(!ready)return;
   const turnBefore=initiative;meta=next;initiative=next?.[namespace]||{};
   if(!leader){ledger=readMovementLedger(meta);return}
   if(turnBefore.active!==initiative.active||turnBefore.round!==initiative.round){
     if(!initiative.active)acceptedMoved.clear();
   }
   if(enableMovement())await writeLedger(stamp,syncMovementTurn(ledger,initiative));
 }
 async function leadershipChange() {
   const stamp=epoch;if(!ready)return;
   try{const was=leader,now=await whoLeads();if(stamp!==epoch)return;if(was!==now){await resetScene();return}}
   catch(e){console.warn("[Castelo Celeste] autoridade de colisão",e)}
 }
 async function newGrid(next) {
   if(!ready)return;
   const nextGrid={dpi:next?.dpi,meters:scaleToMeters(next?.scale),type:next?.type,measurement:next?.measurement};
   if(!(nextGrid.dpi>0)||!nextGrid.type||!nextGrid.measurement){await resetScene();return}
   if(!equal(grid,nextGrid)){grid=nextGrid;accepted=derive(latest);acceptedMoved.clear()}
 }
 function respond(actor,cmd,ok,reason="") {
   if(typeof cmd?.requestId==="string")OBR.broadcast.sendMessage(namespace+"/collision-result",{actorId:actor.id,requestId:cmd.requestId,ok,reason},{destination:"ALL"}).catch(()=>{});
   return ok
 }
 async function applyConfig(stamp,actor,cmd) {
   if(!sameScene(stamp)||!leader)return false;
   if(cmd.op==="collision-scene"){
     if(actor.role!=="GM"||typeof cmd.patch!=="object"||!cmd.patch)return respond(actor,cmd,false,"Sem permissão.");
     if(Object.keys(cmd.patch).some(k=>!["enabled","movementEnabled"].includes(k)||typeof cmd.patch[k]!=="boolean"))return respond(actor,cmd,false,"Configuração inválida.");
     const all=await OBR.scene.items.getItems();clearTimeout(timer);timer=null;await evaluate(stamp,all);if(!sameScene(stamp))return false;
     const previous=meta?.[COLLISION_SCENE_KEY]?.movementEnabled===true;const rule={enabled:readSceneRule(meta).enabled,movementEnabled:previous,...cmd.patch};
     const update={[COLLISION_SCENE_KEY]:rule};if(rule.movementEnabled!==previous){ledger=syncMovementTurn(readMovementLedger({}),initiative);update[COLLISION_MOVE_KEY]=ledger;}meta={...meta,...update};await OBR.scene.setMetadata(update);return respond(actor,cmd,true)
   }
   if(!Array.isArray(cmd.ids)||cmd.ids.length!==1)return respond(actor,cmd,false,"Token inválido.");
   const all=await OBR.scene.items.getItems(),item=all.find(t=>t.id===cmd.ids[0]);
   if(!sameScene(stamp)||!isCollisionEditable(item,actor,!!initiative.entries?.[item?.id]))return respond(actor,cmd,false,"Sem permissão para este token.");
   // Flush any pending committed movement before editing a setting or grant.
   clearTimeout(timer);timer=null;await evaluate(stamp,all);if(!sameScene(stamp))return false;
   const refreshed=await OBR.scene.items.getItems(),fresh=refreshed.find(t=>t.id===item.id);
   if(!sameScene(stamp)||!fresh||!isCollisionEditable(fresh,actor,!!initiative.entries?.[fresh?.id]))return respond(actor,cmd,false,"O token não está mais disponível.");
   if(cmd.op==="collision-bonus") {
     if(actor.role!=="GM"||!enableMovement()||!initiative.active||!initiative.entries?.[fresh.id]||typeof cmd.value!=="number"||!Number.isFinite(cmd.value)||cmd.value<0||cmd.value>10000)return respond(actor,cmd,false,"Bônus só pode ser concedido pelo mestre durante a iniciativa.");
     const synced=syncMovementTurn(ledger,initiative),row=movementRow(synced,fresh.id);
     if(cmd.value+1e-7<row.bonusSpent)return respond(actor,cmd,false,"O bônus informado já foi gasto parcialmente.");
     await writeLedger(stamp,{...synced,tokens:{...synced.tokens,[fresh.id]:{...row,bonus:cmd.value}}});
     return respond(actor,cmd,true)
   }
   const next=normalizeCommandSettings(fresh,refreshed,actor,cmd,!!initiative.entries?.[fresh.id]);if(!next)return respond(actor,cmd,false,"Valor inválido ou não autorizado.");
   const candidate=clone(fresh);candidate.metadata??={};candidate.metadata[COLLISION_KEY]=next;
   if(cmd.resize){const resize=resizeForCategory(fresh,grid.dpi,next.category);if(!resize)return respond(actor,cmd,false,"Não foi possível dimensionar o token.");Object.assign(candidate,resize)}
   const old=derive(refreshed),future=derive(refreshed.map(t=>t.id===fresh.id?candidate:t));
   if(enableCollision()&&!validateBatch(old,future).ok)return respond(actor,cmd,false,"O tamanho ou a altitude invade outro token.");
   const synced=syncMovementTurn(ledger,initiative);
   if(enableMovement()&&!validateMovementBatch(old,future,synced,initiative,grid).ok)return respond(actor,cmd,false,"Deslocamento insuficiente para esta altitude.");
   const before=fingerprint(fresh);let changed=false;
   await OBR.scene.items.updateItems([fresh.id],items=>{const target=items[0];if(!target||fingerprint(target)!==before)return;
     target.metadata??={};target.metadata[COLLISION_KEY]=next;
     if(cmd.resize){target.scale={...candidate.scale};target.position={...candidate.position}}changed=true});
   if(!changed)return respond(actor,cmd,false,"O token mudou durante a edição. Tente novamente.");
   // Commit the configuration event and any physical altitude cost through
   // the same observer's transaction, not a second budget debit.
   schedule(await OBR.scene.items.getItems());return respond(actor,cmd,true)
 }
 async function handleCommand(actor,cmd) {
   if(!cmd?.op?.startsWith?.("collision-")||!["collision-config","collision-bonus","collision-scene"].includes(cmd.op))return false;
   if(bootPromise)await bootPromise;
   return serial(stamp=>applyConfig(stamp,actor,cmd));
 }
 async function guardAdvance(id) {
   if(!ready||!leader||!enableCollision()||!id)return true;
   return serial(async stamp=>{
     clearTimeout(timer);timer=null;const items=await OBR.scene.items.getItems();await evaluate(stamp,items);
     if(!sameScene(stamp)||!leader)return true;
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
     {icon,label:"Tamanho, voo e colisão · Castelo Celeste",filter:{roles:["GM"],min:1,max:1,every:select}},
     {icon,label:"Tamanho e voo · Castelo Celeste",filter:{roles:["PLAYER"],min:1,max:1,every:[...select,{key:"createdUserId",value:user},{key:"visible",value:true}]}}
   ],embed:{url:new URL("./collision-editor-v141.html",location.href).href,height:425}});
 }
 OBR.scene.onReadyChange(()=>resetScene());
 OBR.scene.items.onChange(items=>schedule(items));
 OBR.scene.onMetadataChange(m=>serial(()=>onSceneMeta(m)).catch(console.error));
 OBR.scene.grid.onChange(g=>serial(()=>newGrid(g)).catch(console.error));
 OBR.party.onChange(()=>leadershipChange());OBR.player.onChange(()=>leadershipChange());
 OBR.broadcast.onMessage(namespace+"/collision-notification",async ({data,connectionId})=>{
   if(!data?.owners?.includes(me?.id)||me?.role!=="PLAYER")return;
   const others=await OBR.party.getPlayers(),gm=others.filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   if(gm?.connectionId===connectionId)notice(OBR,data.reason==="deslocamento"?"Deslocamento disponível excedido.":"Movimento bloqueado pela colisão.");
 });
 registerMenu().catch(console.error);resetScene();
 return {handleCommand,guardAdvance,dispose:()=>{epoch++;ready=false;clearTimeout(timer)}};
}
