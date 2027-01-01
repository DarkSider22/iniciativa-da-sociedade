// Keep input edits local until blur/Enter. Clear the dirty flag before sending,
// so Enter followed by blur or repeated blur cannot double-apply a delta.
export function bindStatAutosave(input,key,commit,parse,onError=()=>{}){
 input.dataset.confirmed=input.value;
 input.onfocus=()=>input.select();
 input.oninput=()=>{input.dataset.dirty="1"};
 function save(){
  if(input.dataset.dirty!=="1")return;
  let value;
  try{
   value=parse(input.value);
   if((key.endsWith("Max")||key==="rd")&&typeof value==="number"&&value<0)throw Error("Máximos e RD não podem ser negativos.");
  }catch(err){onError(err.message);return}
  // No automatic retries: a transport can fail after delivery.
  input.dataset.dirty="0";
  input.dataset.pending="1";
  try{Promise.resolve(commit({[key]:value})).catch(err=>{input.dataset.pending="0";onError(err?.message||"Falha ao sincronizar. Confira antes de repetir.")})}
  catch(err){input.dataset.pending="0";onError(err?.message||"Falha ao sincronizar. Confira antes de repetir.")}
 }
 input.onblur=save;
 input.onkeydown=event=>{
  if(event.key==="Enter"){event.preventDefault();save();input.blur()}
  else if(event.key==="Escape"){event.preventDefault();input.dataset.dirty="0";input.value=input.dataset.confirmed||"";input.blur()}
 };
 return save;
}
export function syncStatField(input,value,{settled=false}={}){
 const next=value==null?"":String(value),old=input.dataset.confirmed;
 input.dataset.confirmed=next;
 if(old!==next||settled)input.dataset.pending="0";
 if(input.dataset.dirty!=="1"&&input.dataset.pending!=="1"&&input!==input.ownerDocument.activeElement)input.value=next;
}
export function editIsPending(input){return input.dataset.dirty==="1"||input.dataset.pending==="1"}
