import {logicalToken,resolveSelection} from "./stealth-core-v1417.js";
import {createStealthFields} from "./stealth-editor-v1417.js";
import {GLOW_KEY,DEFAULT_GLOW,normalizeGlow,createTokenGlowControl,syncTokenGlowControl} from "./glow-v120.js";
import {O as OBR,M as NS,S as STATS,r as readStats,p as tokenName,e as isToken,o as isOwned,f as ratio,isPlayerCharacter,playerIds,parseStatInput} from "./stats-v120.js";
import {bindStatAutosave,syncStatField} from "./stat-autosave-v143.js";
const root=document.querySelector("#editor");
let roomGlow=DEFAULT_GLOW,id="",gm=false,actor="",players=[],metadata={},tokens=[],epoch=0,view=null,sequence=0,sceneGeneration=0,queue=Promise.resolve();
const node=(tag,cls="",text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function allowed(token){const visibleToken=token?logicalToken(token):token;return gm?isToken(visibleToken):isOwned(visibleToken,actor)}
function message(text,error=false){let p=root.querySelector(".status");if(!p){p=node("p","status");root.append(p)}p.textContent=text;p.classList.toggle("error",error)}
function synchronize(settled=false){
 const token=tokens.find(t=>t.id===id);
 if(!allowed(token)||!view||view.id!==id||view.gm!==gm){render();return}
 const stats=readStats(metadata,id);view.name.textContent=tokenName(logicalToken(token));
 for(const [key,input] of Object.entries(view.fields))syncStatField(input,stats[key],{settled});
 for(const key of ["pv","pm"])view.bars[key].style.width=((ratio(stats[key],stats[key+"Max"])??0)*100)+"%";
 if(gm){if(view.pc!==document.activeElement)view.pc.checked=isPlayerCharacter(token,stats,players);if(view.priv!==document.activeElement)view.priv.checked=!stats.public;view.toggle()}
 view.stealth?.sync(token,settled);
 syncTokenGlowControl(root.querySelector(".token-glow-control"),token,roomGlow);
}
function send(target,patch,op="stats"){
 const current=++sequence,scene=sceneGeneration;
 message("Sincronizando...");
 const run=queue.then(async()=>{
  // Retain the ID captured on field blur. Never apply to a newly selected token.
  if(scene!==sceneGeneration||!allowed(tokens.find(t=>t.id===target)))throw Error("Sem permissão para editar este token.");
  await OBR.broadcast.sendMessage(NS+"/command",{op,ids:[target],patch},{destination:"ALL"});
  if(target===id&&current===sequence)message("Enviado ao mestre.");
  // Resolve no-op updates and lost confirmation without resending a delta.
  setTimeout(async()=>{if(current!==sequence||target!==id||scene!==sceneGeneration)return;try{const meta=await OBR.scene.getMetadata();if(current===sequence&&target===id&&scene===sceneGeneration){metadata=meta[STATS]||{};if(op==="stealth"){const fresh=await OBR.scene.items.getItems();if(current!==sequence||target!==id||scene!==sceneGeneration)return;tokens=fresh}synchronize(true)}}catch{}},1800);
 });
 queue=run.catch(()=>{});return run;
}
function render(){
 const token=tokens.find(t=>t.id===id);root.replaceChildren();view=null;
 if(!allowed(token)){root.append(node("p","status","Selecione um token que você possa editar."));return}
 const target=id,stats=readStats(metadata,id),form=node("form","stat-form"),fields={},bars={},name=node("p","token-name",tokenName(logicalToken(token)));
 view={id:target,gm,fields,bars,name};root.append(name,form);
 const display=(key,label,parent)=>{
  const box=node("div","stat-row "+key+(key==="rd"||key==="defense"?" single":""));box.append(node("label","",label));const keys=["pv","pm"].includes(key)?[key,key+"Max"]:[key];
  keys.forEach((k,i)=>{
   if(i)box.append(node("span","","/"));
   const input=node("input");input.type="text";input.inputMode="text";input.value=stats[k]??"";input.placeholder=i?"Máx.":"Atual";input.setAttribute("aria-label",label+(keys.length===1?" valor":i?" máximo":" atual"));
   bindStatAutosave(input,k,patch=>send(target,patch),parseStatInput,error=>message(error,true));fields[k]=input;box.append(input)
  });
  if(keys.length===2){const bar=node("div","preview-bar"),fill=node("div","preview-fill");fill.style.width=((ratio(stats[key],stats[key+"Max"])??0)*100)+"%";bars[key]=fill;bar.append(fill);box.append(bar)}
  parent.append(box)
 };
 display("pv","PV",form);display("pm","PM",form);const badges=node("div","badges");display("defense","DEF",badges);display("rd","RD",badges);form.append(badges);
 if(gm){
  const pc=node("input");pc.type="checkbox";pc.checked=isPlayerCharacter(token,stats,players);const pcLabel=node("label","lock");pcLabel.append(pc,node("span","","Personagem de jogador (atributos públicos)"));form.append(pcLabel);
  const priv=node("input");priv.type="checkbox";priv.checked=!stats.public;const privLabel=node("label","lock");privLabel.append(priv,node("span","","Ocultar número de PV do NPC (barra visível)"));form.append(privLabel);
  const toggle=()=>{privLabel.hidden=pc.checked;priv.disabled=pc.checked};pc.onchange=()=>{toggle();send(target,{pc:pc.checked}).catch(err=>message(err.message,true))};priv.onchange=()=>send(target,{public:!priv.checked}).catch(err=>message(err.message,true));
  Object.assign(view,{pc,priv,toggle});toggle()
 }
 view.stealth=createStealthFields(token,patch=>send(target,patch,"stealth"),err=>message(err,true),{gm});form.append(view.stealth.root);
 form.append(createTokenGlowControl(token,roomGlow,async color=>{if(target!==id||!allowed(tokens.find(t=>t.id===target)))return;try{await OBR.broadcast.sendMessage(NS+"/command",{op:"token-glow-color",ids:[target],color},{destination:"ALL"})}catch{message("Falha ao sincronizar a cor.",true)}}));
 form.append(node("p","hint","Salva ao clicar fora ou pressionar Enter. +20 soma · -10 subtrai · =-10 define negativo. Número sem sinal define; em branco remove."),node("p","status"));
 form.onsubmit=e=>{e.preventDefault();document.activeElement?.blur?.()};
}
async function refresh(){
 const current=++epoch,selection=await OBR.player.getSelection();if(current!==epoch)return;
 if(!await OBR.scene.isReady()){id="";render();return}
 const [list,meta]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata()]);if(current!==epoch)return;
 const resolved=await resolveSelection(OBR,selection||[],list);if(current!==epoch)return;
 const next=resolved.length===1?resolved[0]:"",changed=id!==next;
 id=next;metadata=meta[STATS]||{};tokens=list;if(changed)render();else synchronize();
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 actor=await OBR.player.getId();gm=await OBR.player.getRole()==="GM";
 players=playerIds(await OBR.party.getPlayers(),{id:actor,role:gm?"GM":"PLAYER"});
 const syncRoom=meta=>{roomGlow=normalizeGlow(meta?.[GLOW_KEY])||DEFAULT_GLOW;syncTokenGlowControl(root.querySelector(".token-glow-control"),tokens.find(t=>t.id===id),roomGlow)};
 try{syncRoom(await OBR.room.getMetadata());OBR.room.onMetadataChange(syncRoom)}catch(err){console.warn("[Castelo Celeste] room glow",err)}
 OBR.party.onChange(p=>{players=playerIds(p,{id:actor,role:gm?"GM":"PLAYER"});synchronize()});
 OBR.player.onChange(p=>{gm=p.role==="GM";refresh().catch(console.error)});
 OBR.scene.onReadyChange(()=>{sceneGeneration++;refresh().catch(console.error)});OBR.scene.items.onChange(list=>{tokens=list;synchronize()});
 OBR.scene.onMetadataChange(meta=>{metadata=meta[STATS]||{};synchronize()});await refresh()
});else root.replaceChildren(node("p","status","Abra este editor a partir de um token no Owlbear Rodeo."));
