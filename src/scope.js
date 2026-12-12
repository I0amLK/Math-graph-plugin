const BASES_GRAPH_TYPE="math-dependency-groups";
const BASES_LIMITS=Object.freeze({files:5000,groups:40,nodes:5000,bundles:180,checks:100000});
function basesLimit(unit,settings){
  const tr=graphTranslator(settings);
  throw Error(tr("basesLimit",{limit:BASES_LIMITS[unit],unit:tr("basesUnit"+unit[0].toUpperCase()+unit.slice(1))}));
}
function basesScope(result,settings){
  // Honor the native flat result limit as well as the native grouping.
  const tr=graphTranslator(settings),flatPaths=new Set();
  for(const entry of result?.data||[]){
    const path=entry?.file?.path;
    if(typeof path!=="string"||!path.endsWith(".md"))continue;
    flatPaths.add(path);
    if(flatPaths.size>BASES_LIMITS.files)basesLimit("files",settings);
  }
  if(!flatPaths.size)return {groups:[],byPath:new Map()};
  const nativeGroups=result?.groupedData||[];
  if(nativeGroups.length===1&&nativeGroups[0].key==null)throw Error(tr("basesConfigure"));
  const groups=[],byPath=new Map();
  for(const group of nativeGroups){
    let i=-1;
    for(const entry of group.entries||[]){
      const path=entry?.file?.path;
      if(!flatPaths.has(path))continue;
      if(byPath.has(path)){
        if(byPath.get(path)!==i)throw Error(tr("basesAmbiguous"));
        continue;
      }
      if(i<0){
        i=groups.length;
        const key=group.key,name=key instanceof NullValue||key==null?tr("basesUngrouped"):key.toString();
        groups.push(name);
      }
      byPath.set(path,i);
    }
  }
  return {groups,byPath};
}
function basesProjection(index,scope,localNodes,settings=index.settings){
  const owningGroup=new Map(),groupByOrdinal=new Map();
  for(const [path,i] of scope.byPath)for(const parsed of localNodes(path)||[]){
    const n=index.nodes.get(parsed.id);
    if(!n||n.path!==path||owningGroup.has(n.id))continue; // removed, unresolved or duplicate ID
    owningGroup.set(n.id,i);
    if(owningGroup.size>BASES_LIMITS.nodes)basesLimit("nodes",settings);
    let group=groupByOrdinal.get(i);
    if(!group){
      if(groupByOrdinal.size>=BASES_LIMITS.groups)basesLimit("groups",settings);
      const name=scope.groups[i],id="@bases.group."+i;
      group={id,code:id,kind:"unknown",label:name,title:name,memberCount:0,innerCount:0};
      groupByOrdinal.set(i,group);
    }
    group.memberCount++;
  }
  const bundled=new Map();
  let checks=0,crossCount=0;
  for(const [result,rGroup] of owningGroup){
    const resultGroup=groupByOrdinal.get(rGroup);
    // The parser has already deduplicated each node's direct prerequisites.
    for(const prerequisite of index.nodes.get(result).deps){
      if(++checks>BASES_LIMITS.checks)basesLimit("checks",settings);
      const pGroup=owningGroup.get(prerequisite);
      if(pGroup===undefined||prerequisite===result)continue;
      if(pGroup===rGroup){resultGroup.innerCount++;continue;}
      const key=JSON.stringify([pGroup,rGroup]),prerequisiteGroup=groupByOrdinal.get(pGroup);
      let edge=bundled.get(key);
      if(!edge){
        if(bundled.size>=BASES_LIMITS.bundles)basesLimit("bundles",settings);
        // Existing renderer uses source=result, target=prerequisite; displayed arrow is target → source.
        edge={source:resultGroup.id,target:prerequisiteGroup.id,kind:"proof",aux:false,
          from:prerequisiteGroup.label,to:resultGroup.label,pairs:[],opposite:false};
        bundled.set(key,edge);
      }
      edge.pairs.push([prerequisite,result]);
      crossCount++;
    }
  }
  for(const [key,edge] of bundled)edge.opposite=bundled.has(JSON.stringify(JSON.parse(key).reverse()));
  const nodes=[...groupByOrdinal.entries()].sort((a,b)=>a[0]-b[0]).map(([,group])=>group);
  return {nodes,links:[...bundled.values()],outside:[],crossCount,memberCount:owningGroup.size};
}

