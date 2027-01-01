import {O as OBR,M as NS,b as buildPath,e as isToken,o as isOwned,p as tokenName,isPlayerCharacter} from "./stats-v120.js";
export const ALLEGIANCE_KEY=NS+"/aura-allegiance-v1";
export const ALLEGIANCES=["auto","players","enemies"];
export function readAllegiance(token){const value=token?.metadata?.[ALLEGIANCE_KEY];return ALLEGIANCES.includes(value)?value:"auto"}
export function allySide(token,stat,players=[]){const side=readAllegiance(token);return side==="auto"?(isPlayerCharacter(token,stat,players)?"players":"enemies"):side}
export function validateAllegiance(token,actor,value){return actor?.role==="GM"&&isToken(token)&&ALLEGIANCES.includes(value)}
export const AURA_KEY=NS+"/auras-v1", AURA_LOCAL=NS+"/aura-local-v1", AURA_SIGNATURE=NS+"/aura-signature-v1";
export const STYLES=["translucent","outline","solid","glow","bubble"], SHAPES=["auto","circle","square","diamond","hex"], VISIBILITY=["all","owner","gm"];
export const presets=[
 {name:"Alcance curto",radius:9,color:"#45B8ED",opacity:28,style:"outline",shape:"auto",visibility:"all",origin:"edge",enabled:true},
 {name:"Alcance médio",radius:30,color:"#9F78E8",opacity:20,style:"outline",shape:"auto",visibility:"all",origin:"edge",enabled:true},
 {name:"Aura mágica",radius:3,color:"#BA72FB",opacity:22,style:"translucent",shape:"circle",visibility:"all",origin:"edge",enabled:true},
 {name:"Luz",radius:6,color:"#FAC56A",opacity:36,style:"glow",shape:"circle",visibility:"all",origin:"edge",enabled:true},
 {name:"Proteção",radius:3,color:"#69B8FF",opacity:42,style:"bubble",shape:"circle",visibility:"all",origin:"edge",enabled:true}
];
export const EFFECT_TARGETS=["allies","enemies","all"];
export const DEFAULT_EFFECTS=Object.freeze({enabled:false,defense:0,healing:0,targets:"allies",self:true,sustained:false,sustainCost:1});
export function sanitizeEffects(raw){
 if(raw==null)return {...DEFAULT_EFFECTS};
 if(typeof raw!=="object"||Array.isArray(raw))return null;
 const result={...DEFAULT_EFFECTS,...raw};
 if(typeof result.enabled!=="boolean"||typeof result.self!=="boolean"||typeof result.sustained!=="boolean"||!Number.isSafeInteger(result.sustainCost)||result.sustainCost<1||result.sustainCost>1000||!EFFECT_TARGETS.includes(result.targets)||!Number.isSafeInteger(result.defense)||result.defense<0||result.defense>1000||!Number.isSafeInteger(result.healing)||result.healing<0||result.healing>10000)return null;
 return {enabled:Boolean(result.defense||result.healing||result.sustained),defense:result.defense,healing:result.healing,targets:result.targets,self:result.self,sustained:result.sustained,sustainCost:result.sustainCost};
}
export function sanitizeAura(a){
 if(!a||typeof a!=="object"||typeof a.id!=="string"||!/^[a-zA-Z0-9-]{1,60}$/.test(a.id))return null;
 const effects=sanitizeEffects(a.effects); if(!effects)return null;
 const name=typeof a.name==="string"?a.name.trim().slice(0,60):"",radius=Number(a.radius),opacity=Number(a.opacity);
 if(!name||!Number.isFinite(radius)||radius<.1||radius>150||!Number.isFinite(opacity)||opacity<0||opacity>100||!/^#[0-9a-f]{6}$/i.test(a.color||"")||!STYLES.includes(a.style)||!SHAPES.includes(a.shape)||!VISIBILITY.includes(a.visibility)||!["edge","center"].includes(a.origin)||typeof a.enabled!=="boolean")return null;
 return {id:a.id,name,radius,opacity,style:a.style,shape:a.shape,visibility:a.visibility,origin:a.origin,color:a.color.toUpperCase(),enabled:a.enabled,effects};
}
export function isUnconscious(stat){return Number.isSafeInteger(stat?.pv)&&stat.pv<=0}
export function isDeadAtThreshold(stat){
 return Number.isSafeInteger(stat?.pv)&&Number.isSafeInteger(stat?.pvMax)&&stat.pvMax>=0&&stat.pv<=-Math.max(10,Math.floor(stat.pvMax/2));
}
export function disableAuraIds(token,ids){
 const raw=token?.metadata?.[AURA_KEY];if(!Array.isArray(raw)||!ids?.length)return raw;
 const set=new Set(ids);return raw.map(a=>a&&set.has(a.id)&&a.enabled?{...a,enabled:false}:a);
}
export function getAuras(token){const raw=token?.metadata?.[AURA_KEY];return Array.isArray(raw)?raw.map(sanitizeAura).filter(Boolean).slice(0,12):[]}
export function canEdit(token,actor){return actor?.role==="GM"?isToken(token):actor?.role==="PLAYER"&&isOwned(token,actor.id)}
export function canSee(token,a,actor){return actor?.role==="GM"||token.visible!==false&&a.visibility!=="gm"&&(a.visibility==="all"||isOwned(token,actor.id))}
export function editableAuras(token,actor){return canEdit(token,actor)?getAuras(token).filter(a=>actor.role==="GM"||a.visibility!=="gm"):[]}
export function editorFingerprint(items,current,who){
 const available=items.filter(t=>canEdit(t,who)).map(t=>[t.id,tokenName(t)]).sort((a,b)=>a[0].localeCompare(b[0]));
 const token=items.find(t=>t.id===current);
 return JSON.stringify([who.id,who.role,available,readAllegiance(token),editableAuras(token,who)]);
}
const AURA_FIELDS=["name","radius","opacity","style","shape","visibility","origin","color","enabled"];
const EFFECT_FIELDS=Object.keys(DEFAULT_EFFECTS);
const EDITABLE_EFFECT_FIELDS=EFFECT_FIELDS.filter(k=>k!=="enabled");
// Partial edits merge into the latest authoritative aura; a name/color edit
// never resurrects an aura that was just deactivated at the turn boundary.
export function mergeAuraPatch(old,patch){
 if(!old||!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length)return null;
 const next={...old,effects:{...old.effects}};
 for(const [key,value]of Object.entries(patch)){
  if(key==="effects"){
   if(!value||typeof value!=="object"||Array.isArray(value)||!Object.keys(value).length)return null;
   for(const [k,v]of Object.entries(value)){if(!EFFECT_FIELDS.includes(k))return null;next.effects[k]=v}
  }else{if(!AURA_FIELDS.includes(key))return null;next[key]=value}
 }
 return sanitizeAura(next);
}
export function diffAura(base,next){
 if(!next||!base||base.id!==next.id)return null;
 const out={};for(const k of AURA_FIELDS)if(base[k]!==next[k])out[k]=next[k];
 const effects={};for(const k of EDITABLE_EFFECT_FIELDS)if(base.effects?.[k]!==next.effects?.[k])effects[k]=next.effects[k];
 if(Object.keys(effects).length)out.effects=effects;
 return out;
}
export function matchesAuraPatch(aura,patch){
 if(!aura||!patch)return false;
 return Object.entries(patch).every(([k,v])=>k==="effects"?Object.entries(v).every(([f,x])=>aura.effects?.[f]===x):aura[k]===v);
}
export function applyAuraPatch(token,actor,data){
 if(!canEdit(token,actor))return null;
 const list=getAuras(token);
 if(data.mode==="delete"){if(typeof data.auraId!=="string")return null;const old=list.find(a=>a.id===data.auraId);if(!old||actor.role!=="GM"&&old.visibility==="gm")return null;return list.filter(a=>a.id!==old.id)}
 if(data.mode!=="save"&&data.mode!=="patch")return null;
 const old=list.find(a=>a.id===(data.mode==="patch"?data.auraId:data.aura?.id));
 const result=data.mode==="patch"?mergeAuraPatch(old,data.patch):sanitizeAura(data.aura);if(!result)return null;
 // An owner can edit their token's public/owner aura, including automation,
 // regardless of who created it. Only a GM can edit GM-private auras or allegiance.
 if(actor.role!=="GM"&&(old?.visibility==="gm"||result.visibility==="gm"))return null;
 if(!old&&list.length>=12)return null;return old?list.map(a=>a.id===result.id?result:a):[...list,result];
}
export async function applyAuraCommand(data,actor,still=()=>true){
 if(!Array.isArray(data.ids)||data.ids.length!==1||typeof data.ids[0]!=="string")return false;
 const token=(await OBR.scene.items.getItems(data.ids))[0];if(!still()||!token)return false;
 if(data.mode==="allegiance"){
  if(!validateAllegiance(token,actor,data.allegiance))return false;
  if(readAllegiance(token)===data.allegiance)return true;
  let applied=false;
  await OBR.scene.items.updateItems([token.id],items=>{const item=items[0];if(!still()||!validateAllegiance(item,actor,data.allegiance))return;item.metadata??={};if(data.allegiance==="auto")delete item.metadata[ALLEGIANCE_KEY];else item.metadata[ALLEGIANCE_KEY]=data.allegiance;applied=true});
  return applied;
 }
 const next=applyAuraPatch(token,actor,data);if(!next)return false;
 if(JSON.stringify(next)===JSON.stringify(getAuras(token)))return true;
 await OBR.scene.items.updateItems([token.id],items=>{const item=items[0];if(!item||!still())return;const patch=applyAuraPatch(item,actor,data);if(!patch)return;item.metadata??={};if(patch.length)item.metadata[AURA_KEY]=patch;else delete item.metadata[AURA_KEY]});return true;
}
export function metersPerCell(scale){const n=Number(scale?.parsed?.multiplier),unit=String(scale?.parsed?.unit||"").toLowerCase().trim();if(!(n>0))return 1.5;if(["m","metro","metros","meter","meters"].includes(unit))return n;if(["ft","feet","foot","pé","pes","pés"].includes(unit))return n*.3;if(["km"].includes(unit))return n*1000;return 1.5}
const point=(x,y)=>({x,y});
export function auraGeometry(token,a,grid){
 const dpi=grid?.dpi,ratio=dpi/token?.grid?.dpi;if(!(ratio>0)||!token?.grid?.offset||!token.image||!token.scale||!token.position||![token.image.width,token.image.height,token.scale.x,token.scale.y,token.position.x,token.position.y].every(Number.isFinite)||token.image.width<=0||token.image.height<=0||!token.scale.x||!token.scale.y)return null;
 const w=token.image.width*ratio,h=token.image.height*ratio,sx=token.scale.x,sy=token.scale.y,rot=(token.rotation||0)*Math.PI/180;
 const lx=(w/2-token.grid.offset.x*ratio)*sx,ly=(h/2-token.grid.offset.y*ratio)*sy;
 const center=point(token.position.x+lx*Math.cos(rot)-ly*Math.sin(rot),token.position.y+lx*Math.sin(rot)+ly*Math.cos(rot));
 const r=a.radius/metersPerCell(grid.scale)*dpi,halfW=w*Math.abs(sx)/2,halfH=h*Math.abs(sy)/2;
 const shape=a.shape!=="auto"?a.shape:String(grid.type||"").startsWith("HEX")?"hex":grid.measurement==="CHEBYSHEV"?"square":grid.measurement==="MANHATTAN"?"diamond":"circle";
 const rx=r+(a.origin==="edge"?halfW:0),ry=r+(a.origin==="edge"?halfH:0);
 return {center,rx,ry,shape,dpi};
}
export function pathCommands(shape,rx,ry,factor=1){rx*=factor;ry*=factor; if(shape==="square")return [[0,-rx,-ry],[1,rx,-ry],[1,rx,ry],[1,-rx,ry],[5]];
 if(shape==="diamond")return [[0,0,-ry],[1,rx,0],[1,0,ry],[1,-rx,0],[5]];
 const n=shape==="hex"?6:64,angle=shape==="hex"?Math.PI/6:0;
 let out=[];for(let i=0;i<n;i++){let theta=angle+i*2*Math.PI/n;out.push([i?1:0,Math.cos(theta)*rx,Math.sin(theta)*ry])}out.push([5]);return out;
}
function styleLayers(a){const opacity=a.opacity/100; if(a.style==="outline")return [[1,0,opacity,1]];
 if(a.style==="solid")return [[1,opacity,0,0]];
 if(a.style==="glow")return [[1,.10*opacity,0,0],[.80,.13*opacity,0,0],[.60,.20*opacity,0,0],[.40,.30*opacity,0,0],[.20,.45*opacity,0,0]];
 if(a.style==="bubble")return [[1,.055*opacity,.78*opacity,1],[.94,0,.4*opacity,1.4],[.88,0,.23*opacity,1.6],[.80,0,.12*opacity,1.4]];
 return [[1,opacity,Math.min(1,opacity*2+.25),1]];
}
export function auraSignature(token,a,grid){return JSON.stringify([token.id,token.position,token.scale,token.rotation,token.image?.width,token.image?.height,token.grid,grid,a.id,a.name,a.radius,a.opacity,a.style,a.shape,a.origin,a.color])}
export function auraParts(token,a,grid,signature,geom=auraGeometry(token,a,grid)){if(!geom||!a.enabled||!a.opacity)return [];
 return styleLayers(a).map(([f,fill,stroke,thick],j)=>buildPath().name(a.name+" · Aura Castelo Celeste").locked(true).disableHit(true).disableAutoZIndex(true).layer("DRAWING").attachedTo(token.id).disableAttachmentBehavior(["COPY","SCALE","ROTATION"]).metadata({[AURA_LOCAL]:token.id+":"+a.id,[AURA_SIGNATURE]:signature,[NS+"/aura-band"]:j}).commands(pathCommands(geom.shape,geom.rx,geom.ry,f)).fillColor(a.color).fillOpacity(fill).strokeColor(a.color).strokeOpacity(stroke).strokeWidth(Math.max(1.5,grid.dpi*.025)*thick).position(geom.center).scale({x:1,y:1}).rotation(0).zIndex(100+j).build());
}
// Build expensive path items only for changed/new or malformed local aura groups.
export function reconcileAuraVisuals(items,grid,local,actor,makeParts=auraParts){
 const desired=new Map(),groups=new Map(),remove=[],add=[];
 for(const token of items){
  if(!isToken(token)||!Array.isArray(token.metadata?.[AURA_KEY]))continue;
  for(const a of getAuras(token)){
   if(!a.enabled||!a.opacity||!canSee(token,a,actor))continue;
   const geometry=auraGeometry(token,a,grid);if(!geometry)continue;
   const key=token.id+":"+a.id,signature=auraSignature(token,a,grid);
   desired.set(key,{token,a,signature,geometry,count:styleLayers(a).length});
  }
 }
 for(const item of local){const key=item.metadata?.[AURA_LOCAL];if(typeof key!=="string")continue;const group=groups.get(key)||[];group.push(item);groups.set(key,group)}
 const create=target=>add.push(...makeParts(target.token,target.a,grid,target.signature,target.geometry));
 for(const [key,group] of groups){
  const target=desired.get(key),bands=new Set(group.map(i=>i.metadata[NS+"/aura-band"]));
  const valid=target&&group.length===target.count&&bands.size===target.count&&group.every(i=>i.metadata[AURA_SIGNATURE]===target.signature&&Number.isInteger(i.metadata[NS+"/aura-band"])&&i.metadata[NS+"/aura-band"]>=0&&i.metadata[NS+"/aura-band"]<target.count);
  if(!valid){remove.push(...group.map(item=>item.id));if(target)create(target)}
  desired.delete(key)
 }
 for(const target of desired.values())create(target);
 return {remove,add};
}
let generation=0,timer=null,queue=Promise.resolve(),actor={id:"",role:"PLAYER"},gridCache=null;
export async function readAuraGrid(){const g=OBR.scene.grid;const [dpi,scale,type,measurement]=await Promise.all([g.getDpi(),g.getScale().catch(()=>null),g.getType().catch(()=>null),g.getMeasurement().catch(()=>null)]);return {dpi,scale,type,measurement}}
async function refresh(epoch,knownItems){
 if(epoch!==generation||!await OBR.scene.isReady())return;
 const [items,grid,local]=await Promise.all([knownItems||OBR.scene.items.getItems(),gridCache||readAuraGrid(),OBR.scene.local.getItems(i=>!!i.metadata?.[AURA_LOCAL])]);if(epoch!==generation)return;
 gridCache=grid;
 const {remove,add}=reconcileAuraVisuals(items,grid,local,actor);
 if(epoch!==generation)return;if(remove.length)await OBR.scene.local.deleteItems(remove);if(epoch!==generation)return;if(add.length)await OBR.scene.local.addItems(add);
}
function schedule(items){const epoch=++generation,knownItems=Array.isArray(items)?items:null;clearTimeout(timer);timer=setTimeout(()=>{queue=queue.then(()=>refresh(epoch,knownItems)).catch(error=>console.warn("Aura Castelo Celeste:",String(error?.message||error)))},70)}
export async function startAuraRenderer(filters){
 actor={id:await OBR.player.getId(),role:await OBR.player.getRole()};
 await OBR.contextMenu.create({id:NS+"/edit-auras",icons:[{icon:new URL("./aura-icon-v120.svg",location.href).href,label:"Auras · Castelo Celeste",filter:{roles:["GM"],min:1,max:1,every:filters}},{icon:new URL("./aura-icon-v120.svg",location.href).href,label:"Auras · Castelo Celeste",filter:{roles:["PLAYER"],min:1,max:1,every:[...filters,{key:"createdUserId",value:actor.id},{key:"visible",value:true}]}}],embed:{url:new URL("./aura-editor-v1416.html?context=1",location.href).href,height:415}});
 OBR.scene.items.onChange(schedule);OBR.scene.onReadyChange(()=>{gridCache=null;schedule()});OBR.scene.grid.onChange(()=>{gridCache=null;schedule()});OBR.player.onChange(player=>{const next={id:player.id||actor.id,role:player.role};if(next.id===actor.id&&next.role===actor.role)return;actor=next;schedule()});schedule();
}