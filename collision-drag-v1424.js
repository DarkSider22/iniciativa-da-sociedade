// Optional SDK movement tool: constrain the preview, then commit a single normal item update.
// The existing GM snapshot validator remains the final authority (including hidden obstacles).
import {MOVEMENT_PATH_KEY,deriveToken,readSceneRule,validateBatch,canTraverse,scaleToMeters,isCollisionEditable,snapFootprintPosition,nativeGridCorner} from './collision-core-v1411.js';
import {STEALTH_PROXY_KEY,matchesProxy,logicalToken,logicalVisible,isManaged} from './stealth-core-v1417.js';
import {proxyMoveFingerprint} from './collision-runtime-v1417.js';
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
 // Native toolbar IDs observed: rodeo_owlbear_tool_move and
 // rodeo_owlbear_tool-mode_move. Match only Move, never Select/lasso.
 const nativeTools=['rodeo.owlbear.tool/move','rodeo.owlbear.tools/move','rodeo.owlbear.tool.move','rodeo.owlbear.tools.move','rodeo_owlbear_tool_move','rodeo_owlbear_tools_move'];
 const normalized=id=>String(id??'').replace(/[./]/g,'_');
 const isNative=id=>nativeTools.includes(id)||/^rodeo_owlbear_tools?_move$/.test(normalized(id));
 const isNativeMoveMode=id=>id==null||id===''||/^rodeo_owlbear_tools?-mode_move$/.test(normalized(id));
 let sceneCollision=false,registered=false,epoch=0,activating=false,queued=false,disposed=false,lastAttempt=null,lastRole=null;
 const icon=new URL('./collision-icon-v130b.svg',location.href).href;
 let state=null;
 const stop=s=>{try{s?.interaction?.[1]()}catch{}};
 const cancel=()=>{const s=state;state=null;stop(s)};
 // The host runs native Move when preventDrag passes on a target. Some hosts
 // dispatch a custom-mode drag for an absent hit instead; handle only that
 // empty-space case via the documented per-player viewport API.
 const vector=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
 const close=(a,b)=>vector(a)&&vector(b)&&Math.abs(a.x-b.x)<.05&&Math.abs(a.y-b.y)<.05;
 const mul=(p,n)=>({x:p.x*n,y:p.y*n});
 const plus=(a,b)=>({x:a.x+b.x,y:a.y+b.y});
 async function panSetup(s){
  const vp=OBR.viewport;
  if(!vp?.getPosition||!vp?.getScale||!vp?.setPosition||!vp?.transformPoint)return;
  const [pos,scale,zero,width,height]=await Promise.all([vp.getPosition(),vp.getScale(),vp.transformPoint({x:0,y:0}),vp.getWidth?.(),vp.getHeight?.()]);
  if(state!==s||!vector(pos)||!vector(zero)||!Number.isFinite(scale)||scale<=0)return;
  // Recognize the viewport offset convention using the exposed transform,
  // rather than assuming that a stored position is a camera center.
  const center={x:width/2,y:height/2};
  if(close(zero,pos))s.panFactor=scale;   // screen-pixel translation
  else if(close(zero,mul(pos,scale)))s.panFactor=1; // scene-unit translation
  else if(vector(center)&&close(zero,plus(center,mul(pos,-scale))))s.panFactor=-1; // camera center
  else if(close(zero,mul(pos,-scale)))s.panFactor=-1; // world top-left
  else return; // don't guess a private host transform
  s.panScale=scale;
 }
 async function panStep(s,point){
  if(state!==s||!vector(point)||s.panBusy)return;
  s.panBusy=true;
  try{
   await s.ready;
   if(state!==s||!Number.isFinite(s.panFactor))return;
   const [position,scale]=await Promise.all([OBR.viewport.getPosition(),OBR.viewport.getScale()]);
   if(state!==s||!vector(position)||scale!==s.panScale)return;
   const delta={x:point.x-s.start.x,y:point.y-s.start.y};
   const p=plus(position,mul(delta,s.panFactor));
   if(vector(p)&&!close(p,position))await OBR.viewport.setPosition(p);
  }catch(e){console.warn("[Castelo Celeste] deslocamento da câmera",e)}
  finally{s.panBusy=false}
 }
 function panMove(s,event){
  // Coordinates are scene-relative to the current view. Never queue a stale
  // sample across an in-flight viewport write; the next sample anchors the
  // grabbed point under the cursor. This avoids accumulating drag overshoot.
  if(s.panBusy)return;
  s.panRun=panStep(s,event.pointerPosition);
 }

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
  // The documented Interaction API samples preview items to the network.
  // Local stealth proxies must never be sent via that path. A native local
  // drag (preventDrag filter below) relays the final item update; even if an
  // older host delivers the custom callback, apply only a safe final commit.
  const interaction=s.proxy?[()=>{},()=>{}]:await OBR.interaction.startItemInteraction(token.item);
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
  preventDrag:{target:[
   {key:'layer',value:'CHARACTER',operator:'!='},
   {key:'layer',value:'MOUNT',operator:'!=',coordinator:'||'},
   {key:['metadata',STEALTH_PROXY_KEY],value:undefined,operator:'!=',coordinator:'||'},
   {key:'visible',value:false,coordinator:'||'},
   {key:'id',value:undefined}
  ]},
  onToolClick(){return true},
  onToolDoubleClick(){return true},
  onToolDragStart(_,event){
   cancel();if(event.transformer||!vector(event.pointerPosition))return;
   if(!event.target||event.target.layer==="MAP"&&event.target.locked===true){
    const s={start:{...event.pointerPosition},pan:true,panBusy:false};state=s;
    s.ready=panSetup(s).catch(e=>console.warn("[Castelo Celeste] câmera",e));return;
   }
   const s={start:{...event.pointerPosition},pending:null};state=s;
   s.ready=prepare(s,event).catch(e=>{console.warn('[Castelo Celeste] prévia de movimento',e);if(state===s)cancel()});
  },
  onToolDragMove(_,event){if(state){if(state.pan)panMove(state,event);else move(state,event)}},
  async onToolDragEnd(_,event){
   const s=state;if(!s)return;
   if(s.pan){try{if(s.panBusy)await s.panRun;else await panStep(s,event.pointerPosition)}finally{if(state===s)cancel()}return}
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
 try{await OBR.tool.remove(toolId)}catch{} // retire legacy standalone tool
 // This listener has no writes to selection state. If the host reports an
 // unrecognized mode, leave it alone: selecting a lasso/other extension must
 // never be interpreted as a request to use our drag implementation.
 async function sync(){
  if(disposed)return;if(activating){queued=true;return}
  activating=true;
  try{
   do{
    queued=false;const stamp=epoch;
    const ready=await OBR.scene.isReady();
    const meta=ready?await OBR.scene.getMetadata():null;
    if(disposed||stamp!==epoch){queued=true;continue}
    sceneCollision=ready&&readSceneRule(meta).enabled;
    if(!sceneCollision){
     lastAttempt=null;cancel();
     if(registered){await OBR.tool.removeMode(modeId);registered=false}
     continue;
    }
    if(!registered){await OBR.tool.createMode(mode);registered=true}
    const previousRole=lastRole;const [tool,currentMode,role]=await Promise.all([OBR.tool.getActiveTool(),OBR.tool.getActiveToolMode(),OBR.player.getRole()]);lastRole=role;
    if(disposed||epoch!==stamp){queued=true;continue}
    // GM native Move must retain native resize/rotate/delete controls; custom
    // collision preview remains an explicit optional mode. The shared runtime
    // still validates committed native transforms and movement for every role.
    if(role==="GM"){
      lastAttempt=null;
      if(currentMode===modeId&&previousRole!=="GM"){
        cancel();await OBR.tool.removeMode(modeId);registered=false;
        await OBR.tool.createMode(mode);registered=true;
      }
      continue
    }
    if(!isNative(tool)||!isNativeMoveMode(currentMode)||currentMode===modeId){lastAttempt=null;continue}
    const attempted=JSON.stringify([tool,currentMode]);if(lastAttempt===attempted)continue;
    // Re-read before activation; callbacks during either read invalidate the
    // request, including switching between tools while an SDK request is pending.
    const [actualTool,actualMode]=await Promise.all([OBR.tool.getActiveTool(),OBR.tool.getActiveToolMode()]);
    if(stamp!==epoch||disposed||actualTool!==tool||actualMode!==currentMode)continue;
    lastAttempt=attempted;await OBR.tool.activateMode(tool,modeId);
    console.debug("[Castelo Celeste] modo de movimento ativado",tool,currentMode);
   }while(queued&&!disposed);
  }catch(e){console.warn('[Castelo Celeste] modo de movimento',e)}
  finally{activating=false;if(queued&&!disposed){queued=false;queueMicrotask(sync)}}
 }
 const changed=()=>{epoch++;sync().catch(console.error)};
 const listeners=[
  OBR.tool.onToolChange(()=>{cancel();changed()}),
  OBR.tool.onToolModeChange?.(()=>{cancel();changed()}),
  OBR.scene.onMetadataChange(m=>{const next=readSceneRule(m).enabled;if(next!==sceneCollision)changed()}),
  OBR.scene.onReadyChange(()=>{cancel();changed()}),
  OBR.player.onChange?.(p=>{if(p?.role!==lastRole){cancel();changed()}})
 ];
 await sync();
 return {cancel,dispose(){disposed=true;epoch++;cancel();for(const un of listeners)un?.();if(registered)OBR.tool.removeMode(modeId).catch(console.warn)}};
}
