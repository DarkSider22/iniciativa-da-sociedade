// Temporary hiding for the native Owlbear insertion wizard. All writers must
// run in the existing authenticated leader queue. The SDK detects insertion
// after it happened; this is not a pre-insertion secrecy guarantee.
import {COPY_SOURCE_KEY} from "./token-copy-stats-v144c.js";
import {STEALTH_KEY,STEALTH_NATIVE_KEY,STEALTH_PROXY_KEY,readStealth} from "./stealth-core-v149.js";
export const STAGING_KEY="br.sociedade.iniciativa.v1/quick-setup-staging-v1";
const SETUP_KEY="br.sociedade.iniciativa.v1/quick-setup-v1";
const string=v=>typeof v==="string"&&v.length>0;
const valid=m=>m&&string(m.sourceId)&&string(m.ownerId)&&string(m.revision)&&["GM","PLAYER"].includes(m.ownerRole)&&typeof m.initialVisible==="boolean"&&typeof m.desiredVisible==="boolean"&&Number.isSafeInteger(m.expires);
const marker=item=>valid(item?.metadata?.[STAGING_KEY])?item.metadata[STAGING_KEY]:null;
export function readStaging(item){const m=marker(item);return m&&m.sourceId===item.id&&m.ownerId===item.createdUserId?m:null}
export function setupVisibleToken(item){
 const m=readStaging(item);
 return m?{...item,visible:m.initialVisible}:item;
}
export function canActOnStage(item,actor){
 const m=readStaging(item);
 return !!m&&actor?.id===m.ownerId&&actor.role===m.ownerRole&&(actor.role==="GM"||m.initialVisible);
}
const eligibleBase=item=>item?.type==="IMAGE"&&["CHARACTER","MOUNT"].includes(item.layer)&&string(item.id)&&string(item.createdUserId)&&!item.metadata?.[SETUP_KEY]&&!item.metadata?.[STAGING_KEY]&&!item.metadata?.[STEALTH_PROXY_KEY]&&!item.metadata?.[STEALTH_NATIVE_KEY]&&readStealth(item).stealth===null&&!(string(item.metadata?.[COPY_SOURCE_KEY])&&item.metadata[COPY_SOURCE_KEY]!==item.id);
const eligibleActor=(item,actor)=>item?.createdUserId===actor?.id&&(actor?.role==="GM"||(actor?.role==="PLAYER"&&item.visible!==false));
const same=(a,b)=>!!a&&!!b&&a.sourceId===b.sourceId&&a.ownerId===b.ownerId&&a.ownerRole===b.ownerRole&&a.revision===b.revision&&a.initialVisible===b.initialVisible&&a.desiredVisible===b.desiredVisible&&a.expires===b.expires;
export function createQuickSetupStaging(OBR,{eligible=()=>true,ttlMs=15*60*1000,now=Date.now,unique=()=>crypto.randomUUID()}={}){
 const available=item=>eligibleBase(item)&&eligible(item);
 const live=m=>m&&m.expires>now();
 const fetchOne=async id=>(await OBR.scene.items.getItems([id]))[0];
 // `still` is a synchronous generation AND authenticated-leader/unexpired
 // authority guard supplied by the caller. Recheck after reads and in drafts.
 async function stage(item,actor,still=()=>false){
  if(!still()||!(canActOnStage(item,actor)||available(item)&&eligibleActor(item,actor)))return false;
  const id=item.id,fresh=await fetchOne(id);
  if(!still())return false;
  if(canActOnStage(fresh,actor))return !!live(readStaging(fresh))&&fresh.visible===false;
  if(!available(fresh)||!eligibleActor(fresh,actor))return false;
  let applied=false;
  await OBR.scene.items.updateItems([id],drafts=>{
   const t=drafts[0];if(!still()||!available(t)||!eligibleActor(t,actor))return;
   const initialVisible=t.visible!==false;
   t.metadata??={};
   t.metadata[STAGING_KEY]={sourceId:id,ownerId:actor.id,ownerRole:actor.role,initialVisible,desiredVisible:initialVisible,expires:Math.floor(now()+ttlMs),revision:unique()};
   t.visible=false;applied=true;
  });return applied;
 }
 async function setDesired(id,actor,hidden,still=()=>false){
  if(!still()||actor?.role!=="GM"||typeof hidden!=="boolean")return false;
  const t=await fetchOne(id),m=readStaging(t);
  if(!still()||!live(m)||!canActOnStage(t,actor)||t.visible!==false)return false;
  if(m.desiredVisible===!hidden)return true;
  let applied=false;
  await OBR.scene.items.updateItems([id],drafts=>{
   const item=drafts[0],current=readStaging(item);
   if(!still()||!live(current)||!same(m,current)||!canActOnStage(item,actor)||item.visible!==false)return;
   item.metadata[STAGING_KEY]={...current,desiredVisible:!hidden};applied=true;
  });return applied;
 }
 // A supplied numeric stealth value is initialized atomically with the
 // desired native-eye state, without a transient public original.
 async function release(id,actor,{complete=false,stealth=null,still=()=>false,onReleaseDraft=null}={}){
  if(!still()||typeof complete!=="boolean"||(stealth!==null&&(!complete||!Number.isSafeInteger(stealth))))return false;
  const item=await fetchOne(id),m=readStaging(item);
  if(!still()||!canActOnStage(item,actor)||!live(m))return false;
  let applied=false;
  await OBR.scene.items.updateItems([id],drafts=>{
   const t=drafts[0],current=readStaging(t);
   if(!still()||!live(current)||!same(m,current)||!canActOnStage(t,actor)||t.metadata?.[STEALTH_NATIVE_KEY]||readStealth(t).stealth!==null)return;
   // Manual native reveal is an explicit out-of-band intervention: don't
   // silently hide it again on skip/cancel. A completed wizard owns its
   // declared desired setting (and optional stealth).
   if(complete||t.visible===false)t.visible=current.desiredVisible;
   if(stealth!==null){
    const old=readStealth(t);
    t.metadata[STEALTH_KEY]={...old,stealth};
    t.metadata[STEALTH_NATIVE_KEY]={sourceId:id,manualVisible:current.desiredVisible,revision:unique()};
    t.visible=false;
   }
   delete t.metadata[STAGING_KEY];
   onReleaseDraft?.(t,current);
   applied=true;
  });return applied;
 }
 // Execute on a local leader reset/handoff, periodically, and when party
 // membership changes. Recover expired/disconnected markers in batches.
 // An inherited marker on a clone is never a wizard request.
 async function recover({actors=[],still=()=>false,all=false}={}){
  if(!still())return 0;
  const items=await OBR.scene.items.getItems(),time=now(),connected=new Set(actors.map(a=>a.id+"\0"+a.role));
  if(!still())return 0;
  const plans=new Map();
  for(const t of items){
   const m=marker(t);if(!m)continue;
   const inherited=m.sourceId!==t.id||m.ownerId!==t.createdUserId;
   if(inherited||all||m.expires<=time||!connected.has(m.ownerId+"\0"+m.ownerRole)||t.visible!==false)plans.set(t.id,m);
  }
  if(!plans.size)return 0;
  let applied=0;
  await OBR.scene.items.updateItems([...plans.keys()],drafts=>{
   for(const t of drafts){
    const m=marker(t);
    if(!still()||!same(plans.get(t.id),m))continue;
    // Existing stealth/native control always owns visibility. In other
    // cases a native reveal is preserved and a staged hidden item resumes
    // the explicit desired visibility, not an unconditional visible state.
    if(t.visible===false&&!t.metadata?.[STEALTH_NATIVE_KEY]&&readStealth(t).stealth===null)t.visible=m.desiredVisible;
    delete t.metadata[STAGING_KEY];
    if(m.sourceId===t.id&&m.ownerId===t.createdUserId)t.metadata[SETUP_KEY]=t.id;
    applied++;
   }
  });return applied;
 }
 return {stage,setDesired,release,recover};
}
