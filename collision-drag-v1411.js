// Optional SDK movement tool: constrain the preview, then commit a single normal item update.
// The existing GM snapshot validator remains the final authority (including hidden obstacles).
import {MOVEMENT_PATH_KEY,deriveToken,readSceneRule,validateBatch,canTraverse,scaleToMeters,isCollisionEditable,snapFootprintPosition,nativeGridCorner} from './collision-core-v1411.js';
import {STEALTH_PROXY_KEY,matchesProxy,logicalToken,logicalVisible,isManaged} from './stealth-core-v149.js';
import {proxyMoveFingerprint} from './collision-runtime-v1411.js';
const eps=1e-5;
const copy=(t,p)=>({...t,item:{...t.item,position:p},center:{x:p.x+t.geom.centerOffset.x,y:p.y+t.geom.centerOffset.y}});
const interpolate=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
const same=(a,b)=>Math.abs(a.x-b.x)<eps&&Math.abs(a.y-b.y)<eps;
export function dragController({actor,token,tokens,grid,metadata}){
 const origin={...token.item.position};
 const others=tokens.filter(t=>t.id!==token.id&&(actor.role==='GM'||t.item.visible!==false));
 // Ignore allies/small-creature exceptions only for the intermediate preview.
 const blockers=others.filter(t=>!canTraverse(token,t));
 const collision=readSceneRule(metadata).enabled&&grid.type==='SQUARE';
 const oldFinal=[token,...others],oldBlockers=[token,...blockers];
 const valid=(p,final=false)=>{
  const moved=copy(token,p),obstacles=final?others:blockers;
  if(collision&&!validateBatch(final?oldFinal:oldBlockers,[moved,...obstacles]).ok)return false;
  return true;
 };
 let last={...origin},lastFinal={...origin},lastPointer=null,trace=[{...origin}],overflow=false;
 const remember=p=>{if(grid.type!=="SQUARE"||overflow)return;const q=snapFootprintPosition(token,p,grid);if(same(q,trace.at(-1))||!valid(q))return;if(trace.length>=128){overflow=true;trace=[];return}trace.push(q)};
 const preview=p=>{
  if(lastPointer&&p.x===lastPointer.x&&p.y===lastPointer.y)return {...last};lastPointer={...p};
  if(valid(p))last={...p};
  else{
   // First contact along the original drag ray; no teleporting through obstacles.
   let lo=0,hi=1;
   for(let i=0;i<30;i++){let mid=(lo+hi)/2;if(valid(interpolate(origin,p,mid)))lo=mid;else hi=mid}
   last=interpolate(origin,p,lo);
  }
  if(valid(last,true))lastFinal={...last};remember(last);
  return {...last};
 };
 const finish=p=>{
  preview(p);
  if(grid.type!=='SQUARE')return valid(last,true)?last:lastFinal;
  // Snap the full footprint to the actual scene grid. If rounding would collide,
  // search neighboring reachable squares along the drag ray, never past contact.
  const dpi=grid.dpi;
  const snap=q=>snapFootprintPosition(token,q,grid);
  const points=[last,lastFinal];
  for(const point of points){
   const steps=Math.min(1024,Math.ceil(Math.hypot(point.x-origin.x,point.y-origin.y)/dpi)*2+1);
   for(let i=0;i<=steps;i++){const q=snap(interpolate(point,origin,i/steps));if(valid(q,true)){remember(q);return q}}
  }
  return origin;
 };
 return {origin,preview,finish,valid,trace:()=>overflow||trace.length<2?null:trace.map(p=>({...p}))};
}
export async function registerCollisionDrag(OBR,{namespace,statsKey}){
 const toolId=namespace+'/drag-tool',modeId=namespace+'/drag-mode';
 // The built-in toolbar exposes 'rodeo_owlbear_tool_move/select' in the DOM.
 // Include both documented naming variants; use the actual tool ID reported by the SDK.
 const nativeTools=['rodeo.owlbear.tool/move','rodeo.owlbear.tool/select','rodeo.owlbear.tools/move','rodeo.owlbear.tools/select','rodeo.owlbear.tool.move','rodeo.owlbear.tool.select','rodeo.owlbear.tools.move','rodeo.owlbear.tools.select'];
 const isNative=id=>nativeTools.includes(id)||/^rodeo[._]owlbear[._]tools?[./_](move|select)$/.test(id||'');
 let sceneCollision=true,activating=false;
 const icon=new URL('./collision-icon-v130b.svg',location.href).href;
 let state=null;
 const stop=s=>{try{s?.interaction?.[1]()}catch{}};
 const cancel=()=>{const s=state;state=null;stop(s)};
 const canMoveProxy=async(actor,source,local)=>{
  if(!source||source.visible!==false||source.locked||!local||local.locked||!matchesProxy(local,source))return false;
  if(actor.role==='GM')return true;
  if(actor.role!=='PLAYER'||source.createdUserId!==actor.id||!logicalVisible(source))return false;
  try{return (await OBR.room.getPermissions()).includes(source.layer+'_UPDATE')}catch{return false}
 };
 const prepare=async(s,event)=>{
  const [id,role,players,items,metadata,dpi,scale,type,measurement]=await Promise.all([
   OBR.player.getId(),OBR.player.getRole(),OBR.party.getPlayers(),OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType(),OBR.scene.grid.getMeasurement()]);
  if(state!==s)return;
  const actor={id,role},grid={dpi,meters:scaleToMeters(scale),type,measurement,corner:await nativeGridCorner(OBR.scene.grid,dpi,type)},initiative=metadata[namespace]||{};
  if(state!==s)return;
  const owned=[...players,{id,role}].filter(p=>p.role==='PLAYER').map(p=>p.id);
  const proxyMark=event.target?.metadata?.[STEALTH_PROXY_KEY];
  const source=proxyMark&&items.find(item=>item.id===proxyMark.sourceId);
  let local=null;
  if(proxyMark){
   if(!matchesProxy(event.target,source))return;
   [local]=await OBR.scene.local.getItems([event.target.id]);
   if(!await canMoveProxy(actor,source,local)||state!==s)return;
   if(!same(local.position,source.position))return;
   s.proxy={id:local.id,sourceId:source.id,expected:proxyMoveFingerprint(source),actor};
  }
  // Never pass local proxy items into collision geometry. The shared original
  // remains authoritative, though its visibility is logical for this actor.
  const tokens=items.filter(item=>!item.metadata?.[STEALTH_PROXY_KEY]).map(item=>deriveToken(item.id===source?.id?logicalToken(item):item,dpi,grid.meters,metadata[statsKey]?.[item.id],owned,!!initiative.entries?.[item.id])).filter(Boolean);
  const token=tokens.find(t=>t.id===(source?.id||event.target?.id));
  if(!token||token.item.locked||(!s.proxy&&(!isCollisionEditable(token.item,actor,!!initiative.entries?.[token.id])||isManaged(token.item))))return;
  s.token=token;s.controller=dragController({actor,token,tokens,grid,metadata});
  // Local interactions preview the local item only. Some SDK versions cannot
  // preview local objects through startItemInteraction; still commit the final
  // approved local transform to the relay rather than touching shared items.
  let interaction;
  try{interaction=await OBR.interaction.startItemInteraction(local||token.item)}
  catch(e){if(!s.proxy)throw e;interaction=[()=>{},()=>{}]}
  if(state!==s){stop({interaction});return}
  s.interaction=interaction;
  if(s.pending)move(s,s.pending);
 };
 function desired(s,event){return {x:s.controller.origin.x+event.pointerPosition.x-s.start.x,y:s.controller.origin.y+event.pointerPosition.y-s.start.y}}
 function move(s,event){
  if(!s.controller||!s.interaction){s.pending=event;return}
  const p=s.controller.preview(desired(s,event));
  s.interaction[0](draft=>{draft.position=p});
 }
 const mode={
  id:modeId,icons:[{icon,label:'Colisão automática',filter:{activeTools:nativeTools}}],
  // For other items or empty space, use its native move drag rather than swallowing the gesture.
  preventDrag:{target:[{key:'layer',value:'CHARACTER',operator:'!='},{key:'layer',value:'MOUNT',operator:'!='}]},
  onToolClick(){return true},
  onToolDoubleClick(){return true},
  onToolDragStart(_,event){
   cancel();if(!event.target||event.transformer)return;
   const s={start:{...event.pointerPosition},pending:null};state=s;
   s.ready=prepare(s,event).catch(e=>{console.warn('[Castelo Celeste] prévia de movimento',e);if(state===s)cancel()});
  },
  onToolDragMove(_,event){if(state)move(state,event)},
  async onToolDragEnd(_,event){
   const s=state;if(!s)return;
   try{
    await s.ready;if(state!==s||!s.controller)return;
    const position=s.controller.finish(desired(s,event)),origin=s.controller.origin,trace=s.controller.trace();
    if(s.proxy){
     if(same(position,origin))return;
     const proxy=s.proxy;
     const [[source],[local],id,role]=await Promise.all([OBR.scene.items.getItems([proxy.sourceId]),OBR.scene.local.getItems([proxy.id]),OBR.player.getId(),OBR.player.getRole()]);
     if(state!==s||id!==proxy.actor.id||role!==proxy.actor.role||proxyMoveFingerprint(source)!==proxy.expected||!await canMoveProxy({id,role},source,local)||state!==s)return;
     // Close the transient preview before updating local scene state. The
     // proxy manager observes only this final local commit and forwards it.
     stop(s);s.interaction=null;
     await OBR.scene.local.updateItems([proxy.id],items=>{
      const item=items[0];if(state!==s||!item||item.locked||!matchesProxy(item,source)||!same(item.position,origin))return;
      item.position=position;
     });
     return;
    }
    if(!same(position,origin)||trace)await OBR.scene.items.updateItems([s.token.id],items=>{
      const item=items[0];if(!item||item.locked||!same(item.position,origin))return;item.position=position;
      if(trace&&same(trace.at(-1),position)){item.metadata??={};item.metadata[MOVEMENT_PATH_KEY]={id:item.id,nonce:crypto.randomUUID(),points:trace}}
    });
   }catch(e){console.warn('[Castelo Celeste] movimento',e);OBR.notification.show('Não foi possível mover o token.','WARNING').catch(()=>{})}
   finally{if(state===s)cancel();else stop(s)}
  },
  onDeactivate:cancel,onToolDragCancel:cancel
 };
 try{await OBR.tool.remove(toolId)}catch{} // retire legacy standalone toolbar tool
 await OBR.tool.createMode(mode);
 // Auto-select our mode when a native move/select tool is entered, instead of requiring
 // a second click. Never hijack painting, measuring, fog, pointer, or unrelated tools.
 const activate=async(tool)=>{
  if(activating||!sceneCollision||!isNative(tool))return;
  activating=true;
  try{
   if(await OBR.tool.getActiveTool()!==tool)return;
   if(await OBR.tool.getActiveToolMode()!==modeId)await OBR.tool.activateMode(tool,modeId);
  }catch(e){console.warn('[Castelo Celeste] não foi possível ativar modo no seletor',tool,e)}
  finally{activating=false}
 };
 const refresh=async()=>{
  if(!await OBR.scene.isReady())return;
  const m=await OBR.scene.getMetadata();
  sceneCollision=readSceneRule(m).enabled;
  await activate(await OBR.tool.getActiveTool());
 };
 OBR.tool.onToolChange(tool=>{activate(tool).catch(console.error)});
 OBR.scene.onMetadataChange(m=>{
  const next=readSceneRule(m).enabled;
  if(next!==sceneCollision){sceneCollision=next;if(next)refresh().catch(console.error)}
 });
 OBR.scene.onReadyChange(()=>{cancel();refresh().catch(console.error)});
 await refresh();
 return {cancel};
}
