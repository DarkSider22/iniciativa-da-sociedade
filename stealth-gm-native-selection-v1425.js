// Select the authoritative shared item when the GM clicks its local presentation.
// Never interpret disappearance of a local presentation as an instruction to delete.
import { STEALTH_PROXY_KEY, matchesProxy, isManaged } from "./stealth-core-v1417.js";
const same = (a,b) => JSON.stringify(a??[])===JSON.stringify(b??[]);
export async function remapGmNativeSelection(api, requested, allowed, valid=()=>true) {
 if (!Array.isArray(requested)||!requested.length||!valid()||await api.player.getRole()!=="GM"||!await api.scene.isReady()) return false;
 if (!valid())return false;
 const proxyIds=requested.filter(id=>allowed.has(id));
 if(!proxyIds.length)return false;
 const local=await api.scene.local.getItems(proxyIds);
 if(!valid())return false;
 const candidate=new Map(local.map(p=>[p.id,p]));
 const originals=await api.scene.items.getItems([...new Set(proxyIds.map(id=>allowed.get(id)))]);
 const sourceById=new Map(originals.map(t=>[t.id,t]));
 const next=[...new Set(requested.map(id=>{
  const p=candidate.get(id),s=sourceById.get(allowed.get(id));
  return p&&s&&isManaged(s)&&s.visible===false&&matchesProxy(p,s)&&p.metadata?.[STEALTH_PROXY_KEY]?.sourceId===s.id?s.id:id;
 }))];
 if(same(next,requested)||!valid()||await api.player.getRole()!=="GM")return false;
 if(!same(await api.player.getSelection(),requested)||!valid())return false;
 // Native Delete, Transform, lock, and owner actions now target the shared ID.
 // No direct deletion or other mutation of the shared item is performed here.
 await api.player.select(next,true);
 return true;
}
