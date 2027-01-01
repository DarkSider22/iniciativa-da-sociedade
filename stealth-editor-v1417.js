import {readStealth,parseStealthInput,logicalVisible,isManaged} from "./stealth-core-v1417.js";
import {bindStatAutosave,syncStatField} from "./stat-autosave-v143.js";
// Shared by the native context-menu editor and initiative side panel.
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
export const MAP_LIMITATION="Durante a furtividade, a imagem nativa fica invisível; as réplicas autorizadas preservam a aparência. Limpar restaura o original.";
export function createStealthFields(token,commit,onError,{gm=false}={}){
 const root=node("section","stealth-fields"),row=node("div","stealth-grid"),fields={},initial=readStealth(token);
 for(const [key,title,placeholder] of [["perception","Percepção","—"],["stealth","Furtividade","Inativa"]]){
  const label=node("label","stealth-field",title),i=node("input");i.type="text";i.inputMode="text";i.placeholder=placeholder;i.value=initial[key]??"";i.setAttribute("aria-label",title);
  bindStatAutosave(i,key,commit,parseStealthInput,onError);label.append(i);row.append(label);fields[key]=i;
 }
 let managed=isManaged(token);
 function checkbox(title,initialValue,patchFor,canSend=()=>true){
  const field=node("input");field.type="checkbox";field.checked=initialValue;field.setAttribute("aria-label",title);
  const wrap=node("label","stealth-toggle");wrap.append(field,node("span","",title));
  let pending=false,confirmed=initialValue,sequence=0;
  field.onchange=async()=>{
   if(!canSend()){field.checked=confirmed;return}
   const current=++sequence;pending=true;
   try{await commit(patchFor(field.checked))}catch(e){
    if(current===sequence){pending=false;field.checked=confirmed}
    onError(e?.message||"Falha ao sincronizar.")
   }
  };
  function sync(value,settled=false){
   confirmed=value;
   if(value===field.checked||settled)pending=false;
   if(!pending&&(settled||document.activeElement!==field))field.checked=value;
  }
  return {wrap,sync};
 }
 const ally=checkbox("Aliados veem",initial.alliesSee,checked=>({alliesSee:checked}));
 const blind=checkbox("Percepção às cegas",initial.blindSight,checked=>({blindSight:checked}));
 const rangeLabel=node("label","stealth-field","Alcance às cegas (m)"),range=node("input");range.type="text";range.inputMode="decimal";range.value=String(initial.blindRange);range.setAttribute("aria-label","Alcance às cegas (m)");
 bindStatAutosave(range,"blindRange",commit,text=>{const v=String(text).trim().replace(",",".");const n=Number(v);if(!v||!Number.isFinite(n)||n<0||n>100000)throw Error("Informe um alcance em metros (0 ou mais).");return n},onError);
 rangeLabel.append(range);fields.blindRange=range;
 root.append(row,ally.wrap,blind.wrap,rangeLabel);
 // Only the GM can set the saved manual eye state. A player must not be
 // able to hide their own token and lose the native recovery control.
 const manual=gm?checkbox("Ocultar manualmente",!logicalVisible(token),checked=>({manualVisible:!checked}),()=>managed):null;
 if(manual){manual.wrap.hidden=!managed;root.append(manual.wrap)}
 const hint=node("p","stealth-hint","Furtividade em branco desativa. "+MAP_LIMITATION);root.append(hint);
 return {root,sync(item,settled=false){
  const info=readStealth(item);managed=isManaged(item);
  for(const [k,i] of Object.entries(fields))syncStatField(i,info[k],{settled});
  ally.sync(info.alliesSee,settled);blind.sync(info.blindSight,settled);
  if(manual){manual.wrap.hidden=!managed;manual.sync(!logicalVisible(item),settled)}
 }};
}
