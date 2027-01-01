// Simplificação em subpixel e arredondamento curto de contornos fechados.
// Preserva pontas grandes, elimina os degraus do traçado raster em zoom alto.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function distanceToSegment(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;
 if(!d)return distance(p,a);
 const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d));
 return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function simplifyOpen(points,epsilon){
 if(points.length<=2)return points;
 const [a,b]=[points[0],points.at(-1)];let i=-1,d=epsilon;
 for(let k=1;k<points.length-1;k++){const q=distanceToSegment(points[k],a,b);if(q>d){d=q;i=k}}
 if(i<0)return [a,b];
 return [...simplifyOpen(points.slice(0,i+1),epsilon).slice(0,-1),...simplifyOpen(points.slice(i),epsilon)];
}
export function simplifyClosed(points,epsilon=1.05){
 if(points.length<5)return points;
 let j=1;for(let k=2;k<points.length;k++)if(distance(points[k],points[0])>distance(points[j],points[0]))j=k;
 const result=[...simplifyOpen(points.slice(0,j+1),epsilon).slice(0,-1),...simplifyOpen([...points.slice(j),points[0]],epsilon).slice(0,-1)];
 return result.length>=3?result:points;
}
function toward(p,q,radius){
 const d=distance(p,q),ratio=d?Math.min(.30,radius/d):0;
 return [p[0]+(q[0]-p[0])*ratio,p[1]+(q[1]-p[1])*ratio]
}
export function roundedContourCommands(loops,toWorld,radius=2.25){
 const commands=[];
 for(const p of loops){if(p.length<3)continue;
  const corners=p.map((point,i)=>({point,enter:toward(point,p[(i+p.length-1)%p.length],radius),exit:toward(point,p[(i+1)%p.length],radius)}));
  commands.push([0,...toWorld(corners[0].enter)]);
  for(let i=0;i<corners.length;i++){const c=corners[i];if(i)commands.push([1,...toWorld(c.enter)]);commands.push([2,...toWorld(c.point),...toWorld(c.exit)])}
  commands.push([1,...toWorld(corners[0].enter)],[5]);
 }
 return commands
}