const NEIGHBORHOOD_CAP=30, NEIGHBORHOOD_EDGE_CAP=180;
function neighborhoodName(path){return path.split("/").at(-1).replace(/\.md$/i,"");}
function neighborhoodKey(target){return target.id||"@"+JSON.stringify([target.path,target.subpath||""]);}
function neighborhoodHeadingKey(text){return graphAuthorHeadingKey(graphHeadingDisplay(text));}
function neighborhoodWikiAlias(ref){
  const original=ref.original,split=original.indexOf("|",2);
  if(split<0||!original.endsWith("]]"))return null;
  const written=original.slice(split+1,-2).trim();
  if(!written)return null;
  const cached=typeof ref.displayText==="string"?ref.displayText.trim():"",at=ref.position?.start;
  return {text:cached||written,line:at?.line??Infinity,col:at?.col??Infinity};
}
function neighborhoodNativeAnchor(meta,heading){
  const heads=meta?.headings, key=neighborhoodHeadingKey(heading);
  const matches=Array.isArray(heads)?heads.filter(h=>neighborhoodHeadingKey(h.heading)===key):[];
  if(matches.length!==1||typeof resolveSubpath!=="function")return null;
  const line=matches[0].position?.start?.line;
  const options=[graphHeadingDisplay(matches[0].heading),matches[0].heading];
  if(typeof stripHeadingForLink==="function")options.push(stripHeadingForLink(options[0]));
  if(typeof stripHeading==="function")options.push(stripHeading(options[0]));
  for(const text of options){
    const subpath="#"+text, result=resolveSubpath(meta,subpath);
    if(result?.type==="heading"&&result.current?.position?.start?.line===line)return {subpath,result};
  }
  return null;
}
function neighborhoodProjection(app,index,request){
  const metadata=app.metadataCache,vault=app.vault,{center,wiki}=request;
  const file=vault.getAbstractFileByPath(center.path);
  const sourceNode=center.id&&index.nodes.get(center.id);
  if(file?.extension!=="md"||center.id&&sourceNode?.path!==center.path)
    throw Error(graphText(index.settings,"neighborhoodMissing"));
  const local=path=>(request.localNodes(path)||[]).filter(n=>index.nodes.get(n.id)?.path===path);
  const centerMeta=wiki||center.subpath?(metadata.getFileCache?.(file)??{}):null;
  const section=center.subpath&&typeof resolveSubpath==="function"?resolveSubpath(centerMeta??{},center.subpath):null;
  if(center.subpath&&!section)throw Error(graphText(index.settings,"neighborhoodMissing"));
  const seeds=sourceNode?[sourceNode]:center.subpath?[]:local(center.path);
  const nodes=new Map(),links=[],seen=new Set();
  let capped=false,typedChecks=0;
  const firstCenter=sourceNode||null;
  const card=n=>({...asOverviewNode(n,index.settings),center:{path:n.path,id:n.id}});
  const native=(path,subpath="",name="",result=null,alias=null)=>{
    const label=alias?.text||name||(subpath?subpath.slice(1):neighborhoodName(path));
    return {
      id:neighborhoodKey({path,subpath:result?result.type+":"+result.start.line+":"+(result.start.col??0):subpath}),
      path,subpath,center:{path,subpath,alias},kind:"unknown",
      label,title:label,alias,section:"other",heading:name,neighborhoodSource:true
    };
  };
  const hub=firstCenter?card(firstCenter):native(center.path,center.subpath||"",
    section?.type==="heading"?graphHeadingDisplay(section.current.heading):"",section||null,center.alias);
  function add(node){
    const previous=nodes.get(node.id);
    if(previous){
      // Use the earliest explicit caption in source order, not cache enumeration order.
      const a=node.alias,b=previous.alias;
      if(node.id!==hub.id&&a&&(!b||a.line<b.line||a.line===b.line&&
        (a.col<b.col||a.col===b.col&&a.text<b.text))){
        previous.label=previous.title=a.text;previous.alias=a;
        previous.center={...previous.center,alias:a};
      }
      return true;
    }
    if(nodes.size===NEIGHBORHOOD_CAP){capped=true;return false;}
    nodes.set(node.id,node);return true;
  }
  function join(a,b,kind){
    if(a.id===b.id)return;
    const key=JSON.stringify([a.id,b.id,kind]);
    if(seen.has(key)){add(a);add(b);return;}
    const extra=Number(!nodes.has(a.id))+Number(!nodes.has(b.id));
    if(links.length===NEIGHBORHOOD_EDGE_CAP||nodes.size+extra>NEIGHBORHOOD_CAP){capped=true;return;}
    seen.add(key);add(a);add(b);
    links.push({source:a.id,target:b.id,kind,aux:kind!=="proof",bridge:kind!=="wiki"&&a.path!==b.path});
  }
  if(sourceNode||!seeds.length||wiki)add(hub);
  if(seeds.length>120)capped=true;
  const typed=seeds.slice(0,120), cards=new Map();
  const of=n=>{
    if(!cards.has(n.id))cards.set(n.id,card(n));
    return cards.get(n.id);
  };
  function typedEdge(a,b,kind,external){
    if(++typedChecks>4000){capped=true;return;}
    const source=index.nodes.get(a),target=index.nodes.get(b);
    if(source&&target&&(source.path!==target.path)===external)join(of(source),of(target),kind);
  }
  for(const external of [true,false]){
    for(const n of typed){
      if(typedChecks>=4000)break;
      for(const dep of n.deps){if(typedChecks>=4000){capped=true;break;}typedEdge(n.id,dep,"proof",external);}
      for(const user of index.usedBy.get(n.id)||[]){if(typedChecks>=4000){capped=true;break;}typedEdge(user,n.id,"proof",external);}
      for(const r of n.related){if(typedChecks>=4000){capped=true;break;}typedEdge(n.id,r.id,r.kind,external);}
      for(const r of index.relatedBy.get(n.id)||[]){if(typedChecks>=4000){capped=true;break;}typedEdge(r.source,n.id,r.kind,external);}
    }
  }
  if(typedChecks>=4000)capped=true;
  for(const n of typed)add(of(n));
  if(wiki&&centerMeta){
    let linkChecks=0;
    const metaByPath=new Map([[center.path,centerMeta]]), localByPath=new Map();
    const getMeta=f=>{
      if(!metaByPath.has(f.path))metaByPath.set(f.path,metadata.getFileCache?.(f));
      return metaByPath.get(f.path);
    };
    function matchesAnnotated(f,target){
      if(target?.type!=="heading")return null;
      const name=neighborhoodHeadingKey(target.current.heading);
      if(!localByPath.has(f.path))localByPath.set(f.path,local(f.path));
      const matches=localByPath.get(f.path).filter(n=>neighborhoodHeadingKey(n.heading)===name);
      const headingMatches=(getMeta(f)?.headings||[]).filter(h=>neighborhoodHeadingKey(h.heading)===name);
      return matches.length===1&&headingMatches.length===1?of(matches[0]):null;
    }
    const anchor=sourceNode?neighborhoodNativeAnchor(centerMeta,sourceNode.heading):null;
    const focused=sourceNode||center.subpath, resolved=sourceNode?anchor?.result:section;
    function wikiLink(ref,sourceFile){
      if(typeof ref.original!=="string"||!ref.original.startsWith("[[")||typeof ref.link!=="string")return null;
      const i=ref.link.indexOf("#");
      const parsed=typeof parseLinktext==="function"?parseLinktext(ref.link):{
        path:i<0?ref.link:ref.link.slice(0,i),subpath:i<0?"":ref.link.slice(i)
      };
      const dest=parsed.path?metadata.getFirstLinkpathDest?.(parsed.path,sourceFile.path):sourceFile;
      if(dest?.extension!=="md")return null;
      const alias=neighborhoodWikiAlias(ref);
      if(!parsed.subpath)return {dest,subpath:"",result:null,alias};
      const meta=getMeta(dest),result=meta&&typeof resolveSubpath==="function"?resolveSubpath(meta,parsed.subpath):null;
      return result?.type==="heading"||result?.type==="block"?{dest,subpath:parsed.subpath,result,alias}:null;
    }
    const toCard=({dest,subpath,result,alias},useAlias=false)=>matchesAnnotated(dest,result)||
      native(dest.path,subpath,result?.type==="heading"?graphHeadingDisplay(result.current.heading):"",result,useAlias?alias:null);
    function fromCard(source,ref){
      const meta=getMeta(source),line=ref.position?.start?.line;
      let nearest=null;
      for(const h of meta?.headings||[]){
        const at=h.position?.start?.line;
        if(Number.isInteger(at)&&at<=line&&(!nearest||at>nearest.position.start.line))nearest=h;
      }
      const anchor=nearest&&neighborhoodNativeAnchor(meta,nearest.heading);
      return anchor?toCard({dest:source,...anchor}):native(source.path);
    }
    if(!focused||resolved){
      for(const ref of centerMeta.links||[]){
        if(++linkChecks>1200){capped=true;break;}
        if(focused){
          const start=ref.position?.start;
          if(!start||start.line<resolved.start.line||resolved.end&&(start.line>resolved.end.line||
            start.line===resolved.end.line&&(start.col??0)>=(resolved.end.col??0)))continue;
        }
        const target=wikiLink(ref,file);
        if(target)join(hub,toCard(target,true),"wiki");
      }
      const sources=request.wikiIncoming(center.path);
      if(sources.length>120)capped=true;
      for(const path of sources.slice(0,120)){
        if(linkChecks>=1200)break;
        if(!focused&&path===center.path)continue;
        const from=vault.getAbstractFileByPath(path);
        if(from?.extension!=="md")continue;
        for(const ref of getMeta(from)?.links||[]){
          if(++linkChecks>1200){capped=true;break;}
          const target=wikiLink(ref,from);
          if(target?.dest.path!==center.path)continue;
          if(focused&&(!target.result||target.result.type!==resolved.type||target.result.start.line!==resolved.start.line))continue;
          join(fromCard(from,ref),focused?hub:toCard(target),"wiki");
        }
      }
      if(linkChecks>=1200)capped=true;
    }
  }
  return {nodes:[...nodes.values()],links,outside:[],capped,centerId:hub.id};
}
