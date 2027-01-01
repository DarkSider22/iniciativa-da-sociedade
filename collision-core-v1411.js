import {allySide} from "./aura-heal-v149.js";
// Castelo Celeste: independently authored 3-D grid collision rules.
export const COLLISION_KEY="br.sociedade.iniciativa.v1/collision-token";
export const COLLISION_SCENE_KEY="br.sociedade.iniciativa.v1/collision-scene";
export const CATEGORIES=["MINUSCULO","PEQUENO","MEDIO","GRANDE","ENORME","COLOSSAL"];
export const SPANS={MINUSCULO:1,PEQUENO:1,MEDIO:1,GRANDE:2,ENORME:3,COLOSSAL:6};
// Visual spans for the three distinct 1×1 categories; occupancy remains 1×1.
export const IMAGE_SPANS={MINUSCULO:1/3,PEQUENO:2/3,MEDIO:1,GRANDE:2,ENORME:3,COLOSSAL:6};
const EPS=1e-7, clamp=(n,min,max)=>Math.min(max,Math.max(min,n)), finite=n=>typeof n==="number"&&Number.isFinite(n);
export const isCollisionToken=(item,inInitiative=false)=>item?.type==="IMAGE"&&(["CHARACTER","MOUNT"].includes(item.layer)||inInitiative||item.metadata?.[COLLISION_KEY]?.combat===true);
export const isCollisionEditable=(item,actor,inInitiative=false)=>item?.type==="IMAGE"&&(actor?.role==="GM"||(actor?.role==="PLAYER"&&isCollisionToken(item,inInitiative)&&item.visible!==false&&item.createdUserId===actor.id));
export function readCollision(item) {
  const raw=item?.metadata?.[COLLISION_KEY]||{};
  return {category:CATEGORIES.includes(raw.category)?raw.category:null,height:finite(raw.height)&&raw.height>0&&raw.height<=10000?raw.height:null,
    altitude:finite(raw.altitude)&&raw.altitude>=0&&raw.altitude<=10000?raw.altitude:0,
    movement:finite(raw.movement)&&raw.movement>=0&&raw.movement<=10000?raw.movement:9,flightMovement:finite(raw.flightMovement)&&raw.flightMovement>=0&&raw.flightMovement<=10000?raw.flightMovement:null,
    combat:raw.combat===true,swarm:raw.swarm===true,disabled:raw.disabled===true,allowOverlap:raw.allowOverlap===true,diagonalTracker:raw.diagonalTracker===true,grappling:raw.grappling===true,slow:raw.slow===true};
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
  if(/^(ft|feet|foot|p[eé]s|p[eé]|')$/.test(unit))return val*.3;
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
export function deriveToken(item,dpi,meters=1.5,stats=null,players=[],inInitiative=false) {
  if(!isCollisionToken(item,inInitiative))return null;
  const geom=imageGeometry(item,dpi); if(!geom)return null;
  const settings=readCollision(item);
  const category=settings.category||autoCategory(geom.span);
  // Grid occupancy is the system's square footprint; unusual oversized automatic
  // tokens remain at their actual rounded size rather than under-counting area.
  const cells=settings.category?SPANS[settings.category]:Math.max(1,Math.round(geom.span));
  const height=settings.height??cells*meters;
  const isPC=stats?.pc===true||players.includes(item.createdUserId);
  return {id:item.id,layer:item.layer,center:geom.center,half:cells*dpi/2,cells,height,altitude:settings.altitude,category,rank:CATEGORIES.indexOf(category),isPC,side:allySide(item,stats,players),settings,geom,item};
}
// Absolute square-grid footprint snapping. Snap the upper-left collision
// corner to a native grid vertex, not the image's pivot or its initial offset.
export function snapFootprintPosition(token,position,grid) {
  if(grid.type!=="SQUARE"||!(grid.dpi>0)||!token?.geom||!position)return position;
  const {dpi}=grid, corner=grid.corner??{x:-dpi/2,y:-dpi/2},o=token.geom.centerOffset,h=token.half;
  const snap=(v,base)=>base+Math.round((v-base)/dpi)*dpi;
  return {x:snap(position.x+o.x-h,corner.x)+h-o.x,y:snap(position.y+o.y-h,corner.y)+h-o.y};
}
// Resolve the true square lattice from a CENTER-only native snap. Some host
// versions accept the first three snapPosition arguments but ignore useCenter
// when corners are enabled: at {0,0} they can return the center, which the
// previous implementation misinterpreted as a vertex and flipped parity.
// Querying useCorners=false selects centers even on that host. The corner is
// exactly half a cell back, regardless of the map origin or camera zoom.
export async function nativeGridCorner(api,dpi,type){
  if(type!=="SQUARE"||!(dpi>0))return null;
  if(typeof api.snapPosition==="function"){
    try{
      const c=await api.snapPosition({x:0,y:0},1,false,true);
      if(finite(c?.x)&&finite(c?.y))return {x:c.x-dpi/2,y:c.y-dpi/2};
    }catch(error){console.warn("[Castelo Celeste] encaixe central",error)}
    // Explicit corner-only fallback for older SDK adapters, not a guessed
    // half-cell shift of an unknown result.
    try{
      const p=await api.snapPosition({x:0,y:0},1,true,false);
      if(finite(p?.x)&&finite(p?.y))return {x:p.x,y:p.y};
    }catch(error){console.warn("[Castelo Celeste] encaixe canto",error)}
  }
  // Historical Owlbear world lattice has a cell centered at {0,0}.
  return {x:-dpi/2,y:-dpi/2};
}
export const alignedPosition=(a,b)=>Math.abs(a.x-b.x)<.001&&Math.abs(a.y-b.y)<.001;
export function resizeForCategory(item,dpi,category) {
  const geom=imageGeometry(item,dpi);
  if(!geom||!CATEGORIES.includes(category))return null;
  const factor=IMAGE_SPANS[category]/geom.span;
  const scale={x:item.scale.x*factor,y:item.scale.y*factor};
  if(![scale.x,scale.y].every(finite)||Math.abs(scale.x)>100||Math.abs(scale.y)>100)return null;
  // Preserve the actual image center even if the source image grid offset is unusual.
  const position={x:item.position.x+geom.centerOffset.x*(1-factor),y:item.position.y+geom.centerOffset.y*(1-factor)};
  return {scale,position};
}
function mountedPair(a,b) {
  return (a.layer==="CHARACTER"&&b.layer==="MOUNT")||(b.layer==="CHARACTER"&&a.layer==="MOUNT");
}
export function exemptPair(a,b) {
  // Tormenta20 permits traversal with a three-category size difference.
  // Campaign rule: the same gap also allows ending in the occupied space.
  // This is symmetric: pair occupancy cannot depend on which item moved.
  return a.settings.swarm||b.settings.swarm||a.settings.disabled||b.settings.disabled||a.settings.allowOverlap||b.settings.allowOverlap||a.layer!==b.layer||
    (Number.isInteger(a.rank)&&Number.isInteger(b.rank)&&a.rank>=0&&b.rank>=0&&Math.abs(a.rank-b.rank)>=3);
}
export function canTraverse(actor,obstacle) {
  if(exemptPair(actor,obstacle))return true;
  // Faction is the same as auras, independent of the player/private-stat flag.
  // Preserve the previously authorized GM-token transit across PC tokens.
  const sideA=actor.side??(actor.isPC?"players":"enemies"),sideB=obstacle.side??(obstacle.isPC?"players":"enemies");
  return sideA===sideB||(!actor.isPC&&obstacle.isPC);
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
  const old=new Map(previous.map(t=>[t.id,t]));
  const movedIndices=[],moved=[];
  for(let i=0;i<current.length;i++){const t=current[i],prior=old.get(t.id);if(prior&&motionChanged(prior,t)){movedIndices.push(i);moved.push(t)}}
  if(!moved.length)return {ok:true,rollback:[],violations:[]};
  const movedSet=new Set(movedIndices),violations=[];
  const check=(ia,ib)=>{
    const a1=current[ia],b1=current[ib],a0=old.get(a1.id)||a1,b0=old.get(b1.id)||b1;
    const type=pairViolation(a0,a1,b0,b1,movedSet.has(ia),movedSet.has(ib));
    if(type)violations.push({a:a1.id,b:b1.id,type});
  };
  // Preserve old ordered-pair semantics; never enumerate stationary/stationary pairs.
  let cursor=0;
  for(let ia=0;ia<current.length;ia++){
    while(cursor<movedIndices.length&&movedIndices[cursor]<=ia)cursor++;
    if(movedSet.has(ia)){for(let ib=ia+1;ib<current.length;ib++)check(ia,ib)}
    else for(let m=cursor;m<movedIndices.length;m++)check(ia,movedIndices[m]);
  }
  return {ok:!violations.length,rollback:violations.length?moved.map(t=>t.id):[],violations};
}
export function validateEndTurn(id,tokens) {
  const actor=tokens.find(t=>t.id===id);
  if(!actor)return {ok:true};
  const blocker=tokens.find(t=>t.id!==id&&overlaps(actor,t));
  return blocker?{ok:false,actor:id,blocker:blocker.id}:{ok:true};
}
export function normalizeCommandSettings(item,items,actor,cmd,inInitiative=false) {
  if(cmd?.op!=="collision-config"||!Array.isArray(cmd.ids)||cmd.ids.length!==1||cmd.ids[0]!==item?.id||!isCollisionEditable(item,actor,inInitiative))return null;
  const old=readCollision(item),patch=cmd.patch;
  if(!patch||typeof patch!=="object"||Array.isArray(patch))return null;
  const gm=actor.role==="GM",next={...old};
  for(const [k,v] of Object.entries(patch)) {
    if(k==="altitude"){if(!finite(v)||v<0||v>10000)return null;next.altitude=v;continue}
    if(k==="diagonalTracker"||k==="swarm"){if(typeof v!=="boolean")return null;next[k]=v;continue}
    // Size is a real transform, available to an authorized owner (runtime
    // also validates native layer update permissions). Other advanced settings
    // remain GM-only. A null category explicitly clears a legacy override.
    if(k==="category"){
      if(v!==null&&!CATEGORIES.includes(v)||!gm&&v!==null&&cmd.resize!==true)return null;
      next.category=v;continue
    }
    if(!gm)return null;
    if(k==="height"){if(v!==null&&(!finite(v)||v<=0||v>10000))return null;next.height=v}
    else if(k==="movement"||k==="flightMovement"){if((k!=="flightMovement"||v!==null)&&(!finite(v)||v<0||v>10000))return null;next[k]=v}
    else if(k==="disabled"||k==="allowOverlap"||k==="combat"||k==="grappling"||k==="slow"){if(typeof v!=="boolean")return null;next[k]=v}
    
    else return null;
  }
  if(cmd.resize&&(!next.category||cmd.resize!==true||!Object.hasOwn(patch,"category")||item.locked))return null;
  return next;
}


// Informational distance counter only. This is deliberately not the former
// movement-budget ledger; no stat can prohibit a move based on distance.
export const MOVEMENT_DISTANCE_KEY="br.sociedade.iniciativa.v1/movement-distance-v1";
export const MOVEMENT_PATH_KEY="br.sociedade.iniciativa.v1/movement-path-v1";
const cleanOrigin=o=>o&&finite(o.x)&&finite(o.y)&&finite(o.z)?{x:o.x,y:o.y,z:o.z}:null;
const cleanPending=p=>p&&["h","v"].includes(p.axis)&&finite(p.cells)&&p.cells>EPS&&p.cells<=100000&&finite(p.cost)&&p.cost>=0&&p.cost<=400000&&[0,1,-1].includes(p.sign)?{axis:p.axis,cells:p.cells,cost:p.cost,sign:p.sign}:null;
export function readDistanceTracker(meta){
 const raw=meta?.[MOVEMENT_DISTANCE_KEY]||{},rows={};
 for(const [id,r] of Object.entries(raw.rows||{})){const origin=cleanOrigin(r?.origin);if(origin)rows[id]={origin,meters:finite(r.meters)?Math.max(0,r.meters):0,diagonal:finite(r.diagonal)?Math.max(0,r.diagonal):0,pending:cleanPending(r.pending)}}
 return {active:typeof raw.active==="string"?raw.active:null,round:finite(raw.round)?raw.round:1,rows};
}
export function readMovementDistance(meta,id){const row=meta?.[MOVEMENT_DISTANCE_KEY]?.rows?.[id];return row&&finite(row.meters)?Math.max(0,row.meters):0}
const originOf=t=>({x:t.center.x,y:t.center.y,z:t.altitude});
const emptyRow=t=>({origin:originOf(t),meters:0,diagonal:0,pending:null});
export function syncDistanceTracker(state,initiative,tokens){
 const active=typeof initiative?.active==="string"&&initiative.entries?.[initiative.active]?initiative.active:null,round=finite(initiative?.round)?initiative.round:1;
 if(!active)return {active:null,round,rows:{}};
 const rows={...state.rows},ids=new Set(tokens.filter(t=>initiative.entries[t.id]).map(t=>t.id));
 for(const id of Object.keys(rows))if(!ids.has(id))delete rows[id];
 for(const t of tokens)if(ids.has(t.id)&&(!rows[t.id]||t.id===active&&(state.active!==active||state.round!==round)))rows[t.id]=emptyRow(t);
 return {active,round,rows};
}
const altExtra=d=>{const pairs=Math.floor(d/2);return pairs+Math.max(0,d-2*pairs-1)};
function horizontalCost(dx,dy,grid,priorDiagonal=0){
 let cells,diagonal=0;
 if(grid.measurement==="EUCLIDEAN")cells=Math.hypot(dx,dy);
 else if(grid.measurement==="MANHATTAN")cells=dx+dy;
 else if(grid.measurement==="ALTERNATING"){const max=Math.max(dx,dy),mid=Math.min(dx,dy);diagonal=mid;cells=max+altExtra(priorDiagonal+mid)-altExtra(priorDiagonal)}
 else cells=Math.max(dx,dy);
 return {cells,diagonal};
}
// Transform edits may also shift the center by half a cell to fix parity;
// that administrative shift must not be charged as walking.
export function physicalResize(a,b){
 return a.cells!==b.cells||Math.abs(a.geom.width-b.geom.width)>EPS||Math.abs(a.geom.height-b.geom.height)>EPS||Math.abs((a.item.scale?.x??1)-(b.item.scale?.x??1))>EPS||Math.abs((a.item.scale?.y??1)-(b.item.scale?.y??1))>EPS;
}
function segmentDetails(a,b,grid,priorDiagonal,diagonalMode){
 // Ignore shifts due to a category resize, not true locomotion.
 const moved=!physicalResize(a,b)&&(Math.abs(a.item.position.x-b.item.position.x)>EPS||Math.abs(a.item.position.y-b.item.position.y)>EPS);
 const rise=b.altitude-a.altitude,sign=Math.sign(rise);
 let dx=moved?Math.abs(b.center.x-a.center.x)/grid.dpi:0,dy=moved?Math.abs(b.center.y-a.center.y)/grid.dpi:0;
 const dz=Math.abs(rise)/grid.meters;
 const paired=diagonalMode?Math.min(Math.max(dx,dy),dz):0;
 dx=Math.max(0,dx-paired);dy=Math.max(0,dy-paired);
 const h=horizontalCost(dx,dy,grid,priorDiagonal),vCells=dz-paired;
 const vCost=vCells*(sign>0?2:0.5);
 const pieces=[];
 if(Math.max(dx,dy)>EPS)pieces.push({axis:"h",cells:Math.max(dx,dy),cost:h.cells,sign:0});
 if(vCells>EPS)pieces.push({axis:"v",cells:vCells,cost:vCost,sign});
 return {meters:(h.cells+vCost+paired*(sign>0?3:1))*grid.meters,diagonal:h.diagonal,pieces};
}
// Tormenta20 JdA p.238: ascending 2× / 3× diagonally, descending 0.5× / 1× diagonally.
export function distanceSegment(a,b,grid,priorDiagonal=0){
 const d=segmentDetails(a,b,grid,priorDiagonal,!!a.settings?.diagonalTracker&&!!b.settings?.diagonalTracker);
 return {meters:d.meters,diagonal:d.diagonal};
}
// Pair only consecutive, unpaired steps from the same enabled interval.
// All costs are represented in grid cells to preserve exact fractional meters.
function pairPending(pending,piece){
 if(!pending)return {pending:piece,adjust:0};
 if(pending.axis===piece.axis){
   if(pending.sign!==piece.sign)return {pending:piece,adjust:0};
   return {pending:{...piece,cells:pending.cells+piece.cells,cost:pending.cost+piece.cost},adjust:0};
 }
 const count=Math.min(pending.cells,piece.cells),priorRate=pending.cost/pending.cells,rate=piece.cost/piece.cells;
 const v=pending.axis==="v"?pending:piece,official=v.sign>0?3:1;
 const remainder=(p,r)=>p.cells-count>EPS?{...p,cells:p.cells-count,cost:r*(p.cells-count)}:null;
 return {pending:remainder(piece,rate)||remainder(pending,priorRate),adjust:count*(official-priorRate-rate)};
}
function acceptedTrace(old,t,grid){
 const trace=t.item.metadata?.[MOVEMENT_PATH_KEY],prior=old.item.metadata?.[MOVEMENT_PATH_KEY];
 if(physicalResize(old,t)||!trace||trace.id!==t.id||typeof trace.nonce!=="string"||trace.nonce.length>128||trace.nonce===prior?.nonce||!Array.isArray(trace.points)||trace.points.length<2||trace.points.length>128||Math.abs(old.altitude-t.altitude)>EPS)return null;
 const samePos=(a,b)=>a&&b&&Math.abs(a.x-b.x)<.01&&Math.abs(a.y-b.y)<.01;
 if(!samePos(trace.points[0],old.item.position)||!samePos(trace.points.at(-1),t.item.position))return null;
 for(const p of trace.points)if(!finite(p?.x)||!finite(p?.y)||Math.abs(p.x)>1e9||Math.abs(p.y)>1e9)return null;
 // Native pointer tool commits grid-aligned preview points. All other moves
 // use their original committed segment; never trust a stale copied trace.
 const origin=old.item.position;
 if(trace.points.some(p=>Math.abs((p.x-origin.x)/grid.dpi-Math.round((p.x-origin.x)/grid.dpi))>.001||Math.abs((p.y-origin.y)/grid.dpi-Math.round((p.y-origin.y)/grid.dpi))>.001))return null;
 return trace.points.map((p,i)=>i===0?old:i===trace.points.length-1?t:{...old,item:{...old.item,position:p},center:{x:old.center.x+p.x-origin.x,y:old.center.y+p.y-origin.y}});
}
function addTravel(row,from,to,grid){
 const mode=!!from.settings?.diagonalTracker&&!!to.settings?.diagonalTracker;
 const segment=segmentDetails(from,to,grid,row.diagonal,mode);
 let pending=mode?cleanPending(row.pending):null,adjust=0;
 if(mode)for(const piece of segment.pieces){const p=pairPending(pending,piece);pending=p.pending;adjust+=p.adjust}
 if(segment.meters<=EPS)return pending===row.pending?row:{...row,pending};
 const atOrigin=Math.abs(to.center.x-row.origin.x)<.01&&Math.abs(to.center.y-row.origin.y)<.01&&Math.abs(to.altitude-row.origin.z)<.0001;
 return atOrigin?{...row,meters:0,diagonal:0,pending:null}:{...row,meters:Math.max(0,row.meters+segment.meters+adjust*grid.meters),diagonal:row.diagonal+segment.diagonal,pending};
}
export function trackAcceptedDistance(previous,current,state,initiative,grid){
 const synced=syncDistanceTracker(state,initiative,previous),rows={...synced.rows};
 if(!synced.active||grid.type!=="SQUARE"||!(grid.dpi>0)||!(grid.meters>0))return syncDistanceTracker(synced,initiative,current);
 const prev=new Map(previous.map(t=>[t.id,t]));
 for(const t of current){
   if(!initiative.entries[t.id])continue;const old=prev.get(t.id);if(!old||!rows[t.id]){rows[t.id]=emptyRow(t);continue}
   const trace=acceptedTrace(old,t,grid);let row=rows[t.id];
   // Translate the stored origin by the same administrative center change:
   // a different parity otherwise makes the pre-resize origin unreachable.
   if(physicalResize(old,t))row={...row,origin:{...row.origin,x:row.origin.x+t.center.x-old.center.x,y:row.origin.y+t.center.y-old.center.y}};
   if(trace){for(let i=1;i<trace.length;i++)row=addTravel(row,trace[i-1],trace[i],grid)}
   else row=addTravel(row,old,t,grid);
   rows[t.id]=row;
 }
 return syncDistanceTracker({...synced,rows},initiative,current);
}
