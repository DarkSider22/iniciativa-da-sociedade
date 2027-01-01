export const GLOW_KEY="br.sociedade.iniciativa.v1/glow-color-v1";
export const DEFAULT_GLOW="#F4C876";
export function normalizeGlow(value){return typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)?value.toUpperCase():null}
export function glowColorForBand(value,original,index){const color=normalizeGlow(value)||DEFAULT_GLOW;if(color===DEFAULT_GLOW)return original;const weights=[-.16,-.08,0,.22,.44],f=weights[Math.min(4,index)]??0;const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).map(v=>Math.round(f<0?v*(1+f):v+(255-v)*f));return "#"+rgb.map(v=>v.toString(16).padStart(2,"0")).join("").toUpperCase()}
