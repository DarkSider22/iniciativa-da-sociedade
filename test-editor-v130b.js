import {O as OBR,M as NS,p as tokenName,e as isToken,n as readInitiative} from "./stats-v120.js";
import {TEST_KEY,readCounterState,countersFor,progressLabel,cleanCounter} from "./extended-tests-v130b.js";
const root=document.querySelector("#app"),isModal=new URLSearchParams(location.search).has("modal");
let gm=false,tokens=[],state=readCounterState(null),round=1,tokenId="",selected="",draft=null,dirty=false,pending=null;
const el=(tag,cls="",txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
function btn(txt,action,cls=""){const b=el("button",cls,txt);b.type="button";b.onclick=action;return b}
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const list=()=>countersFor(state,tokenId);
function note(text,error=false){const n=document.querySelector("#status");if(n){n.textContent=text;n.classList.toggle("error",error)}}
function edit(counter){selected=counter?.id||"";draft=counter?{...counter}:null;dirty=false;render()}
function selectToken(id){tokenId=id;edit(list()[0]||null)}
function add(){if(list().length>=12){note("Limite de 12 contadores neste token.",true);return}draft={id:uuid(),name:"Teste estendido",success:0,failure:0,target:null,failTarget:null,visibility:"gm",marker:true,marked:false,lastRound:null};selected=draft.id;dirty=true;render()}
function ack(){if(!pending)return false;const found=countersFor(state,pending.tokenId).find(c=>c.id===pending.counterId);const ok=pending.mode==="remove"?!found:pending.mode==="mark"?found?.marked===pending.marked:pending.mode==="reset"?found?.success===0&&found?.failure===0&&!found?.marked:pending.mode==="save"?found&&Object.keys(pending.counter).filter(k=>!["marked","lastRound"].includes(k)).every(k=>found[k]===pending.counter[k]):false;
 if(!ok)return false;const mode=pending.mode;pending=null;if(mode==="mark"&&dirty){render();note("Marcação atualizada.");return true}dirty=false;if(mode==="remove")edit(list()[0]||null);else if(found?.id===selected)edit(found);else render();note(mode==="mark"?"Marcação atualizada.":mode==="remove"?"Contador removido.":"Contador atualizado.");return true}
async function send(mode,data){
 if(!gm||!isToken(tokens.find(t=>t.id===tokenId))||pending)return;
 const cmd={op:"extended-test",ids:[tokenId],mode,...data};const id=data.counterId||data.counter?.id;pending={tokenId,counterId:id,mode,...data};note("Sincronizando…");try{await OBR.broadcast.sendMessage(NS+"/command",cmd,{destination:"ALL"});setTimeout(()=>{if(pending?.counterId===id&&pending?.mode===mode){pending=null;render();note("Não foi possível confirmar a alteração.",true)}},4000)}catch{pending=null;render();note("Falha ao enviar alteração.",true)}
}
function inputField(form,title,key,kind,optional=false){
 const wrap=el("label","field"),caption=el("span","caption",title),input=el("input");input.type=kind;input.name=key;input.setAttribute("aria-label",title);
 if(kind==="number"){input.min=optional?"1":"0";input.max="9999";input.step="1";input.placeholder=optional?"Sem meta":"0"}
 if(kind==="checkbox")input.checked=draft[key];else input.value=draft[key]??"";
 input.oninput=()=>{draft[key]=kind==="number"?input.value===""&&optional?null:Number(input.value):kind==="checkbox"?input.checked:input.value;dirty=true};
 wrap.append(caption);
 if(kind==="number"&&!optional){const group=el("div","stepper");group.append(btn("−",()=>{draft[key]=Math.max(0,Number(draft[key]||0)-1);input.value=draft[key];dirty=true},"small"),input,btn("+",()=>{draft[key]=Math.min(9999,Number(draft[key]||0)+1);input.value=draft[key];dirty=true},"small"));wrap.append(group)}else wrap.append(input);
 form.append(wrap);
}
function render(){
 root.replaceChildren();if(!gm){root.append(el("p","empty","Apenas o narrador pode alterar os testes estendidos."));return}
 const header=el("header","head"),brand=el("div");brand.append(el("small","overline","CASTELO CELESTE"),el("h1","","Testes estendidos"));header.append(brand);if(isModal)header.append(btn("×",()=>OBR.modal.close(NS+"/test-modal"),"close"));root.append(header,el("p","tip","Rodada "+round+" · marque ✓ para somar 1 sucesso quando a rodada avançar."));
 const available=tokens.filter(isToken).sort((a,b)=>tokenName(a).localeCompare(tokenName(b),"pt-BR"));if(!available.length){root.append(el("p","empty","Nenhum token na cena."));return}
 if(!available.some(t=>t.id===tokenId)){tokenId=available[0].id;draft=list()[0]||null;selected=draft?.id||"";dirty=false}
 const choose=el("select","token-select");choose.setAttribute("aria-label","Token para testes estendidos");for(const t of available){const option=el("option","",tokenName(t));option.value=t.id;choose.append(option)}choose.value=tokenId;choose.onchange=()=>selectToken(choose.value);root.append(choose);
 const head=el("div","list-head");head.append(el("strong","",list().length+"/12 contadores"),btn("+ Novo",add,"primary small"));root.append(head);
 const cards=el("div","cards");for(const c of list()){const row=el("div",c.id===selected?"card active":"card");const mark=el("input");mark.type="checkbox";mark.checked=c.marked;mark.disabled=!!pending;mark.setAttribute("aria-label","Marcar sucesso no fim da rodada: "+c.name);mark.onchange=()=>send("mark",{counterId:c.id,marked:mark.checked});const cardButton=btn(c.name,()=>edit(c),"card-name");cardButton.setAttribute("aria-label","Editar contador "+c.name);const progress=el("strong",c.marked?"progress marked":"progress",progressLabel(c));row.append(mark,cardButton,progress);cards.append(row)}
 if(!list().length)cards.append(el("p","empty","Nenhum teste estendido neste token."));root.append(cards);
 const status=el("p","status");status.id="status";if(!draft){root.append(el("p","tip","Crie um contador para marcar sucessos."),status);return}
 const panel=el("section","editor"),form=el("div","form");inputField(form,"Nome","name","text");inputField(form,"Sucessos","success","number");inputField(form,"Meta de sucessos (opcional)","target","number",true);inputField(form,"Falhas","failure","number");inputField(form,"Limite de falhas (opcional)","failTarget","number",true);
 const vis=el("label","field"),v=el("select");v.setAttribute("aria-label","Visibilidade do marcador");for(const[k,txt]of [["gm","Só mestre"],["all","Todos"]]){const option=el("option","",txt);option.value=k;v.append(option)}v.value=draft.visibility;v.onchange=()=>{draft.visibility=v.value;dirty=true};vis.append(el("span","caption","Visibilidade do marcador"),v);form.append(vis);inputField(form,"Mostrar contador no token","marker","checkbox");panel.append(form);
 const foot=el("div","foot");const save=btn("Salvar contador",()=>{const clean=cleanCounter(draft);if(!clean){note("Preencha nome, valores e metas válidas.",true);return}send("save",{counter:clean})},"primary");save.disabled=!!pending;foot.append(save);
 if(list().some(c=>c.id===draft.id)){foot.append(btn("Zerar",()=>send("reset",{counterId:draft.id}),"small"),btn("Remover",()=>send("remove",{counterId:draft.id}),"danger small"))}panel.append(foot);root.append(panel,status)
}
function onMetadata(meta){state=readCounterState(meta[TEST_KEY]);round=readInitiative(meta[NS]).round;if(ack())return;if(!dirty){const found=list().find(c=>c.id===selected)||list()[0];draft=found?{...found}:null;selected=draft?.id||""}render()}
async function load(){if(!await OBR.scene.isReady()){root.textContent="Abra uma cena.";return}const [items,meta,selection]=await Promise.all([OBR.scene.items.getItems(),OBR.scene.getMetadata(),OBR.player.getSelection()]);tokens=items;state=readCounterState(meta[TEST_KEY]);round=readInitiative(meta[NS]).round;tokenId=selection?.find(id=>isToken(tokens.find(t=>t.id===id)))||tokens.find(isToken)?.id||"";draft=list()[0]||null;selected=draft?.id||"";dirty=false;render()}
if(OBR.isAvailable)OBR.onReady(async()=>{gm=await OBR.player.getRole()==="GM";await load();OBR.scene.onMetadataChange(onMetadata);OBR.scene.items.onChange(items=>{tokens=items;render()});OBR.scene.onReadyChange(()=>load());OBR.player.onChange(p=>{gm=p.role==="GM";render()})});else root.textContent="Abra no Owlbear Rodeo.";