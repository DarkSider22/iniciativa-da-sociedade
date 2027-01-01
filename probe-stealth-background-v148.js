import {O as OBR,M as NS} from "./stats-v120.js";
const KEY=NS+"/probe-local-v148",EVENT=NS+"/probe-local-event-v148";
if(OBR.isAvailable)OBR.onReady(async()=>{
 const connection=await OBR.player.getConnectionId(),key=EVENT+":"+connection;let count=0,last="";
 OBR.scene.local.onChange(items=>{
  const proxy=items.filter(t=>t.metadata?.[KEY]?.kind==="proxy").map(t=>({id:t.id,position:t.position,rotation:t.rotation,scale:t.scale}));
  const sig=JSON.stringify(proxy);if(sig===last)return;last=sig;
  try{if(proxy.length)localStorage.setItem(key,JSON.stringify({count:++count,proxy}));else{count=0;localStorage.removeItem(key)}}catch{}
 });
 OBR.scene.onReadyChange(()=>{last="";count=0;try{localStorage.removeItem(key)}catch{}});
});
