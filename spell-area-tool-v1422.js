import {O as OBR,M as NS} from "./stats-v120.js";
import {AREA_TOOL,AREA_MODE,AREA_MODAL,AREA_CHANNEL,AREA_SHARED_CHANNEL,DEFAULT_AREA,sanitizeArea,placeArea,readAreaContext,areaResult,showAreaPreview,clearAreaPreview,SHAPE_LABELS,publicAreaMarker,readPublicAreaMarker} from "./spell-area-core-v1422.js";
import {AreaPassages} from "./spell-area-passage-v1422.js";
import {resolveSelection} from "./stealth-core-v1417.js";
const prefsKey=AREA_CHANNEL+"/prefs",SHAPES=["cone","circle","line","square"];
const iconFor=s=>new URL("./spell-area-"+s+"-v1421.svg",location.href).href;
const modeId=s=>AREA_MODE+"/"+s;
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e8&&Math.abs(p.y)<1e8;
function getPrefs(fallback=DEFAULT_AREA){try{return sanitizeArea(JSON.parse(localStorage.getItem(prefsKey)))||fallback}catch{return fallback}}
function savePrefs(prefs){try{localStorage.setItem(prefsKey,JSON.stringify(prefs))}catch{}}
export function openSpellAreaModal(api=OBR){return api.modal.open({id:AREA_MODAL,url:new URL("./spell-area-editor-v1422.html",location.href).href,width:390,height:590})}
export async function registerSpellAreaTool(api=OBR,{readContext=readAreaContext,showPreview=showAreaPreview,clearPreview=clearAreaPreview,openModal=openSpellAreaModal,liveMs=90,heartbeatMs=12000,expireMs=45000}={}){
 const ownConnection=await api.player.getConnectionId();
 let peers=new Set((await api.party.getPlayers()).map(p=>p.connectionId).filter(Boolean));peers.add(ownConnection);
 let settings=getPrefs(),drag=null,lastFinal=null,lastFinalId=null,finalizing=0,lastClick=0,sceneEpoch=0,gesture=0,ready=await api.scene.isReady(),sequence=0,timer=null,lastSent=0,paintRunning=null,closed=false;
 const tracker=new AreaPassages(),tracked=new Map();let lastContext=null,lastTurn=null,lastReset=null;
 const state=new Map(),seen=new Map(),dirty=new Set(),notify=(message,level="INFO")=>api.notification.show(message,level).catch(()=>{});
 const nextSeq=()=>sequence=Math.max(sequence+1,Date.now()*1000);
 const forget=owner=>{tracker.clear(owner);tracked.delete(owner)};
 function registerFinal(owner,record,area,context){
  if(!record?.final||!area||!context||tracked.get(owner)===record.revision)return;
  tracked.set(owner,record.revision);tracker.set(owner,area,context);
 }
 function observeMeta(meta){
  if(!meta)return;const init=meta[NS],reset=meta[NS+"/spell-area-reset-v1"];
  if(reset!==undefined&&reset!==lastReset){tracker.clearHits();lastReset=reset}
  if(init){if(lastTurn&&((lastTurn.active&&!init.active)||(init.round||0)<(lastTurn.round||0)))tracker.clearHits();tracker.advance(init);lastTurn={active:init.active,round:init.round}}
 }

 function paint(owner){
  dirty.add(owner);
  if(paintRunning)return paintRunning;
  paintRunning=(async()=>{
   try{
    while(dirty.size&&!closed){
     const owners=[...dirty];dirty.clear();const stamp=sceneEpoch;
     if(!ready||!await api.scene.isReady())continue;
     const ctx=await readContext(api);if(stamp!==sceneEpoch||!ready)continue;lastContext=ctx;observeMeta(ctx.metadata);
     for(const owner of owners){
      if(stamp!==sceneEpoch||!ready)break;
      const record=state.get(owner);
      if(!record){forget(owner);await clearPreview(api,owner);continue}
      // Read every participant's visibility from this client's current scene,
      // not the sender's visibility or results.
      const area=owner===ownConnection?record.localArea:readPublicAreaMarker(record.marker,ctx.grid);
      if(area){registerFinal(owner,record,area,ctx);const passageIds=record.final&&area.persistent?tracker.ids(owner,ctx):[];await showPreview(area,api,ctx.lattice,owner,{...ctx,passageIds})}
      else await clearPreview(api,owner);
     }
    }
   }catch(error){console.warn("Área de magia Castelo Celeste:",error)}
   finally{paintRunning=null;if(dirty.size&&!closed)paint([...dirty][0])}
  })();
  return paintRunning;
 }
 const paintAll=()=>{for(const owner of state.keys())dirty.add(owner);if(dirty.size)paint([...dirty][0])};
 async function sendShared(kind,area=null,final=false){
  const seq=nextSeq();seen.set(ownConnection,seq);
  if(kind==="clear"){state.delete(ownConnection);forget(ownConnection);paint(ownConnection)}
  else{
   const marker=publicAreaMarker(area);if(!marker)return;
   const existing=state.get(ownConnection),revision=final?lastFinalId:null;
   state.set(ownConnection,{localArea:area,marker,final,received:Date.now(),seq,revision});
   if(!existing||existing.localArea!==area||existing.final!==final||existing.revision!==revision)paint(ownConnection);
  }
  const data=kind==="clear"?{kind,seq}:{kind,seq,marker:state.get(ownConnection)?.marker,final,revision:final?lastFinalId:null};
  try{await api.broadcast.sendMessage(AREA_SHARED_CHANNEL,data,{destination:"ALL"})}catch(e){console.warn("Falha ao compartilhar área.",e)}
 }
 function receive({data,connectionId}){
  if(closed||!ready||typeof connectionId!=="string"||connectionId===ownConnection||!peers.has(connectionId)||!data||!Number.isSafeInteger(data.seq)||data.seq<=0||data.seq<=(seen.get(connectionId)||0))return;
  if(data.kind!=="clear"&&data.kind!=="area")return;
  // Validate before saving; only keep scalar settings and world geometry.
  if(data.kind==="area"){
   const m=data.marker,s=sanitizeArea(m?.settings);if(!s||!finitePoint(m?.origin)||!Number.isFinite(m?.direction))return;
   const marker={settings:s,origin:{x:m.origin.x,y:m.origin.y},direction:Math.atan2(Math.sin(m.direction),Math.cos(m.direction)),excludedCells:Array.isArray(m.excludedCells)?m.excludedCells.filter(finitePoint).slice(0,1200).map(p=>({x:p.x,y:p.y})):[]};
   seen.set(connectionId,data.seq);const existing=state.get(connectionId),record={marker,final:data.final===true,received:Date.now(),seq:data.seq,revision:data.final===true?(Number.isSafeInteger(data.revision)?data.revision:data.seq):null};state.set(connectionId,record);if(record.final&&lastContext)registerFinal(connectionId,record,readPublicAreaMarker(marker,lastContext.grid),lastContext);
   if(existing&&existing.final===record.final&&existing.revision===record.revision&&JSON.stringify(existing.marker)===JSON.stringify(marker))return;
  }else{seen.set(connectionId,data.seq);state.delete(connectionId);forget(connectionId)}
  paint(connectionId);
 }
 async function resolveArea(start,aim,exact=false){
  const stamp=sceneEpoch,context=exact?await readContext(api):await start.context;
  if(!ready||stamp!==sceneEpoch||start.id!==gesture)return null;
  let source=null;
  if(start.targetId){const resolved=await resolveSelection(api,[start.targetId],context.items);source=context.items.find(t=>t.id===resolved[0]&&context.visible(t))||null}
  return{area:placeArea(start.settings,start.origin,aim,context,source),context};
 }
 let liveBusy=false;
 function queueLive(){
  if(!drag||liveBusy||timer)return;
  const wait=Math.max(0,liveMs-(Date.now()-lastSent));
  timer=setTimeout(async()=>{
   timer=null;const current=drag;if(!current||!current.pending)return;
   const aim=current.pending;current.pending=null;liveBusy=true;
   try{const result=await resolveArea(current,aim);if(result?.area&&drag===current&&current.id===gesture){lastSent=Date.now();await sendShared("area",result.area,false)}}
   catch(error){console.warn("Falha de prévia de área.",error)}
   finally{liveBusy=false;if(drag?.pending)queueLive()}
  },wait);
 }
 function stopDraft(restore=true){
  gesture++;finalizing=0;clearTimeout(timer);timer=null;const hadDraft=!!drag||state.get(ownConnection)?.final===false;drag=null;
  if(hadDraft&&restore){if(lastFinal)sendShared("area",lastFinal,true);else sendShared("clear")}
 }
 function clearOwn(){stopDraft(false);lastFinal=null;lastFinalId=null;return sendShared("clear")}
 function startDraw(event,shape){
  const id=++gesture;
  const context=readContext(api);
  // If a fast click never awaits context, keep rejected promises handled.
  context.catch(()=>{});
  return{id,origin:{...event.pointerPosition},targetId:event.target?.id||null,settings:{...settings,shape},context,pending:null};
 }
 async function finalize(start,aim){
  finalizing=start.id;
  try{
   const result=await resolveArea(start,aim,true);if(!result?.area||start.id!==gesture)return;
   lastFinal=result.area;lastFinalId=nextSeq();registerFinal(ownConnection,{final:true,revision:lastFinalId},lastFinal,result.context);await sendShared("area",result.area,true);if(start.id!==gesture)return;
   const hits=areaResult(result.area,result.context);
   // Do not enumerate names in shared notification; only the caster sees its own local result.
   notify(hits.length?SHAPE_LABELS[result.area.shape]+": "+hits.length+" alvo(s) visível(is).":"Nenhum alvo visível atingido.","SUCCESS");
   await paint(ownConnection);if(start.id===gesture)await openModal(api).catch(()=>{});
  }catch(error){console.warn("Falha na área final.",error);notify("Não foi possível calcular a área.","WARNING")}
  finally{if(finalizing===start.id)finalizing=0}
 }
 const common=shape=>({
  id:modeId(shape),icons:[{icon:iconFor(shape),label:SHAPE_LABELS[shape],filter:{activeTools:[AREA_TOOL]}}],
  onActivate(){settings={...getPrefs(settings),shape};savePrefs(settings)},
  onToolClick(_ctx,event){
   if(Date.now()-lastClick<150||event?.transformer||!finitePoint(event?.pointerPosition)||!ready)return false;
   if(shape==="circle"||shape==="square"){stopDraft(false);const start=startDraw(event,shape);finalize(start,start.origin)}
   else notify("Arraste da origem na direção do sopro ou da magia.","INFO");
   return false;
  },
  onToolDragStart(_ctx,event){
   if(event?.transformer||!finitePoint(event?.pointerPosition)||!ready)return;
   stopDraft(false);drag=startDraw(event,shape);if(shape==="circle"||shape==="square"){drag.pending=drag.origin;queueLive()}
  },
  onToolDragMove(_ctx,event){
   if(!drag||!finitePoint(event?.pointerPosition))return;
   drag.pending={...event.pointerPosition};queueLive();
  },
  onToolDragEnd(_ctx,event){
   const start=drag;drag=null;clearTimeout(timer);timer=null;lastClick=Date.now();
   if(!start||!finitePoint(event?.pointerPosition))return;
   if((shape==="line"||shape==="cone")&&Math.hypot(event.pointerPosition.x-start.origin.x,event.pointerPosition.y-start.origin.y)<1){stopDraft(true);notify("Arraste na direção desejada.","INFO");return}
   finalize(start,event.pointerPosition);
  },
  onToolDragCancel(){stopDraft(true)},
  onKeyDown(_ctx,event){if(event?.key==="Escape"||event?.code==="Escape")clearOwn()},
  onDeactivate(){if(drag||!finalizing&&state.get(ownConnection)?.final===false)stopDraft(true)} // Preserve the last finalized area when switching tools.
 });
 for(const shape of SHAPES)await api.tool.createMode(common(shape));
 await api.tool.create({id:AREA_TOOL,icons:[{icon:iconFor("cone"),label:"Áreas de magia e sopros · Castelo Celeste"}],defaultMode:modeId("cone")});
 // Older extension-local previews (v1420) are obsolete on registration.
 if(ready){await clearPreview(api,null);try{lastContext=await readContext(api);observeMeta(lastContext.metadata)}catch{}}
 api.broadcast.onMessage(AREA_SHARED_CHANNEL,receive);
 api.broadcast.onMessage(AREA_CHANNEL,({data,connectionId})=>{
  if(connectionId&&connectionId!==ownConnection||!data||typeof data!=="object")return;
  if(data.kind==="activate"){const prefs=sanitizeArea(data.settings);if(!prefs)return;settings=prefs;savePrefs(prefs);stopDraft(true);
   api.tool.activateTool(AREA_TOOL).then(()=>api.tool.activateMode(AREA_TOOL,modeId(prefs.shape))).then(()=>notify("Clique para círculo/quadrado; arraste para cone/linha.","INFO")).catch(console.warn)}
  else if(data.kind==="clear")clearOwn();
 });
 api.scene.onReadyChange?.(isReady=>{
  ready=!!isReady;sceneEpoch++;stopDraft(false);lastFinal=null;lastFinalId=null;lastContext=null;lastTurn=null;lastReset=null;tracker.reset();tracked.clear();state.clear();dirty.clear();
  // Clear broadcast also invalidates a packet delayed across a scene change.
  sendShared("clear");if(ready)clearPreview(api,null).catch(console.warn)
 });
 api.scene.items?.onChange?.(items=>{if(lastContext&&Array.isArray(items)){tracker.observe(items,lastContext.grid);lastContext={...lastContext,items}}paintAll()});api.scene.onMetadataChange?.(meta=>{observeMeta(meta);paintAll()});api.scene.grid?.onChange?.(paintAll);api.player.onChange?.(paintAll);
 api.party.onChange?.(players=>{
  const next=new Set(players.map(p=>p.connectionId).filter(Boolean));next.add(ownConnection);
  for(const owner of peers)if(!next.has(owner)){state.delete(owner);forget(owner);paint(owner)}
  peers=next;paintAll();
 });
 const heartbeat=setInterval(()=>{
  if(closed)return;
  const now=Date.now();for(const [owner,record]of state)if(owner!==ownConnection&&(!peers.has(owner)||now-record.received>expireMs)){state.delete(owner);forget(owner);paint(owner)}
  const own=state.get(ownConnection);if(own&&ready)sendShared("area",own.localArea,own.final);
 },heartbeatMs);heartbeat.unref?.();
 return{clear:clearOwn,dispose:async()=>{clearInterval(heartbeat);await clearOwn();closed=true;await clearPreview(api,null)}};
}
