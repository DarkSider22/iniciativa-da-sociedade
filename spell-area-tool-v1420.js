import {O as OBR} from "./stats-v120.js";
import {AREA_TOOL,AREA_MODE,AREA_MODAL,AREA_CHANNEL,DEFAULT_AREA,sanitizeArea,placeArea,readAreaContext,areaResult,showAreaPreview,clearAreaPreview,SHAPE_LABELS} from "./spell-area-core-v1420.js";
import {resolveSelection} from "./stealth-core-v1417.js";
const icon=new URL("./spell-area-icon-v1420.svg",location.href).href;
const prefsKey=AREA_CHANNEL+"/prefs";
function getPrefs(fallback=DEFAULT_AREA){try{return sanitizeArea(JSON.parse(localStorage.getItem(prefsKey)))||fallback}catch{return fallback}}
function savePrefs(prefs){try{localStorage.setItem(prefsKey,JSON.stringify(prefs))}catch{}}
export function openSpellAreaModal(api=OBR){return api.modal.open({id:AREA_MODAL,url:new URL("./spell-area-editor-v1420.html",location.href).href,width:390,height:560})}
export async function registerSpellAreaTool(api=OBR,{readContext=readAreaContext,showPreview=showAreaPreview,clearPreview=clearAreaPreview,openModal=openSpellAreaModal}={}){
 const ownConnection=await api.player.getConnectionId();
 let settings=getPrefs(),drag=null,generation=0,queue=Promise.resolve(),lastClick=0,registered=false;
 const notify=(message,level="INFO")=>api.notification.show(message,level).catch(()=>{});
 const reset=()=>{generation++;drag=null};
 const enqueue=fn=>{queue=queue.then(fn).catch(error=>{console.warn("Área de magia Castelo Celeste:",error);notify("Não foi possível calcular a área.","WARNING")});return queue};
 const draw=(origin,aim,target,modeSettings)=>{
  const epoch=++generation;
  const draftSettings=sanitizeArea(modeSettings)||settings;
  return enqueue(async()=>{
   if(epoch!==generation||!await api.scene.isReady())return;
   const ctx=await readContext(api);if(epoch!==generation)return;
   let source=null;
   // Resolve selection/proxy only from a token visible to this client.
   if(target?.id){
    const resolved=await resolveSelection(api,[target.id],ctx.items);
    source=ctx.items.find(t=>t.id===resolved[0]&&ctx.visible(t))||null;
   }
   const area=placeArea(draftSettings,origin,aim,ctx,source);
   if(epoch!==generation||!area)return;
   await showPreview(area,api,ctx.lattice);if(epoch!==generation)return;
   const result=areaResult(area,ctx);
   const names=result.slice(0,5).map(t=>t.name).join(", "),extra=result.length>5?"…":"";
   notify(result.length?SHAPE_LABELS[area.shape]+": "+result.length+" alvo(s) · "+names+extra:"Nenhum alvo visível atingido.", "SUCCESS");
   await openModal(api).catch(()=>{});
  })
 };
 const mode={
  id:AREA_MODE,icons:[{icon,label:"Medir área de magia",filter:{activeTools:[AREA_TOOL]}}],
  onActivate(){settings=getPrefs(settings)},
  onToolClick(_ctx,event){
   if(Date.now()-lastClick<150||event?.transformer||!event?.pointerPosition)return false;
   if(settings.shape==="circle"||settings.shape==="square")draw(event.pointerPosition,event.pointerPosition,event.target,settings);
   else notify("Arraste da origem na direção do sopro ou da magia.","INFO");
   return false;
  },
  onToolDragStart(_ctx,event){
   if(event?.transformer||!event?.pointerPosition)return;
   drag={origin:{...event.pointerPosition},target:event.target,settings:{...settings}};
  },
  onToolDragEnd(_ctx,event){
   const start=drag;drag=null;lastClick=Date.now();
   if(!start||!event?.pointerPosition)return;
   if((start.settings.shape==="line"||start.settings.shape==="cone")&&Math.hypot(event.pointerPosition.x-start.origin.x,event.pointerPosition.y-start.origin.y)<1){notify("Arraste na direção desejada.","INFO");return}
   draw(start.origin,event.pointerPosition,start.target,start.settings)
  },
  onToolDragCancel(){drag=null},
  onKeyDown(_ctx,event){if(event?.key==="Escape"||event?.code==="Escape"){reset();enqueue(()=>clearPreview(api))}},
  onDeactivate(){reset();enqueue(()=>clearPreview(api))}
 };
 await api.tool.createMode(mode);await api.tool.create({id:AREA_TOOL,icons:[{icon,label:"Áreas de magia e sopros · Castelo Celeste"}],defaultMode:AREA_MODE});registered=true;
 api.broadcast.onMessage(AREA_CHANNEL,({data,connectionId})=>{
  if(connectionId&&connectionId!==ownConnection)return;
  if(!registered||!data||typeof data!=="object")return;
  if(data.kind==="activate"){const prefs=sanitizeArea(data.settings);if(!prefs)return;settings=prefs;savePrefs(prefs);reset();api.tool.activateTool(AREA_TOOL).then(()=>notify("Clique para círculo/quadrado; arraste para cone/linha.","INFO")).catch(console.warn)}
  else if(data.kind==="clear"){reset();enqueue(()=>clearPreview(api))}
 });
 api.scene.onReadyChange(()=>{reset();if(registered)enqueue(async()=>{if(await api.scene.isReady())await clearPreview(api)})});
 return{clear:()=>{reset();return enqueue(()=>clearPreview(api))}};
}
