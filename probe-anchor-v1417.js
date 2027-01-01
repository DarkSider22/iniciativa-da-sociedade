import {O as OBR,M as NS} from "./stats-v120.js";
const key=NS+"/probe-anchor-v1417",blank=new URL("./cc-transparent-v1417.png",location.href).href;
const output=document.querySelector("#status"),clone=v=>JSON.parse(JSON.stringify(v));
const get=async()=> (await OBR.scene.items.getItems(t=>t.metadata?.[key]?.test===true))[0];
const say=s=>output.textContent=s;
async function create(){
 if(await get())throw Error("Limpe a cópia existente primeiro.");
 const ids=await OBR.player.getSelection();if(ids?.length!==1)throw Error("Selecione um token original.");
 const t=(await OBR.scene.items.getItems(ids))[0];if(t?.type!=="IMAGE")throw Error("Selecione um token de imagem.");
 const c=clone(t),dpi=await OBR.scene.grid.getDpi();c.id=crypto.randomUUID();c.name="Sonda descartável";c.metadata={[key]:{test:true}};delete c.attachedTo;delete c.disableAttachmentBehavior;c.locked=false;c.disableHit=false;c.visible=true;c.layer="PROP";
 c.scale={x:dpi/(c.image.width*(dpi/c.grid.dpi)),y:dpi/(c.image.width*(dpi/c.grid.dpi))};c.position=await OBR.viewport.inverseTransformPoint({x:(await OBR.viewport.getWidth())*.72,y:(await OBR.viewport.getHeight())*.45});
 await OBR.scene.items.addItems([c]);const f=await get();if(!f)throw Error("SDK não criou cópia.");await OBR.player.select([c.id],true);say("Cópia criada: "+f.id+" · imagem original intacta.");
}
async function hide(){
 const c=await get();if(!c)throw Error("Crie cópia primeiro.");if(c.metadata[key].saved)throw Error("Já modificada.");
 await OBR.scene.items.updateItems([c.id],drafts=>{const t=drafts[0];if(!t||!t.metadata?.[key]?.test)return;
 t.metadata[key]={test:true,saved:{image:clone(t.image),text:clone(t.text??null),disableHit:!!t.disableHit,visible:t.visible!==false}};
 t.image={...t.image,url:blank,mime:"image/png"};if(t.text)t.text={...t.text,plainText:"",richText:[{type:"paragraph",children:[{text:""}]}]};t.disableHit=true;t.visible=false;
 });
 const t=await get();await OBR.player.select([],true);say("URL alterada: "+(t.image.url===blank)+" · dimensões preservadas: "+(t.image.width===c.image.width&&t.image.height===c.image.height)+" · texto vazio: "+(!t.text?.plainText)+" · clique desabilitado: "+t.disableHit+" · backup: "+Boolean(t.metadata[key].saved));
}
async function restore(){
 const c=await get();const saved=c?.metadata?.[key]?.saved;if(!saved)throw Error("Cópia ainda não modificada.");
 await OBR.scene.items.updateItems([c.id],ds=>{const t=ds[0];if(!t?.metadata?.[key]?.test)return;const b=t.metadata[key].saved;t.image=b.image;if(b.text)t.text=b.text;t.disableHit=b.disableHit;t.visible=b.visible;t.metadata[key]={test:true}});
 const t=await get();say("Restaurada: "+(t.image.url===saved.image.url)+" · texto: "+(t.text?.plainText===saved.text?.plainText)+" · ID: "+t.id);await OBR.player.select([t.id],true);
}
async function clear(){const t=await get();if(t)await OBR.scene.items.deleteItems([t.id]);say("Cópia descartável removida; original intacto.")}
let busy=false;function bind(id,fn){document.getElementById(id).onclick=async()=>{if(busy)return;busy=true;try{if(await OBR.player.getRole()!=="GM"||!await OBR.scene.isReady())throw Error("Abra como mestre na sala de laboratório.");await fn()}catch(e){say("Falha: "+e.message)}finally{busy=false}}}
OBR.onReady(()=>{bind("create",create);bind("hide",hide);bind("restore",restore);bind("clear",clear);say("Pronto somente para cena de laboratório.")});
