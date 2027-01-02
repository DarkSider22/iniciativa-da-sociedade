import {logicalToken,resolveSelection} from "./stealth-core-v149.js";
import {ALLEGIANCE_KEY as ALLY_KEY} from "./aura-core-v145c.js";
import {O as OBR,M as NS,S as STATS,p as tokenName,playerIds} from "./stats-v120.js";
import {COLLISION_KEY,COLLISION_SCENE_KEY,CATEGORIES,readCollision,readSceneRule,scaleToMeters,deriveToken,isCollisionEditable,readMovementDistance} from "./collision-core-v1411.js";
const root=document.getElementById("collision"),modal=new URLSearchParams(location.search).has("modal"),names={MINUSCULO:"Minúsculo · 1×1",PEQUENO:"Pequeno · 1×1",MEDIO:"Médio · 1×1",GRANDE:"Grande · 2×2",ENORME:"Enorme · 3×3",COLOSSAL:"Colossal · 6×6"};
let actor={id:"",role:"PLAYER"},items=[],meta={},grid={dpi:150,meters:1.5,type:"SQUARE"},selected="",pending=null,epoch=0,sceneGeneration=0,queued=[],renderKey=null,connectedPlayers=[],selectionFingerprint="";
const el=(tag,cls="",text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const fmt=n=>Number(n.toFixed(2)).toLocaleString("pt-BR");
const status=(text,error=false)=>{let e=root.querySelector(".status");if(!e){e=el("div","status");root.append(e)}e.textContent=text;e.classList.toggle("error",error)};
const row=(label,input,description="")=>{const wrap=el("label","field");wrap.append(el("span","",label),input);if(description)wrap.append(el("small","",description));return wrap};
function num(value,placeholder="",min=0) {const i=el("input");i.type="number";i.min=String(min);i.max="10000";i.step=".1";i.value=value??"";i.placeholder=placeholder;return i}
function check(label,value,description=""){const w=el("label","check"),i=el("input");i.type="checkbox";i.checked=value;w.append(i,el("span","",label));if(description)w.append(el("small","",description));return [w,i]}
function select(values,value){const s=el("select");for(const [id,label] of values){const opt=el("option","",label);opt.value=id;s.append(opt)}s.value=value;return s}
function panel(title){const p=el("section","panel");p.append(el("h3","",title));return p}
function compactField(label,input,title=""){const w=el("label","compact-field");w.append(el("span","",label),input);if(title){w.title=title;input.title=title}input.setAttribute("aria-label",label);return w}
function collapsible(title){const d=el("details","advanced"),summary=el("summary","",title),body=el("div","advanced-body");d.append(summary,body);return [d,body]}
function parse(i,optional=false){const s=i.value.trim().replace(",",".");if(!s&&optional)return null;if(!s||!Number.isFinite(Number(s)))throw Error("Informe um número válido em metros.");const v=Number(s);if(v<Number(i.min||0)||v>10000)throw Error("Valor fora do intervalo permitido.");return v}
function derived(item) {
 if(!item)return null;const t={...item,metadata:{...item.metadata,[COLLISION_KEY]:readCollision(item)}};
 return deriveToken(t,grid.dpi,grid.meters,meta?.[STATS]?.[item.id],connectedPlayers,!!meta?.[NS]?.entries?.[item.id])
}
// Send patches in order; each command carries the token selected at edit time.
// Unrelated metadata never overwrites an actively edited field.
function send(op,payload,id=selected) {
 if(!id)return;
 const last=queued.at(-1);
 if(op==="collision-config"&&last?.op===op&&last.id===id&&last.generation===sceneGeneration){
   last.payload={patch:{...last.payload.patch,...payload.patch},...(payload.resize||(!Object.hasOwn(payload.patch,"category")&&last.payload.resize)?{resize:true}:{})};
 }else queued.push({op,payload,id,generation:sceneGeneration});
 pump();
}
function currentValue(id,key){
 const token=items.find(t=>t.id===id);let value=readCollision(token)[key];
 if(pending?.id===id&&pending.op==="collision-config"&&Object.hasOwn(pending.payload.patch,key))value=pending.payload.patch[key];
 for(const q of queued)if(q.id===id&&q.op==="collision-config"&&Object.hasOwn(q.payload.patch,key))value=q.payload.patch[key];
 return value;
}
function queueField(id,key,value,resize=false){
 if(id!==selected)return;
 if(currentValue(id,key)===value&&!resize)return;
 send("collision-config",{patch:{[key]:value},...(resize?{resize:true}:{})},id);
}
async function pump(){
 if(pending||!queued.length)return;
 const next=queued.shift();if(next.generation!==sceneGeneration){pump();return}
 const raw=items.find(t=>t.id===next.id),token=raw?logicalToken(raw):raw;
 if(!isCollisionEditable(token,actor,!!meta?.[NS]?.entries?.[next.id])){if(next.id===selected)status("Sem permissão para editar este token.",true);pump();return}
 const requestId=crypto.randomUUID();pending={...next,requestId,timer:null};
 if(next.id===selected)status("Sincronizando com o mestre...");
 pending.timer=setTimeout(()=>finishRequest(requestId,false,"Sem confirmação do mestre. Confira o valor antes de tentar novamente."),3500);
 try{await OBR.broadcast.sendMessage(NS+"/command",{op:next.op,requestId,ids:[next.id],...next.payload},{destination:"ALL"})}
 catch{finishRequest(requestId,false,"Falha ao sincronizar.")}
}
async function finishRequest(requestId,ok,message){
 if(pending?.requestId!==requestId)return;
 const done=pending;clearTimeout(done.timer);
 // Keep the request in flight until refresh completes, so subsequent writes
 // cannot overtake the authoritative result. The render guard preserves drafts.
 try{await refresh(false)}catch(e){console.warn(e)}
 if(pending?.requestId!==requestId)return;
 pending=null;
 if(done.id===selected){if(!queued.length){if(!ok)renderKey=null;
   if(Object.hasOwn(done.payload?.patch||{},"category")){
     // A completed size edit must immediately return the dropdown to AUTO,
     // never leave the requested category selected as a persistent override.
     if(root.contains(document.activeElement)&&document.activeElement?.tagName==="SELECT")document.activeElement.blur?.();
     render(true)
   }else render(false)
 }status(ok?"Configuração sincronizada.":message||"Alteração recusada.",!ok)}
 pump();
}
function render(force=false) {
 if(!force&&!pending&&root.contains(document.activeElement)&&(document.activeElement?.tagName==="SELECT"||(document.activeElement?.tagName==="INPUT"&&document.activeElement?.type!=="checkbox")))return;
 if(pending&&!force)return;
 const rawToken=items.find(t=>t.id===selected),token=rawToken?logicalToken(rawToken):rawToken,stats=meta?.[STATS]?.[selected],init=meta?.[NS],key=JSON.stringify([selected,actor.id,actor.role,token?.name,token?.text?.plainText,token?.type,token?.layer,token?.createdUserId,token?.visible,token?.locked,token?.image?.width,token?.image?.height,token?.grid,token?.scale,token?.rotation,readCollision(token),token?.metadata?.[ALLY_KEY],connectedPlayers,stats?.pc,!!init?.entries?.[selected],!!init?.active,meta?.[COLLISION_SCENE_KEY]?.enabled,readMovementDistance(meta,selected),grid]);
 if(!force&&key===renderKey)return;renderKey=key;
 const openDetails=[...root.querySelectorAll("details")].map(d=>d.open);root.replaceChildren();
 if(!isCollisionEditable(token,actor,!!meta?.[NS]?.entries?.[token?.id])){root.append(el("p","status","Selecione um token que você possa editar."));return}
 const gm=actor.role==="GM",setting=readCollision(token),d=derived(token);
 const top=el("div","editor-top"),title=el("h2","token-name",tokenName(token)),wide=el("button","expand-editor",modal?"Fechar":"⤢ Ampliar");wide.type="button";wide.title=modal?"Fechar editor":"Abrir editor amplo";wide.onclick=()=>modal?OBR.modal.close(NS+"/collision-modal"):OBR.modal.open({id:NS+"/collision-modal",url:new URL("./collision-editor-v1424.html?modal=1",location.href).href,width:620,height:470});top.append(title,wide);root.append(top);
 if(d){const summary=el("div","summary");summary.append(el("span","pill",d.cells+"×"+d.cells+" casas · "+fmt(d.cells*grid.meters)+" m"),el("span","pill","Altura "+fmt(d.height)+" m"));if(gm)summary.append(el("span","pill",d.side==="players"?"Lado: jogadores":"Lado: inimigos"));root.append(summary)}
 if(grid.type!=="SQUARE")root.append(el("p","warning","As caixas de colisão exigem grade quadrada."));
 const form=el("form","panel token-form"),fields={},tokenId=token.id;function commitField(key,input,resize=false){try{const value=input.type==="checkbox"?input.checked:key==="category"?input.value||null:parse(input,["height","flightMovement"].includes(key));queueField(tokenId,key,value,resize)}catch(e){status(e.message,true)}}form.append(el("h3","","Tamanho e voo"));
 const altitude=num(setting.altitude,"0");altitude.step=String(grid.meters);altitude.setAttribute("aria-label","Altitude do token (m)");fields.altitude=altitude;form.noValidate=true;
 const altitudeStep=el("div","altitude-stepper");const descend=el("button","secondary","−"),ascend=el("button","secondary","+");descend.type=ascend.type="button";descend.setAttribute("aria-label","Diminuir altitude em uma casa");ascend.setAttribute("aria-label","Aumentar altitude em uma casa");const changeAltitude=direction=>{const value=Number(altitude.value||0);altitude.value=String(Math.max(0,Math.min(10000,Number((value+direction*grid.meters).toFixed(8)))));commitField("altitude",altitude)};descend.onclick=()=>changeAltitude(-1);ascend.onclick=()=>changeAltitude(1);altitudeStep.append(descend,altitude,ascend);
 const altRow=row("Altitude (m)",altitudeStep);altRow.title="Cada passo = "+fmt(grid.meters)+" m (1 casa). 0 m = solo.";form.append(altRow);
 const [diagonalRow,diagonal]=check("Tracker de diagonal vertical",setting.diagonalTracker);
 diagonalRow.title="Ligue antes de subir/descer e mover na diagonal; desligue ao terminar. O total de deslocamento é preservado.";
 fields.diagonalTracker=diagonal;form.append(diagonalRow);
 // The same size control is available for the GM and an editable owned token.
 // Native layer permission and lock are checked again by the authoritative GM.
 const measured=setting.category?derived({...token,metadata:{...token.metadata,[COLLISION_KEY]:{...setting,category:null}}}):d;
 const autoLabel=measured?"Automático · "+names[measured.category]:"Automático pela grade";
 const options=[["",autoLabel],...(setting.category?[["__legacy","Legado · "+names[setting.category]]]:[]),...CATEGORIES.map(k=>[k,"Redimensionar · "+names[k]])];
 const category=select(options,setting.category?"__legacy":"");category.disabled=!!token.locked&&!gm;
 fields.category=category;
 const catRow=row("Tamanho",category,setting.category?"Categoria legada: escolha um tamanho ou Automático para sincronizar.":"Escolher tamanho redimensiona a imagem; depois volta ao modo automático.");
 catRow.title="A imagem é ajustada fisicamente e o tamanho acompanha mudanças nativas do Owlbear.";form.append(catRow);
 category.addEventListener("change",()=>{if(category.value!=="__legacy")commitField("category",category,!!category.value)});
 category.addEventListener("blur",()=>render(false));
 const [swarmRow,swarm]=check("Enxame",setting.swarm,"Ignora colisões com criaturas; mantém grade e deslocamento.");fields.swarm=swarm;form.append(swarmRow);
 if(gm) {
   const height=num(setting.height,"Automática",.1);fields.height=height;
   const [advanced,advancedBody]=collapsible("Opções avançadas");
   advancedBody.append(row("Altura física (m)",height,"Vazio = altura automática."));
   const [disabledLabel,disabled]=check("Ignorar caixa de colisão deste token",setting.disabled,"Útil para marcadores e efeitos."),[overlapLabel,overlap]=check("Permitir sobreposição explícita",setting.allowOverlap,"Exceção permanente para este token.");
   fields.disabled=disabled;fields.allowOverlap=overlap;advancedBody.append(disabledLabel,overlapLabel); if(!["CHARACTER","MOUNT"].includes(token.layer)){const [combatLabel,combat]=check("Usar como token de combate",setting.combat,"Colide apenas com combatentes na mesma camada. Na iniciativa, esta imagem já é combatente.");fields.combat=combat;advancedBody.append(combatLabel)}
   form.append(advanced);
 }
 root.append(form);
 if(meta?.[NS]?.active&&meta?.[NS]?.entries?.[tokenId])root.append(el("p","summary distance-info","Deslocamento percorrido: "+fmt(readMovementDistance(meta,tokenId))+" m"));
 // Each field writes only its own delta; separate edits cannot restore stale fields.
 for(const [key,input] of Object.entries(fields)){
   if(key==="category")continue;
   if(input.type==="checkbox"){input.addEventListener("change",()=>commitField(key,input));continue}
   input.addEventListener("blur",()=>{commitField(key,input);render(false)});
   input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();input.blur()}});
 }
 form.addEventListener("submit",e=>e.preventDefault());
 if(gm){
   const [scene,sceneBody]=collapsible("Regras desta cena");scene.classList.add("panel","scene-panel");
   const [collisionLabel,enabled]=check("Ativar colisão automática",readSceneRule(meta).enabled);
   sceneBody.append(collisionLabel,el("small","","A colisão é validada pelo mestre conectado."));enabled.addEventListener("change",()=>send("collision-scene",{patch:{enabled:enabled.checked}}));
   root.append(scene)
 }
 root.append(el("div","status",""));[...root.querySelectorAll("details")].forEach((d,i)=>{if(openDetails[i])d.open=true});
}
async function refresh(force=false) {
 const stamp=++epoch,selection=await OBR.player.getSelection();
 if(!await OBR.scene.isReady()){if(stamp!==epoch)return;selected="";selectionFingerprint="";render(true);return}
 const [list,metadata,dpi,scale,type]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType()]);
 if(stamp!==epoch)return;const resolved=await resolveSelection(OBR,selection||[],list);if(stamp!==epoch)return;const next=resolved.length===1?resolved[0]:"";selectionFingerprint=JSON.stringify(selection||[]);if(next!==selected){force=true}selected=next;items=list;meta=metadata;grid={dpi,meters:scaleToMeters(scale),type};render(force)
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 actor={id:await OBR.player.getId(),role:await OBR.player.getRole(),connectionId:await OBR.player.getConnectionId()};connectedPlayers=playerIds(await OBR.party.getPlayers(),actor);OBR.party.onChange(players=>{connectedPlayers=playerIds(players,actor);render(false)});
 OBR.player.onChange(p=>{const same=p.id===actor.id&&p.role===actor.role&&p.connectionId===actor.connectionId;const selection=Array.isArray(p.selection)?JSON.stringify(p.selection):null;actor={...actor,id:p.id,role:p.role,connectionId:p.connectionId};if(!same||selection===null||selection!==selectionFingerprint)refresh().catch(console.error)});
 OBR.scene.onReadyChange(()=>{sceneGeneration++;queued=[];clearTimeout(pending?.timer);pending=null;renderKey=null;refresh(true).catch(console.error)});
 OBR.scene.items.onChange(list=>{items=list;render()});
 OBR.scene.onMetadataChange(m=>{meta=m;render()});
 OBR.scene.grid.onChange(()=>refresh(true).catch(console.error));
 OBR.broadcast.onMessage(NS+"/collision-result",async({data,connectionId})=>{
   if(!pending||data?.requestId!==pending.requestId||data.actorId!==actor.id)return;
   const group=[actor,...await OBR.party.getPlayers()],gm=group.filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   if(gm?.connectionId!==connectionId)return;
   await finishRequest(data.requestId,data.ok,data.reason)
 });
 await refresh(true)
});else root.append(el("p","status","Abra este editor no Owlbear Rodeo."));
