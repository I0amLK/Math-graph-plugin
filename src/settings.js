const GRAPH_KIND_KEY=/^[a-z][a-z0-9-]{0,31}$/;
const GRAPH_COLOR=/^#[0-9a-f]{6}$/i;
const MATH_RELATION_LABELS=Object.freeze({proof:"proofMath",example:"exampleMath"});
const STANDARD_RELATION_LABELS=Object.freeze({proof:"proofGeneral",example:"exampleGeneral"});
const GRAPH_BUILTIN_KINDS=Object.freeze({
  theorem:{labelKey:"kindTheorem",color:"#3b82f6"},lemma:{labelKey:"kindLemma",color:"#8b5cf6"},
  proposition:{labelKey:"kindProposition",color:"#0891b2"},corollary:{labelKey:"kindCorollary",color:"#21a166"},
  definition:{labelKey:"kindDefinition",color:"#c88a14"},example:{labelKey:"kindExample",color:"#eb6934"},
  remark:{labelKey:"kindRemark",color:"#788396"},unknown:{labelKey:"kindUnknown",color:"#9aa3ad"}
});
const GRAPH_RELATION_KEYS=Object.freeze(["proof","related","method","note","example"]);
const GRAPH_CUSTOM_KIND_LIMIT=64;
function graphHasControls(text,includeLineSeparators=false){
  for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i);
    if(code<32||code===127||(includeLineSeparators&&(code===0x2028||code===0x2029)))return true;
  }
  return false;
}
function graphLabel(value){
  if(typeof value!=="string")return "";
  const s=value.trim();
  return s&&[...s].length<=40&&!graphHasControls(s)?s:"";
}
function recognizesMathHeadings(settings){
  return typeof settings?.inferMathHeadings==="boolean"?settings.inferMathHeadings:settings?.preset==="math";
}
function normalizeGraphSettings(raw){
  const nodeKinds=Object.create(null),relationshipLabels=Object.create(null);
  const rawKinds=raw?.nodeKinds;
  if(rawKinds&&typeof rawKinds==="object"&&!Array.isArray(rawKinds)){
    let customCount=0;
    for(const [key,item] of Object.entries(rawKinds)){
      const label=graphLabel(item?.label), color=typeof item?.color==="string"?item.color.trim().toLowerCase():"";
      if(!GRAPH_KIND_KEY.test(key)||key==="unknown"||!label||!GRAPH_COLOR.test(color))continue;
      if(!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)&&customCount++>=GRAPH_CUSTOM_KIND_LIMIT)continue;
      nodeKinds[key]={label,color};
    }
  }
  for(const key of GRAPH_RELATION_KEYS){
    const label=graphLabel(raw?.relationshipLabels?.[key]);
    if(label)relationshipLabels[key]=label;
  }
  const language=raw?.language==="en"?"en":"zh-CN";
  const defaults=Array.isArray(raw?.mathRelationLabels)?raw.mathRelationLabels:raw?.preset==="math"?Object.keys(MATH_RELATION_LABELS):[];
  const mathRelationLabels=Object.keys(MATH_RELATION_LABELS).filter(key=>defaults.includes(key)&&!Object.hasOwn(relationshipLabels,key));
  const nodeTemplates=graphTemplateRecords(raw?.nodeTemplates);
  return {...(nodeTemplates.length?{nodeTemplates}:{}),language,inferMathHeadings:recognizesMathHeadings(raw),nodeKinds,relationshipLabels,mathRelationLabels,insertRelationshipWiki:raw?.insertRelationshipWiki!==false,readingFrames:raw?.readingFrames!==false,readingRangeFill:raw?.readingRangeFill!==false,readingDependencyButton:raw?.readingDependencyButton===true};
}
function applyMathPreset(settings){
  return normalizeGraphSettings({...settings,mathRelationLabels:Object.keys(MATH_RELATION_LABELS)});
}
function nodeKindInfo(kind,settings){
  const key=GRAPH_KIND_KEY.test(kind||"")?kind:"unknown";
  if(settings?.nodeKinds&&Object.hasOwn(settings.nodeKinds,key))return settings.nodeKinds[key];
  if(Object.hasOwn(GRAPH_BUILTIN_KINDS,key)){
    const builtin=GRAPH_BUILTIN_KINDS[key];
    return {label:graphText(settings,builtin.labelKey),color:builtin.color};
  }
  return {label:key,color:GRAPH_BUILTIN_KINDS.unknown.color};
}
function standardRelationshipLabel(kind,settings){
  const key=Object.hasOwn(STANDARD_RELATION_LABELS,kind)?STANDARD_RELATION_LABELS[kind]:kind==="method"?"method":kind==="note"?"note":"related";
  return graphText(settings,key);
}
function relationshipLabel(kind,settings){
  if(settings?.relationshipLabels&&Object.hasOwn(settings.relationshipLabels,kind))return settings.relationshipLabels[kind];
  const math=Array.isArray(settings?.mathRelationLabels)?settings.mathRelationLabels.includes(kind):settings?.preset==="math";
  if(math&&Object.hasOwn(MATH_RELATION_LABELS,kind))return graphText(settings,MATH_RELATION_LABELS[kind]);
  return standardRelationshipLabel(kind,settings);
}
