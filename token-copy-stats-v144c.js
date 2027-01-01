// The scene holds base stats keyed by item ID. Only a source ID lives on the item,
// allowing native duplicate/copy-paste to carry identity, not a private stat payload.
export const COPY_SOURCE_KEY="br.sociedade.iniciativa.v1/stats-copy-source";
const own=(map,id)=>Object.prototype.hasOwnProperty.call(map||{},id);
const hasSourceStats=(stats,id)=>own(stats,id)&&stats[id]&&typeof stats[id]==="object";
const cleanStats=(row)=>{
 const out={};for(const k of ["pv","pvMax","pm","pmMax","defense","rd"])if(row[k]===null||typeof row[k]==="number"&&Number.isFinite(row[k]))out[k]=row[k];
 if(typeof row.public==="boolean")out.public=row.public;
 if(typeof row.pc==="boolean"||row.pc===null)out.pc=row.pc;
 return out;
};
const eligible=item=>item?.type==="IMAGE"&&typeof item.id==="string"&&item.id.length>0;
export function canCopyStats(source,target,gmIds){
 // GM-created duplicates may copy NPCs. Other players may copy
 // their own visible tokens only; a forged source marker cannot expose NPC data.
 return gmIds.has(target.createdUserId)||
   (source.visible!==false&&source.createdUserId===target.createdUserId&&typeof target.createdUserId==="string");
}
export function planTokenCopies(items,stats,newIds,gmIds,isToken=eligible){
 const byId=new Map(items.map(t=>[t.id,t])),copies={},markers=[];
 for(const item of items){
   if(!isToken(item))continue;
   const id=item.id,sourceId=item.metadata?.[COPY_SOURCE_KEY];
   if(!hasSourceStats(stats,id)&&newIds.has(id)&&typeof sourceId==="string"&&sourceId!==id){
     const source=byId.get(sourceId);
     if(source&&isToken(source)&&hasSourceStats(stats,sourceId)&&canCopyStats(source,item,gmIds)){
       const row=cleanStats(stats[sourceId]);if(Object.keys(row).length)copies[id]=row;
     }
   }
   // Rebase copied tokens to their own ID; subsequent copies follow their current stats.
   if((hasSourceStats(stats,id)||own(copies,id))&&sourceId!==id)markers.push(id);
 }
 return {copies,markers};
}
export function startTokenCopyStats(OBR,{statsKey,enqueue,isToken=eligible}){
 let generation=0,ready=false,known=new Map,newIds=new Set,waiting=false,rerun=false,disposed=false,statsKeys=null,me=null,needsRepair=false;
 const keySet=m=>Object.keys(m?.[statsKey]||{}).sort().join("\u0000");
 const schedule=()=>{
   if(disposed||!ready)return;
   if(waiting){rerun=true;return}
   waiting=true;const g=generation;
   const action=async()=>{
     if(disposed||g!==generation||!ready||!await OBR.scene.isReady())return;
     const [id,role,connectionId,party]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.party.getPlayers()]);
     if(disposed||g!==generation||!ready)return;me={id,role,connectionId};if(role!=="GM")return;
     const gms=[{id,role,connectionId},...party].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)));
     if(gms[0]?.connectionId!==connectionId)return;
     const [items,m]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata()]);
     if(disposed||g!==generation||!ready)return;
     // Capture new items even if a matching notification was coalesced.
     observe(items,false);
     statsKeys=keySet(m);needsRepair=false;const stats=m[statsKey]||{}, gmIds=new Set(gms.map(p=>p.id));
     let {copies,markers}=planTokenCopies(items,stats,newIds,gmIds,isToken);
     if(Object.keys(copies).length){
       // The caller shares the initiative/stats serialization queue. Recheck
       // current metadata immediately before writing, so explicit stats win.
       const latest=await OBR.scene.getMetadata();if(disposed||g!==generation||!ready)return;
       const base=latest[statsKey]||{},patch={...base};const freshItems=await OBR.scene.items.getItems();if(disposed||g!==generation||!ready)return;const currentCopies=planTokenCopies(freshItems,base,newIds,gmIds,isToken).copies;let changed=false;
       for(const [target,copy] of Object.entries(currentCopies))if(!hasSourceStats(base,target)){patch[target]=copy;changed=true}
       if(changed)await OBR.scene.setMetadata({[statsKey]:patch});
       const actual=await OBR.scene.getMetadata();if(disposed||g!==generation||!ready)return;
       markers=planTokenCopies(await OBR.scene.items.getItems(),actual[statsKey]||{},newIds,gmIds,isToken).markers;
     }
     if(markers.length&&g===generation&&ready){
       await OBR.scene.items.updateItems(markers,drafts=>{
         for(const item of drafts){if(!isToken(item)||item.metadata?.[COPY_SOURCE_KEY]===item.id)continue;item.metadata??={};item.metadata[COPY_SOURCE_KEY]=item.id}
       });
     }
     // Unknown/missing sources are not re-tried as copies of past tokens.
     for(const item of items)newIds.delete(item.id);
   };
   Promise.resolve().then(()=>enqueue(action)).catch(err=>{needsRepair=true;console.warn("[Castelo Celeste] copiar atributos",err)}).finally(()=>{
     if(g!==generation)return;waiting=false;if(rerun){rerun=false;schedule()}
   });
 };
 const observe=(items,notify=true)=>{
   if(!ready)return;const current=new Map(items.map(t=>[t.id,isToken(t)?(t.metadata?.[COPY_SOURCE_KEY]??null):false]));let changed=current.size!==known.size;
   for(const [id,marker] of current){if(!known.has(id)){newIds.add(id);changed=true}else if(known.get(id)!==marker)changed=true}
   for(const id of newIds)if(!current.has(id))newIds.delete(id);
   known=current;if(notify&&(changed||needsRepair))schedule();
 };
 async function reset(){
   const g=++generation;ready=false;waiting=false;rerun=false;newIds.clear();known.clear();statsKeys=null;needsRepair=false;
   if(!await OBR.scene.isReady()||disposed||g!==generation)return;
   const items=await OBR.scene.items.getItems();if(disposed||g!==generation)return;
   known=new Map(items.map(t=>[t.id,isToken(t)?(t.metadata?.[COPY_SOURCE_KEY]??null):false]));ready=true;schedule();
 }
 const listeners=[OBR.scene.onReadyChange(()=>reset().catch(console.error)),OBR.scene.items.onChange(items=>observe(items)),OBR.scene.onMetadataChange(m=>{const next=keySet(m);if(statsKeys!==next||needsRepair){statsKeys=next;schedule()}}),OBR.party.onChange(schedule),OBR.player.onChange(p=>{if(!p||!me||p.id!==me.id||p.role!==me.role||p.connectionId!==me.connectionId)schedule()})];
 reset().catch(console.error);
 return {dispose(){disposed=true;generation++;for(const un of listeners)if(typeof un==="function")un()}};
}
