// Native local transform edits from an explicitly selected GM proxy can be
// forwarded to its hidden original, without altering appearance/visibility.
// Player replicas retain the old position-only authenticated relay.
import {STEALTH_NATIVE_KEY, STEALTH_PROXY_KEY, matchesProxy, isManaged} from "./stealth-core-v1417.js";
import {visualToken} from "./stealth-appearance-v1417.js";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const goodPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e7&&Math.abs(p.y)<1e7;
const goodScale=p=>goodPoint(p)&&Math.abs(p.x)>=.0001&&Math.abs(p.y)>=.0001&&Math.abs(p.x)<=1000&&Math.abs(p.y)<=1000;
export const gmProxyEditKey=t=>JSON.stringify([t?.id,t?.position,t?.scale,t?.rotation??0,t?.locked===true,t?.visible,t?.metadata?.[STEALTH_NATIVE_KEY]?.revision,visualToken(t)?.disableHit]);
export function proxyNativeEdit(source,want,proxy){
 if(!matchesProxy(proxy,source)||!want||!matchesProxy(want,source)||source.visible!==false||proxy.visible!==true||proxy.disableHit!==want.disableHit)return null;
 const lockChanged=proxy.locked!==want.locked;
 const scaleChanged=!same(proxy.scale,want.scale),rotationChanged=(proxy.rotation??0)!==(want.rotation??0);
 if(!lockChanged&&!scaleChanged&&!rotationChanged)return null; // position only uses previous relay
 if(typeof proxy.locked!=="boolean"||!goodPoint(proxy.position)||!goodScale(proxy.scale)||!Number.isFinite(proxy.rotation??0)||Math.abs(proxy.rotation??0)>360000)return null;
 if((scaleChanged||rotationChanged)&&source.locked===true)return null;
 const patch={};
 if(lockChanged)patch.locked=proxy.locked;
 if(scaleChanged)patch.scale={...proxy.scale};
 if(rotationChanged)patch.rotation=proxy.rotation??0;
 // Native corner resize can move the center; preserve that committed position.
 if((scaleChanged||rotationChanged)&&!same(proxy.position,want.position))patch.position={...proxy.position};
 return patch
}
export async function applyGmProxyNativeEdit(api,source,want,proxy,valid=()=>true){
 const patch=proxyNativeEdit(source,want,proxy);
 if(!patch||!valid()||!await api.scene.isReady()||await api.player.getRole()!=="GM")return false;
 // A native transform must be an edit on the currently selected real proxy.
 const ids=await api.player.getSelection();if(!ids.includes(proxy.id)||!valid())return false;
 const [shared,local]=await Promise.all([api.scene.items.getItems([source.id]),api.scene.local.getItems([proxy.id])]);
 const fresh=shared[0],current=local[0],expected=gmProxyEditKey(source);
 if(!valid()||!isManaged(fresh)||gmProxyEditKey(fresh)!==expected||!matchesProxy(current,fresh)||!same(proxyNativeEdit(fresh,want,current),patch))return false;
 if(await api.player.getRole()!=="GM"||!valid())return false;
 let changed=false;
 await api.scene.items.updateItems([source.id],items=>{const token=items[0];if(!valid()||!token||gmProxyEditKey(token)!==expected||!isManaged(token))return;Object.assign(token,patch);changed=true});
 return changed
}
