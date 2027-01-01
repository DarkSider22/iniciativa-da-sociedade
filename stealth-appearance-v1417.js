// Transparent native anchor. Never delete, move, resize or change an asset in
// the asset manager. Preserve the exact scene item image/text/hit state in its
// metadata so the same native ID, geometry, attachments and stats survive.
import {M as NS} from "./stats-v120.js";
export const APPEARANCE_KEY=NS+"/stealth-appearance-v1";
export const BLANK_URL="https://darksider22.github.io/iniciativa-da-sociedade/cc-transparent-v1417.png";
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const validImage=i=>i&&typeof i.url==="string"&&i.url!==BLANK_URL&&Number.isFinite(i.width)&&i.width>0&&Number.isFinite(i.height)&&i.height>0;
export const savedAppearance=t=>{const b=t?.metadata?.[APPEARANCE_KEY];return b&&typeof b.sourceId==="string"&&validImage(b.image)&&typeof b.disableHit==="boolean"?b:null};
const isBlank=t=>t?.image?.url===BLANK_URL;
const hasText=t=>!!(t?.text?.plainText||JSON.stringify(t?.text?.richText||[]).match(/"text":"[^"]+/));
export function visualToken(t){
 const b=savedAppearance(t);if(!b||!isBlank(t))return t;
 return {...t,image:{...b.image,width:t.image.width,height:t.image.height},text:b.text??t.text,disableHit:b.disableHit};
}
export function appearanceNeedsRepair(t,active){
 const b=savedAppearance(t);
 if(!active)return !!b;
 if(!b)return validImage(t?.image);
 return !isBlank(t)||b.sourceId!==t.id||t.disableHit!==true||hasText(t);
}
export function maskAppearance(t){
 if(!t||t.type!=="IMAGE")return false;
 let b=savedAppearance(t);
 if(!b&&!validImage(t.image))return false;
 if(!b)b={sourceId:t.id,image:clone(t.image),text:clone(t.text)??null,disableHit:t.disableHit===true};
 else{
  b=clone(b);b.sourceId=t.id;
  // Native replace-image or label actions are deliberate edits. Reconcile
  // their updated appearance rather than reverting to the old image.
  if(validImage(t.image))b.image=clone(t.image);
  if(hasText(t))b.text=clone(t.text);
 }
 t.metadata??={};t.metadata[APPEARANCE_KEY]=b;
 t.image={...t.image,url:BLANK_URL,mime:"image/png"};
 if(t.text)t.text={...t.text,plainText:"",richText:[{type:"paragraph",children:[{text:""}]}]};
 t.disableHit=true;return true;
}
export function restoreAppearance(t){
 const b=savedAppearance(t);if(!b)return false;
 if(isBlank(t))t.image={...b.image,width:t.image.width,height:t.image.height};
 if(!hasText(t)&&b.text)t.text=clone(b.text);
 if(t.disableHit===true)t.disableHit=b.disableHit;
 delete t.metadata[APPEARANCE_KEY];return true;
}
