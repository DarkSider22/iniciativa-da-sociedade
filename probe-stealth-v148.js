import {O as OBR,d as buildEffect,M as NS} from "./stats-v120.js";
const KEY=NS+"/probe-local-v148",EVENT=NS+"/probe-local-event-v148";
const output=document.querySelector("#status"),find=()=>OBR.scene.local.getItems(item=>!!item.metadata?.[KEY]);
let busy=false,connection="";
async function report(message=""){
 const selected=await OBR.player.getSelection(),local=await find();
 let log=null;try{log=JSON.parse(localStorage.getItem(EVENT+":"+connection)||"null")}catch{}
 output.textContent=[message,"Seleção: "+(selected?.join(", ")||"nenhuma"),...local.map(t=>`${t.metadata[KEY].kind} · ${t.id} · x=${t.position?.x} y=${t.position?.y}`),log?"Eventos locais monitorados: "+log.count+"\nÚltimo proxy: "+JSON.stringify(log.proxy):"Sem registro de eventos"].filter(Boolean).join("\n");
}
async function selected(){
 const ids=await OBR.player.getSelection();if(ids?.length!==1)throw Error("Selecione uma única imagem compartilhada no mapa.");
 const item=(await OBR.scene.items.getItems(ids))[0];
 if(!item||item.type!=="IMAGE")throw Error("Selecione uma imagem original, não a réplica.");
 return item;
}
async function clear(){
 const items=await find();if(items.length)await OBR.scene.local.deleteItems(items.map(t=>t.id));try{localStorage.removeItem(EVENT+":"+connection)}catch{};await report("Itens de diagnóstico removidos.");
}
async function proxy(){
 const original=await selected(),dpi=await OBR.scene.grid.getDpi(),id=crypto.randomUUID(),item=structuredClone(original);
 delete item.attachedTo;item.id=id;item.name="Réplica local de teste";item.metadata={[KEY]:{kind:"proxy",source:original.id}};item.visible=true;item.locked=false;item.disableHit=false;item.disableAutoZIndex=false;item.position={x:original.position.x+2*dpi,y:original.position.y};item.zIndex=Date.now();
 await OBR.scene.local.addItems([item]);await report("Réplica criada duas casas à direita. Feche este painel, tente arrastar e reabra para conferir o evento.");
}
async function mask(){
 const original=await selected(),effect=buildEffect().name("Máscara experimental local").effectType("ATTACHMENT").sksl("half4 main(float2 coord) { return half4(0.0); }").blendMode("SRC").locked(true).disableHit(true).disableAutoZIndex(true).layer("ATTACHMENT").attachedTo(original.id).metadata({[KEY]:{kind:"mask",source:original.id}}).build();
 await OBR.scene.local.addItems([effect]);await report("Máscara local criada. Desmarque, clique onde o original estava e confira se a seleção ainda retorna o ID do original: "+original.id);
}
const bind=(id,fn)=>document.querySelector("#"+id).onclick=async()=>{if(busy)return;busy=true;try{if(!await OBR.scene.isReady())throw Error("Abra a cena de laboratório.");await fn()}catch(e){output.textContent="Falha: "+e.message}finally{busy=false}};
if(OBR.isAvailable)OBR.onReady(async()=>{connection=await OBR.player.getConnectionId();bind("proxy",proxy);bind("mask",mask);bind("refresh",()=>report());bind("clear",clear);await report()});else output.textContent="Abra somente no Owlbear Rodeo.";
