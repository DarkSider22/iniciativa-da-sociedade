// Explicit GM-only token deletion, including render proxies. The local proxy
// is not authoritative; its disappearance alone never signifies deletion.
import {M as NS,e as isToken} from "./stats-v120.js";
import {STEALTH_PROXY_KEY,isManaged,matchesProxy} from "./stealth-core-v1417.js";
const token=t=>isToken(t)&&["CHARACTER","MOUNT","PROP"].includes(t.layer);
export async function deleteSelectedTokensAsGM(api,selection,valid=()=>true){
 if(!valid()||!await api.scene.isReady()||await api.player.getRole()!=="GM")return false;
 const ids=[...new Set((selection||[]).map(p=>typeof p==="string"?p:p?.id).filter(Boolean))];
 if(!ids.length||!valid())return false;
 const [normal,local]=await Promise.all([api.scene.items.getItems(ids),api.scene.local.getItems(ids)]);
 const sharedById=new Map(normal.map(t=>[t.id,t])),localById=new Map(local.map(t=>[t.id,t]));
 const proxies=ids.filter(id=>!sharedById.has(id)).map(id=>localById.get(id));
 if(proxies.some(p=>!p?.metadata?.[STEALTH_PROXY_KEY]))return false;
 const proxySourceIds=[...new Set(proxies.map(p=>p.metadata[STEALTH_PROXY_KEY]?.sourceId).filter(Boolean))];
 const sources=proxySourceIds.length?await api.scene.items.getItems(proxySourceIds):[],byId=new Map(sources.map(t=>[t.id,t]));
 const targetIds=[];
 for(const id of ids){
  const original=sharedById.get(id);
  if(original){if(!token(original)||original.metadata?.[STEALTH_PROXY_KEY])return false;targetIds.push(original.id);continue}
  const p=localById.get(id),source=byId.get(p?.metadata?.[STEALTH_PROXY_KEY]?.sourceId);
  if(!token(source)||!isManaged(source)||source.visible!==false||!matchesProxy(p,source))return false;
  targetIds.push(source.id);
 }
 const unique=[...new Set(targetIds)];
 // Match native token deletion: remove only actual attached descendants.
 let attached=[];if(api.scene.items.getItemAttachments)attached=await api.scene.items.getItemAttachments(unique);
 const all=new Set(unique);let found=true;
 while(found){found=false;for(const item of attached)if(item?.id&&all.has(item.attachedTo)&&!all.has(item.id)){all.add(item.id);found=true}}
 if(!valid()||!await api.scene.isReady()||await api.player.getRole()!=="GM"||!valid())return false;
 await api.scene.items.deleteItems([...all]);
 return true;
}
// Older tests/integrators can keep the name, with the same strict GM fence.
export const deleteSelectedStealthProxies=deleteSelectedTokensAsGM;
export async function registerStealthProxyDeletion(api){
 let epoch=0;const unsubscribe=api.scene.onReadyChange?.(()=>epoch++);
 const id=NS+"/delete-stealth-proxy";
 await api.contextMenu.create({id,icons:["CHARACTER","MOUNT","PROP"].map(layer=>({icon:new URL("./stealth-proxy-delete-v1424.svg",location.href).href,label:"Excluir token (mestre)",filter:{roles:["GM"],min:1,every:[{key:"type",value:"IMAGE"},{key:"layer",value:layer}]}})),
  onClick:async context=>{const stamp=epoch;try{if(!await deleteSelectedTokensAsGM(api,context.items,()=>stamp===epoch))await api.notification.show("Não foi possível excluir os tokens selecionados.","WARNING")}catch(error){console.warn("Exclusão de token:",error);await api.notification.show("Não foi possível excluir o token.","WARNING").catch(()=>{})}}
 });
 return async()=>{unsubscribe?.();await api.contextMenu.remove(id)};
}
