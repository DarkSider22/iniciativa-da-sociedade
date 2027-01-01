// Native item insertion is observable only after Owlbear has added the item.
import {validateOptionalName,applyOptionalTokenName} from "./token-name-v1413.js";
import {COPY_SOURCE_KEY} from "./token-copy-stats-v144c.js";
import {ALLEGIANCE_KEY} from "./aura-core-v145c.js";
import {CATEGORIES,scaleToMeters} from "./collision-core-v1411.js";
import {createQuickSetupStaging,readStaging,setupVisibleToken,canActOnStage} from "./quick-setup-staging-v1411.js";
export const SETUP_KEY="br.sociedade.iniciativa.v1/quick-setup-v1";
export const MODAL_ID="br.sociedade.iniciativa.v1/quick-setup";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
export const isNewCombatToken=item=>item?.type==="IMAGE"&&["CHARACTER","MOUNT"].includes(item.layer)&&typeof item.id==="string"&&!item.metadata?.[SETUP_KEY]&&!(typeof item.metadata?.[COPY_SOURCE_KEY]==="string"&&item.metadata[COPY_SOURCE_KEY]!==item.id);
export function canSetup(item,actor){return isNewCombatToken(item)&&item.createdUserId===actor?.id&&(actor.role==="GM"||(actor.role==="PLAYER"&&(item.visible!==false||canActOnStage(item,actor))))}
export function validateSetup(data,role,meters){
 if(!data||typeof data!=="object"||!["entry","finish","skip","cancel"].includes(data.step))return false;
 if(data.step==="skip"||data.step==="cancel")return true;
 if(data.step==="entry")return role==="GM"&&typeof data.hidden==="boolean"&&["players","enemies"].includes(data.allegiance);
 if(!["GM","PLAYER"].includes(role)||!validateOptionalName(data.name))return false;
 if(data.swarm!==undefined&&typeof data.swarm!=="boolean")return false;
 if(data.stealth!==null&&data.stealth!==undefined&&!Number.isSafeInteger(data.stealth))return false;
 if(data.category!==null&&!CATEGORIES.includes(data.category))return false;
 if(!Number.isFinite(data.altitude)||data.altitude<0||data.altitude>10000||Math.abs(data.altitude/meters-Math.round(data.altitude/meters))>1e-6)return false;
 const patch=data.stats;if(!patch||typeof patch!=="object"||Array.isArray(patch))return false;
 return Object.entries(patch).every(([k,v])=>["pv","pvMax","pm","pmMax","defense","rd"].includes(k)&&Number.isSafeInteger(v)&&(!k.endsWith("Max")&&k!=="rd"||v>=0));
}
export function trackNewItems(){
 let known=new Set(),fresh=new Set(),ready=false;
 return {
 reset(items){known=new Set(items.map(i=>i.id));fresh.clear();ready=true},
 clear(){known.clear();fresh.clear();ready=false},
 observe(items){
   const additions=[];if(!ready)return additions;
   const present=new Set(items.map(i=>i.id));
   for(const item of items)if(!known.has(item.id)){known.add(item.id);if(isNewCombatToken(item)){fresh.add(item.id);additions.push(item)}}
   for(const id of fresh)if(!present.has(id))fresh.delete(id);
   return additions;
 },
 has(id){return ready&&fresh.has(id)},finish(id){fresh.delete(id)}
 };
}
export function startTokenSetupWizard(OBR,{namespace,statsKey,getCollision,applyStats,normalizeStats}){
 const tracker=trackNewItems();let generation=0,ready=false,actor=null,queue=[],active=null,opening=false,disposed=false;
 const staging=createQuickSetupStaging(OBR,{eligible:item=>tracker.has(item.id)});
 let lifecycle=Promise.resolve(),recoverTimer=null,leaderConnection=null;
 const serialize=fn=>{const result=lifecycle.then(fn);lifecycle=result.catch(console.warn);return result};
 async function leaderState(){const [id,role,connectionId,others]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.party.getPlayers()]);const me={id,role,connectionId};const actors=[me,...others];const lead=actors.filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0]?.connectionId;return {me,actors,lead:isLeader(lead,me),connection:lead}}
 function isLeader(lead,me){return me.role==="GM"&&lead===me.connectionId}
 function guarded(stamp,state){return ()=>!disposed&&ready&&generation===stamp&&state.lead&&leaderConnection===state.me.connectionId}
 async function recover(all=false){const stamp=generation,state=await leaderState();leaderConnection=state.connection;const still=guarded(stamp,state);if(!still())return;
  await staging.recover({actors:state.actors,still,all});
  if(!still())return;
  const items=await OBR.scene.items.getItems();clearTimeout(recoverTimer);recoverTimer=null;
  const expiry=Math.min(...items.map(readStaging).filter(Boolean).map(m=>m.expires));
  if(Number.isFinite(expiry))recoverTimer=setTimeout(()=>serialize(()=>recover()).catch(console.warn),Math.max(100,expiry-Date.now()+100));
 }
 async function stageAdded(added){const stamp=generation,state=await leaderState();leaderConnection=state.connection;const still=guarded(stamp,state);if(!still())return;
  const meta=await OBR.scene.getMetadata();
  for(const item of added){const owner=state.actors.find(a=>a.id===item.createdUserId);if(still()&&owner&&tracker.has(item.id)&&!own(meta[statsKey],item.id))await staging.stage(item,owner,still)}
  await recover();
 }
 const resultChannel=namespace+"/quick-setup-result",localChannel=namespace+"/quick-setup-local";
 const fail=(actor,cmd,reason)=>respond(actor,cmd,false,reason);
 function respond(actor,cmd,ok,reason=""){if(typeof cmd.requestId==="string")return OBR.broadcast.sendMessage(resultChannel,{actorId:actor.id,requestId:cmd.requestId,ok,reason},{destination:"ALL"}).catch(console.warn)}
 async function next(){
  if(disposed||!ready||active||opening)return;opening=true;const stamp=generation;
  try{
   while(queue.length&&ready&&generation===stamp){
    const id=queue.shift(),items=await OBR.scene.items.getItems([id]),item=items[0];
    const [meta,others,connectionId,role,userId]=await Promise.all([OBR.scene.getMetadata(),OBR.party.getPlayers(),OBR.player.getConnectionId(),OBR.player.getRole(),OBR.player.getId()]);
    if(!ready||generation!==stamp)return;
    const same=[...others,{id:userId,connectionId}].filter(p=>p.id===userId).sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)));
    if(!tracker.has(id)||!canSetup(item,{id:userId,role})||own(meta[statsKey],id)||same[0]?.connectionId!==connectionId)continue;
    const url=new URL("./token-setup-editor-v1413.html",location.href);url.searchParams.set("id",id);
    active=id;
    try{await OBR.modal.open({id:MODAL_ID,url:url.href,width:340,height:600})}catch(err){active=null;console.warn("[Castelo Celeste] abertura do assistente",err);continue}
    if(generation!==stamp||!ready){active=null;await OBR.modal.close(MODAL_ID).catch(()=>{});return}
    break;
   }
  }finally{opening=false;if(!active&&queue.length&&ready)queueMicrotask(next)}
 }
 async function reset(){
  const stamp=++generation;ready=false;clearTimeout(recoverTimer);tracker.clear();queue=[];const old=active;active=null;if(old)await OBR.modal.close(MODAL_ID).catch(()=>{});
  if(!await OBR.scene.isReady()||disposed||generation!==stamp)return;
  const [items,id,role,connectionId]=await Promise.all([OBR.scene.items.getItems(),OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId()]);
  if(disposed||generation!==stamp)return;actor={id,role,connectionId};tracker.reset(items);ready=true;await serialize(()=>recover(true));
 }
 const onStorage=e=>{if(e.key!==namespace+"/quick-setup-closed"||!e.newValue)return;try{const d=JSON.parse(e.newValue);if(d.id===active&&d.connectionId===actor?.connectionId){active=null;next()}}catch{}};
 if(typeof addEventListener==="function")addEventListener("storage",onStorage);
 const listeners=[
  OBR.scene.onReadyChange(()=>reset().catch(console.error)),
  OBR.scene.items.onChange(items=>{if(!ready)return;const added=tracker.observe(items);if(added.length)serialize(()=>stageAdded(added)).catch(console.warn);for(const item of added)if(canSetup(item,actor))queue.push(item.id);if(active&&!items.some(i=>i.id===active)){active=null;OBR.modal.close(MODAL_ID).catch(()=>{}).finally(next)}else lifecycle.then(next)}),
  OBR.player.onChange(p=>{if(actor&&p.id===actor.id){const changed=actor.role!==p.role||actor.connectionId!==p.connectionId;actor={id:p.id,role:p.role,connectionId:p.connectionId};if(changed){leaderConnection=null;serialize(()=>recover()).catch(console.warn)}}}),
  OBR.party.onChange(()=>{leaderConnection=null;serialize(()=>recover()).catch(console.warn)}),
  OBR.broadcast.onMessage(localChannel,({data,connectionId})=>{if(connectionId!==actor?.connectionId||data?.id!==active)return;if(data.type==="closed"){active=null;next()}})
 ];
 reset().catch(console.error);
 // Called only inside the existing master command queue, after authenticated
 // connection and leader resolution. A new ID is never eligible after reset.
 async function handleCommand(sender,cmd,still){
  return serialize(async()=>{
  const id=cmd?.ids?.[0],stamp=generation;
  const current=()=>!disposed&&ready&&stamp===generation&&still();
  if(!current()||!Array.isArray(cmd.ids)||cmd.ids.length!==1||!tracker.has(id))return fail(sender,cmd,"Este token não é uma nova inserção.");
  const [items,meta,scale]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.scene.grid.getScale()]);
  let item=items.find(t=>t.id===id);const data=cmd.setup;
  if(!current()||!canSetup(item,sender)||own(meta[statsKey],id))return fail(sender,cmd,"Token já configurado ou sem permissão.");
  if(!validateSetup(data,sender.role,scaleToMeters(scale)))return fail(sender,cmd,"Confira os valores informados.");
  if(!readStaging(item)){
   if(!await staging.stage(item,sender,current))return fail(sender,cmd,"Não foi possível preservar a visibilidade do token.");
   item=(await OBR.scene.items.getItems([id]))[0];
  }
  if(data.step==="entry"){
   if(!await staging.setDesired(id,sender,data.hidden,current))return fail(sender,cmd,"O cadastro foi encerrado. Confira a visibilidade do token.");
   let applied=false;
   await OBR.scene.items.updateItems([id],drafts=>{const t=drafts[0];if(!current()||!tracker.has(id)||!canActOnStage(t,sender))return;t.metadata??={};t.metadata[ALLEGIANCE_KEY]=data.allegiance;applied=true});
   return respond(sender,cmd,applied,applied?"":"O token mudou durante a configuração.");
  }
  if(data.step==="finish"){
   if(typeof data.name==="string"&&data.name.trim()&&sender.role==="PLAYER"){
    const permissions=await OBR.room.getPermissions().catch(()=>[]);
    if(!Array.isArray(permissions)||!permissions.includes(item.layer+"_UPDATE")||!current())return fail(sender,cmd,"Sem permissão para nomear este token.");
   }
   const patch=data.stats;
   const before=normalizeStats(meta[statsKey]),stats=Object.keys(patch).length?applyStats(before,items.map(t=>t.id===id?setupVisibleToken(t):t),sender,{op:"stats",ids:[id],patch}):before;
   if(!stats)return fail(sender,cmd,"Atributos inválidos.");
   const collision=getCollision();
   if(!collision||!await collision.configureNew(sender,{op:"collision-config",ids:[id],patch:{category:data.category,altitude:data.altitude,swarm:data.swarm??false},resize:!!data.category},()=>current()&&tracker.has(id)))return fail(sender,cmd,"O tamanho ou a altitude não cabem neste espaço. Reposicione o token ou altere os valores.");
   if(!current())return;
   if(Object.keys(patch).length){
    const latest=await OBR.scene.getMetadata();
    if(!current())return;
    const freshItems=await OBR.scene.items.getItems();
    const next=applyStats(normalizeStats(latest[statsKey]),freshItems.map(t=>t.id===id?setupVisibleToken(t):t),sender,{op:"stats",ids:[id],patch});
    if(!next)return fail(sender,cmd,"Não foi possível salvar os atributos.");
    await OBR.scene.setMetadata({[statsKey]:next});
   }
  }
  if(!current())return;
  const released=await staging.release(id,sender,{complete:data.step==="finish",stealth:data.step==="finish"?data.stealth??null:null,still:current,onReleaseDraft:t=>{if(data.step==="finish")applyOptionalTokenName(t,data.name);t.metadata[SETUP_KEY]=id}});
  if(!released)return fail(sender,cmd,"Não foi possível concluir a visibilidade; confira o token.");
  tracker.finish(id);return respond(sender,cmd,true);
  });
 }
 return {handleCommand,dispose(){disposed=true;if(typeof removeEventListener==="function")removeEventListener("storage",onStorage);generation++;ready=false;clearTimeout(recoverTimer);queue=[];tracker.clear();for(const un of listeners)un?.();if(active)OBR.modal.close(MODAL_ID).catch(()=>{});active=null}};
}
