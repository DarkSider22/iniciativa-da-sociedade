import {applyAuraCommand,applyAuraPatch,getAuras,AURA_KEY} from "./aura-core-v1419.js";
import {logicalToken,isManaged} from "./stealth-core-v1417.js";
// The existing command handles ordinary tokens and GM allegiance; the only
// difference for a player's managed token is its saved logical eye state.
export async function applyLogicalAuraCommand(OBR,data,actor,still=()=>true){
 if(!Array.isArray(data.ids)||data.ids.length!==1||typeof data.ids[0]!=="string")return false;
 const token=(await OBR.scene.items.getItems(data.ids))[0];
 if(!still()||!token)return false;
 if(!isManaged(token)||actor?.role==="GM")return applyAuraCommand(data,actor,still);
 if(data.mode==="allegiance")return false;
 const next=applyAuraPatch(logicalToken(token),actor,data);if(!next)return false;
 if(JSON.stringify(next)===JSON.stringify(getAuras(token)))return true;
 let applied=false;
 await OBR.scene.items.updateItems([token.id],drafts=>{const t=drafts[0];if(!t||!still())return;const patch=applyAuraPatch(logicalToken(t),actor,data);if(!patch)return;t.metadata??={};if(patch.length)t.metadata[AURA_KEY]=patch;else delete t.metadata[AURA_KEY];applied=true});
 return applied;
}
