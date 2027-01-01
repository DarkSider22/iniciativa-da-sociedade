import {O as OBR,M as NS,S as STATS,p as tokenName,playerIds} from "./stats-v120.js";
import {COLLISION_KEY,COLLISION_SCENE_KEY,CATEGORIES,readCollision,readSceneRule,scaleToMeters,deriveToken,isCollisionEditable,readMovementLedger,movementRow,remainingMovement} from "./collision-core-v144.js";
const root=document.getElementById("collision"),modal=new URLSearchParams(location.search).has("modal"),names={MINUSCULO:"Minúsculo · 1×1",PEQUENO:"Pequeno · 1×1",MEDIO:"Médio · 1×1",GRANDE:"Grande · 2×2",ENORME:"Enorme · 3×3",COLOSSAL:"Colossal · 6×6"};
let actor={id:"",role:"PLAYER"},items=[],meta={},grid={dpi:150,meters:1.5,type:"SQUARE"},selected="",pending=null,epoch=0;
const el=(tag,cls="",text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const fmt=n=>Number(n.toFixed(2)).toLocaleString("pt-BR");
const status=(text,error=false)=>{let e=root.querySelector(".status");if(!e){e=el("div","status");root.append(e)}e.textContent=text;e.classList.toggle("error",error)};
const row=(label,input,description="")=>{const wrap=el("label","field");wrap.append(el("span","",label),input);if(description)wrap.append(el("small","",description));return wrap};
function num(value,placeholder="",min=0) {const i=el("input");i.type="number";i.min=String(min);i.max="10000";i.step=".1";i.value=value??"";i.placeholder=placeholder;return i}
function gridInput(input,label){input.step=String(grid.meters);const wrap=el("div","grid-stepper");const step=(d)=>{const v=Number(input.value||0),next=d>0?Math.floor(v/grid.meters+1e-7)+1:Math.ceil(v/grid.meters-1e-7)-1;input.value=String(Math.max(0,Math.min(10000,Number((next*grid.meters).toFixed(8)))));input.dispatchEvent(new Event("input",{bubbles:true}))};for(const [d,text] of [[-1,"−"],[1,"+"]]){const b=el("button","secondary",text);b.type="button";b.setAttribute("aria-label",(d<0?"Diminuir ":"Aumentar ")+label+" em uma casa");b.onclick=()=>step(d);if(d<0)wrap.append(b,input);else wrap.append(b)}input.setAttribute("aria-label",label);return wrap}
function check(label,value,description=""){const w=el("label","check"),i=el("input");i.type="checkbox";i.checked=value;w.append(i,el("span","",label));if(description)w.append(el("small","",description));return [w,i]}
function select(values,value){const s=el("select");for(const [id,label] of values){const opt=el("option","",label);opt.value=id;s.append(opt)}s.value=value;return s}
function panel(title){const p=el("section","panel");p.append(el("h3","",title));return p}
function compactField(label,input,title=""){const w=el("label","compact-field");w.append(el("span","",label),input);if(title){w.title=title;input.title=title}input.setAttribute("aria-label",label);return w}
function collapsible(title){const d=el("details","advanced"),summary=el("summary","",title),body=el("div","advanced-body");d.append(summary,body);return [d,body]}
function parse(i,optional=false){const s=i.value.trim().replace(",",".");if(!s&&optional)return null;if(!s||!Number.isFinite(Number(s)))throw Error("Informe um número válido em metros.");const v=Number(s);if(v<Number(i.min||0)||v>10000)throw Error("Valor fora do intervalo permitido.");return v}
function derived(item) {
 if(!item)return null;const t={...item,metadata:{...item.metadata,[COLLISION_KEY]:readCollision(item)}};
 return deriveToken(t,grid.dpi,grid.meters,meta?.[STATS]?.[item.id],[],!!meta?.[NS]?.entries?.[item.id])
}
async function send(op,payload) {
 if(pending)return;const requestId=crypto.randomUUID();pending={requestId,id:selected,timer:null};
 for(const button of root.querySelectorAll("button"))button.disabled=true;
 status("Sincronizando com o mestre...");
 pending.timer=setTimeout(()=>{pending=null;render(true);status("Sem confirmação do mestre. Confira os valores antes de tentar novamente.",true)},3500);
 try{await OBR.broadcast.sendMessage(NS+"/command",{op,requestId,ids:[selected],...payload},{destination:"ALL"})}
 catch{clearTimeout(pending?.timer);pending=null;render(true);status("Falha ao sincronizar.",true)}
}
function render(force=false) {
 if(!force&&!pending&&root.contains(document.activeElement)&&["INPUT","SELECT"].includes(document.activeElement?.tagName))return;
 if(pending&&!force)return;
 root.replaceChildren();const token=items.find(t=>t.id===selected);
 if(!isCollisionEditable(token,actor,!!meta?.[NS]?.entries?.[token?.id])){root.append(el("p","status","Selecione um token que você possa editar."));return}
 const gm=actor.role==="GM",setting=readCollision(token),d=derived(token);
 const top=el("div","editor-top"),title=el("h2","token-name",tokenName(token)),wide=el("button","expand-editor",modal?"Fechar":"⤢ Ampliar");wide.type="button";wide.title=modal?"Fechar editor":"Abrir editor amplo";wide.onclick=()=>modal?OBR.modal.close(NS+"/collision-modal"):OBR.modal.open({id:NS+"/collision-modal",url:new URL("./collision-editor-v144.html?modal=1",location.href).href,width:620,height:470});top.append(title,wide);root.append(top);
 if(d){const summary=el("div","summary");summary.append(el("span","pill",d.cells+"×"+d.cells+" casas · "+fmt(d.cells*grid.meters)+" m"),el("span","pill","Altura "+fmt(d.height)+" m"));root.append(summary)}
 if(grid.type!=="SQUARE")root.append(el("p","warning","As caixas de colisão e o limite automático exigem grade quadrada."));
 const form=el("form","panel token-form"),fields={};form.append(el("h3","","Tamanho e voo"));
 const altitude=num(setting.altitude,"0");altitude.step=String(grid.meters);altitude.setAttribute("aria-label","Altitude do token (m)");fields.altitude=altitude;form.noValidate=true;
 const altitudeStep=el("div","altitude-stepper");const descend=el("button","secondary","−"),ascend=el("button","secondary","+");descend.type=ascend.type="button";descend.setAttribute("aria-label","Diminuir altitude em uma casa");ascend.setAttribute("aria-label","Aumentar altitude em uma casa");const changeAltitude=direction=>{const value=Number(altitude.value||0);altitude.value=String(Math.max(0,Math.min(10000,Number((value+direction*grid.meters).toFixed(8)))))};descend.onclick=()=>changeAltitude(-1);ascend.onclick=()=>changeAltitude(1);altitudeStep.append(descend,altitude,ascend);
 const altRow=row("Altitude (m)",altitudeStep);altRow.title="Cada passo = "+fmt(grid.meters)+" m (1 casa). 0 m = solo.";form.append(altRow);
 if(gm) {
   const category=select([["","Automático pela grade"],...CATEGORIES.map(k=>[k,names[k]])],setting.category||"");
   const height=num(setting.height,"Automática",.1),movement=num(setting.movement,"9"),flight=num(setting.flightMovement,"Igual ao normal");
   fields.category=category;fields.height=height;fields.movement=movement;fields.flightMovement=flight;movement.step=flight.step=String(grid.meters);
   const catRow=row("Tamanho",category);catRow.title="Minúsculo, Pequeno e Médio ocupam 1×1. Use categoria manual para distingui-los.";form.append(catRow);
   const [resizeRow,resize]=check("Ajustar imagem à categoria",false,"Preserva a proporção e o centro; opcional.");resize.disabled=!category.value;category.addEventListener("change",()=>{resize.disabled=!category.value;if(!category.value)resize.checked=false});const [advanced,advancedBody]=collapsible("Opções avançadas");advancedBody.append(resizeRow);
   const speeds=el("div","compact-pair");speeds.append(compactField("Solo (m)",movement,"Deslocamento normal"),compactField("Voo (m)",flight,"Vazio = deslocamento normal. 0 = sem voo."));form.append(speeds);const conditions=el("div","condition-pair");const [grapplingLabel,grappling]=check("Agarrando",setting.grappling),[slowLabel,slow]=check("Lento",setting.slow);fields.grappling=grappling;fields.slow=slow;conditions.append(grapplingLabel,slowLabel);form.append(conditions,el("small","condition-hint","Cada condição reduz o deslocamento à metade das casas, arredondado para baixo."));advancedBody.append(row("Altura física (m)",height,"Vazio = altura automática."));
   const [disabledLabel,disabled]=check("Ignorar caixa de colisão deste token",setting.disabled,"Útil para marcadores e efeitos."),[overlapLabel,overlap]=check("Permitir sobreposição explícita",setting.allowOverlap,"Exceção permanente para este token.");
   fields.disabled=disabled;fields.allowOverlap=overlap;advancedBody.append(disabledLabel,overlapLabel); if(!["CHARACTER","MOUNT"].includes(token.layer)){const [combatLabel,combat]=check("Usar como token de combate",setting.combat,"Colide apenas com combatentes na mesma camada. Na iniciativa, esta imagem já é combatente.");fields.combat=combat;advancedBody.append(combatLabel)}
   form._resize=resize;form.append(advanced);
 }
 const save=el("button","primary","Salvar token");save.type="submit";form.append(save);root.append(form);
 form.addEventListener("submit",event=>{
   event.preventDefault();try{
     const patch={altitude:parse(altitude)};
     if(gm){Object.assign(patch,{category:fields.category.value||null,height:parse(fields.height,true),movement:parse(fields.movement),flightMovement:parse(fields.flightMovement,true),disabled:fields.disabled.checked,allowOverlap:fields.allowOverlap.checked,grappling:fields.grappling.checked,slow:fields.slow.checked,...(fields.combat?{combat:fields.combat.checked}:{})})}
     const changed=Object.entries(patch).some(([k,v])=>setting[k]!==v);
     if(!changed&&!form._resize?.checked){status("Sem alterações.");return}
     send("collision-config",{patch,...(form._resize?.checked?{resize:true}:{})});
   }catch(e){status(e.message,true)}
 });
 const move=panel("Deslocamento na iniciativa"),ledger=readMovementLedger(meta),spent=movementRow(ledger,token.id),combat=meta?.[COLLISION_SCENE_KEY]?.movementEnabled===true,active=combat&&!!meta?.[NS]?.active&&!!meta?.[NS]?.entries?.[token.id],
   {ground,flight:fly,extra,rates}=remainingMovement(spent,setting,grid);
 move.append(el("p","muted",active?"Gasto: "+fmt(spent.spent)+"m · Extra: "+fmt(extra)+"m":combat?"Sem limite fora da iniciativa.":"Modo combate desligado: movimento livre."));
 if(setting.grappling||setting.slow)move.append(el("small","condition-hint","Com "+[setting.grappling?"Agarrando":null,setting.slow?"Lento":null].filter(Boolean).join(" + ")+": solo "+fmt(rates.ground)+" m · voo "+fmt(rates.flight)+" m"));if(active)move.append(el("div","summary", "Solo: "+fmt(ground)+" m restantes · Voo: "+fmt(fly)+" m restantes"));
 move.classList.add("movement-panel");move.title="Solo e voo compartilham o orçamento proporcional. O extra é um saldo adicional em metros.";
 if(gm&&active){
   const bonus=num(spent.bonus,"0"),btn=el("button","secondary","Atualizar bônus");
   const bonusRow=el("div","bonus-row"),bonusField=el("div","compact-field");bonusField.append(el("span","","Extra autorizado (m)"),gridInput(bonus,"Extra autorizado (m)"));bonusRow.append(bonusField,btn);move.append(bonusRow);btn.addEventListener("click",()=>{try{send("collision-bonus",{value:parse(bonus)})}catch(e){status(e.message,true)}});
 }
 root.append(move);
 if(gm){
   const [scene,sceneBody]=collapsible("Regras desta cena");scene.classList.add("panel","scene-panel");
   const [collisionLabel,enabled]=check("Ativar colisão automática",readSceneRule(meta).enabled),
         [movementLabel,moveEnabled]=check("Modo combate — limitar deslocamento",combat);
   sceneBody.append(collisionLabel,movementLabel,el("small","","Movimentos inválidos retornam à posição anterior após soltar. Precisa do mestre conectado."));
   const change=el("button","secondary","Salvar regras");sceneBody.append(change);change.addEventListener("click",()=>send("collision-scene",{patch:{enabled:enabled.checked,movementEnabled:moveEnabled.checked}}));
   root.append(scene)
 }
 root.append(el("div","status",""));
}
async function refresh(force=false) {
 const stamp=++epoch,selection=await OBR.player.getSelection();
 if(!await OBR.scene.isReady()){selected="";render(true);return}
 const [list,metadata,dpi,scale,type]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.scene.grid.getDpi(),OBR.scene.grid.getScale(),OBR.scene.grid.getType()]);
 if(stamp!==epoch)return;const next=selection?.length===1?selection[0]:"";if(next!==selected){clearTimeout(pending?.timer);pending=null;force=true}selected=next;items=list;meta=metadata;grid={dpi,meters:scaleToMeters(scale),type};render(force)
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 actor={id:await OBR.player.getId(),role:await OBR.player.getRole(),connectionId:await OBR.player.getConnectionId()};
 OBR.player.onChange(p=>{actor={...actor,id:p.id,role:p.role,connectionId:p.connectionId};refresh().catch(console.error)});
 OBR.scene.onReadyChange(()=>refresh(true).catch(console.error));
 OBR.scene.items.onChange(list=>{items=list;render()});
 OBR.scene.onMetadataChange(m=>{meta=m;render()});
 OBR.scene.grid.onChange(()=>refresh(true).catch(console.error));
 OBR.broadcast.onMessage(NS+"/collision-result",async({data,connectionId})=>{
   if(!pending||data?.requestId!==pending.requestId||data.actorId!==actor.id)return;
   const group=[actor,...await OBR.party.getPlayers()],gm=group.filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)))[0];
   if(gm?.connectionId!==connectionId)return;
   clearTimeout(pending.timer);pending=null;await refresh(true);status(data.ok?"Configuração sincronizada.":data.reason||"Alteração recusada.",!data.ok)
 });
 await refresh(true)
});else root.append(el("p","status","Abra este editor no Owlbear Rodeo."));
