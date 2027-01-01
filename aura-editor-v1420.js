import {logicalToken,resolveSelection} from "./stealth-core-v1417.js";
import {O as OBR,M as NS,p as tokenName} from "./stats-v120.js";
import {getAuras,editableAuras,canEdit,presets,sanitizeAura,metersPerCell,DEFAULT_EFFECTS,readAllegiance,editorFingerprint,diffAura,matchesAuraPatch,mergeAuraPatch} from "./aura-core-v1419.js";
const root=document.querySelector("#app"),modal=new URLSearchParams(location.search).has("modal");
const labels={translucent:"Translúcida",outline:"Contorno",solid:"Sólida",glow:"Brilho",bubble:"Bolha",auto:"Automática (grade)",circle:"Circular",square:"Quadrada",diamond:"Losango",hex:"Hexagonal",all:"Todos",owner:"Dono e mestre",gm:"Só mestre",edge:"A partir da borda do token",center:"A partir do centro do token",allies:"Aliados (mesmo lado)",enemies:"Inimigos (lado oposto)"};
let actor={id:"",role:"PLAYER"},tokens=[],tokenId="",selected="",draft=null,dirty=false,grid=null,saved=[],draftBase=null,saveTimer=null,pending=new Map(),renderedFingerprint="",loadEpoch=0,selectionEpoch=0;
const elem=(tag,cls="",text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,action,cls="")=>{const n=elem("button",cls,text);n.type="button";n.onclick=action;return n};
const uuid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36);
const presetKey=()=>NS+"/aura-presets/"+actor.id;
function loadPresets(){try{saved=JSON.parse(localStorage.getItem(presetKey())||"[]").slice(0,16).filter(v=>sanitizeAura({...v,id:"preset"}))}catch{saved=[]}}
function persistPresets(){try{localStorage.setItem(presetKey(),JSON.stringify(saved))}catch{}}
const forUI=t=>t?logicalToken(t):t;
const canEditToken=t=>canEdit(forUI(t),actor);
const fingerprint=()=>editorFingerprint(tokens.map(forUI),tokenId,actor);
function getToken(){return tokens.find(t=>t.id===tokenId)}
function list(){return editableAuras(forUI(getToken()),actor)}
function note(text,error=false){const e=document.querySelector("#status");if(e){e.textContent=text;e.classList.toggle("error",error)}}
function clonePreset(p){return {...p,effects:{...DEFAULT_EFFECTS,...p.effects},id:uuid(),visibility:actor.role==="GM"?p.visibility:p.visibility==="gm"?"all":p.visibility}}
function setDraft(a,{flush=true}={}){if(flush)flushDraft();selected=a?.id||"";draft=a?{...a,effects:{...DEFAULT_EFFECTS,...a.effects}}:null;draftBase=a?sanitizeAura(a):null;dirty=false;render()}
function chooseToken(id){flushDraft();tokenId=id;const old=list()[0];setDraft(old||null,{flush:false})}
function addPreset(p){flushDraft();if(list().length>=12){note("Limite de 12 auras por token.",true);return}draft=clonePreset(p);selected=draft.id;draftBase=null;dirty=true;render();flushDraft()}
function field(form,title,name,type,options={}){
 const wrap=elem("label","field"),caption=elem("span","caption",title),input=elem(type==="select"?"select":"input");
 if(type==="select"){for(const value of options.values){const op=elem("option","",labels[value]||value);op.value=value;input.append(op)}}else {input.type=type;for(const[k,v]of Object.entries(options))input[k]=v}
 input.name=name;input.setAttribute("aria-label",title);if(type==="checkbox")input.checked=draft[name];else input.value=draft[name];
 const read=()=>type==="checkbox"?input.checked:type==="number"||type==="range"?(input.value===""?NaN:Number(input.value)):input.value;
 input.oninput=()=>{draft[name]=read();dirty=true;if(name==="opacity"){const p=document.querySelector("#opacity-value");if(p)p.textContent=draft.opacity+"%"}if(name==="radius")updateDistance();updatePreview();scheduleSave(type==="checkbox"||type==="select")};
 input.onchange=flushDraft;input.onblur=flushDraft;input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();flushDraft()}};
 wrap.append(caption,input);if(name==="opacity"){const val=elem("span","value",draft.opacity+"%");val.id="opacity-value";wrap.append(val)}form.append(wrap);return input;
}
function updateDistance(){const e=document.querySelector("#distance");if(e&&draft)e.textContent=(draft.radius/metersPerCell(grid)).toLocaleString("pt-BR",{maximumFractionDigits:2})+" quadrados de alcance"}
function updatePreview(){const e=document.querySelector("#preview");if(!e||!draft)return;e.style.setProperty("--aura",draft.color);e.style.setProperty("--opacity",String(draft.opacity/100));e.dataset.style=draft.style;e.dataset.shape=draft.shape}
const saveKey=(id,auraId)=>id+"/"+auraId;
function scheduleSave(now=false){clearTimeout(saveTimer);if(now)flushDraft();else saveTimer=setTimeout(flushDraft,250)}
function flushDraft(){clearTimeout(saveTimer);saveTimer=null;if(dirty&&draft)send("save")}
function updateList(){
 const all=list(),strip=root.querySelector(".list-head strong"),cards=root.querySelector(".cards");
 if(strip)strip.textContent=all.length+"/12 auras";
 if(cards){cards.replaceChildren();populateCards(cards,all)}
 const footer=root.querySelector(".foot");if(footer&&draft&&all.some(a=>a.id===draft.id)&&!footer.querySelector(".danger"))footer.append(button("Remover",()=>send("delete"),"danger small"));
}
function populateCards(cards,all){
 for(const a of all){const row=button("","",a.id===selected?"card active":"card");row.onclick=()=>setDraft(a);row.setAttribute("aria-label","Editar aura "+a.name);const dot=elem("span","dot");dot.style.background=a.color;row.append(dot,elem("span","card-name",a.name),elem("small","",a.radius+" m"),elem("span","",a.enabled?"●":"○"));cards.append(row)}
 if(!all.length)cards.append(elem("p","empty","Nenhuma aura neste token."));
}
function send(mode){
 if(!draft||!canEditToken(getToken()))return;
 const id=draft.id,target=tokenId,k=saveKey(target,id);
 if(mode==="delete"){clearTimeout(saveTimer);dirty=false}
 const aura=mode==="save"?sanitizeAura(draft):null;
 if(mode==="save"&&!aura){note("Confira nome, raio (0,1 a 150 m), cor, opacidade e efeitos.",true);return}
 let command,expected,previous=pending.get(k);
 if(mode==="delete"){
  command={op:"aura",ids:[target],mode:"delete",auraId:id};expected={target,id,mode:"delete"};
 }else if(!draftBase){
  command={op:"aura",ids:[target],mode:"save",aura};expected={target,id,mode:"save",aura};
 }else{
  const diff=diffAura(draftBase,aura);
  if(!diff||!Object.keys(diff).length){dirty=false;return}
  command={op:"aura",ids:[target],mode:"patch",auraId:id,patch:diff};
  let patch=previous?.mode==="patch"?{...previous.patch,...diff,effects:{...previous.patch.effects,...diff.effects}}:diff;
  if(patch.effects&&!Object.keys(patch.effects).length)delete patch.effects;
  expected=previous?.mode==="save"?{target,id,mode:"save",aura:mergeAuraPatch(previous.aura,diff)||aura}:{target,id,mode:"patch",patch};
 }
 pending.set(k,expected);dirty=false;if(aura)draftBase=aura;
 note("Salvando automaticamente…");
 OBR.broadcast.sendMessage(NS+"/command",command,{destination:"ALL"}).catch(()=>{if(pending.get(k)===expected){pending.delete(k);if(tokenId===target&&selected===id){draftBase=list().find(a=>a.id===id)||null;dirty=mode!=="delete";note("Falha ao sincronizar; altere novamente para tentar.",true)}}});
 setTimeout(()=>{if(pending.get(k)===expected){pending.delete(k);if(tokenId===target&&selected===id){draftBase=list().find(a=>a.id===id)||null;dirty=mode!=="delete";note("Não foi possível confirmar. Verifique se o mestre está conectado.",true)}}},4000);
}
function ack(){
 let active=false;
 for(const [key,request] of pending){
  const token=tokens.find(t=>t.id===request.target),found=getAuras(token).find(a=>a.id===request.id);
  const ok=request.mode==="delete"?!found:request.mode==="save"?found&&JSON.stringify(found)===JSON.stringify(request.aura):matchesAuraPatch(found,request.patch);
  if(!ok)continue;
  pending.delete(key);
  if(tokenId!==request.target||selected!==request.id)continue;
  active=true;
  if(request.mode==="delete"){setDraft(list()[0]||null,{flush:false});note("Aura removida.")}
  else if(!dirty&&!pending.has(key)&&found){
   draft={...found,effects:{...found.effects}};draftBase=sanitizeAura(found);renderedFingerprint=fingerprint();updateList();
   // Preserve focus on edits and synchronize any other server-side fields.
   for(const input of root.querySelectorAll("input[name],select[name],[data-effect]")){
    if(input===document.activeElement)continue;
    const value=input.dataset.effect?draft.effects[input.dataset.effect]:draft[input.name];
    if(value===undefined)continue;if(input.type==="checkbox")input.checked=value;else input.value=value;
   }updateDistance();updatePreview();note("Aura salva automaticamente.");
  }
 }
 return active;
}
function render(){
 root.replaceChildren();
 const header=elem("header","head"),brand=elem("div","brand");brand.append(elem("small","overline","CASTELO CELESTE"),elem("h1","","Auras"));header.append(brand);if(modal)header.append(button("×",()=>{flushDraft();OBR.modal.close(NS+"/aura-modal")},"close"));root.append(header);
 const available=tokens.filter(canEditToken).sort((a,b)=>tokenName(forUI(a)).localeCompare(tokenName(forUI(b)),"pt-BR"));
 if(!available.some(t=>t.id===tokenId)){tokenId=available[0]?.id||"";draft=list()[0]||null;selected=draft?.id||"";draftBase=draft?sanitizeAura(draft):null;dirty=false}
 renderedFingerprint=fingerprint();if(!available.length){root.append(elem("p","empty","Selecione um token que você possa editar."));return}
 const tokenSelect=elem("select","token-select");tokenSelect.setAttribute("aria-label","Token para auras");for(const t of available){const op=elem("option","",tokenName(forUI(t)));op.value=t.id;tokenSelect.append(op)}tokenSelect.value=tokenId;tokenSelect.onchange=()=>chooseToken(tokenSelect.value);root.append(tokenSelect);
 if(actor.role==="GM"){
  const field=elem("label","field allegiance"),title=elem("span","caption","Lado do token"),select=elem("select");select.id="allegiance";select.setAttribute("aria-label","Lado do token");
  for(const [value,label] of [["auto","Automático (PC/NPC)"],["players","Aliados dos jogadores"],["enemies","Inimigos dos jogadores"]]){const op=elem("option","",label);op.value=value;select.append(op)}
  select.value=readAllegiance(getToken());const target=tokenId;select.onchange=async()=>{const allegiance=select.value;select.disabled=true;note("Sincronizando lado do token…");try{await OBR.broadcast.sendMessage(NS+"/command",{op:"aura",mode:"allegiance",ids:[target],allegiance},{destination:"ALL"});note("Lado enviado ao mestre.")}catch{note("Não foi possível sincronizar o lado.",true)}finally{select.disabled=false}};
  field.append(title,select,elem("small","hint","Define aliados/inimigos para auras e colisão. Não altera a visibilidade de PV, PM, DEF ou RD."));root.append(field)
 }
 const all=list(),strip=elem("div","list-head");strip.append(elem("strong","",all.length+"/12 auras"),button("+ Nova",()=>addPreset(presets[2]),"primary small"));root.append(strip);
 const cards=elem("div","cards");
 populateCards(cards,all);root.append(cards);
 const choices=elem("div","preset-row"),ps=elem("select");ps.setAttribute("aria-label","Predefinição de aura");ps.append(elem("option","","Escolher predefinição…"));[...presets,...saved].forEach((a,i)=>{const op=elem("option","",(i>=presets.length?"★ ":"")+a.name);op.value=String(i);ps.append(op)});choices.append(ps,button("Usar",()=>{let i=Number(ps.value);if(ps.selectedIndex>0)addPreset([...presets,...saved][i])},"small"));root.append(choices);
 const status=elem("p","status","");status.id="status";
 if(!draft){root.append(elem("p","hint","Crie uma aura ou escolha uma predefinição."),status);return}
 const panel=elem("section","editor");const visual=elem("div","visual");const preview=elem("div","preview");preview.id="preview";preview.append(elem("div","preview-token","✦"));visual.append(preview,elem("span","hint","Prévia"));panel.append(visual);
 const form=elem("div","form");field(form,"Nome","name","text",{maxLength:60});field(form,"Raio (metros)","radius","number",{min:.1,max:150,step:.1});const distance=elem("small","hint");distance.id="distance";form.append(distance);
 const quick=elem("div","quick");for(const v of [1.5,3,6,9,18,30,90])quick.append(button(String(v),()=>{draft.radius=v;dirty=true;const inp=root.querySelector("[name=radius]");inp.value=v;updateDistance();flushDraft()},"small"));form.append(quick);
 field(form,"Cor","color","color");field(form,"Opacidade","opacity","range",{min:0,max:100,step:1});field(form,"Estilo","style","select",{values:["translucent","outline","solid","glow","bubble"]});field(form,"Formato","shape","select",{values:["auto","circle","square","diamond","hex"]});field(form,"Medir","origin","select",{values:["edge","center"]});field(form,"Visibilidade","visibility","select",{values:actor.role==="GM"?["all","owner","gm"]:["all","owner"]});field(form,"Aura ativa","enabled","checkbox");panel.append(form);
 if(canEditToken(getToken())){
  const effects=elem("section","effect-settings");effects.append(elem("h2","","Automação da aura"),elem("p","hint","Cura e sustentação configuradas funcionam automaticamente enquanto a aura estiver ativa. A Defesa recebe o bônus até o fim da cena, mesmo após sair do alcance. No início do turno, a aura sustentada consome PM antes da cura; se o portador estiver inconsciente ou não puder pagar, ela se desativa. Alvos mortos não recebem cura."));
  draft.effects={...DEFAULT_EFFECTS,...draft.effects};
  const ef=(title,key,type,options=[])=>{const wrap=elem("label","field"),input=elem(type==="select"?"select":"input");wrap.append(elem("span","caption",title),input);input.setAttribute("aria-label",title);input.dataset.effect=key;
   if(type==="select"){for(const value of options){const op=elem("option","",labels[value]||value);op.value=value;input.append(op)}}else input.type=type;
   if(type==="checkbox")input.checked=draft.effects[key];else input.value=draft.effects[key];
   if(type==="number"){input.min="0";input.max=key==="healing"?"10000":"1000";if(key==="sustainCost")input.min="1";input.step="1"}
   input.oninput=()=>{draft.effects[key]=type==="checkbox"?input.checked:type==="number"?(input.value===""?NaN:Number(input.value)):input.value;dirty=true;scheduleSave(type==="checkbox"||type==="select")};input.onchange=flushDraft;input.onblur=flushDraft;input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();flushDraft()}};effects.append(wrap);return input};
  ef("Aura sustentada","sustained","checkbox");ef("PM por turno","sustainCost","number");ef("Bônus de Defesa","defense","number");ef("Cura no início do turno do portador","healing","number");ef("Afeta","targets","select",["allies","enemies","all"]);ef("Inclui também o portador","self","checkbox");
  effects.append(elem("small","hint","Alcance: se qualquer parte da área ocupada pelo token tocar a aura, o alvo está no alcance. Aliados e inimigos seguem o lado do token, independente de atributos públicos. Vale o maior bônus recebido até reiniciar o combate."));panel.append(effects);
 }
 const foot=elem("div","foot");foot.append(button("★ Guardar predefinição",()=>{const data=sanitizeAura(draft);if(!data){note("Preencha os dados antes de guardar.",true);return}const {id,...p}=data;saved=[...saved.filter(a=>a.name!==p.name),p].slice(-16);persistPresets();render();note("Predefinição guardada neste navegador.")},"small"));
 if(all.some(a=>a.id===draft.id))foot.append(button("Remover",()=>send("delete"),"danger small"));panel.append(foot);root.append(panel,status);updateDistance();updatePreview()
}
async function load(){
 const epoch=++loadEpoch;++selectionEpoch;
 if(!await OBR.scene.isReady()){if(epoch===loadEpoch)root.textContent="Abra uma cena.";return}
 const [items,selection,scale]=await Promise.all([OBR.scene.items.getItems(),OBR.player.getSelection(),OBR.scene.grid.getScale().catch(()=>null)]);
 if(epoch!==loadEpoch)return;const resolved=await resolveSelection(OBR,selection||[],items);if(epoch!==loadEpoch)return;tokens=items;const t=resolved.find(id=>canEditToken(tokens.find(x=>x.id===id)));if(t)tokenId=t;
 grid=scale;draft=list()[0]||null;selected=draft?.id||"";draftBase=draft?sanitizeAura(draft):null;dirty=false;clearTimeout(saveTimer);pending.clear();render()
}
if(OBR.isAvailable)OBR.onReady(async()=>{
 actor={id:await OBR.player.getId(),role:await OBR.player.getRole()};loadPresets();await load();
 OBR.scene.items.onChange(items=>{
  tokens=items;if(ack())return;
  const side=root.querySelector("#allegiance");if(side&&side!==document.activeElement)side.value=readAllegiance(getToken());
  // Position/rotation/scale changes do not alter the editor's form. Preserve
  // focus, scroll and typed values on unrelated scene events.
  if(!canEditToken(getToken())){render();return}
  const next=fingerprint();if(next===renderedFingerprint||dirty||pending.has(saveKey(tokenId,selected)))return;
  const a=list().find(a=>a.id===selected)||list()[0];draft=a?{...a,effects:{...DEFAULT_EFFECTS,...a.effects}}:null;selected=draft?.id||"";draftBase=draft?sanitizeAura(draft):null;render()
 });
 OBR.scene.grid.onChange(async()=>{const epoch=loadEpoch,scale=await OBR.scene.grid.getScale().catch(()=>null);if(epoch===loadEpoch){grid=scale;updateDistance()}});
 OBR.player.onChange(async player=>{const stamp=++selectionEpoch,nextRole=player.role||actor.role,nextId=player.id||actor.id,changed=nextRole!==actor.role||nextId!==actor.id;actor={id:nextId,role:nextRole};if(changed){loadPresets();load().catch(console.error);return}try{const resolved=await resolveSelection(OBR,player.selection||[],tokens);if(stamp!==selectionEpoch)return;const t=resolved.find(id=>canEditToken(tokens.find(x=>x.id===id)));if(t&&t!==tokenId)chooseToken(t)}catch(e){console.warn("Falha ao resolver seleção de aura.",e)}});
 OBR.scene.onReadyChange(()=>load())
});else root.textContent="Abra a extensão no Owlbear Rodeo.";
