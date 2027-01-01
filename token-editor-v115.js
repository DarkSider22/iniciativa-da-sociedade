import {GLOW_KEY,DEFAULT_GLOW,normalizeGlow,createTokenGlowControl,syncTokenGlowControl} from "./glow-v115.js";
import {O as OBR,M as NS,S as STATS,r as readStats,p as tokenName,e as isToken,o as isOwned,f as ratio,l as applyStatsCommand,isPlayerCharacter,playerIds,parseStatInput} from "./stats-v115.js";

const root=document.querySelector("#editor");
let roomGlow=DEFAULT_GLOW;let id="",gm=false,actor="",players=[],metadata={},tokens=[],pending=false,timer=null,epoch=0;
const node=(tag,cls="",text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function allowed(token){return gm?isToken(token):isOwned(token,actor)}
function message(text,error=false){let p=root.querySelector(".status");if(!p){p=node("p","status");root.append(p)}p.textContent=text;p.classList.toggle("error",error)}
function render(force=false){
 if(!force&&root.contains(document.activeElement)&&!pending){syncTokenGlowControl(root.querySelector(".token-glow-control"),tokens.find(t=>t.id===id),roomGlow);return}
 const token=tokens.find(t=>t.id===id);
 root.replaceChildren();
 if(!allowed(token)){root.append(node("p","status","Selecione um token que você possa editar."));return}
 const stats=readStats(metadata,id);const form=node("form","stat-form"),fields={},name=node("p","token-name",tokenName(token));
 root.append(name,form);const display=(key,label,parent)=>{
  const box=node("div","stat-row "+key+(key==="rd"||key==="defense"?" single":""));
  box.append(node("label","",label));const keys=["pv","pm"].includes(key)?[key,key+"Max"]:[key];
  keys.forEach((k,i)=>{
   if(i)box.append(node("span","","/"));
   const input=node("input");input.type="text";input.inputMode="text";input.value=stats[k]??"";input.placeholder=i?"Máx.":"Atual";
   input.setAttribute("aria-label",label+(keys.length===1?" valor":i?" máximo":" atual"));input.onfocus=()=>input.select();input.oninput=()=>{input.dataset.dirty="1"};
   fields[k]=input;box.append(input)
  });
  if(keys.length===2){const bar=node("div","preview-bar"),fill=node("div","preview-fill");fill.style.width=((ratio(stats[key],stats[key+"Max"])??0)*100)+"%";bar.append(fill);box.append(bar)}
  parent.append(box)
 };
 display("pv","PV",form);display("pm","PM",form);
 const badges=node("div","badges");display("defense","DEF",badges);display("rd","RD",badges);form.append(badges);
 let pc,priv,initialPC;
 if(gm){
  initialPC=isPlayerCharacter(token,stats,players);
  pc=node("input");pc.type="checkbox";pc.checked=initialPC;const pcLabel=node("label","lock");pcLabel.append(pc,node("span","","Personagem de jogador (atributos públicos)"));form.append(pcLabel);
  priv=node("input");priv.type="checkbox";priv.checked=!stats.public;const privLabel=node("label","lock");privLabel.append(priv,node("span","","Ocultar número de PV do NPC (barra visível)"));form.append(privLabel);
  const toggle=()=>{privLabel.hidden=pc.checked;priv.disabled=pc.checked};pc.onchange=toggle;toggle();const target=id;form.append(createTokenGlowControl(token,roomGlow,async color=>{if(!gm||target!==id||!allowed(tokens.find(t=>t.id===target)))return;try{await OBR.broadcast.sendMessage(NS+"/command",{op:"token-glow-color",ids:[target],color},{destination:"ALL"})}catch(err){message("Falha ao sincronizar a cor.",true)}}))
 }
 const hint=node("p","hint","+20 soma · -10 subtrai · =-10 define negativo. Número sem sinal define; em branco remove.");
 const save=node("button","","Salvar atributos");save.type="submit";save.disabled=pending;
 const status=node("p","status");form.append(hint,save,status);
 form.onsubmit=async e=>{
  e.preventDefault();if(pending||!allowed(tokens.find(t=>t.id===id)))return;
  const target=id,patch={};
  try{
   for(const [key,input]of Object.entries(fields))if(input.dataset.dirty==="1")patch[key]=parseStatInput(input.value);
   if(gm){if(pc.checked!==initialPC)patch.pc=pc.checked;if(!pc.checked&&stats.public===priv.checked)patch.public=!priv.checked}
  }catch(error){message(error.message,true);return}
  if(!Object.keys(patch).length){message("Sem alterações.");return}
  const cmd={op:"stats",ids:[target],patch};
  // Validate locally for clear feedback; GM revalidates with fresh metadata.
  if(!applyStatsCommand(metadata,tokens,{id:actor,role:gm?"GM":"PLAYER"},cmd,players)){message("Valor inválido: máximos e RD não podem ser negativos.",true);return}
  pending=true;save.disabled=true;message("Sincronizando...");
  try{await OBR.broadcast.sendMessage(NS+"/command",cmd,{destination:"ALL"});clearTimeout(timer);timer=setTimeout(()=>{pending=false;render(true);message("Aguardando confirmação do mestre. Confira os valores antes de repetir.",true)},2000)}
  catch(error){pending=false;save.disabled=false;message("Falha ao sincronizar.",true)}
 };
}
async function refresh(){
 const current=++epoch;
 const selection=await OBR.player.getSelection();
 if(!await OBR.scene.isReady()){id="";render(true);return}
 const [list,meta]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata()]);
 if(current!==epoch)return;
 const next=selection?.length===1?selection[0]:"";
 const changed=id!==next;id=next;metadata=meta[STATS]||{};tokens=list;
 if(changed){pending=false;clearTimeout(timer)}
 render(changed)
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 actor=await OBR.player.getId();gm=await OBR.player.getRole()==="GM";
 players=playerIds(await OBR.party.getPlayers(),{id:actor,role:gm?"GM":"PLAYER"});const syncRoom=metadata=>{roomGlow=normalizeGlow(metadata?.[GLOW_KEY])||DEFAULT_GLOW;syncTokenGlowControl(root.querySelector(".token-glow-control"),tokens.find(t=>t.id===id),roomGlow)};try{syncRoom(await OBR.room.getMetadata());OBR.room.onMetadataChange(syncRoom)}catch(err){console.warn("[Castelo Celeste] room glow",err)}
 OBR.party.onChange(p=>{players=playerIds(p,{id:actor,role:gm?"GM":"PLAYER"});render()});
 OBR.player.onChange(p=>{gm=p.role==="GM";refresh().catch(console.error)});
 OBR.scene.onReadyChange(()=>refresh().catch(console.error));
 OBR.scene.items.onChange(list=>{tokens=list;render()});
 OBR.scene.onMetadataChange(meta=>{
  const next=meta[STATS]||{},changed=JSON.stringify(next[id])!==JSON.stringify(metadata[id]);metadata=next;
  if(pending&&changed){pending=false;clearTimeout(timer);render(true);message("Atributos atualizados.")}
  else render();
 });
 await refresh()
});else root.replaceChildren(node("p","status","Abra este editor a partir de um token no Owlbear Rodeo."));
