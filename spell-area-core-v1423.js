// Geometria 2D de áreas; nenhum efeito sobre atributos ou itens compartilhados.
import {O as OBR,M as NS,b as buildPath,e as isToken,p as tokenName,j as readStats,playerIds} from "./stats-v120.js";
import {auraGeometry,metersPerCell} from "./aura-core-v1419.js";
import {makeStealthVisibility,logicalToken,turnStealthOptions} from "./stealth-core-v1417.js";
export const AREA_TOOL=NS+"/spell-area-tool",AREA_MODE=NS+"/spell-area-mode",AREA_MODAL=NS+"/spell-area-modal",AREA_CHANNEL=NS+"/spell-area-local",AREA_MARK=NS+"/spell-area-preview-v1",AREA_CELL_MARK=NS+"/spell-area-cells-v1",AREA_OWNER_MARK=NS+"/spell-area-owner-v2",AREA_TARGET_MARK=NS+"/spell-area-targets-v2",AREA_SHARED_CHANNEL=NS+"/spell-area-shared-v2";
const EPS=1e-7, TAU=Math.PI*2;
const dot=(a,b)=>a.x*b.x+a.y*b.y,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),cross=(a,b)=>a.x*b.y-a.y*b.x;
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e8&&Math.abs(p.y)<1e8;
export const DEFAULT_AREA=Object.freeze({shape:"cone",length:9,width:1.5,angle:60,includeOrigin:true,snapToken:true,coverage:"half",stroke:3,persistent:false,dynamic:true});
export const SHAPE_LABELS={cone:"Cone (sopro)",line:"Linha",circle:"Círculo",square:"Quadrado / cubo"};
export function sanitizeArea(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const shape=raw.shape||DEFAULT_AREA.shape,length=Number(raw.length??DEFAULT_AREA.length),width=shape==="line"?Number(raw.width??DEFAULT_AREA.width):DEFAULT_AREA.width,angle=shape==="cone"?Number(raw.angle??DEFAULT_AREA.angle):DEFAULT_AREA.angle,stroke=Number(raw.stroke??DEFAULT_AREA.stroke);
 if(!Object.hasOwn(SHAPE_LABELS,shape)||!(length>0&&length<=300)||!(width>0&&width<=300)||!(angle>=1&&angle<=180)||!(stroke>=1&&stroke<=12))return null;
 return{shape,length,width,angle,includeOrigin:true,snapToken:raw.snapToken!==false,coverage:["half","partial","full"].includes(raw.coverage)?raw.coverage:"half",stroke,persistent:raw.persistent===true,dynamic:raw.dynamic!==false};
}
export function makeArea(raw,origin,aim,grid,sourceId=null){
 const settings=sanitizeArea(raw);
 if(!settings||!validPoint(origin)||!grid||!Number.isFinite(grid.dpi)||grid.dpi<=0)return null;
 const factor=grid.dpi/metersPerCell(grid.scale);
 if(!(factor>0))return null;
 const delta=validPoint(aim)?sub(aim,origin):{x:1,y:0};
 const dir=Math.atan2(delta.y,delta.x),L=settings.length*factor,W=settings.width*factor,halfAngle=settings.angle*Math.PI/360;
 return{...settings,origin:{...origin},direction:dir,worldLength:L,worldWidth:W,halfAngle,sourceId:typeof sourceId==="string"?sourceId:null};
}
const rotate=(x,y,angle)=>({x:x*Math.cos(angle)-y*Math.sin(angle),y:x*Math.sin(angle)+y*Math.cos(angle)});
export function areaLocalPolygon(a){
 const L=a.worldLength,W=a.worldWidth;
 if(a.shape==="line")return[{x:0,y:-W/2},{x:L,y:-W/2},{x:L,y:W/2},{x:0,y:W/2}].map(p=>rotate(p.x,p.y,a.direction));
 if(a.shape==="square")return[{x:-L/2,y:-L/2},{x:L/2,y:-L/2},{x:L/2,y:L/2},{x:-L/2,y:L/2}].map(p=>rotate(p.x,p.y,a.direction));
 const count=a.shape==="cone"?Math.max(16,Math.ceil(a.angle/2)):128,start=a.shape==="cone"?a.direction-a.halfAngle:0,span=a.shape==="cone"?a.halfAngle*2:TAU;
 const out=a.shape==="cone"?[{x:0,y:0}]:[];
 for(let i=0;i<(a.shape==="cone"?count+1:count);i++){const t=start+i*span/count;out.push({x:L*Math.cos(t),y:L*Math.sin(t)})}
 return out;
}
export function tokenFootprint(token,grid){
 if(!isToken(token))return null;
 const g=auraGeometry(token,{radius:0,shape:"square",origin:"edge"},grid);
 if(!g||!(g.rx>0&&g.ry>0))return null;
 const angle=(token.rotation||0)*Math.PI/180;
 return [[-g.rx,-g.ry],[g.rx,-g.ry],[g.rx,g.ry],[-g.rx,g.ry]].map(([x,y])=>{const p=rotate(x,y,angle);return{x:g.center.x+p.x,y:g.center.y+p.y}});
}
export function tokenCenter(token,grid){
 const p=tokenFootprint(token,grid);return p?{x:p.reduce((s,v)=>s+v.x,0)/p.length,y:p.reduce((s,v)=>s+v.y,0)/p.length}:null;
}
function project(poly,axis){const v=poly.map(p=>dot(p,axis));return[Math.min(...v),Math.max(...v)]}
function convexIntersects(a,b){
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const d=sub(poly[(i+1)%poly.length],poly[i]),h=Math.hypot(d.x,d.y);if(h<EPS)continue;
  const axis={x:d.y/h,y:-d.x/h},[amin,amax]=project(a,axis),[bmin,bmax]=project(b,axis);
  if(Math.min(amax,bmax)-Math.max(amin,bmin)<=EPS)return false;
 }
 return true;
}
function polygonArea(p){let a=0;for(let i=0;i<p.length;i++)a+=cross(p[i],p[(i+1)%p.length]);return Math.abs(a)/2;}
function clipHalf(poly,f){
 const result=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],fa=f(a),fb=f(b),insideA=fa>=-EPS,insideB=fb>=-EPS;
  if(insideA)result.push(a);
  if(insideA!==insideB){const t=fa/(fa-fb);result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})}
 }
 return result;
}
function circleHits(poly,r){
 if(poly.length<3||polygonArea(poly)<=EPS)return false;
 let sign=0,contains=true,min=Infinity;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],d=sub(b,a),c=cross(a,b);
  if(Math.abs(c)>EPS){const curr=Math.sign(c);if(sign&&sign!==curr)contains=false;sign=curr}
  const d2=dot(d,d),t=d2>EPS?Math.max(0,Math.min(1,-dot(a,d)/d2)):0;
  min=Math.min(min,Math.hypot(a.x+t*d.x,a.y+t*d.y));
 }
 return contains||min<r-EPS;
}
export function areaHitsFootprint(area,worldPoly){
 if(!area||!Array.isArray(worldPoly)||worldPoly.length<3)return false;
 let p=worldPoly.map(v=>sub(v,area.origin));
 if(area.shape==="circle")return circleHits(p,area.worldLength);
 if(area.shape==="cone"){
  // Interseção exata: recorta o polígono pela cunha e pelo raio circular.
  const a=rotate(1,0,area.direction-area.halfAngle),b=rotate(1,0,area.direction+area.halfAngle);
  p=clipHalf(p,v=>cross(a,v));if(p.length<3)return false;
  p=clipHalf(p,v=>cross(v,b));return circleHits(p,area.worldLength);
 }
 return convexIntersects(p,areaLocalPolygon(area));
}
export function findAreaTargets(area,items,grid,visible=()=>true){
 return items.filter(t=>isToken(t)&&visible(t)&&!(area.shape==="cone"&&t.id===area.sourceId)&&areaHitsFootprint(area,tokenFootprint(t,grid)));
}
export async function readAreaContext(api=OBR){
 const g=api.scene.grid;
 const gridPromise=Promise.all([g.getDpi(),g.getScale().catch(()=>null),g.getType().catch(()=>null),g.getMeasurement().catch(()=>null)]).then(([dpi,scale,type,measurement])=>({dpi,scale,type,measurement}));
 const [items,metadata,grid,id,role,party]=await Promise.all([api.scene.items.getItems(),api.scene.getMetadata(),gridPromise,api.player.getId(),api.player.getRole(),api.party.getPlayers()]);
 const actor={id,role},players=playerIds(party,actor),stats=readStats(metadata[NS+"/stats-v1"]);
 const visibility=makeStealthVisibility(items,stats,players,actor,turnStealthOptions(items,stats,players,actor,metadata[NS],grid));
 const lattice=await nativeGridLattice(g,grid);
 return{items,grid,lattice,visible:visibility,actor,metadata};
}
export function areaPreviewPath(area,owner,passageIds=[]){
 const polygon=areaLocalPolygon(area),commands=polygon.map((p,i)=>[i?1:0,p.x,p.y]);commands.push([5]);
 return buildPath().name("Área de magia · Castelo Celeste").locked(true).disableHit(true).disableAutoZIndex(true).layer("DRAWING").metadata({[AREA_MARK]:{settings:{shape:area.shape,length:area.length,width:area.width,angle:area.angle,includeOrigin:area.includeOrigin,snapToken:area.snapToken,coverage:area.coverage,stroke:area.stroke,persistent:area.persistent},origin:area.origin,direction:area.direction,sourceId:area.sourceId,sourceFootprint:area.sourceFootprint||null,excludedCells:area.excludedCells||[],passageIds},[AREA_OWNER_MARK]:owner}).commands(commands).fillColor("#C4A5FF").fillOpacity(.19).strokeColor("#E2C9FF").strokeOpacity(.9).strokeWidth(area.stroke??3).position(area.origin).scale({x:1,y:1}).rotation(0).zIndex(Date.now()).build();
}
export function areaFromMarker(mark,grid){
 if(!validPoint(mark?.origin)||!Number.isFinite(mark?.direction))return null;
 const area=makeArea(mark.settings,mark.origin,{x:mark.origin.x+Math.cos(mark.direction),y:mark.origin.y+Math.sin(mark.direction)},grid,mark.sourceId);if(area&&Array.isArray(mark.sourceFootprint)&&mark.sourceFootprint.every(validPoint))area.sourceFootprint=mark.sourceFootprint;if(area&&Array.isArray(mark.excludedCells))area.excludedCells=mark.excludedCells.filter(validPoint).slice(0,1200);return area;
}
export function areaTargetTokens(area,ctx,cells=highlightedCells(area,ctx.lattice)){
 const candidates=cells?ctx.items.filter(t=>{
  if(!isToken(t)||!ctx.visible(t)||(area.shape==="cone"&&t.id===area.sourceId))return false;
  const p=tokenFootprint(t,ctx.grid);return !!p&&cells.some(cell=>convexIntersects(p,cell));
 }):findAreaTargets(area,ctx.items,ctx.grid,ctx.visible);
 if(!area.persistent||!Array.isArray(ctx.passageIds)||!ctx.passageIds.length)return candidates;
 const ids=new Set(candidates.map(t=>t.id)),passage=new Set(ctx.passageIds);
 for(const t of ctx.items)if(!ids.has(t.id)&&passage.has(t.id)&&isToken(t)&&ctx.visible(t)&&!(area.shape==="cone"&&t.id===area.sourceId)){ids.add(t.id);candidates.push(t)}
 return candidates;
}
export function areaResult(area,ctx){
 return areaTargetTokens(area,ctx).map(t=>({id:t.id,name:tokenName(logicalToken(t))||"Token"})).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
}
// Only geometry is transmitted. No target identity, token ID, names, lists,
// attributes, or even caster footprint are sent to another connection.
export function publicAreaMarker(area){
 if(!area)return null;
 return {settings:{shape:area.shape,length:area.length,width:area.width,angle:area.angle,coverage:area.coverage,stroke:area.stroke,persistent:area.persistent},origin:{x:area.origin.x,y:area.origin.y},direction:area.direction,excludedCells:Array.isArray(area.excludedCells)?area.excludedCells.map(p=>({x:p.x,y:p.y})):[]};
}
export function readPublicAreaMarker(mark,grid){
 if(!mark||typeof mark!=="object"||!validPoint(mark.origin)||!Number.isFinite(mark.direction)||!sanitizeArea(mark.settings))return null;
 const area=areaFromMarker({settings:mark.settings,origin:mark.origin,direction:Math.atan2(Math.sin(mark.direction),Math.cos(mark.direction))},grid);if(area&&Array.isArray(mark.excludedCells))area.excludedCells=mark.excludedCells.filter(validPoint).slice(0,1200).map(p=>({x:p.x,y:p.y}));return area;
}
function markerKind(item){
 return item.metadata?.[AREA_MARK]?"shape":item.metadata?.[AREA_CELL_MARK]?"cells":item.metadata?.[AREA_TARGET_MARK]?"targets":null;
}
function areaTargetPreviewPath(area,tokens,ctx,owner){
 const commands=[];
 for(const token of tokens.slice(0,150)){
  const poly=tokenFootprint(token,ctx.grid),center=tokenCenter(token,ctx.grid);if(!poly||!center)continue;
  // An external amber rim remains visible around the token image (which is
  // drawn above the DRAWING layer). Do not attach to a hidden scene item.
  const pad=Math.max(4,ctx.grid.dpi*.045);
  poly.forEach((p,i)=>{const q=sub(p,center),len=Math.hypot(q.x,q.y)||1;commands.push([i?1:0,p.x+pad*q.x/len-area.origin.x,p.y+pad*q.y/len-area.origin.y])});
  commands.push([5]);
 }
 if(!commands.length)return null;
 return buildPath().name("Alvos válidos · Castelo Celeste").locked(true).disableHit(true).disableAutoZIndex(true).layer("DRAWING").metadata({[AREA_TARGET_MARK]:true,[AREA_OWNER_MARK]:owner}).commands(commands).fillColor("#FFC96E").fillOpacity(0).strokeColor("#FFD16E").strokeOpacity(1).strokeWidth(Math.max(4,area.stroke??3,ctx.grid.dpi*.045)).position(area.origin).scale({x:1,y:1}).rotation(0).zIndex(Date.now()+1).build();
}
export async function clearAreaPreview(api=OBR,owner=null){
 const old=await api.scene.local.getItems(i=>!!markerKind(i)&&(owner===null||i.metadata?.[AREA_OWNER_MARK]===owner));
 if(old.length)await api.scene.local.deleteItems(old.map(i=>i.id));
}
// Ignore volatile zIndex/ID when geometry, style and metadata have not changed.
export function sameAreaPath(a,b){
 return JSON.stringify([a.commands,a.position,a.style,a.metadata])===JSON.stringify([b.commands,b.position,b.style,b.metadata]);
}
export async function showAreaPreview(area,api=OBR,lattice=null,owner,context=null){
 if(!area)return clearAreaPreview(api,owner);
 const cells=highlightedCells(area,lattice),desired=[areaPreviewPath(area,owner,context?.passageIds||[])];
 if(context?.nativeOutline){desired[0].style={...desired[0].style,fillOpacity:0,strokeOpacity:0}}
 if(cells?.length)desired.push(areaCellPreviewPath(area,cells,owner));
 if(context){const targets=areaTargetTokens(area,context,cells);const outline=areaTargetPreviewPath(area,targets,context,owner);if(outline)desired.push(outline)}
 const old=await api.scene.local.getItems(i=>!!markerKind(i)&&i.metadata?.[AREA_OWNER_MARK]===owner);
 const byKind=new Map(old.map(i=>[markerKind(i),i])),wanted=new Set(desired.map(markerKind)),remove=old.filter(i=>!wanted.has(markerKind(i))||byKind.get(markerKind(i))?.id!==i.id).map(i=>i.id);
 const add=[],update=new Map();
 for(const next of desired){
  const existing=byKind.get(markerKind(next));
  if(!existing){add.push(next);continue}
  if(!sameAreaPath(existing,next))update.set(existing.id,next);
 }
 if(remove.length)await api.scene.local.deleteItems(remove);
 // Keep path IDs stable during the drag; update in place instead of recreating
 // and flickering at every pointer frame. Fall back only on older local APIs.
 if(update.size){
  if(typeof api.scene.local.updateItems==="function")await api.scene.local.updateItems([...update.keys()],items=>{for(const item of items){const next=update.get(item.id);if(next){item.commands=next.commands;item.position=next.position;item.metadata=next.metadata;item.style=next.style}}});
  else{await api.scene.local.deleteItems([...update.keys()]);add.push(...update.values())}
 }
 if(add.length)await api.scene.local.addItems(add);
}
// Resolve actual lattice from center-only native snap. Owlbear documentation:
// HEX_VERTICAL DPI is width, HEX_HORIZONTAL DPI is height. Validate predicted
// basis against the host's snap instead of displaying misaligned cells.
export async function nativeGridLattice(api,grid){
 const d=grid?.dpi,type=grid?.type;
 if(!(d>0)||!["SQUARE","HEX_VERTICAL","HEX_HORIZONTAL"].includes(type)||typeof api?.snapPosition!=="function")return null;
 try{
  const snap=p=>api.snapPosition(p,1,false,true);
  const center=await snap({x:0,y:0});if(!validPoint(center))return null;
  let u,v,offsets;
  if(type==="SQUARE"){u={x:d,y:0};v={x:0,y:d};offsets=[{x:-d/2,y:-d/2},{x:d/2,y:-d/2},{x:d/2,y:d/2},{x:-d/2,y:d/2}]}
  else {
   const vertical=type==="HEX_VERTICAL",r=d/Math.sqrt(3),s=vertical?Math.PI/6:0;
   offsets=Array.from({length:6},(_,i)=>rotate(r,0,s+i*Math.PI/3));
   u=vertical?{x:d,y:0}:{x:d*Math.sqrt(3)/2,y:d/2};v=vertical?{x:d/2,y:d*Math.sqrt(3)/2}:{x:0,y:d};
  }
  const add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}),neighbors=[add(center,u),add(center,v),add(add(center,u),v)];
  const results=await Promise.all(neighbors.map(snap));
  if(!results.every((p,i)=>validPoint(p)&&Math.hypot(p.x-neighbors[i].x,p.y-neighbors[i].y)<Math.max(.01,d*.005)))return null;
  return{center,u,v,offsets,dpi:d,type};
 }catch{return null}
}
function pointInsideArea(area,worldPoint){
 const p=sub(worldPoint,area.origin),L=area.worldLength,W=area.worldWidth;
 if(area.shape==="circle")return Math.hypot(p.x,p.y)<=L+EPS;
 const q=rotate(p.x,p.y,-area.direction);
 if(area.shape==="square")return Math.abs(q.x)<=L/2+EPS&&Math.abs(q.y)<=L/2+EPS;
 if(area.shape==="line")return q.x>=-EPS&&q.x<=L+EPS&&Math.abs(q.y)<=W/2+EPS;
 return Math.hypot(q.x,q.y)<=L+EPS&&q.x>=-EPS&&(Math.abs(q.y)<=q.x*Math.tan(area.halfAngle)+EPS||area.halfAngle>=Math.PI/2-EPS);
}
// Bounded memoization of geometry independent of tokens/turn changes.
const coveredCellCache=new Map();
export function highlightedCells(area,lattice,limit=1200){
 if(!area||!lattice)return null;
 const sig=JSON.stringify([area.shape,area.origin,area.direction,area.worldLength,area.worldWidth,area.halfAngle,area.coverage,area.sourceFootprint,area.excludedCells,lattice,limit]);
 if(coveredCellCache.has(sig)){const cached=coveredCellCache.get(sig);coveredCellCache.delete(sig);coveredCellCache.set(sig,cached);return cached}
 const result=computeHighlightedCells(area,lattice,limit);coveredCellCache.set(sig,result);
 if(coveredCellCache.size>16)coveredCellCache.delete(coveredCellCache.keys().next().value);
 return result;
}
function computeHighlightedCells(area,lattice,limit=1200){
 if(!area||!lattice||(area.coverage==="half"&&lattice.type!=="SQUARE"))return null;
 const shape=areaLocalPolygon(area),{center,u,v,offsets,dpi}=lattice,det=cross(u,v);if(!Number.isFinite(det)||Math.abs(det)<EPS)return null;
 // Expand bounds by one cell to include partially covered hexes and squares.
 // Index bounds are calculated through the inverse basis; the native snap
 // establishes actual grid translation, including maps with nonzero origins.
 const xs=shape.map(p=>p.x+area.origin.x),ys=shape.map(p=>p.y+area.origin.y),pad=dpi*1.5;
 const corners=[[Math.min(...xs)-pad,Math.min(...ys)-pad],[Math.max(...xs)+pad,Math.min(...ys)-pad],[Math.max(...xs)+pad,Math.max(...ys)+pad],[Math.min(...xs)-pad,Math.max(...ys)+pad]];
 const ij=corners.map(([x,y])=>{const p=sub({x,y},center);return[cross(p,v)/det,cross(u,p)/det]});
 const imin=Math.floor(Math.min(...ij.map(p=>p[0]))),imax=Math.ceil(Math.max(...ij.map(p=>p[0]))),jmin=Math.floor(Math.min(...ij.map(p=>p[1]))),jmax=Math.ceil(Math.max(...ij.map(p=>p[1])));
 if(![imin,imax,jmin,jmax].every(Number.isFinite)||(imax-imin+1)*(jmax-jmin+1)>limit*12)return null;
 const out=[],excluded=new Set((area.excludedCells||[]).map(p=>Math.round(p.x*1000)+"/"+Math.round(p.y*1000)));
 for(let i=imin;i<=imax;i++)for(let j=jmin;j<=jmax;j++){
  const c={x:center.x+i*u.x+j*v.x,y:center.y+i*u.y+j*v.y};
  if(excluded.has(Math.round(c.x*1000)+"/"+Math.round(c.y*1000)))continue;
  const p=offsets.map(o=>({x:c.x+o.x,y:c.y+o.y}));
  if(area.shape==="cone"&&area.sourceFootprint&&convexIntersects(p,area.sourceFootprint))continue;
  const covered=area.coverage==="full"?p.every(v=>pointInsideArea(area,v)):area.coverage==="half"?intersectionArea(area,p)+polygonArea(p)*1e-8>=polygonArea(p)/2:areaHitsFootprint(area,p);
  if(covered){
   out.push(p);if(out.length>limit)return null;
  }
 }
 return out;
}
function areaCellPreviewPath(area,cells,owner){
 const commands=[];
 for(const cell of cells){cell.forEach((p,i)=>commands.push([i?1:0,p.x-area.origin.x,p.y-area.origin.y]));commands.push([5])}
 return buildPath().name("Casas atingidas · Castelo Celeste").locked(true).disableHit(true).disableAutoZIndex(true).layer("DRAWING").metadata({[AREA_CELL_MARK]:true,[AREA_OWNER_MARK]:owner}).commands(commands).fillColor("#AF8CFA").fillOpacity(.23).strokeColor("#D5BDFF").strokeOpacity(.58).strokeWidth(1.6).position(area.origin).scale({x:1,y:1}).rotation(0).zIndex(Date.now()-1).build();
}

