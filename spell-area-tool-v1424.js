import {O as OBR,M as NS} from "./stats-v120.js";
import {AREA_TOOL,AREA_MODE,AREA_MODAL,AREA_CHANNEL,AREA_DRAFT_CHANNEL,AREA_SAVED_MARK,DEFAULT_AREA,sanitizeArea,placeDraggedArea,readAreaContext,showAreaPreview,clearAreaPreview,SHAPE_LABELS,publicAreaMarker,readPublicAreaMarker,nativeAreaPath,nativeAreaLabel,isSavedArea,nativeAreaFromItem} from "./spell-area-core-v1423.js";
import {AreaPassages} from "./spell-area-passage-v1423.js";
import {resolveSelection} from "./stealth-core-v1417.js";
const prefsKey=AREA_CHANNEL+"/prefs",SHAPES=["cone","circle","line","square"],resetKey=NS+"/spell-area-reset-v1";
const iconFor=s=>new URL("./spell-area-"+s+"-v1421.svg",location.href).href,modeId=s=>AREA_MODE+"/"+s;
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e8&&Math.abs(p.y)<1e8;
const getPrefs=()=>{try{return sanitizeArea(JSON.parse(localStorage.getItem(prefsKey)))||DEFAULT_AREA}catch{return DEFAULT_AREA}};
const savePrefs=s=>{try{localStorage.setItem(prefsKey,JSON.stringify(s))}catch{}};
export function openSpellAreaModal(api=OBR){return api.modal.open({id:AREA_MODAL,url:new URL("./spell-area-editor-v1423.html",location.href).href,width:390,height:590})}
export async function registerSpellAreaTool(api=OBR,{readContext=readAreaContext,showPreview=showAreaPreview,clearPreview=clearAreaPreview,openModal=openSpellAreaModal,liveMs=65,expireMs=15000}={}){
 const connection=await api.player.getConnectionId(),me={connectionId:connection,role:await api.player.getRole()},tracker=new AreaPassages();
 let peers=await api.party.getPlayers(),settings=getPrefs(),ready=await api.scene.isReady(),epoch=0,closed=false,drag=null,serial=0,sequence=0,lastReset,resetInitialized=false,lastContext=null,paintRun=null,dirty=false,resetBusy=false;
 const drafts=new Map(),seen=new Map(),tracked=new Map(),rendered=new Set();
 const notify=(text,level="INFO")=>api.notification.show(text,level).catch(()=>{});
 const key=c=>"draft:"+c;
 const nextSeq=()=>sequence=Math.max(sequence+1,Date.now()*1000);
 function resetMeta(meta){
  const stamp=meta?.[resetKey];if(!resetInitialized){lastReset=stamp;resetInitialized=true;return}
  if(stamp===lastReset)return;lastReset=stamp;if(stamp===undefined)return;
  tracker.clearHits();cancel();
  // Only the leading connected GM deletes scene drawings at combat reset.
  const leader=[me,...peers].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
  if(leader?.connectionId!==connection||resetBusy)return;
  resetBusy=true;const e=epoch;
  (async()=>{const items=await api.scene.items.getItems(isSavedArea);if(ready&&epoch===e&&items.length)await api.scene.items.deleteItems(items.map(i=>i.id))})().catch(e=>console.warn("Falha ao remover áreas encerradas.",e)).finally(()=>{resetBusy=false;paint()});
 }
 function paint(){
  dirty=true;if(paintRun||closed)return paintRun;
  paintRun=(async()=>{try{while(dirty&&ready&&!closed){
   dirty=false;const e=epoch,ctx=await readContext(api);if(e!==epoch||!ready)continue;lastContext=ctx;resetMeta(ctx.metadata);tracker.advance(ctx.metadata?.[NS]);
   const next=new Map();
   for(const item of ctx.items){
    if(!isSavedArea(item)||item.visible===false)continue;
    const area=nativeAreaFromItem(item,ctx.grid);if(!area)continue;
    const owner="saved:"+item.id,revision=JSON.stringify([item.position,item.scale,item.rotation,item.metadata[AREA_SAVED_MARK],ctx.grid]);
    if(tracked.get(owner)!==revision){tracked.set(owner,revision);tracker.set(owner,area,ctx)}
    next.set(owner,{area,persistent:true});
   }
   for(const [owner,record]of drafts){
    const area=owner===key(connection)?record.area:readPublicAreaMarker(record.marker,ctx.grid);
    if(area)next.set(owner,{area,persistent:false});
   }
   for(const owner of [...rendered])if(!next.has(owner)){await clearPreview(api,owner);rendered.delete(owner);tracker.clear(owner);tracked.delete(owner)}
   for(const [owner,{area,persistent}]of next){
    if(e!==epoch||!ready)break;
    await showPreview(area,api,ctx.lattice,owner,{...ctx,nativeOutline:true,passageIds:persistent?tracker.ids(owner,ctx):[]});rendered.add(owner);
   }
  }}catch(e){console.warn("Área de magia Castelo Celeste:",e)}finally{paintRun=null;if(dirty&&ready&&!closed)paint()}})();return paintRun
 }
 async function share(area){
  const seq=nextSeq(),owner=key(connection);seen.set(connection,seq);
  if(area)drafts.set(owner,{area,received:Date.now()});else drafts.delete(owner);
  paint();
  try{await api.broadcast.sendMessage(AREA_DRAFT_CHANNEL,{seq,marker:area?publicAreaMarker(area):null},{destination:"ALL"})}catch(e){console.warn(e)}
 }
 function receive({data,connectionId:id}){
  if(!ready||closed||!id||id===connection||!peers.some(p=>p.connectionId===id)||!Number.isSafeInteger(data?.seq)||data.seq<=(seen.get(id)||0))return;
  if(data.marker!==null&&(!finite(data.marker?.origin)||!Number.isFinite(data.marker?.direction)||!sanitizeArea(data.marker?.settings)))return;
  seen.set(id,data.seq);if(data.marker===null)drafts.delete(key(id));else drafts.set(key(id),{marker:data.marker,received:Date.now()});paint()
 }
 async function resolve(d,aim){
  const ctx=await d.context;if(d.epoch!==epoch||d.id!==serial||!ready)return null;
  let source=null;
  if(d.target){const ids=await resolveSelection(api,[d.target],ctx.items);source=ctx.items.find(t=>t.id===ids[0]&&ctx.visible(t))||null}
  const area=placeDraggedArea(d.settings,d.origin,aim,ctx,source);
  return area?{area,ctx}:null
 }
 function applyItems(items,area,ctx){
  const fresh=nativeAreaPath(area),label=nativeAreaLabel(area,ctx.grid);
  Object.assign(items[0],{commands:fresh.commands,position:fresh.position,style:fresh.style,name:fresh.name,metadata:fresh.metadata});
  if(items[1])Object.assign(items[1],{commands:label.commands,position:label.position,style:label.style})
 }
 function stopInteraction(d){if(d?.interaction){try{d.interaction[1]()}catch{}d.interaction=null}}
 function cancel(){serial++;const old=drag;drag=null;if(old){clearTimeout(old.timer);stopInteraction(old);share(null)}}
 async function update(d,aim){
  const r=await resolve(d,aim);if(!r||d!==drag)return;
  if(!d.interaction){const pair=await api.interaction.startItemInteraction([nativeAreaPath(r.area),nativeAreaLabel(r.area,r.ctx.grid)]);if(d!==drag||d.id!==serial){pair[1]();return}d.interaction=pair}
  if(d!==drag||d.id!==serial)return;
  d.interaction[0](items=>applyItems(items,r.area,r.ctx));d.last=Date.now();await share(r.area);
 }
 function queue(d){
  if(d.busy||d.timer||!d.pending)return;
  d.timer=setTimeout(async()=>{d.timer=null;if(d!==drag)return;d.busy=true;const aim=d.pending;d.pending=null;
   try{await update(d,aim)}catch(e){console.warn(e)}
   finally{d.busy=false;if(d===drag&&d.pending)queue(d)}
  },Math.max(0,liveMs-(Date.now()-(d.last||0))));
 }
 function begin(event,shape){cancel();const d={id:++serial,epoch,resetAtStart:lastReset,origin:{...event.pointerPosition},target:event.target?.id,settings:{...settings,shape},context:readContext(api),pending:null};d.context.catch(()=>{});drag=d;return d}
 async function finish(d,aim){
  if(!d||d!==drag)return;clearTimeout(d.timer);d.pending=null;
  const initial=await d.context.catch(()=>null);if(d!==drag)return;
  if(d.settings.dynamic&&(!initial||Math.hypot(aim.x-d.origin.x,aim.y-d.origin.y)<initial.grid.dpi*.5)){cancel();return;}
  // Prevent the last in-flight pointer task from replacing the exact release.
  drag=null;
  try{
   const r=await resolve(d,aim);if(!r||d.id!==serial)return;
   const fresh=nativeAreaPath(r.area);
   if(d.interaction){d.interaction[0](items=>applyItems(items,r.area,r.ctx));}
   if(d.id!==serial||d.epoch!==epoch)return;
   await api.scene.items.addItems([fresh]); // native room permissions respected
   if(d.epoch===epoch&&d.id!==serial&&lastReset!==d.resetAtStart)await api.scene.items.deleteItems([fresh.id]).catch(console.warn);
   paint();
  }catch(err){console.warn("Falha ao salvar área.",err);notify("Não foi possível salvar o desenho. Confira a permissão de desenho da sala.","WARNING")}
  finally{stopInteraction(d);if(d.id===serial)await share(null)}
 }
 let lastEnd=0;
 const mode=shape=>({id:modeId(shape),icons:[{icon:iconFor(shape),label:SHAPE_LABELS[shape],filter:{activeTools:[AREA_TOOL]}}],
  onActivate(){settings={...getPrefs(),shape};savePrefs(settings)},
  onToolDragStart(_c,e){if(!ready||e.transformer||!finite(e.pointerPosition))return;const d=begin(e,shape);d.pending=d.origin;queue(d)},
  onToolDragMove(_c,e){if(!drag||!finite(e.pointerPosition))return;drag.pending={...e.pointerPosition};queue(drag)},
  onToolDragEnd(_c,e){if(!drag||!finite(e.pointerPosition))return;lastEnd=Date.now();return finish(drag,e.pointerPosition)},
  onToolDragCancel:cancel,onDeactivate:cancel,onToolDoubleClick(){return true},
  onToolClick(_c,e){if(Date.now()-lastEnd<200||!ready||e.transformer||!finite(e.pointerPosition))return false;
   if(settings.dynamic||shape==="cone"||shape==="line"){if(!e.target)notify("Arraste da origem até a distância desejada.");return true}
   const d=begin(e,shape);d.settings.dynamic=false;finish(d,d.origin);return false},
  onKeyDown(_c,e){if(e.key==="Escape"||e.code==="Escape")cancel()}
 });
 for(const s of SHAPES)await api.tool.createMode(mode(s));
 await api.tool.create({id:AREA_TOOL,icons:[{icon:iconFor("cone"),label:"Áreas de magia e sopros · Castelo Celeste"}],defaultMode:modeId("cone")});
 if(api.tool.createAction)await api.tool.createAction({id:AREA_TOOL+"/settings",icons:[{icon:new URL("./spell-area-settings-v1423.svg",location.href).href,label:"Configurar áreas",filter:{activeTools:[AREA_TOOL]}}],onClick:()=>openModal(api)});
 if(ready){await clearPreview(api,null);await paint()}
 api.broadcast.onMessage(AREA_DRAFT_CHANNEL,receive);
 api.broadcast.onMessage(AREA_CHANNEL,({data,connectionId})=>{
  if(connectionId&&connectionId!==connection)return;
  if(data?.kind==="activate"){const s=sanitizeArea(data.settings);if(!s)return;settings=s;savePrefs(s);cancel();api.tool.activateTool(AREA_TOOL).then(()=>api.tool.activateMode(AREA_TOOL,modeId(s.shape))).catch(console.warn)}
  else if(data?.kind==="clear")cancel()
 });
 api.scene.onReadyChange?.(r=>{ready=!!r;epoch++;cancel();drafts.clear();tracker.reset();tracked.clear();rendered.clear();resetInitialized=false;lastContext=null;dirty=false;if(ready){clearPreview(api,null).then(paint).catch(console.warn)}});
 api.scene.items.onChange?.(items=>{if(lastContext&&Array.isArray(items))tracker.observe(items,lastContext.grid);paint()});
 api.scene.onMetadataChange?.(m=>{resetMeta(m);tracker.advance(m?.[NS]);paint()});api.scene.grid?.onChange?.(paint);api.player.onChange?.(paint);
 api.party.onChange?.(p=>{peers=p;for(const id of drafts.keys())if(id!==key(connection)&&!p.some(v=>key(v.connectionId)===id))drafts.delete(id);paint()});
 const expiry=setInterval(()=>{let changed=false;for(const [id,d]of drafts)if(id!==key(connection)&&Date.now()-d.received>expireMs){drafts.delete(id);changed=true}if(changed)paint()},5000);expiry.unref?.();
 return{clear:cancel,dispose:async()=>{closed=true;clearInterval(expiry);cancel();await clearPreview(api,null)}}
}
