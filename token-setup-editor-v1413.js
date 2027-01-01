import {tokenName,NAME_LIMIT} from "./token-name-v1413.js";
import {readStaging} from "./quick-setup-staging-v1411.js";
import {parseStealthInput} from "./stealth-core-v149.js";
import {O as OBR,M as NS,S as STATS} from "./stats-v120.js";
import {CATEGORIES,SPANS,scaleToMeters,readCollision} from "./collision-core-v1411.js";
import {isNewCombatToken,canSetup,MODAL_ID,validateSetup} from "./token-setup-v1413.js";
const root=document.querySelector("#editor"),id=new URLSearchParams(location.search).get("id");
const labels=["Minúsculo","Pequeno","Médio","Grande","Enorme","Colossal"];
let actor,token,meters=1.5,step=1,busy=false,settled=false,sceneChanged=false;
const closeStorageKey=NS+"/quick-setup-closed";
const el=(tag,props={},...children)=>{const node=document.createElement(tag);for(const[k,v]of Object.entries(props))k==="class"?node.className=v:k==="text"?node.textContent=v:k.startsWith("aria-")?node.setAttribute(k,v):node[k]=v;node.append(...children);return node};
let status;
function announce(reason,error=false){if(!status)return;status.textContent=reason;status.classList.toggle("error",error)}
function setBusy(v){busy=v;for(const i of root.querySelectorAll("input,select,button"))i.disabled=v}
function renderShell(title,subtitle){
 root.replaceChildren(el("div",{class:"step",text:actor.role==="GM"?`Etapa ${step} de 2`:"Configuração rápida"}),el("h1",{text:title}),el("p",{class:"token",text:tokenName(token)}));
 const form=el("form");root.append(form);
 if(subtitle)form.append(el("p",{class:"hint",text:subtitle}));
 status=el("p",{class:"status",role:"status"});return form;
}
function notifyClosed(){
 if(!settled&&!sceneChanged&&actor){settled=true;OBR.broadcast.sendMessage(NS+"/command",{op:"quick-setup",ids:[id],requestId:crypto.randomUUID(),setup:{step:"cancel"}},{destination:"ALL"}).catch(()=>{})}
 try{localStorage.setItem(closeStorageKey,JSON.stringify({id,connectionId:actor?.connectionId,nonce:Date.now()}))}catch{}
 try{OBR.broadcast.sendMessage(NS+"/quick-setup-local",{id,type:"closed"},{destination:"LOCAL"}).catch(()=>{})}catch{}
}
addEventListener("pagehide",notifyClosed,{once:true});
async function close(){settled=true;await OBR.modal.close(MODAL_ID).catch(()=>{});notifyClosed()}
async function submit(setup,done){
 if(busy||settled||sceneChanged)return;setBusy(true);announce("Sincronizando com o mestre…");
 const requestId=crypto.randomUUID();
 let expire,unsubscribe;
 try{
  const [gms,role,connectionId]=await Promise.all([OBR.party.getPlayers(),OBR.player.getRole(),OBR.player.getConnectionId()]);
  const leaders=[...gms,...(role==="GM"?[{id:actor.id,role,connectionId}]:[])].filter(p=>p.role==="GM").sort((a,b)=>String(a.connectionId).localeCompare(String(b.connectionId)));
  if(!leaders.length)throw Error("É necessário um mestre conectado para salvar.");
  const promise=new Promise((resolve,reject)=>{unsubscribe=OBR.broadcast.onMessage(NS+"/quick-setup-result",({data,connectionId:from})=>{if(from===leaders[0].connectionId&&data?.actorId===actor.id&&data?.requestId===requestId){if(data.ok)resolve();else reject(Error(data.reason||"Não foi possível salvar."))}});expire=setTimeout(()=>reject(Error("Sem confirmação do mestre. Tente novamente.")),8000)});
  await Promise.all([OBR.broadcast.sendMessage(NS+"/command",{op:"quick-setup",ids:[id],requestId,setup},{destination:"ALL"}),promise]);
  if(!sceneChanged){setBusy(false);done()}
 }catch(err){if(!sceneChanged){setBusy(false);announce(err.message,true)}}
 finally{clearTimeout(expire);unsubscribe?.()}
}
async function skip(){if(busy||settled)return;try{OBR.broadcast.sendMessage(NS+"/command",{op:"quick-setup",ids:[id],requestId:crypto.randomUUID(),setup:{step:"skip"}},{destination:"ALL"}).catch(()=>{})}finally{await close()}}
function button(text,cls,fn,type="button"){const b=el("button",{type,class:cls,text});if(fn)b.onclick=fn;return b}
function entry(){
 step=1;const f=renderShell("Como o token entra?","O token fica oculto durante o cadastro. Marque para mantê-lo oculto após concluir.");
 const hidden=el("input",{type:"checkbox",checked:readStaging(token)?.desiredVisible===false}), enemy=el("input",{type:"radio",name:"side",value:"enemies",checked:true}),ally=el("input",{type:"radio",name:"side",value:"players"});
 f.append(el("label",{class:"option"},hidden,"Entrar oculto"),el("fieldset",{},el("legend",{text:"Aliança"}),el("label",{class:"option"},enemy,"Inimigo"),el("label",{class:"option"},ally,"Aliado")),status);
 const actions=el("div",{class:"actions"},button("Pular","secondary",skip),button("Continuar","primary",null,"submit"));f.append(actions);
 f.onsubmit=e=>{e.preventDefault();submit({step:"entry",hidden:hidden.checked,allegiance:ally.checked?"players":"enemies"},details)};
}
function details(){
 step=actor.role==="GM"?2:1;const f=renderShell("Tamanho e atributos","Preencha só o que precisar. Valores em branco permanecem sem definição.");
 const name=el("input",{type:"text",maxLength:NAME_LIMIT,placeholder:"Manter nome atual","aria-label":"Nome (opcional)"});f.append(el("label",{text:"Nome (opcional)"},name));
 const size=el("select",{ariaLabel:"Tamanho"});size.append(el("option",{value:"",text:"Automático pela grade"}));
 CATEGORIES.forEach((c,i)=>size.append(el("option",{value:c,text:`${labels[i]} · ${SPANS[c]}×${SPANS[c]}`})));
 size.value=readCollision(token).category??"";
 const altitude=el("input",{type:"number",min:"0",max:"10000",step:String(meters),value:String(Math.round(readCollision(token).altitude/meters)*meters),"aria-label":"Altitude em metros"});
 const change=n=>{const value=Number(altitude.value)||0;altitude.value=String(Number(Math.min(10000,Math.max(0,Math.round(value/meters+n)*meters)).toFixed(6)))};
 f.append(el("label",{text:"Tamanho"},size),el("label",{text:"Altitude (m)"}),el("div",{class:"alt"},button("−","secondary",()=>change(-1)),altitude,button("+","secondary",()=>change(1))));
 const fields={},field=(key,label)=>{const i=el("input",{type:"number",step:"1",placeholder:"—","aria-label":label});if(key.endsWith("Max")||key==="rd")i.min="0";fields[key]=i;return i};
 f.append(el("div",{class:"row head"},el("span"),el("span",{text:"Atual"}),el("span",{text:"Máx."})),el("div",{class:"row"},el("span",{class:"pv",text:"PV"}),field("pv","PV atual"),field("pvMax","PV máximo")),el("div",{class:"row"},el("span",{class:"pm",text:"PM"}),field("pm","PM atual"),field("pmMax","PM máximo")),el("div",{class:"duo"},el("label",{text:"DEF"},field("defense","Defesa")),el("label",{text:"RD"},field("rd","Redução de dano"))),status);
 const swarm=el("input",{type:"checkbox",checked:false});f.insertBefore(el("label",{class:"option"},swarm,"Enxame (ignora colisões)"),status);
 const stealth=el("input",{type:"number",step:"1",placeholder:"Inativa","aria-label":"Furtividade"});f.insertBefore(el("label",{text:"Furtividade (opcional)"},stealth),status);
 const actions=el("div",{class:"actions"},button("Pular","secondary",skip),button("Concluir","primary",null,"submit"));
 f.append(actions);f.onsubmit=e=>{e.preventDefault();const stats={};for(const[k,input]of Object.entries(fields)){if(input.value!=="")stats[k]=Number(input.value)};for(const k of ["pv","pm"])if(stats[k]===undefined&&stats[k+"Max"]!==undefined)stats[k]=stats[k+"Max"];let stealthValue;try{stealthValue=parseStealthInput(stealth.value)}catch(err){announce(err.message,true);return}const setup={step:"finish",...(name.value.trim()?{name:name.value}:{}),category:size.value||null,altitude:Number(altitude.value),stats,stealth:stealthValue,swarm:swarm.checked};if(!validateSetup(setup,actor.role,meters)){announce("Confira o nome, os valores inteiros e a altitude em passos da grade.",true);return}submit(setup,close)};
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 try{if(!await OBR.scene.isReady())throw Error("Cena indisponível.");const [a,r,c,items,scale,meta]=await Promise.all([OBR.player.getId(),OBR.player.getRole(),OBR.player.getConnectionId(),OBR.scene.items.getItems([id]),OBR.scene.grid.getScale(),OBR.scene.getMetadata()]);actor={id:a,role:r,connectionId:c};token=items[0];meters=scaleToMeters(scale);
  if(!id||!isNewCombatToken(token)||!canSetup(token,actor)||Object.hasOwn(meta[STATS]||{},id))throw Error("Token já configurado ou sem permissão.");
  OBR.scene.onReadyChange(()=>{sceneChanged=true;close()});OBR.scene.items.onChange(items=>{if(!items.some(t=>t.id===id)){sceneChanged=true;close()}});
  actor.role==="GM"?entry():details();
 }catch(err){root.replaceChildren(el("p",{text:err.message}),button("Fechar","secondary",close))}
});else root.textContent="Abra na sala do Owlbear Rodeo.";
