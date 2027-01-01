// Native Image.text supports either a plain label or Slate-style rich nodes.
// Only the fallback asset name receives legacy filename/suffix cleanup.
export const NAME_LIMIT=120;
const normalize=v=>typeof v==="string"?v.replace(/\s+/gu," ").trim():"";
const richChildren=nodes=>Array.isArray(nodes)?nodes.map(n=>typeof n?.text==="string"?n.text:Array.isArray(n?.children)?richChildren(n.children):"").join(nodes.some(n=>Array.isArray(n?.children))?" ":""):"";
export function nativeTokenLabel(item){
 const t=item?.text;
 if(!t)return "";
 // Respect the actual displayed representation so a cleared RICH label
 // doesn't resurrect stale plain text, or vice versa.
 if(t.type==="RICH"&&Array.isArray(t.richText))return normalize(richChildren(t.richText));
 if(t.type==="PLAIN"||typeof t.plainText==="string")return normalize(t.plainText);
 return normalize(richChildren(t.richText));
}
export function tokenName(item){
 const label=nativeTokenLabel(item);if(label)return label;
 return normalize(item?.name).replace(/\.(?:webm|gif|webp|png|jpe?g)$/i,"").replace(/(?:\s*[-–—_|]\s*|\s+)(?:Revisado(?:\s+\d+)?|Owlbear(?:\s+HD)?|Animado|HD|628|1254)\s*$/gi,"").trim()||"Sem nome";
}
export function validateOptionalName(value){
 if(value===undefined||value===null)return true;
 return typeof value==="string"&&Array.from(normalize(value)).length<=NAME_LIMIT;
}
const firstText=nodes=>{
 if(!Array.isArray(nodes))return null;
 for(const n of nodes){if(typeof n?.text==="string")return n;const found=firstText(n?.children);if(found)return found}
 return null;
};
const defaultStyle={padding:0,fontFamily:"Roboto",fontSize:16,fontWeight:400,textAlign:"CENTER",textAlignVertical:"TOP",fillColor:"white",fillOpacity:1,strokeColor:"white",strokeOpacity:1,strokeWidth:0,lineHeight:1.5};
// Only call on an authorized native IMAGE draft. Blank/omitted is a strict
// no-op. The asset's name, image position, transforms and text style survive.
export function applyOptionalTokenName(item,value){
 if(!validateOptionalName(value))return false;
 const name=normalize(value);if(!name)return true;
 if(item?.type!=="IMAGE")return false;
 const old=item.text??{},leaf=firstText(old.richText);
 const marks={};if(typeof leaf?.bold==="boolean")marks.bold=leaf.bold;if(typeof leaf?.italic==="boolean")marks.italic=leaf.italic;
 item.text={...old,plainText:name,richText:[{type:"paragraph",children:[{...marks,text:name}]}],type:old.type==="RICH"?"RICH":"PLAIN",width:old.width??"AUTO",height:old.height??"AUTO",style:old.style??{...defaultStyle}};
 if(item.textItemType!=="LABEL"&&item.textItemType!=="TEXT")item.textItemType="LABEL";
 return true;
}
