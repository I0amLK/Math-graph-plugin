// Strict authoring and navigation, invoked by an explicit action, never on keypress.
// All coordinates are ephemeral, zero-based and derived from the exact same note.
// The saved graph still has one ID and one set of depends_on edges per result.
function graphLocations(text,path,settings,outline=graphAuthorOutline(text)){
  const anchors=new Map(),declared=new Map(),parsed=scan(text,path,settings,anchors,outline,declared);
  const marked=new Set(),present=new Map(),conflict=new Set(),byBlock=new Map();
  const {rows,headings}=outline,markers=[];
  const review={rows,rangeScan:outline.rangeScan,lookupOnly:true,onMarker(id,line){marked.add(id);markers.push(line);}};
  const {ranges}=MGIndex.graphFileContext(text,path,parsed,review);
  for(const n of parsed.nodes)present.set(n.id,n);
  const seen=new Set();
  for(const n of declared.values()){
    if(seen.has(n.id))conflict.add(n.id);
    seen.add(n.id);
  }
  // Bind each metadata fence to the same ID returned by the original scanner.
  // Do not infer ownership by order. A heading only supplies a picker scope.
  let h=0,section=null,barrier=outline.body-1,broken=outline.brokenFront||review.limited;
  const locations=new Map();
  for(const block of outline.fences){
    if(block.tag!==TAG)continue;
    while(h<headings.length&&headings[h].line<block.start){
      section=headings[h++];barrier=Math.max(barrier,section.endHeading);
    }
    const lower=barrier;barrier=block.end??rows.length;
    if(block.end===null){broken=true;break;}
    const node=declared.get(block.start);
    if(!node||conflict.has(node.id)||present.get(node.id)!==node)continue;
    const id=node.id,range=ranges.get(id),span=anchors.get(id);
    if(marked.has(id)&&!range)continue;
    if(!range||span&&span.end!==block.start)continue;
    if(range&&(range.startLine<=lower||range.endLine>=block.start||
        span&&(span.start<range.startLine||span.start>range.endLine)))continue;
    const place={node,outline,section,block,range,span,lower};
    locations.set(id,place);byBlock.set(block,place);
  }
  if(broken){locations.clear();byBlock.clear();}
  return {outline,parsed,locations,byBlock,markers,ranges};
}
function graphRangeLocation(info,n){
  if(info.parsed.errors.length)return null;
  const loc=info.locations.get(n.id);
  if(!loc||n.path!==loc.node.path||
      n.heading!=null&&n.heading!==loc.node.heading)return null;
  return loc.range?loc:null;
}
function graphLocationFor(info,n){
  const place=graphRangeLocation(info,n);
  return place&&n.anchor===place.node.anchor?place:null;
}
function graphBlockValid(meta,place,block=meta?.blocks?.[place?.node.anchor]){
  const id=place?.node.anchor;
  if(!id||!place.span||!Object.hasOwn(meta?.blocks||{},id)||block?.id!==id)return false;
  const start=block.position?.start?.line,end=block.position?.end?.line;
  return Number.isSafeInteger(start)&&start>place.lower&&start<=place.span.start&&end===place.span.start&&
    (!place.range||start>=place.range.startLine&&end<=place.range.endLine);
}
function graphNodeLocation(text,n,settings){
  return graphLocationFor(graphLocations(text,n.path,settings),n);
}
function graphLocationBody(text,n,prepared=null){
  const place=graphRangeLocation(prepared||graphLocations(text,n.path),n);
  if(!place)return null;
  const {span,range,outline}=place;
  const start=range?.startLine??span.start,stop=range?range.endLine+1:span.end;
  const body=outline.rows.slice(start,stop);
  if(span)body[span.start-start]=body[span.start-start].replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"");
  return body.join("\n").trim();
}
function graphSourceAt(text,path,settings,outline,line,op){
  const info=graphLocations(text,path,settings,outline);
  if(info.parsed.errors.length)return {error:"authorMalformed"};
  if(op)op.review=info;
  const active=[...info.ranges].find(([,v])=>v.startLine<=line&&line<=v.endLine);
  if(active){
    const exact=info.locations.get(active[0]);
    return exact?.range?exact:{error:"authorRangeInvalid"};
  }
  let section=null;
  for(const heading of outline.headings){if(heading.line>line)break;section=heading;}
  if(section&&line<=section.endHeading)return {error:"authorUnsafeCursor"};
  while(section&&!section.setext&&!section.blocks.length)section=section.parent;
  const blocks=section?.blocks??outline.fences.filter(f=>f.tag===TAG&&f.start<(outline.headings[0]?.line??outline.rows.length));
  if(!blocks.length)return {error:"authorNoNode"};
  const choices=blocks.map(b=>info.byBlock.get(b)).filter(Boolean);
  if(!choices.length)return {error:"authorRangeInvalid"};
  // Outside all boxes the text may be a separate proof, an example or unrelated
  // discussion. No silent fallback even if the list contains just one result.
  const eligible=choices.filter(c=>c.range);
  return eligible.length?{error:"authorChooseSource",choices:eligible}:{error:"authorAmbiguous"};
}
function graphAuthorTarget(text,path,target,settings,review){
  if(path!==target.path)return null;
  // Matching a previous picker snapshot is not a native locator check.
  // A changed declaration requires a fresh selection, even for a graph-only edit.
  const place=review?graphLocationFor(review,target):graphNodeLocation(text,target,settings);
  if(!place)return null;
  return {heading:place.section,headings:place.outline.headings,place};
}
function graphAuthorWikiNode(app,file,text,subpath,settings,review){
  const info=review||graphLocations(text,file.path,settings),{parsed,outline}=info;
  const meta=app.metadataCache?.getFileCache?.(file);
  if(parsed.errors.length)return null;
  const checked=loc=>graphBlockValid(meta,loc)?loc.node:null;
  if(!subpath){
    if(parsed.nodes.length!==1)return null;
    const only=parsed.nodes[0];
    return graphRangeLocation(info,only)?.node??null;
  }
  if(!meta||typeof resolveSubpath!=="function")return null;
  if(subpath.startsWith("#^")){
    const id=subpath.slice(2);
    if(!NATIVE_BLOCK_ID.test(id)||!MGChapters.chapterBlockValid(meta.blocks?.[id],id))return null;
  }
  const result=resolveSubpath(meta,subpath);
  if(result?.type==="block"){
    const id=result.block?.id;
    if(!NATIVE_BLOCK_ID.test(id||"")||subpath!=="#^"+id)return null;
    const node=parsed.nodes.find(n=>n.anchor===id);
    const loc=node&&graphLocationFor(info,node);
    return graphBlockValid(meta,loc,result.block)?checked(loc):null;
  }
  if(result?.type!=="heading"||subpath.startsWith("#^"))return null;
  const h=result.current,head=outline.headings.find(v=>v.line===h?.position?.start?.line);
  if(!head||head.setext||head.blocks.length!==1||typeof h.heading!=="string"||
     graphAuthorHeadingMatches(outline,head.name).length!==1||
     graphLauncherHeadingKey(head.name)!==graphLauncherHeadingKey(h.heading)||
     graphLauncherHeadingKey(subpath.slice(1).split("#").at(-1))!==graphLauncherHeadingKey(h.heading))return null;
  // A heading link includes its subsections. Do not silently promote a
  // heading with multiple results, even when only one is directly below it.
  if(outline.fences.some(f=>f.tag===TAG&&f!==head.blocks[0]&&f.start>head.line&&f.start<head.stop))return null;
  const loc=info.byBlock.get(head.blocks[0]);
  return loc?.range&&loc.node.heading===head.name?loc.node:null;
}
function graphSourceEligible(plugin,file,index,loc){
  const n=loc?.node;
  if(!n||index.duplicates.has(n.id)||plugin.snapshotGeneration!=null&&plugin.snapshotGeneration!==plugin.generation)return false;
  const old=index.nodes.get(n.id);
  if(old&&(old.path!==file.path||old.heading!==n.heading))return false;
  return !!old&&!!loc.range;
}
function graphSourcePicker(plugin,capture,index,source,exclude,proceed){
  const file=capture.file;
  // A source is the verified range around the citation (or the user's
  // explicit choice), never a native locator on an unrelated paragraph.
  const eligible=loc=>loc.node.id!==exclude&&graphSourceEligible(plugin,file,index,loc);
  const valid=()=>graphAuthorStillCurrent(plugin,capture)&&
    plugin.app.vault.getAbstractFileByPath(capture.path)===file;
  const select=loc=>{
    if(!valid())return graphAuthorNotice(plugin,"authorChanged");
    if(!eligible(loc))return graphAuthorNotice(plugin,"authorRangeInvalid");
    capture.source=loc;return proceed(loc);
  };
  if(!source.choices)return select(source);
  const choices=source.choices.filter(eligible);
  if(!choices.length)return graphAuthorNotice(plugin,"authorRangeInvalid");
  new GraphAuthorPicker(plugin,"authorChooseSource",choices,
    loc=>loc.node.title+" · "+loc.node.id,
    loc=>{if(choices.includes(loc))select(loc);}).open();
}
function graphVerifiedAnchor(app,file,place){
  const meta=app.metadataCache?.getFileCache?.(file);
  return graphBlockValid(meta,place)?"^"+place.node.anchor:"";
}
// Only a native link uses a native anchor. A graph action opens a verified
// TFile and then scrolls to the selected canonical range in the existing mode.
function mgReaderFirst(rows,range){
  let line=range.startLine;
  while(line<=range.endLine&&!rows[line].trim())line++;
  return line<=range.endLine?line:null;
}
async function openOverviewSource(app,n,tr,isCurrent,request=null){
  if(!isCurrent())return false;
  const {vault,workspace:ws}=app;
  if(n.neighborhoodSource||!n.id&&!n.anchor&&!n.heading){
    await ws.openLinkText(n.path+(n.subpath||""),n.path,true);return true;
  }
  const {path,id}=n, file=vault.getAbstractFileByPath(path);
  if(file?.extension?.toLowerCase()!=="md"||file.path!==path)throw Error(tr("readerFileGone"));
  const mtime=file.stat?.mtime,size=file.stat?.size,origin=ws.activeLeaf;
  const live=()=>isCurrent()&&file.path===path&&file.stat?.mtime===mtime&&file.stat?.size===size&&
    vault.getAbstractFileByPath(path)===file;
  const ready=()=>live()&&ws.activeLeaf===origin&&(!request||request.ready());
  if(!ready())return false;
  const text=await (vault.read?.(file)??vault.cachedRead(file));
  if(!ready())return false;
  let line;
  const memo=request?.reader.locationMemo;
  if(memo){
    if(memo.path!==path||memo.text!==text)throw Error(tr("readerChanged"));
    line=memo.byId.get(id)?.line;
  }else{
    const info=graphLocations(text,path),place=graphRangeLocation(info,n);
    if(place)line=mgReaderFirst(info.outline.rows,place.range);
  }
  if(!Number.isInteger(line))throw Error(tr("readerChanged"));
  // Do not scroll a dirty editor according to the older on-disk layout.
  // CM normalizes Windows line endings. Accept that equivalence only here:
  // the authoring guards still compare exact bytes before any write.
  let lf;
  const normalized=()=>lf??=text.replace(/\r\n/g,"\n");
  if(graphTargetEditor({app},file,text)==="changed"&&
     (!text.includes("\r\n")||graphTargetEditor({app},file,normalized())!=="same"))throw Error(tr("readerChanged"));
  if(!ready())return false;
  const reused=origin?.view?.file===file&&origin.view?.getMode&&!origin.isDeferred?origin:
    ws.getLeavesOfType?.("markdown")?.find(l=>l.view?.file===file&&!l.isDeferred);
  if(!ready())return false;
  const leaf=reused||ws.getLeaf("tab");
  if(!live()||!leaf||!reused&&leaf===origin)return false;
  if(!reused)await leaf.openFile(file,{active:true});
  else if(leaf!==origin){
    if(ws.revealLeaf)await ws.revealLeaf(leaf);
    else ws.setActiveLeaf(leaf,{focus:true});
  }
  if(!live())return false;
  if(request&&!request.focused())return false;
  if(ws.activeLeaf===origin&&origin!==leaf)ws.setActiveLeaf?.(leaf,{focus:true});
  if(!live()||ws.activeLeaf&&ws.activeLeaf!==leaf)return false;
  const view=leaf.view;
  if(view?.file&&view.file!==file)return false;
  if(view?.file===file){
    const mode=view.getMode?.();
    const value=mode==="source"?view.editor?.getValue?.():null;
    if(mode==="source"&&view.editor?.scrollIntoView&&(value===text||value===normalized())){
      const pos={line,ch:0};
      view.editor.scrollIntoView({from:pos,to:pos},true);
      return true;
    }
    if(mode==="preview"&&mgReaderHosts.get(app)?.rangeFrames?.reveal?.(view.containerEl,path,id,text,line))return true;
  }
  if(live())new Notice(tr("readerFileOnly"));
  return true;
}
async function registerGraphWikiDependency(plugin,editor,ctx){
  const {app}=plugin,{workspace}=app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  const notice=key=>graphAuthorNotice(plugin,key);
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function")
    return notice("authorEditNote");
  const caret=graphAuthorCaret(editor);
  if(!caret)return notice("authorWikiCaret");
  const text=editor.getValue(),ref=graphAuthorCachedWiki(app,file,text,caret);
  if(!ref)return notice("authorWikiCaret");
  const op={},source=graphAuthorSource(text,file.path,{line:caret.line,ch:ref.from},plugin.settings,op);
  if(source.error&&!source.choices)return notice(source.error==="authorUnsafeCursor"?"authorWikiUnsafe":source.error);
  const target=graphAuthorWikiDestination(app,file,ref.link);
  if(!target)return notice("authorWikiTarget");
  const {dest,subpath}=target,path=dest.path,mtime=dest.stat?.mtime,size=dest.stat?.size,generation=plugin.generation;
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,file,path:file.path,text,caret,source,generation};
  plugin.authorRequest=capture.request;
  const current=()=>graphAuthorStillCurrent(plugin,capture)&&dest.path===path&&dest.stat?.mtime===mtime&&
    dest.stat?.size===size&&app.vault.getAbstractFileByPath(path)===dest;
  const index=await plugin.getIndex();
  if(!current())return notice("authorChanged");
  const targetText=path===file.path?text:await (app.vault.read?.(dest)??app.vault.cachedRead(dest));
  if(!current())return notice("authorChanged");
  const changed=()=>path!==file.path&&graphTargetEditor(plugin,dest,targetText)==="changed";
  if(changed())return notice("authorTargetDirty");
  const review=path===file.path?op.review:graphLocations(targetText,path,plugin.settings);
  function verify(){
    const now=graphAuthorCachedWiki(app,file,text,caret);
    const resolved=now&&graphAuthorWikiDestination(app,file,now.link);
    if(!now||now.raw!==ref.raw||now.from!==ref.from||resolved?.dest!==dest||resolved.subpath!==subpath)return null;
    const chosen=graphAuthorWikiNode(app,dest,targetText,subpath,plugin.settings,review),indexed=chosen&&index.nodes.get(chosen.id);
    return indexed&&!index.duplicates.has(chosen.id)&&indexed.path===path&&indexed.heading===chosen.heading&&
      (!subpath.startsWith("#^")||indexed.anchor===chosen.anchor)?chosen:null;
  }
  const chosen=verify();
  if(!chosen||chosen.id===source.node?.id)return notice("authorWikiTarget");
  return graphSourcePicker(plugin,capture,index,source,chosen.id,loc=>{
    if(!current()||source.choices&&(changed()||verify()?.id!==chosen.id))return notice("authorChanged");
    if(loc.node.related.some(r=>r.id===chosen.id)||chosen.related.some(r=>r.id===loc.node.id))return notice("authorOpposing");
    if(loc.node.deps.includes(chosen.id))return notice("authorDuplicate");
    const edit=graphAuthorField(loc,"proof",chosen.id);
    if(!edit)return notice("markLimit");
    graphAuthorWrite(plugin,editor,[edit]);
    notice("authorEdgeOnly");
  });
}
async function openGraphAuthoring(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function"){
    graphAuthorNotice(plugin,"authorEditNote");return;
  }
  const caret=graphAuthorCaret(editor);
  if(!caret){graphAuthorNotice(plugin,"authorSelection");return;}
  const op={relationship:true},text=editor.getValue(),source=graphAuthorSource(text,file.path,caret,plugin.settings,op);
  if(source.error&&!source.choices)return graphAuthorNotice(plugin,source.error);
  const revision={mtime:file.stat?.mtime,ctime:file.stat?.ctime,size:file.stat?.size};
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,file,path:file.path,text,caret,source,review:op.review,revision,generation:plugin.generation};
  plugin.authorRequest=capture.request;
  const index=await plugin.getIndex();
  if(!graphAuthorStillCurrent(plugin,capture))return graphAuthorNotice(plugin,"authorChanged");
  return graphSourcePicker(plugin,capture,index,source,null,loc=>{
    const targets=[...index.nodes.values()].filter(n=>n.id!==loc.node.id);
    if(!targets.length)return graphAuthorNotice(plugin,"authorNoTargets");
    const failure=e=>graphAuthorNotice(plugin,"authorFailed",{message:e?.message??String(e)});
    new GraphAuthorPicker(plugin,"authorChooseKind",["proof","note"],kind=>graphText(plugin.settings,kind==="proof"?"authorDependency":"authorReference"),kind=>{
      if(!graphAuthorStillCurrent(plugin,capture))return graphAuthorNotice(plugin,"authorChanged");
      new GraphAuthorPicker(plugin,"authorChooseTarget",targets,n=>
        (n.title===n.heading?graphHeadingDisplay(n.title):n.title)+" · "+n.id+" · "+n.path,target=>{
        void finishGraphAuthoring(plugin,capture,kind,target).catch(failure);
      }).open();
    }).open();
  });
}
function graphAuthorWrite(plugin,editor,changes){
  const origin="math-dependency-relationship";
  if(plugin.mgGraphTransaction)return plugin.mgGraphTransaction(editor,{changes},origin);
  editor.transaction({changes},origin);
}