// Exact area enclosed by an arbitrary polygon and a centered circle:
// split each edge at its analytic circle intersections; inside intervals
// contribute oriented triangles, outside intervals oriented circular sectors.
function circleIntersectionArea(poly,r){
 if(poly.length<3)return 0;
 let total=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],d=sub(b,a),d2=dot(d,d);if(d2<=EPS)continue;
  const B=2*dot(a,d),C=dot(a,a)-r*r,disc=B*B-4*d2*C,ts=[0,1];
  if(disc>0){const root=Math.sqrt(disc);for(const t of [(-B-root)/(2*d2),(-B+root)/(2*d2)])if(t>0&&t<1)ts.push(t)}
  ts.sort((a,b)=>a-b);
  const at=t=>({x:a.x+t*d.x,y:a.y+t*d.y});
  for(let j=0;j<ts.length-1;j++){
   const p=at(ts[j]),q=at(ts[j+1]),m=at((ts[j]+ts[j+1])/2);
   total+=dot(m,m)<=r*r?cross(p,q)/2:r*r*Math.atan2(cross(p,q),dot(p,q))/2;
  }
 }
 return Math.abs(total);
}
export function intersectionArea(area,worldPoly){
 if(!area||!worldPoly?.length)return 0;
 let p=worldPoly.map(v=>sub(v,area.origin));
 if(area.shape==="cone"){
  const a=rotate(1,0,area.direction-area.halfAngle),b=rotate(1,0,area.direction+area.halfAngle);
  p=clipHalf(p,v=>cross(a,v));p=clipHalf(p,v=>cross(v,b));
  return circleIntersectionArea(p,area.worldLength);
 }
 if(area.shape==="circle")return circleIntersectionArea(p,area.worldLength);
 const boundary=areaLocalPolygon(area);
 for(let i=0;i<boundary.length&&p.length;i++){
  const a=boundary[i],b=boundary[(i+1)%boundary.length],d=sub(b,a);
  p=clipHalf(p,v=>cross(d,sub(v,a)));
 }
 return polygonArea(p);
}
// Medieval table placement: square-grid cone orientation is restricted to
// nearest 45°. Cardinal use 60° from an adjacent cell center; diagonal use
// 90° starting in an outward grid corner. Spheres always snap to grid corners.
export function placeArea(raw,start,aim,ctx,source=null){
 const settings=sanitizeArea(raw);if(!settings||!validPoint(start)||!validPoint(aim))return null;
 const {grid,lattice}=ctx;
 const square=lattice?.type==="SQUARE"&&lattice?.dpi>0;
 let origin={...start},target={...aim},sourceId=source?.id||null,sourcePoly=source?tokenFootprint(source,grid):null,center=source?tokenCenter(source,grid):null;
 if(settings.snapToken&&center)origin={...center};
 if(settings.shape==="cone"){
  const dir=Math.atan2(aim.y-start.y,aim.x-start.x),step=Math.round(dir/(Math.PI/4)),diagonal=Math.abs(step)%2===1,angle=step*Math.PI/4;
  settings.angle=diagonal?90:60;
  if(square){
   const d=lattice.dpi,c=lattice.center,dx=Math.round(Math.cos(angle)),dy=Math.round(Math.sin(angle));
   const snap=(value,base)=>base+Math.round((value-base)/d)*d;
   const corner=(value,base)=>snap(value,base-d/2),cell=(value,base)=>snap(value,base);
   if(sourcePoly){
    const xs=sourcePoly.map(p=>p.x),ys=sourcePoly.map(p=>p.y),loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
    const outsideCorner=(sign,lo,hi,base)=>{const edge=sign>0?hi:lo,offset=base-d/2,k=(edge-offset)/d;return offset+(sign>0?Math.ceil(k-EPS):Math.floor(k+EPS))*d};
    if(diagonal)origin={x:outsideCorner(dx,loX,hiX,c.x),y:outsideCorner(dy,loY,hiY,c.y)};
    else if(dx)origin={x:outsideCorner(dx,loX,hiX,c.x)+dx*d/2,y:cell(Math.max(loY,Math.min(hiY-EPS,start.y)),c.y)};
    else origin={x:cell(Math.max(loX,Math.min(hiX-EPS,start.x)),c.x),y:outsideCorner(dy,loY,hiY,c.y)+dy*d/2};
   }else origin=diagonal?{x:corner(origin.x,c.x),y:corner(origin.y,c.y)}:{x:cell(origin.x,c.x),y:cell(origin.y,c.y)};
  }
  target={x:origin.x+Math.cos(angle),y:origin.y+Math.sin(angle)};
 }else if(settings.shape==="circle"&&square){
  const {center:c,dpi:d}=lattice,nearestCorner=(v,base)=>base-d/2+Math.round((v-(base-d/2))/d)*d;
  origin={x:nearestCorner(origin.x,c.x),y:nearestCorner(origin.y,c.y)};
 }
 if(settings.shape==="square")target={x:origin.x+1,y:origin.y};
 const area=makeArea(settings,origin,target,grid,sourceId);
 if(area&&settings.shape==="cone"&&sourcePoly){
  area.sourceFootprint=sourcePoly;
  const all=highlightedCells({...area,sourceFootprint:null},lattice);
  if(all)area.excludedCells=all.filter(p=>convexIntersects(p,sourcePoly)).map(p=>({x:p.reduce((n,v)=>n+v.x,0)/p.length,y:p.reduce((n,v)=>n+v.y,0)/p.length}));
 }
 return area;
}

