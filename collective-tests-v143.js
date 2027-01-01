// GM-controlled extended test, individual by default; independent collective total.
export const COLLECTIVE_KEY="br.sociedade.iniciativa.v1/collective-tests-v1";
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999;
const validRound=n=>Number.isSafeInteger(n)&&n>=1;
const tokenIds=(initiative,items)=>new Set(items.filter(t=>t?.type==="IMAGE"&&["CHARACTER","MOUNT","PROP"].includes(t.layer)&&Object.hasOwn(initiative?.entries||{},t.id)).map(t=>t.id));

export function readCollective(raw){
 const round=validRound(raw?.markedRound)?raw.markedRound:null;
 const marks=round&&Array.isArray(raw?.marks)?[...new Set(raw.marks.filter(id=>typeof id==="string"&&id.length>0&&id.length<=128))]:[];
 const individuals=Object.fromEntries(Object.entries(raw?.individuals||{}).filter(([id,n])=>id.length>0&&id.length<=128&&validCount(n)));
 // Preserve previous collective total and any pending legacy collective marks.
 const scope=raw?.scope==="collective"?"collective":raw?.scope==="individual"?"individual":raw?.version===1&&raw?.enabled===true&&marks.length?"collective":"individual";
 return {version:2,enabled:raw?.enabled===true,scope,success:validCount(raw?.success)?raw?.success:0,individuals,markedRound:round,marks:raw?.enabled===true?marks:[]};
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
 if(cmd.mode==="scope"&&["individual","collective"].includes(cmd.scope))return state.scope===cmd.scope?null:{...state,scope:cmd.scope};
 if(cmd.mode==="reset")return state.scope==="collective"?{...state,success:0,markedRound:null,marks:[]}:{...state,individuals:{},markedRound:null,marks:[]};
 if(cmd.mode==="delta"&&[-1,1].includes(cmd.amount)){
   if(state.scope==="collective"){if(cmd.id!==undefined)return null;return {...state,success:Math.max(0,Math.min(9999,state.success+cmd.amount))};}
   if(typeof cmd.id!=="string"||!tokenIds(initiative,items).has(cmd.id))return null;
   const prior=Object.hasOwn(state.individuals,cmd.id)?state.individuals[cmd.id]:0;
   return {...state,individuals:{...state.individuals,[cmd.id]:Math.max(0,Math.min(9999,prior+cmd.amount))}};
 }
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
  const ids=markedIds(state,before,items);
  if(!ids.length&&!state.marks.length)return null;
  const clear={...state,markedRound:null,marks:[]};
  if(state.scope==="collective")return {...clear,success:Math.min(9999,state.success+ids.length)};
  const individuals={...state.individuals};
  for(const id of ids)individuals[id]=Math.min(9999,(Object.hasOwn(individuals,id)?individuals[id]:0)+1);
  return {...clear,individuals};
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
 const panel=elem("section","collective-panel"),head=elem("div","collective-head"),toggleLabel=elem("label","collective-toggle"),toggle=elem("input");toggle.type="checkbox";toggle.setAttribute("role","switch");toggle.setAttribute("aria-label","Ativar perigo complexo");toggleLabel.append(toggle,elem("span","","Perigo complexo"));head.append(toggleLabel);
 const scopeLabel=elem("label","collective-toggle scope-toggle"),scope=elem("input");scope.type="checkbox";scope.setAttribute("role","switch");scope.setAttribute("aria-label","Sucessos coletivos");scopeLabel.append(scope,elem("span","","Coletivo"));head.append(scopeLabel);panel.append(head);
 const details=elem("div","collective-details"),counter=elem("strong","collective-count"),pending=elem("small","collective-pending"),controls=elem("div","collective-controls");
 const button=(label,title,fn)=>{const b=elem("button","",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b};
 let currentScope="individual";
 const minus=button("−","Subtrair 1 sucesso",()=>send({op:"collective-test",mode:"delta",amount:-1})),plus=button("+","Adicionar 1 sucesso",()=>send({op:"collective-test",mode:"delta",amount:1})),reset=button("Zerar","Zerar sucessos do modo atual",()=>{if(confirm("Zerar sucessos e marcações do modo "+(currentScope==="collective"?"coletivo":"individual")+"?"))send({op:"collective-test",mode:"reset"})});
 controls.append(minus,counter,plus,reset);details.append(controls,pending);panel.append(details);
 toggle.onchange=()=>{send({op:"collective-test",mode:"toggle",enabled:toggle.checked});toggle.disabled=true;setTimeout(()=>toggle.disabled=false,500)};
 scope.onchange=()=>{send({op:"collective-test",mode:"scope",scope:scope.checked?"collective":"individual"});scope.disabled=true;setTimeout(()=>scope.disabled=false,500)};
 return{panel,update(state,initiative,items,gm,ready){panel.hidden=!gm||!ready;toggle.checked=state.enabled;scopeLabel.hidden=!state.enabled;details.hidden=!state.enabled;currentScope=state.scope;const collective=state.scope==="collective";scope.checked=collective;counter.textContent=collective?state.success+" sucesso"+(state.success===1?"":"s"):"Individual";minus.hidden=plus.hidden=!collective;const n=markedIds(state,initiative,items).length;pending.textContent=n+" marcado"+(n===1?"":"s")+(collective?" • +"+n+" ao fim da rodada":" • +1 por token marcado ao fim da rodada");minus.disabled=state.success===0;plus.disabled=state.success>=9999}};
}
export function createCollectiveMark(id,send,getRound){
 const wrap=elem("div","collective-mark"),input=elem("input");input.type="checkbox";input.setAttribute("aria-label","Marcar sucesso do perigo complexo");input.title="Marcar sucesso para somar ao fim da rodada";wrap.append(input);
 const individual=elem("div","individual-counter"),count=elem("strong","individual-count","0");
 const adjust=(sign,label)=>{const b=elem("button","",label);b.type="button";b.onclick=()=>send({op:"collective-test",mode:"delta",id,amount:sign});return b};
 const minus=adjust(-1,"−"),plus=adjust(1,"+");individual.append(minus,count,plus);wrap.append(individual);
 input.onchange=()=>{const marked=input.checked;send({op:"collective-test",mode:"mark",id,marked,round:getRound()});input.disabled=true;setTimeout(()=>input.disabled=false,350)};
 return{wrap,input,update(state,marked,name,gm){wrap.hidden=!gm||!state.enabled;input.checked=marked;input.setAttribute("aria-label","Marcar sucesso: "+name);individual.hidden=state.scope!=="individual";const val=Object.hasOwn(state.individuals,id)?state.individuals[id]:0;count.textContent=String(val);count.title=val+" sucesso"+(val===1?"":"s")+" — "+name;minus.disabled=val===0;plus.disabled=val===9999;minus.setAttribute("aria-label","Subtrair 1 sucesso: "+name);plus.setAttribute("aria-label","Adicionar 1 sucesso: "+name)}};
}
