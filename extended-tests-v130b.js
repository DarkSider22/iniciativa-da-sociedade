import {O as OBR,M as NS,b as buildPath,g as buildText,e as isToken} from "./stats-v120.js";
export const TEST_KEY=NS+"/extended-tests-v1", TEST_LOCAL=NS+"/extended-test-marker-v1", TEST_SIG=NS+"/extended-test-signature-v1";
const allowedCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999,goal=n=>n===null||Number.isSafeInteger(n)&&n>=1&&n<=9999;
export function cleanCounter(c){
 if(!c||typeof c.id!=="string"||!/^[a-zA-Z0-9-]{1,60}$/.test(c.id)||typeof c.name!=="string"||!c.name.trim()||!allowedCount(c.success)||!allowedCount(c.failure)||!goal(c.target)||!goal(c.failTarget)||!["all","gm"].includes(c.visibility)||typeof c.marker!=="boolean")return null;
 return{id:c.id,name:c.name.trim().slice(0,48),success:c.success,failure:c.failure,target:c.target,failTarget:c.failTarget,visibility:c.visibility,marker:c.marker,marked:c.marked===true,lastRound:Number.isSafeInteger(c.lastRound)&&c.lastRound>0?c.lastRound:null};
}
export function readCounterState(raw){
 const tokens={};if(raw?.tokens&&typeof raw.tokens==="object"&&!Array.isArray(raw.tokens)){for(const[k,v]of Object.entries(raw.tokens)){if(k==="__proto__"||k==="constructor"||!Array.isArray(v))continue;const clean=v.map(cleanCounter).filter(Boolean).slice(0,12);if(clean.length)tokens[k]=clean}}
 return{version:1,tokens};
}
export function countersFor(state,id){return state?.tokens&&Object.hasOwn(state.tokens,id)?state.tokens[id]:[]}
export function progressLabel(c){return c.success+(c.target===null?"":"/"+c.target)+(c.failure||c.failTarget!==null?"  F"+c.failure+(c.failTarget===null?"":"/"+c.failTarget):"")}
export function applyCounterCommand(raw,items,actor,cmd){
 if(actor?.role!=="GM"||cmd?.op!=="extended-test"||!Array.isArray(cmd.ids)||cmd.ids.length!==1||typeof cmd.ids[0]!=="string"||!isToken(items.find(t=>t.id===cmd.ids[0])))return null;
 const state=readCounterState(raw),id=cmd.ids[0],list=countersFor(state,id);let next=list;const old=list.find(c=>c.id===cmd.counterId);
 if(cmd.mode==="save"){const c=cleanCounter(cmd.counter);if(!c)return null;const existing=list.find(x=>x.id===c.id);if(!existing&&list.length>=12)return null;const merged={...c,marked:existing?.marked||false,lastRound:existing?.lastRound??null};next=existing?list.map(x=>x.id===c.id?merged:x):[...list,merged]}
 else if(cmd.mode==="mark"){if(!old||typeof cmd.marked!=="boolean")return null;next=list.map(c=>c.id===old.id?{...c,marked:cmd.marked}:c)}
 else if(cmd.mode==="reset"){if(!old)return null;next=list.map(c=>c.id===old.id?{...c,success:0,failure:0,marked:false,lastRound:null}:c)}
 else if(cmd.mode==="remove"){if(!old)return null;next=list.filter(c=>c.id!==old.id)}
 else if(cmd.mode==="delta"){if(!old||!["success","failure"].includes(cmd.field)||!Number.isSafeInteger(cmd.amount)||Math.abs(cmd.amount)>9999)return null;next=list.map(c=>c.id===old.id?{...c,[cmd.field]:Math.max(0,Math.min(9999,c[cmd.field]+cmd.amount))}:c)}
 else return null;
 if(next.length)state.tokens[id]=next;else delete state.tokens[id];return state;
}
export function consumeMarkedOnRollover(raw,items,before,after,cmd){
 if(cmd?.op!=="advance"||cmd.direction!==1||!before||!after||!(after.round>before.round))return null;
 const state=readCounterState(raw);let changed=false;
 for(const[id,list]of Object.entries(state.tokens)){if(!isToken(items.find(t=>t.id===id)))continue;state.tokens[id]=list.map(c=>{if(!c.marked)return c;changed=true;return{...c,success:Math.min(9999,c.success+1),marked:false,lastRound:before.round}})}
 return changed?state:null;
}
export function paintCounterRows(container,state,token,gm,send){
 container.replaceChildren();if(!token||(!gm&&token.visible===false))return;
 const rows=countersFor(state,token.id).filter(c=>gm||c.visibility==="all");for(const c of rows){
  const row=document.createElement("label");row.className="extended-counter-row";row.title=c.name+(gm&&c.marked?" · sucesso marcado":"");
  if(gm){const input=document.createElement("input");input.type="checkbox";input.checked=c.marked;input.setAttribute("aria-label","Marcar sucesso no fim da rodada: "+c.name);input.onchange=()=>{input.disabled=true;send({op:"extended-test",ids:[token.id],mode:"mark",counterId:c.id,marked:input.checked});setTimeout(()=>{input.disabled=false},700)};row.append(input)}
  const label=document.createElement("span");label.className="extended-counter-name";label.textContent=c.name;const progress=document.createElement("strong");progress.className=c.marked&&gm?"extended-counter-value marked":"extended-counter-value";progress.textContent=progressLabel(c);row.append(label,progress);container.append(row)
 }
}
function circleCapsule(w,h){const r=Math.min(h*.42,w*.5);return[[0,r,0],[1,w-r,0],[2,w,0,w,r],[1,w,h-r],[2,w,h,w-r,h],[1,r,h],[2,0,h,0,h-r],[1,0,r],[2,0,0,r,0],[5]]}
function markerGeometry(token,dpi){
 const image=token.image,grid=token.grid,s=token.scale,p=token.position;if(!image||!grid?.offset||!s||!p||!(grid.dpi>0&&dpi>0))return null;
 const k=dpi/grid.dpi,ww=image.width*k*Math.abs(s.x),hh=image.height*k*Math.abs(s.y),cx=(image.width/2-grid.offset.x)*k*s.x,cy=(image.height/2-grid.offset.y)*k*s.y,r=(token.rotation||0)*Math.PI/180;
 return {x:p.x+cx*Math.cos(r)-cy*Math.sin(r),y:p.y+cx*Math.sin(r)+cy*Math.cos(r),w:Math.min(ww*.94,dpi*2.4),h:Math.min(hh*.115,dpi*.15),top:hh/2,ww,hh};
}
function decorate(builder,token,key,sig,part){return builder.name("Testes estendidos · Castelo Celeste").locked(true).disableHit(true).disableAutoZIndex(true).layer("ATTACHMENT").attachedTo(token.id).disableAttachmentBehavior(["COPY","SCALE","ROTATION"]).metadata({[TEST_LOCAL]:key,[TEST_SIG]:sig,[NS+"/extended-test-part"]:part}).scale({x:1,y:1}).rotation(0)}
function badgeParts(token,c,geom,index,sig,gm,key){
 const h=geom.h,w=geom.w,top=geom.y-geom.top+Math.min(h*.25,geom.hh*.03)+index*(h*1.13),left=geom.x-w/2,text=progressLabel(c),font=Math.min(h*.83,w/Math.max(2,text.length)*1.32),pending=gm&&c.marked,done=c.target!==null&&c.success>=c.target,failed=c.failTarget!==null&&c.failure>=c.failTarget;
 const back=failed?"#8E3143":pending?"#B77D2A":done?"#167354":"#3F477B";
 const z=Date.now()+2000;
 return[decorate(buildPath(),token,key,sig,"back").commands(circleCapsule(w,h)).fillColor(back).fillOpacity(.96).strokeColor(pending?"#FFE29A":"#DEE7F6").strokeOpacity(.65).strokeWidth(Math.max(.7,h*.06)).position({x:left,y:top}).zIndex(z).build(),
 decorate(buildText(),token,key,sig,"text").textType("PLAIN").plainText(text).fontSize(font).fontWeight(700).textAlign("CENTER").textAlignVertical("MIDDLE").width(w).height(h*2).fillColor("#FFFFFF").strokeOpacity(0).position({x:left,y:top-h*.324-font*.161}).zIndex(z+1).build()]
}
let generation=0,timer=null,queue=Promise.resolve(),role="PLAYER";
async function refresh(epoch){
 if(epoch!==generation||!await OBR.scene.isReady())return;const [metadata,items,dpi,locals]=await Promise.all([OBR.scene.getMetadata(),OBR.scene.items.getItems(),OBR.scene.grid.getDpi(),OBR.scene.local.getItems(i=>!!i.metadata?.[TEST_LOCAL])]);if(epoch!==generation)return;
 const gm=role==="GM",state=readCounterState(metadata[TEST_KEY]),desired=new Map();
 for(const token of items){if(!isToken(token)||!gm&&token.visible===false)continue;const geom=markerGeometry(token,dpi);if(!geom||!(geom.h>0&&geom.w>0))continue;const visible=countersFor(state,token.id).filter(c=>c.marker&&(gm||c.visibility==="all")).slice(0,4);
  for(let index=0;index<visible.length;index++){const c=visible[index],key=token.id+":"+c.id,sig=JSON.stringify([key,geom,index,c,gm]);desired.set(key,{sig,parts:badgeParts(token,c,geom,index,sig,gm,key)})}}
 const groups=new Map();for(const i of locals){const key=i.metadata[TEST_LOCAL],g=groups.get(key)||[];g.push(i);groups.set(key,g)}
 const remove=[],add=[];for(const[key,group]of groups){const d=desired.get(key);if(!d||group.length!==d.parts.length||group.some(i=>i.metadata[TEST_SIG]!==d.sig)){remove.push(...group.map(i=>i.id));if(d)add.push(...d.parts)}desired.delete(key)}
 for(const d of desired.values())add.push(...d.parts);
 if(epoch!==generation)return;if(remove.length)await OBR.scene.local.deleteItems(remove);if(epoch!==generation)return;if(add.length)await OBR.scene.local.addItems(add);
}
function schedule(){const epoch=++generation;clearTimeout(timer);timer=setTimeout(()=>{queue=queue.then(()=>refresh(epoch)).catch(e=>console.warn("Contadores Castelo Celeste:",String(e?.message||e)))},60)}
export async function startCounterRenderer(filters){
 role=await OBR.player.getRole();await OBR.contextMenu.create({id:NS+"/extended-test-editor",icons:[{icon:new URL("./test-icon-v130b.svg",location.href).href,label:"Testes estendidos · Castelo Celeste",filter:{roles:["GM"],min:1,max:1,every:filters}}],embed:{url:new URL("./test-editor-v130b.html?context=1",location.href).href,height:415}});
 OBR.scene.items.onChange(schedule);OBR.scene.onMetadataChange(schedule);OBR.scene.onReadyChange(schedule);OBR.scene.grid.onChange(schedule);OBR.player.onChange(p=>{role=p.role;schedule()});schedule();
}