// The saved native drawing is a single selectable item, so deleting it removes
// the geometry atomically. Targets/cell marks always live in local scene only.
export const AREA_SAVED_MARK=NS+"/spell-area-saved-v1",AREA_DRAFT_CHANNEL=NS+"/spell-area-draft-v3";
export function isSavedArea(item){return item?.type==="PATH"&&item.metadata?.[AREA_SAVED_MARK]?.version===1}
export function nativeAreaPath(area){
 const marker=publicAreaMarker(area),polygon=areaLocalPolygon(area),commands=polygon.map((p,i)=>[i?1:0,p.x,p.y]);commands.push([5]);
 return buildPath().name(SHAPE_LABELS[area.shape]+" · "+area.length+" m"+(area.persistent?" · persistente":"")).locked(false).disableHit(false).layer("DRAWING")
  .metadata({[AREA_SAVED_MARK]:{version:1,marker}}).commands(commands).fillColor("#C4A5FF").fillOpacity(.19).strokeColor("#E2C9FF").strokeOpacity(.9).strokeWidth(area.stroke??3).position(area.origin).scale({x:1,y:1}).rotation(0).build()
}
export function nativeAreaFromItem(item,grid){
 if(!isSavedArea(item))return null;
 const original=readPublicAreaMarker(item.metadata[AREA_SAVED_MARK].marker,grid);
 if(!original||!validPoint(item.position))return null;
 const sx=Math.abs(Number(item.scale?.x)||1),sy=Math.abs(Number(item.scale?.y)||1),scale=(sx+sy)/2,rotation=(Number(item.rotation)||0)*Math.PI/180;
 if(!Number.isFinite(scale)||scale<=0||scale>100||Math.abs(sx-sy)>1e-3)return null;
 const point=p=>{const d=sub(p,original.origin),v=rotate(d.x*scale,d.y*scale,rotation);return{x:item.position.x+v.x,y:item.position.y+v.y}};
 return {...original,origin:{...item.position},direction:original.direction+rotation,worldLength:original.worldLength*scale,worldWidth:original.worldWidth*scale,length:original.length*scale,width:original.width*scale,
 excludedCells:(original.excludedCells||[]).map(point)};
}
export function placeDraggedArea(raw,start,aim,ctx,source=null){
 const settings=sanitizeArea(raw);if(!settings)return null;
 const preliminary=placeArea(settings,start,aim,ctx,source);if(!preliminary||!settings.dynamic)return preliminary;
 const delta=sub(aim,preliminary.origin),dpi=ctx.grid.dpi,cell=metersPerCell(ctx.grid.scale);
 let worldLength;
 if(settings.shape==="square"){
  const d=ctx.lattice?.dpi||dpi,c=ctx.lattice?.center,base=c?{x:c.x-d/2,y:c.y-d/2}:null;
  const corner=base?{x:base.x+Math.round((preliminary.origin.x-base.x)/d)*d,y:base.y+Math.round((preliminary.origin.y-base.y)/d)*d}:preliminary.origin;
  const dx=aim.x-corner.x,dy=aim.y-corner.y,side=Math.min(300,Math.max(cell,Math.round(Math.max(Math.abs(dx),Math.abs(dy))/dpi)*cell));
  const worldSide=side/cell*dpi,center={x:corner.x+(dx<0?-1:1)*worldSide/2,y:corner.y+(dy<0?-1:1)*worldSide/2};
  return makeArea({...settings,length:side},center,{x:center.x+1,y:center.y},ctx.grid);
 }
 else if(settings.shape==="cone"||settings.shape==="line")worldLength=Math.max(0,dot(delta,{x:Math.cos(preliminary.direction),y:Math.sin(preliminary.direction)}));
 else worldLength=Math.hypot(delta.x,delta.y);
 settings.length=Math.min(300,Math.max(cell,Math.round(worldLength/dpi)*cell));
 return placeArea(settings,start,aim,ctx,source);
}
// A simple vector measurement readout during interaction; no separate saved
// scene object is necessary (the saved item's name also carries its length).
export function nativeAreaLabel(area,grid){
 const glyphs={"0":"abcdef","1":"bc","2":"abdeg","3":"abcdg","4":"bcfg","5":"acdfg","6":"acdefg","7":"abc","8":"abcdefg","9":"abcdfg","m":"efg","o":"cdeg"};
 const seg={a:[0,0,1,0],b:[1,0,1,1],c:[1,1,1,2],d:[0,2,1,2],e:[0,1,0,2],f:[0,0,0,1],g:[0,1,1,1]},unit=Math.max(grid.dpi*.12,8),txt=String(Math.round(area.length*100)/100).replace(".",",")+" m",commands=[];
 let x=0;
 for(const ch of txt){
  for(const k of glyphs[ch]||""){const p=seg[k];commands.push([0,(x+p[0])*unit,p[1]*unit],[1,(x+p[2])*unit,p[3]*unit])}
  if(ch===",")commands.push([0,x*unit,2*unit],[1,(x-.15)*unit,2.25*unit]);
  x+=ch===" "?0.65:1.5;
 }
 const anchor=area.shape==="cone"||area.shape==="line"?{x:area.origin.x+Math.cos(area.direction)*area.worldLength,y:area.origin.y+Math.sin(area.direction)*area.worldLength}:{x:area.origin.x,y:area.origin.y-area.worldLength*.5};
 return buildPath().name("Medida da área").locked(true).disableHit(true).layer("DRAWING").commands(commands).fillOpacity(0).strokeColor("#FFFFFF").strokeOpacity(1).strokeWidth(Math.max(2,unit*.17)).position({x:anchor.x-x*unit/2,y:anchor.y-unit*3}).scale({x:1,y:1}).build();
}
