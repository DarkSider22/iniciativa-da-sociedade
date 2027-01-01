// Castelo Celeste: independently authored 3-D grid collision rules.
export const COLLISION_KEY="br.sociedade.iniciativa.v1/collision-token";
export const COLLISION_SCENE_KEY="br.sociedade.iniciativa.v1/collision-scene";
export const CATEGORIES=["MINUSCULO","PEQUENO","MEDIO","GRANDE","ENORME","COLOSSAL"];
export const SPANS={MINUSCULO:1,PEQUENO:1,MEDIO:1,GRANDE:2,ENORME:3,COLOSSAL:6};
const EPS=1e-7, clamp=(n,min,max)=>Math.min(max,Math.max(min,n)), finite=n=>typeof n==="number"&&Number.isFinite(n);
export const isCollisionToken=item=>item?.type==="IMAGE"&&(["CHARACTER","MOUNT"].includes(item.layer)||(item.layer==="PROP"&&item.metadata?.[COLLISION_KEY]));
export const isCollisionEditable=(item,actor)=>item?.type==="IMAGE"&&["CHARACTER","MOUNT","PROP"].includes(item.layer)&&(actor?.role==="GM"||(actor?.role==="PLAYER"&&item.visible!==false&&item.createdUserId===actor.id));
export function readCollision(item) {
  const raw=item?.metadata?.[COLLISION_KEY]||{};
  return {category:CATEGORIES.includes(raw.category)?raw.category:null,height:finite(raw.height)&&raw.height>0&&raw.height<=10000?raw.height:null,
    altitude:finite(raw.altitude)&&raw.altitude>=0&&raw.altitude<=10000?raw.altitude:0,
    movement:finite(raw.movement)&&raw.movement>=0&&raw.movement<=10000?raw.movement:9,flightMovement:finite(raw.flightMovement)&&raw.flightMovement>=0&&raw.flightMovement<=10000?raw.flightMovement:null,
    disabled:raw.disabled===true,allowOverlap:raw.allowOverlap===true,mountId:typeof raw.mountId==="string"&&raw.mountId!==item?.id?raw.mountId:null};
}
export function readSceneRule(metadata) {return {enabled:metadata?.[COLLISION_SCENE_KEY]?.enabled!==false}}
export function scaleToMeters(scale) {
  const raw=typeof scale==="string"?scale:typeof scale?.raw==="string"?scale.raw:typeof scale?.value==="string"?scale.value:"";
  const val=typeof scale?.parsed?.multiplier==="number"?scale.parsed.multiplier:typeof scale?.value==="number"?scale.value:Number.parseFloat(raw.replace(",","."));
  const unit=String(scale?.parsed?.unit??scale?.unit??raw.replace(/^[\s\d.,+-]+/,"")).trim().toLowerCase();
  if(!finite(val)||val<=0)return 1.5;
  if(/^(m|metro|metros|meter|meters)$/.test(unit))return val;
  if(/^(cm|centimetro|centimetros)$/.test(unit))return val/100;
  if(/^(km|quilometro|quilometros)$/.test(unit))return val*1000;
  if(/^(ft|feet|foot|p[eé]s|p[eé]|')$/.test(unit))return val*.3048;
  // A unitless grid is interpreted as T20's 1.5 m cell, not arbitrary feet.
  return 1.5;
}
function autoCategory(cells) {
  if(cells<=.35)return "MINUSCULO";
  if(cells<=.75)return "PEQUENO";
  if(cells<1.5)return "MEDIO";
  if(cells<2.5)return "GRANDE";
  if(cells<4.5)return "ENORME";
  return "COLOSSAL";
}
export function imageGeometry(item,dpi) {
  if(!(finite(dpi)&&dpi>0&&item?.image?.width>0&&item?.image?.height>0&&item?.grid?.dpi>0&&item?.position&&item?.scale))return null;
  const sx=Number(item.scale.x),sy=Number(item.scale.y),x=Number(item.position.x),y=Number(item.position.y);
  if(![sx,sy,x,y].every(finite)||Math.abs(sx)<EPS||Math.abs(sy)<EPS)return null;
  const imageDpi=item.grid.dpi,rate=dpi/imageDpi,angle=(item.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const dx=(item.image.width/2-(item.grid.offset?.x??item.image.width/2))*rate*sx;
  const dy=(item.image.height/2-(item.grid.offset?.y??item.image.height/2))*rate*sy;
  const width=Math.abs(item.image.width*rate*sx),height=Math.abs(item.image.height*rate*sy);
  return {center:{x:x+cos*dx-sin*dy,y:y+sin*dx+cos*dy},centerOffset:{x:cos*dx-sin*dy,y:sin*dx+cos*dy},width,height,span:Math.max(width,height)/dpi};
}
export function deriveToken(item,dpi,meters=1.5,stats=null,players=[]) {
  if(!isCollisionToken(item))return null;
  const geom=imageGeometry(item,dpi); if(!geom)return null;
  const settings=readCollision(item);
  const category=settings.category||autoCategory(geom.span);
  // Grid occupancy is the system's square footprint; unusual oversized automatic
  // tokens remain at their actual rounded size rather than under-counting area.
  const cells=settings.category?SPANS[settings.category]:Math.max(1,Math.round(geom.span));
  const height=settings.height??cells*meters;
  const isPC=typeof stats?.pc==="boolean"?stats.pc:players.includes(item.createdUserId);
  return {id:item.id,layer:item.layer,center:geom.center,half:cells*dpi/2,cells,height,altitude:settings.altitude,category,rank:CATEGORIES.indexOf(category),isPC,settings,geom,item};
}
export function resizeForCategory(item,dpi,category) {
  const geom=imageGeometry(item,dpi);
  if(!geom||!CATEGORIES.includes(category))return null;
  const factor=SPANS[category]/geom.span;
  const scale={x:item.scale.x*factor,y:item.scale.y*factor};
  if(![scale.x,scale.y].every(finite)||Math.abs(scale.x)>100||Math.abs(scale.y)>100)return null;
  // Preserve the actual image center even if the source image grid offset is unusual.
  const position={x:item.position.x+geom.centerOffset.x*(1-factor),y:item.position.y+geom.centerOffset.y*(1-factor)};
  return {scale,position};
}
function mountedPair(a,b) {
  return (a.settings.mountId===b.id&&b.layer==="MOUNT")||(b.settings.mountId===a.id&&a.layer==="MOUNT");
}
export function exemptPair(a,b) {
  return a.settings.disabled||b.settings.disabled||a.settings.allowOverlap||b.settings.allowOverlap||mountedPair(a,b);
}
export function canTraverse(actor,obstacle) {
  if(exemptPair(actor,obstacle))return true;
  if(obstacle.rank-actor.rank>=3)return true;
  // Both PCs, or a GM creature versus a PC; privilege is attached to
  // the token's classification because the SDK does not expose mover identity.
  return obstacle.isPC;
}
function horizontal(a,b) {
  const dx=a.half+b.half-Math.abs(a.center.x-b.center.x);
  const dy=a.half+b.half-Math.abs(a.center.y-b.center.y);
  return dx>EPS&&dy>EPS?dx*dy:0;
}
function vertical(a,b) {return a.altitude<=b.altitude+b.height+EPS&&b.altitude<=a.altitude+a.height+EPS}
export function overlaps(a,b) {return !exemptPair(a,b)&&horizontal(a,b)>0&&vertical(a,b)}
// Evaluate f(t)>=threshold on t in [0,1]. Relative velocity and changing
// extents are linear, so the intersection of all six inequalities is exact.
function constrain(interval,start,end,threshold) {
  const s=start-threshold,e=end-threshold;if(s>=0&&e>=0)return interval;
  if(s<0&&e<0)return null;
  const t=s/(s-e),range=s<0?[Math.max(interval[0],t),interval[1]]:[interval[0],Math.min(interval[1],t)];
  return range[0]<=range[1]+EPS?range:null;
}
export function sweptOverlap(a0,a1,b0,b1) {
  if(exemptPair(a1,b1))return false;
  const f=(a,b)=>{const x=a.center.x-b.center.x,y=a.center.y-b.center.y,r=a.half+b.half;
    return [r-x,r+x,r-y,r+y,b.altitude+b.height-a.altitude,a.altitude+a.height-b.altitude]};
  const start=f(a0,b0),end=f(a1,b1);let range=[0,1];
  for(let i=0;i<6;i++){range=constrain(range,start[i],end[i],i<4?EPS:-EPS);if(!range)return false}
  return true;
}
function motionChanged(a,b) {
  return Math.abs(a.center.x-b.center.x)>EPS||Math.abs(a.center.y-b.center.y)>EPS||
    Math.abs(a.half-b.half)>EPS||Math.abs(a.height-b.height)>EPS||Math.abs(a.altitude-b.altitude)>EPS;
}
function overlapVolume(a,b) {
  if(!overlaps(a,b))return 0;
  const z=Math.max(EPS, Math.min(a.altitude+a.height,b.altitude+b.height)-Math.max(a.altitude,b.altitude)+EPS);
  return horizontal(a,b)*z;
}
function pairViolation(a0,a1,b0,b1,moveA,moveB) {
  if(exemptPair(a1,b1))return null;
  const was=overlaps(a0,b0),now=overlaps(a1,b1);
  // Existing colliding pairs may move apart gradually; block new overlaps
  // and refuse worsening a pre-existing one. No trap on initial scene load.
  if(was) {
    if(!now||overlapVolume(a1,b1)<overlapVolume(a0,b0)-EPS)return null;
    if(!moveA&&!moveB)return null;
    return "ocupacao";
  }
  if(now)return "ocupacao";
  const passA=!moveA||canTraverse(a1,b1),passB=!moveB||canTraverse(b1,a1);
  if(passA&&passB)return null;
  // A change entirely in collision metadata does not create a phantom
  // horizontal sweep since both centers are unchanged; final test above remains.
  return sweptOverlap(a0,a1,b0,b1)?"trajeto":null;
}
/**
 * Compare complete committed snapshots. Only existing tokens with changed
 * geometry are rolled back; newly-created tokens become baseline, allowing
 * scenery setup from asset drags. For simultaneous native multi-drag batches
 * the update is atomic; if any pair collides, reject the batch of moved tokens.
 */
export function validateBatch(previous,current) {
  const old=new Map(previous.map(t=>[t.id,t])),next=new Map(current.map(t=>[t.id,t]));
  const moved=current.filter(t=>old.has(t.id)&&motionChanged(old.get(t.id),t));
  const movedSet=new Set(moved.map(t=>t.id));
  if(!moved.length)return {ok:true,rollback:[],violations:[]};
  const violations=[];
  for(let ia=0;ia<current.length;ia++)for(let ib=ia+1;ib<current.length;ib++) {
    const a1=current[ia],b1=current[ib],ma=movedSet.has(a1.id),mb=movedSet.has(b1.id);
    if(!ma&&!mb)continue;
    const a0=old.get(a1.id)||a1,b0=old.get(b1.id)||b1;
    const type=pairViolation(a0,a1,b0,b1,ma,mb);
    if(type)violations.push({a:a1.id,b:b1.id,type});
  }
  return {ok:!violations.length,rollback:violations.length?moved.map(t=>t.id):[],violations};
}
export function validateEndTurn(id,tokens) {
  const actor=tokens.find(t=>t.id===id);
  if(!actor)return {ok:true};
  const blocker=tokens.find(t=>t.id!==id&&overlaps(actor,t));
  return blocker?{ok:false,actor:id,blocker:blocker.id}:{ok:true};
}
export function normalizeCommandSettings(item,items,actor,cmd) {
  if(cmd?.op!=="collision-config"||!Array.isArray(cmd.ids)||cmd.ids.length!==1||cmd.ids[0]!==item?.id||!isCollisionEditable(item,actor))return null;
  const old=readCollision(item),patch=cmd.patch;
  if(!patch||typeof patch!=="object"||Array.isArray(patch))return null;
  const gm=actor.role==="GM",next={...old};
  for(const [k,v] of Object.entries(patch)) {
    if(k==="altitude"){if(!finite(v)||v<0||v>10000)return null;next.altitude=v;continue}
    if(!gm)return null;
    if(k==="category"){if(v!==null&&!CATEGORIES.includes(v))return null;next.category=v}
    else if(k==="height"){if(v!==null&&(!finite(v)||v<=0||v>10000))return null;next.height=v}
    else if(k==="movement"||k==="flightMovement"){if((k!=="flightMovement"||v!==null)&&(!finite(v)||v<0||v>10000))return null;next[k]=v}
    else if(k==="disabled"||k==="allowOverlap"){if(typeof v!=="boolean")return null;next[k]=v}
    else if(k==="mountId"){if(v!==null&&(!items.some(other=>other.id===v&&other.id!==item.id&&other.layer==="MOUNT"&&other.type==="IMAGE")))return null;next.mountId=v}
    else return null;
  }
  if(cmd.resize&&(!gm||!next.category||cmd.resize!==true))return null;
  return next;
}


export const COLLISION_MOVE_KEY="br.sociedade.iniciativa.v1/collision-movement";
export function readMovementLedger(meta) {
 const raw=meta?.[COLLISION_MOVE_KEY]||{},tokens={};
 for(const [id,row] of Object.entries(raw.tokens||{})) if(typeof id==="string"&&row&&typeof row==="object")tokens[id]={
   spent:finite(row.spent)?Math.max(0,row.spent):0,fraction:finite(row.fraction)?clamp(row.fraction,0,1):0,
   bonus:finite(row.bonus)?Math.max(0,row.bonus):0,bonusSpent:finite(row.bonusSpent)?Math.max(0,row.bonusSpent):0,
   diagonal:finite(row.diagonal)?Math.max(0,row.diagonal):0
 };
 return {active:typeof raw.active==="string"?raw.active:null,round:finite(raw.round)?raw.round:1,tokens};
}
export function movementRow(ledger,id) {return ledger?.tokens?.[id]||{spent:0,fraction:0,bonus:0,bonusSpent:0,diagonal:0}}
export function syncMovementTurn(ledger,initiative) {
 const active=typeof initiative?.active==="string"&&initiative?.entries?.[initiative.active]?initiative.active:null;
 const round=finite(initiative?.round)?initiative.round:1;
 if(!active)return {active:null,round,tokens:{}};
 const tokens={...ledger.tokens};
 // Only the new active token gets a fresh allowance. Combat stop clears all.
 if(ledger.active!==active||ledger.round!==round)tokens[active]=movementRow({tokens:{}},active);
 for(const id of Object.keys(tokens))if(!initiative.entries[id])delete tokens[id];
 return {active,round,tokens};
}
function alternateExtra(diagonal) {const pairs=Math.floor(diagonal/2),remainder=diagonal-2*pairs;return pairs+Math.max(0,remainder-1)}
export function movementDistance(a,b,grid,priorDiagonal=0) {
 const meters=grid.meters,dpi=grid.dpi;
 // Rotation/scaling around a fixed position is not movement; explicit resize
 // preserves center even when its native position changes.
 const movedPosition=Math.abs(a.item.position.x-b.item.position.x)>EPS||Math.abs(a.item.position.y-b.item.position.y)>EPS;
 const dx=movedPosition?Math.abs(b.center.x-a.center.x)/dpi:0,dy=movedPosition?Math.abs(b.center.y-a.center.y)/dpi:0;
 const dz=Math.abs(b.altitude-a.altitude)/meters;
 let cells=0,diagonal=0;
 if(grid.measurement==="EUCLIDEAN")cells=Math.hypot(dx,dy,dz);
 else if(grid.measurement==="MANHATTAN")cells=dx+dy+dz;
 else if(grid.measurement==="ALTERNATING") {
   const [max,mid]=[dx,dy,dz].sort((x,y)=>y-x);diagonal=mid;
   cells=max+alternateExtra(priorDiagonal+mid)-alternateExtra(priorDiagonal);
 } else cells=Math.max(dx,dy,dz);
 return {meters:cells*meters,diagonal,flight:a.altitude>EPS||b.altitude>EPS||dz>EPS};
}
export function consumeMovement(row,segment,settings) {
 const distance=segment.meters;
 if(distance<=EPS)return {...row};
 const rate=segment.flight?(settings.flightMovement??settings.movement):settings.movement;
 if(!finite(rate)||rate<=EPS)return null;
 const normalAvailable=(1-row.fraction)*rate,normalUse=Math.min(distance,Math.max(0,normalAvailable)),extraUse=Math.max(0,distance-normalUse);
 if(extraUse>Math.max(0,row.bonus-row.bonusSpent)+EPS)return null;
 return {...row,spent:row.spent+distance,fraction:Math.min(1,row.fraction+normalUse/rate),bonusSpent:row.bonusSpent+extraUse,diagonal:row.diagonal+segment.diagonal};
}
export function validateMovementBatch(previous,current,ledger,initiative,grid) {
 if(!initiative?.active||!initiative.entries?.[initiative.active])return {ok:true,ledger,rollback:[]};
 const prev=new Map(previous.map(t=>[t.id,t])),tokens={...ledger.tokens},moved=[],violations=[];
 for(const t of current) {
   const old=prev.get(t.id);if(!old||!initiative.entries[t.id])continue;
   const row=movementRow(ledger,t.id),segment=movementDistance(old,t,grid,row.diagonal);
   if(segment.meters<=EPS)continue;moved.push(t.id);
   const updated=consumeMovement(row,segment,t.settings);
   if(!updated)violations.push({token:t.id,segment,remainingGround:Math.max(0,(1-row.fraction)*t.settings.movement+row.bonus-row.bonusSpent),remainingFlight:Math.max(0,(1-row.fraction)*(t.settings.flightMovement??t.settings.movement)+row.bonus-row.bonusSpent)});
   else tokens[t.id]=updated;
 }
 // No budget is consumed on an atomic rollback. Independent tokens with
 // no violated budget may also be in a native multi-select move transaction.
 return violations.length?{ok:false,ledger,rollback:moved,violations}:{ok:true,ledger:{...ledger,tokens},rollback:[]};
}

