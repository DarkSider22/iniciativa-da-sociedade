// A single GM-controlled extended test for the current scene.
export const COLLECTIVE_KEY="br.sociedade.iniciativa.v1/collective-tests-v1";
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999;
const validRound=n=>Number.isSafeInteger(n)&&n>=1;
const tokenIds=(initiative,items)=>new Set(items.filter(t=>t?.type==="IMAGE"&&["CHARACTER","MOUNT","PROP"].includes(t.layer)&&Object.hasOwn(initiative?.entries||{},t.id)).map(t=>t.id));

export function readCollective(raw){
 const round=validRound(raw?.markedRound)?raw.markedRound:null;
 const marks=round&&Array.isArray(raw?.marks)?[...new Set(raw.marks.filter(id=>typeof id==="string"&&id.length>0&&id.length<=128))]:[];
 return {version:1,enabled:raw?.enabled===true,success:validCount(raw?.success)?raw?.success:0,markedRound:round,marks:raw?.enabled===true?marks:[]};
}
export function markedIds(state,initiative,items){
 if(!state.enabled||state.markedRound!==initiative?.round)return [];
 const valid=tokenIds(initiative,items);
 return state.marks.filter(id=>valid.has(id));
}
export function applyCollectiveCommand(raw,initiative,items,actor,cmd){
 if(actor?.role!=="GM"||cmd?.op!=="collective-test")return null;
 const state=readCollective(raw),round=initiative?.round;
 if(cmd.mode==="toggle"&&typeof cmd.enabled==="boolean"){
  if(state.enabled===cmd.enabled)return null;
  return {...state,enabled:cmd.enabled,markedRound:null,marks:[]};
 }
 if(!state.enabled)return null;
 if(cmd.mode==="reset")return {...state,success:0,markedRound:null,marks:[]};
 if(cmd.mode==="delta"&&[-1,1].includes(cmd.amount))return {...state,success:Math.max(0,Math.min(9999,state.success+cmd.amount))};
 if(cmd.mode!=="mark"||!validRound(round)||typeof cmd.id!=="string"||typeof cmd.marked!=="boolean"||!tokenIds(initiative,items).has(cmd.id))return null;
 // Ignore a delayed event from a prior round, including on navigation between turns.
 if(cmd.round!==round)return null;
 const marks=new Set(markedIds(state,initiative,items));
 cmd.marked?marks.add(cmd.id):marks.delete(cmd.id);
 return {...state,markedRound:round,marks:[...marks]};
}
export function reconcileCollective(raw,items,before,after,cmd){
 const state=readCollective(raw);
 if(!state.enabled)return null;
 if(cmd?.op==="advance"&&cmd.direction===1&&after.round>before.round){
  const successes=markedIds(state,before,items).length;
  if(!successes&&!state.marks.length)return null;
  return {...state,success:Math.min(9999,state.success+successes),markedRound:null,marks:[]};
 }
 // A reset, clear, or backward round change must never move pending marks to a different round.
 if(["reset","clear"].includes(cmd?.op)||before.round!==after.round){
  return state.marks.length?{...state,markedRound:null,marks:[]}:null;
 }
 const marks=markedIds(state,after,items);
 return marks.length!==state.marks.length?{...state,marks,markedRound:marks.length?state.markedRound:null}:null;
}
const elem=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
export function createCollectivePanel(send){
 const panel=elem("section","collective-panel"),head=elem("div","collective-head"),toggleLabel=elem("label","collective-toggle"),toggle=elem("input");toggle.type="checkbox";toggle.setAttribute("role","switch");toggle.setAttribute("aria-label","Ativar perigo complexo");toggleLabel.append(toggle,elem("span","","Perigo complexo"));head.append(toggleLabel);panel.append(head);
 const details=elem("div","collective-details"),counter=elem("strong","collective-count"),pending=elem("small","collective-pending"),controls=elem("div","collective-controls");
 const button=(label,title,fn)=>{const b=elem("button","",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b};
 const minus=button("−","Subtrair 1 sucesso",()=>send({op:"collective-test",mode:"delta",amount:-1})),plus=button("+","Adicionar 1 sucesso",()=>send({op:"collective-test",mode:"delta",amount:1})),reset=button("Zerar","Zerar o teste coletivo",()=>{if(confirm("Zerar sucessos e marcações do perigo complexo?"))send({op:"collective-test",mode:"reset"})});
 controls.append(minus,counter,plus,reset);details.append(controls,pending);panel.append(details);
 toggle.onchange=()=>{send({op:"collective-test",mode:"toggle",enabled:toggle.checked});toggle.disabled=true;setTimeout(()=>toggle.disabled=false,500)};
 return{panel,update(state,initiative,items,gm,ready){panel.hidden=!gm||!ready;toggle.checked=state.enabled;details.hidden=!state.enabled;counter.textContent=state.success+" sucesso"+(state.success===1?"":"s");const n=markedIds(state,initiative,items).length;pending.textContent=n+" marcado"+(n===1?"":"s")+" • +"+n+" ao fim da rodada";minus.disabled=state.success===0;plus.disabled=state.success>=9999}};
}
export function createCollectiveMark(id,send,getRound){
 const wrap=elem("label","collective-mark"),input=elem("input");input.type="checkbox";input.setAttribute("aria-label","Marcar sucesso do perigo complexo");wrap.title="Marcar sucesso para somar ao fim da rodada";wrap.append(input);
 input.onchange=()=>{const marked=input.checked;send({op:"collective-test",mode:"mark",id,marked,round:getRound()});input.disabled=true;setTimeout(()=>input.disabled=false,350)};
 return{wrap,input};
}
