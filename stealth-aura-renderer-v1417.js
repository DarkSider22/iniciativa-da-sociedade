// Only visual aura reconciliation is filtered. Mechanical effects continue
// to run on actual shared scene tokens in the original aura-effects module.
import {O as OBR,M as NS,S as STATS,j as normalizeStats,playerIds} from "./stats-v120.js";
import {AURA_LOCAL,readAuraGrid,reconcileAuraVisuals} from "./aura-core-v1417.js";
import {makeStealthVisibility,hasStealth,proxyPresentation,turnStealthOptions} from "./stealth-core-v1417.js";
export async function startStealthAuraRenderer(filters,api=OBR,reconcile=reconcileAuraVisuals,getPresent=()=>new Set()){
 let generation=0,timer=null,queue=Promise.resolve(),gridCache=null,disposed=false;
 let actor={id:await api.player.getId(),role:await api.player.getRole()},players=playerIds(await api.party.getPlayers(),actor),known=new Set(players),lastStats="",stealthPresent=false;
 const syncPlayers=party=>{players=playerIds(party,actor);for(const id of players)known.add(id)};
 async function refresh(epoch,knownItems){
  if(disposed||epoch!==generation||!await api.scene.isReady())return;
  const [items,grid,local]=await Promise.all([knownItems||api.scene.items.getItems(),gridCache||(api===OBR?readAuraGrid():Promise.all([api.scene.grid.getDpi(),api.scene.grid.getScale(),api.scene.grid.getType(),api.scene.grid.getMeasurement()]).then(([dpi,scale,type,measurement])=>({dpi,scale,type,measurement}))),api.scene.local.getItems(i=>!!i.metadata?.[AURA_LOCAL])]);
  stealthPresent=hasStealth(items);const scene=stealthPresent?await api.scene.getMetadata():{};
  if(disposed||epoch!==generation)return;
  gridCache=grid;
  const stats=normalizeStats(scene[STATS]),canSee=makeStealthVisibility(items,stats,[...known],actor,turnStealthOptions(items,stats,[...known],actor,scene[NS],grid));
  const ids=getPresent();const {remove,add}=reconcile(items.filter(canSee).map(t=>proxyPresentation(t,ids)).filter(Boolean),grid,local,actor);
  if(remove.length)await api.scene.local.deleteItems(remove);if(disposed||epoch!==generation)return;
  if(add.length)await api.scene.local.addItems(add);
 }
 function schedule(items){const epoch=++generation,knownItems=Array.isArray(items)?items:null;clearTimeout(timer);timer=setTimeout(()=>{queue=queue.then(()=>refresh(epoch,knownItems)).catch(e=>console.warn("[Castelo Celeste] auras",e))},70)}
 await api.contextMenu.create({id:NS+"/edit-auras",icons:[{icon:new URL("./aura-icon-v120.svg",location.href).href,label:"Auras · Castelo Celeste",filter:{roles:["GM"],min:1,max:1,every:filters}},{icon:new URL("./aura-icon-v120.svg",location.href).href,label:"Auras · Castelo Celeste",filter:{roles:["PLAYER"],min:1,max:1,every:[...filters,{key:"createdUserId",value:actor.id},{key:"visible",value:true}]}}],embed:{url:new URL("./aura-editor-v1417.html?context=1",location.href).href,height:415}});
 const listeners=[api.scene.items.onChange(schedule),api.scene.onReadyChange(()=>{gridCache=null;lastStats="";schedule()}),api.scene.grid.onChange(()=>{gridCache=null;schedule()}),api.scene.onMetadataChange(meta=>{if(!stealthPresent)return;const stats=meta?.[STATS]||{};const sig=JSON.stringify([meta?.[NS]?.active??null,Object.entries(stats).map(([id,row])=>[id,row?.pc,row?.pv,row?.pvMax])]);if(sig!==lastStats){lastStats=sig;schedule()}}),api.party.onChange(p=>{syncPlayers(p);schedule()}),api.player.onChange(p=>{if(p.id!==actor.id||p.role!==actor.role){actor={id:p.id||actor.id,role:p.role};api.party.getPlayers().then(syncPlayers).then(schedule).catch(console.error)}})];
 schedule();
 return {refresh:schedule,dispose:async()=>{disposed=true;generation++;clearTimeout(timer);for(const un of listeners)un?.();await queue;if(await api.scene.isReady()){const old=await api.scene.local.getItems(i=>!!i.metadata?.[AURA_LOCAL]);if(old.length)await api.scene.local.deleteItems(old.map(i=>i.id))}}};
}
