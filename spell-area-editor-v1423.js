import {O as OBR} from "./stats-v120.js";
import {AREA_TOOL,AREA_MODAL,AREA_CHANNEL,AREA_MARK,AREA_OWNER_MARK,DEFAULT_AREA,highlightedCells,sanitizeArea,areaFromMarker,areaResult,readAreaContext,clearAreaPreview,isSavedArea,nativeAreaFromItem} from "./spell-area-core-v1423.js";
const $=id=>document.getElementById(id),prefsKey=AREA_CHANNEL+"/prefs";
let epoch=0,timer=null,active=false,ownConnection=null,currentShape="cone";
const uiSettings=()=>sanitizeArea({shape:currentShape,length:$("length").value,width:$("width").value,coverage:$("coverage").value,stroke:$("stroke").value,persistent:$("persistent").checked,snapToken:$("snap").checked,dynamic:$("dynamic").checked});
const note=message=>$("status").textContent=message;
function setFields(s){currentShape=s.shape;for(const key of ["length","width","stroke"])$(key).value=String(s[key]);$("coverage").value=s.coverage;$("snap").checked=s.snapToken;$("dynamic").checked=s.dynamic;$("persistent").checked=s.persistent;updateForm()}
function updateForm(){
 const shape=currentShape;for(const button of document.querySelectorAll("[data-shape]"))button.setAttribute("aria-pressed",String(button.dataset.shape===shape));$("width-row").hidden=shape!=="line";$("width").disabled=shape!=="line";
 $("length-label").textContent=shape==="circle"?"Raio (m)":shape==="square"?"Lado (m)":"Alcance (m)";
 $("instructions").textContent=shape==="circle"?"Arraste do canto central da grade até definir o raio.":shape==="square"?"Arraste de um canto ao canto oposto; o lado segue a grade.":shape==="cone"?"Arraste da origem na direção desejada. Ortogonal 60°; diagonal 90°.":"Arraste para definir o alcance da linha; a largura é configurável.";
 $("length").disabled=$("dynamic").checked;

}
async function refresh(){
 const stamp=++epoch;
 try{
  if(!await OBR.scene.isReady()){note("Abra uma cena no Owlbear.");return}
  const [ctx,previews,selection]=await Promise.all([readAreaContext(),OBR.scene.local.getItems(i=>!!i.metadata?.[AREA_MARK]),OBR.player.getSelection()]);if(stamp!==epoch)return;
  const selected=(selection||[]).map(id=>ctx.items.find(i=>i.id===id)).find(isSavedArea);
  const preview=selected?previews.find(i=>i.metadata?.[AREA_OWNER_MARK]==="saved:"+selected.id):previews.find(i=>i.metadata?.[AREA_OWNER_MARK]==="draft:"+ownConnection)||previews.filter(i=>i.metadata?.[AREA_OWNER_MARK]?.startsWith("saved:")).at(-1);
  const marker=preview?.metadata?.[AREA_MARK],area=selected?nativeAreaFromItem(selected,ctx.grid):areaFromMarker(marker,ctx.grid),result=area?areaResult(area,{...ctx,passageIds:Array.isArray(marker?.passageIds)?marker.passageIds:[]}):[];

  $("count").textContent=area?"("+result.length+")":"";
  const list=$("targets");list.replaceChildren();
  for(const target of result){const li=document.createElement("li");li.textContent=target.name;list.append(li)}
  $("result-empty").textContent=area?"Nenhum alvo visível na área.":"Nenhuma área marcada.";
  $("result-empty").hidden=result.length>0;$("clear").disabled=false;const cells=area?highlightedCells(area,ctx.lattice):null;note(area?(cells?cells.length+" casa(s) destacada(s) na grade.":"Grade quadrada indisponível ou área muito extensa; estimativa geométrica (não aplica a regra de 50%)."):"");
 }catch(error){if(stamp===epoch){note("Não foi possível ler os alvos.");console.warn(error)}}
}
function schedule(){clearTimeout(timer);timer=setTimeout(refresh,90)}
for(const button of document.querySelectorAll("[data-shape]"))button.onclick=()=>{currentShape=button.dataset.shape;updateForm()};$("close").onclick=()=>OBR.modal.close(AREA_MODAL);
$("dynamic").onchange=updateForm;
$("settings").onsubmit=async event=>{
 event.preventDefault();if(!active)return;
 const settings=uiSettings();if(!settings){note("Confira as medidas em metros e os campos de área.");return}
 try{localStorage.setItem(prefsKey,JSON.stringify(settings))}catch{}
 try{await OBR.broadcast.sendMessage(AREA_CHANNEL,{kind:"activate",settings},{destination:"LOCAL"});await OBR.modal.close(AREA_MODAL)}catch(error){note("Falha ao ativar a ferramenta de área.");console.warn(error)}
};
$("clear").onclick=async()=>{try{await OBR.broadcast.sendMessage(AREA_CHANNEL,{kind:"clear"},{destination:"LOCAL"});await refresh()}catch(error){note("Não foi possível limpar a prévia.")}};
let prefs=DEFAULT_AREA;try{prefs=sanitizeArea(JSON.parse(localStorage.getItem(prefsKey)))||DEFAULT_AREA}catch{}
setFields(prefs);
if(OBR.isAvailable)OBR.onReady(async()=>{ownConnection=await OBR.player.getConnectionId();active=true;await refresh();OBR.scene.items.onChange(schedule);OBR.scene.onMetadataChange(schedule);OBR.scene.grid.onChange(schedule);OBR.scene.local.onChange(schedule);OBR.player.onChange(schedule);OBR.scene.onReadyChange(schedule)});else note("Abra a extensão no Owlbear Rodeo.");
