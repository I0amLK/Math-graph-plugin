function proofSection(text,heading){
  const rows=text.split(/\r?\n/),found=[];
  let fence=null;
  const trimHeading=s=>s.replace(/\s+#+\s*$/,"").trim().replace(/\s+/g," ");
  for(const [i,line] of rows.entries()){
    const s=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if(fence){
      if(s&&s[1][0]===fence.char&&s[1].length>=fence.length&&!s[2].trim())fence=null;
      continue;
    }
    if(s){fence={char:s[1][0],length:s[1].length};continue;}
    const h=/^ {0,3}(#{1,6})\s+(.+)$/.exec(line);
    if(h)found.push({line:i,level:h[1].length,heading:trimHeading(h[2])});
  }
  const wanted=found.filter(x=>x.heading===trimHeading(heading||""));
  if(wanted.length!==1)return null;
  const target=wanted[0], end=found.find(x=>x.line>target.line&&x.level<=target.level)?.line??rows.length;
  return rows.slice(target.line+1,end).join("\n")
    .replace(/^ {0,3}(?:`{3,}|~{3,})math-(?:dependency|overview)[ \t]*\n[\s\S]*?^ {0,3}(?:`{3,}|~{3,})[ \t]*(?:\n|$)/gm,"")
    .trim();
}
function graphSourceCard(node){
  return node&&{id:node.id,title:node.title,heading:node.heading,path:node.path,remark:node.remark,kind:node.kind,
    ...(node.anchor?{anchor:node.anchor}:{})};
}
function mgNeighbors(index,id){
  const n=index.nodes.get(id);if(!n)return null;
  function take(values){const labels=[];let count=0;for(const other of values){
    const key=typeof other==="string"?other:other.id||other.source,found=index.nodes.get(key);
    if(found){count++;if(labels.length<4)labels.push(found.title||key);}
  }return {count,labels};}
  const related=take(n.related),back=take(index.relatedBy.get(id)||[]);
  return {incoming:take(n.deps),outgoing:take(index.usedBy.get(id)||[]),
    related:{count:related.count+back.count,labels:related.labels.concat(back.labels).slice(0,4)}};
}
async function resolveGraphSource(getIndex,id,isCurrent,withDetail=false){
  if(!isCurrent())return null;
  const index=await getIndex(isCurrent);
  if(!index||!isCurrent())return null;
  const node=index.nodes.get(id);
  return {node:graphSourceCard(node),duplicate:index.duplicates.has(id),
    locationSettings:index.settings,neighbors:mgNeighbors(index,id),...(withDetail&&node?{tags:node.tags}:{})};
}
const GRAPH_READER_HOVER = "math-dependency-prototype.reader";
const GRAPH_READER_LAYER = "mg-reader-modal-hover";
// Core assigns HoverParent.hoverPopover only after positioning its own surface.
// Give each reader request an identity so a late show cannot hide a newer one.
function graphReaderHoverParent(owner,renderEl,link,isCurrent) {
  const modal=renderEl.closest?.(".mg-modal")?.closest(".modal-container");
  const token=owner.graphHoverToken={};
  let assigned=null;
  return {
    get hoverPopover() {
      return assigned || (owner.graphHoverToken===token ? owner.hoverPopover : null);
    },
    set hoverPopover(next) {
      if (assigned && assigned!==next && owner.hoverPopover===assigned) {
        assigned.hoverEl?.classList.remove(GRAPH_READER_LAYER);
        owner.hoverPopover=null;
      }
      assigned=next;
      if (!next) return;
      const el=next.hoverEl, doc=link.ownerDocument;
      if (!el || el.ownerDocument!==doc || el.parentElement!==doc.body) return;
      if (owner.graphHoverToken!==token || !isCurrent() || !renderEl.contains(link) ||
          !link.isConnected || link.closest("[hidden],[inert],[aria-hidden=true]") ||
          link.checkVisibility?.({visibilityProperty:true,opacityProperty:true})===false) {
        // Do not re-enter the host's onShow while it is still attaching the child.
        queueMicrotask(()=>{if (assigned===next && owner.hoverPopover!==next) closeGraphReaderHover(this);});
        return;
      }
      owner.hoverPopover=next;
      if (!modal || doc.fullscreenElement || modal.parentElement!==doc.body ||
          !(modal.compareDocumentPosition(el)&4)) return;
      // Equal layer + later sibling puts the preview above this modal only.
      for (let n=modal.nextElementSibling;n;n=n.nextElementSibling) {
        if (n.classList.contains("modal-container") && !n.hidden) return;
      }
      el.classList.add(GRAPH_READER_LAYER);
    }
  };
}
function closeGraphReaderHover(owner) {
  owner.graphHoverToken=null;owner.graphHoverPath=null;
  const popover=owner.hoverPopover;
  if (!popover) return;
  popover.hoverEl?.classList.remove(GRAPH_READER_LAYER);
  // Native close removes the surface, pending timer, and target listeners.
  // Use it only when the host exposes it; never keep a second popover.
  if(typeof popover.hide==="function")popover.hide();
  else popover.unload?.();
  if(owner.hoverPopover===popover)owner.hoverPopover=null;
}
// Borrow the active graph's existing path entry for a native hover; never read
// a note, open a graph, or keep another per-note cache just to show a popover.
const mgReaderHosts=new WeakMap();
function mgInstallReaderHost(plugin){
  const {app}=plugin;
  mgReaderHosts.set(app,plugin);
  plugin.register(()=>{if(mgReaderHosts.get(app)===plugin)mgReaderHosts.delete(app);});
}
function mgReaderAnchorGuard(app,owner,sourcePath,linktext,isCurrent){
  if(!linktext.includes("#^"))return isCurrent;
  const hash=linktext.indexOf("#^"),id=linktext.slice(hash+2);
  if(!NATIVE_BLOCK_ID.test(id))return null;
  const destination=()=>hash?app.metadataCache?.getFirstLinkpathDest?.(linktext.slice(0,hash),sourcePath):
    app.vault?.getAbstractFileByPath?.(sourcePath);
  const file=destination();
  const plugin=mgReaderHosts.get(app);
  if(!file)return plugin?null:isCurrent;
  const path=file.path,key=id.toLowerCase();
  const parsed=plugin?.cache.get(path)?.parsed;
  const node=parsed?.nodes.find(n=>n.anchor?.toLowerCase()===key);
  if(node&&node.anchor!==id)return null;
  if(!node&&!plugin){
    // A standalone excerpt still knows whether a local native marker is absent.
    const memo=owner.locationMemo;
    if(memo?.path===path)for(const at of memo.byId.values())
      if(at.anchor?.toLowerCase()===key&&(at.anchor!==id||at.anchorFrom<0))return null;
    return isCurrent;
  }
  if(!parsed||parsed.errors.length)return null;
  const guard=()=>{
    if(!isCurrent()||mgReaderHosts.get(app)!==plugin||file.path!==path||app.vault.getAbstractFileByPath(path)!==file||
       plugin.dirty.has(path)||plugin.cache.get(path)?.parsed!==parsed)return false;
    const block=app.metadataCache?.getFileCache?.(file)?.blocks?.[id];
    if(!node)return MGChapters.chapterBlockValid(block,id);
    const dest=plugin.snapshot?.nodes.get(node.id),range=parsed.ranges?.get(node.id);
    const line=parsed.anchorLines?.get(node.id);
    return dest?.path===path&&dest.anchor===id&&!!range&&line>=0&&
      MGChapters.chapterBlockValid(block,id,range,line);
  };
  if(!guard())return null;
  owner.graphHoverPath=path;
  // A delayed host popover must still resolve to the same target. A second
  // same-named file may have appeared since mouseover.
  return hash?()=>guard()&&destination()===file:guard;
}
function bindGraphReaderHover(app,owner,renderEl,sourcePath,component,isCurrent) {
  if (typeof app.workspace?.trigger!=="function") return;
  // One delegated listener for the rendered excerpt, even if a postprocessor adds links later.
  const hover=event=>{
    if (!isCurrent()) return;
    const link=event.target?.closest?.("a.internal-link");
    if (!link||!renderEl.contains(link)||link.contains(event.relatedTarget)) return;
    const linktext=link.getAttribute("data-href")||link.getAttribute("href");
    if (!linktext) return;
    owner.graphHoverPath=null;
    const current=mgReaderAnchorGuard(app,owner,sourcePath,linktext,isCurrent);
    if(!current){closeGraphReaderHover(owner);return;}
    app.workspace.trigger("hover-link",{event,source:GRAPH_READER_HOVER,
      hoverParent:graphReaderHoverParent(owner,renderEl,link,current),targetEl:link,linktext,sourcePath});
  };
  component.registerDomEvent(renderEl,"mouseover",hover);
}

// Active readers share only an accounting/invalidation registry, never a
// location, text buffer, editor, file, vault or DOM reference. One callback in
// the existing graph refresh route covers changes even at identical mtime/size.
const MG_READER_TOTAL=4*1024*1024,mgReaderVisits=new Set();
let mgReaderBytes=0;
function mgDropVisit(t){
  if(!t||t.stale)return;
  t.stale=true;mgReaderVisits.delete(t);
  mgReaderBytes-=t.bytes;t.bytes=0;
  const owner=t.owner.deref();
  if(owner?.locationTicket===t){owner.locationMemo=null;owner.locationTicket=null;}
}
function mgInvalidateVisits(vault,paths){
  for(const t of mgReaderVisits){
    const owner=t.owner.deref();
    if(owner&&owner.app?.vault!==vault)continue;
    if(owner&&paths&&!paths.has(t.path)){
      if(owner.graphHoverPath&&paths.has(owner.graphHoverPath)){
        try{closeGraphReaderHover(owner);}catch(error){console.error("Reader preview close failed",error);}
      }
      continue;
    }
    const current=owner?.locationTicket===t;
    t.invalidated=true;
    mgDropVisit(t);
    // The previous excerpt may remain readable until a new selection; never
    // open (or keep) its preview once the source document was invalidated.
    if(current)try{closeGraphReaderHover(owner);}catch(error){console.error("Reader preview close failed",error);}
  }
}
function mgBeginVisit(reader,path){
  const old=reader.locationTicket;
  if(old?.path===path&&!old.stale)return old;
  mgDropVisit(old);
  for(const t of mgReaderVisits)if(!t.owner.deref())mgDropVisit(t);
  const t={path,owner:new WeakRef(reader),bytes:0,stale:false};
  mgReaderVisits.add(t);reader.locationTicket=t;
  return t;
}
// The reader must still await the vault on *every* visit. One verified document
// per active reader, never a parsed tree, never file metadata as proof of equality.
// This is an admission budget, not a claim about the engine's exact heap usage.
const MG_READER_BUDGET=2*1024*1024, MG_READER_POSITIONS=1024;
function mgReaderTable(text,path,settings,info){
  const limit=Math.min(MG_READER_BUDGET,MG_READER_TOTAL-mgReaderBytes);
  let bytes=2*(text.length+path.length);
  if(bytes>limit||info.parsed.errors.length||
     info.locations.size!==info.parsed.nodes.length||!info.locations.size||
     info.locations.size>MG_READER_POSITIONS)return null;
  const rows=info.outline.rows,starts=new Uint32Array(rows.length);
  for(let line=0,off=0;line<rows.length;line++){
    starts[line]=off;
    off+=rows[line].length;
    off+=text.charCodeAt(off)===13?2:1;
  }
  const byId=new Map();
  for(const [id,{node,range,span}] of info.locations){
    if(!range||node.path!==path)return null;
    const {anchor,heading}=node;
    bytes+=256+2*(id.length+(anchor?.length??0)+heading.length);
    if(bytes>limit)return null;
    byId.set(id,{anchor,heading,line:mgReaderFirst(rows,range),from:starts[range.startLine],
      to:starts[range.endLine]+rows[range.endLine].length,
      anchorFrom:span?starts[span.start]:-1,anchorTo:span?starts[span.start]+rows[span.start].length:-1});
  }
  return {text,path,byId,bytes,settings,language:settings?.language,math:settings?.inferMathHeadings};
}
function mgReaderBody(reader,text,n,settings){
  const ticket=mgBeginVisit(reader,n.path),old=reader.locationMemo;
  // Settings objects are replaced on save. Also reject an in-place change to
  // either scalar consumed by the note scanner; do not stringify user templates.
  if(old&&old.path===n.path&&old.settings===settings&&old.language===settings?.language&&
     old.math===settings?.inferMathHeadings&&old.text===text){
    const at=old.byId.get(n.id);
    if(!at||n.heading!=null&&at.heading!==n.heading){
      mgDropVisit(ticket);
      return null;
    }
    if(at.anchorFrom<0)return text.slice(at.from,at.to).replace(/\r\n/g,"\n").trim();
    const line=text.slice(at.anchorFrom,at.anchorTo).replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"");
    return (text.slice(at.from,at.anchorFrom)+line+text.slice(at.anchorTo,at.to)).replace(/\r\n/g,"\n").trim();
  }
  reader.locationMemo=null;mgReaderBytes-=ticket.bytes;ticket.bytes=0;
  const info=graphLocations(text,n.path,settings);
  const body=graphLocationBody(text,n,info);
  if(body!==null&&n.id&&!reader.panel.closest?.("[hidden]"))
    reader.locationMemo=mgReaderTable(text,n.path,settings,info);
  if(reader.locationMemo){ticket.bytes=reader.locationMemo.bytes;mgReaderBytes+=ticket.bytes;}
  return body;
}

// Serialize and validate the entire single-line declaration first, then hand
// CodeMirror only the differing interval. Do not retain an old 10 KB record
// in every undo entry. All offsets are UTF-16 and never split a pair.
function mgRecordEdit(line,old,text){
  const n=Math.min(old.length,text.length);
  let a=0,k=0;
  while(a<n&&old[a]===text[a])a++;
  if(a===n&&old.length===text.length)return null;
  const split=(s,p)=>p>0&&p<s.length&&s.charCodeAt(p-1)>=0xd800&&s.charCodeAt(p-1)<=0xdbff&&
    s.charCodeAt(p)>=0xdc00&&s.charCodeAt(p)<=0xdfff;
  if(split(old,a)||split(text,a))a--;
  while(k<n-a&&old[old.length-1-k]===text[text.length-1-k])k++;
  if(split(old,old.length-k)||split(text,text.length-k))k--;
  return {from:{line,ch:a},to:{line,ch:old.length-k},text:text.slice(a,text.length-k)};
}


// One request per reader. Changing the selection, switching tabs while the
// index/file is pending, or unloading the plugin invalidates the old intent.
async function mgReaderJump(reader,id,resolve,isCurrent,preview=null){
  const {app,tr}=reader,ws=app.workspace,origin=ws.activeLeaf,view=origin?.view;
  const plugin=mgReaderHosts.get(app),generation=plugin?.generation;
  const doc=reader.panel?.ownerDocument,focused=doc?.hasFocus?.();
  if(!isCurrent())return;
  const token=reader.navigation=Symbol();
  const current=()=>isCurrent()&&reader.navigation===token&&
    (!plugin||mgReaderHosts.get(app)===plugin&&plugin.generation===generation)&&
    (!preview||!preview.ticket?.stale&&preview.matches());
  const hasFocus=()=>!focused||doc.hasFocus();
  const ready=()=>ws.activeLeaf===origin&&origin?.view===view&&hasFocus();
  const valid=()=>current()&&ready();
  try{
    if(!valid())return;
    const result=await resolve(id,valid);
    if(!valid())return;
    if(result?.duplicate||result?.node?.id!==id||preview&&result.node.path!==preview.path)
      throw Error(tr(result?.duplicate?"nodeDuplicate":"nodeUnresolved"));
    await openOverviewSource(app,result.node,tr,current,{reader,ready,focused:hasFocus});
  }catch(e){if(valid())new Notice(tr("readerOpenFail")+(e?.message??String(e)));}
  finally{if(reader.navigation===token)reader.navigation=null;}
}
class SourceReader{
  constructor(app,parent,settings){
    this.tr=graphTranslator(settings);
    this.locationSettings=settings;this.locationMemo=null;this.locationTicket=null;
    this.app=app;this.rev=0;this.child=null;this.hoverPopover=null;this.disposed=false;
    this.panel=parent.createEl("section",{cls:"mg-source-reader"});
    this.panel.setAttribute("role","region");
    this.panel.setAttribute("aria-label",this.tr("readerAria"));
    this.header=this.panel.createDiv({cls:"mg-reader-head"});
    this.body=this.panel.createDiv({cls:"mg-reader-body"});
    this.clear();
  }
  releaseChild(){
    const child=this.child;
    this.child=null;
    try{closeGraphReaderHover(this);}
    catch(e){console.error(this.tr("readerCleanup"),e);}
    try{child?.unload();}
    catch(e){console.error(this.tr("readerCleanup"),e);}
  }
  forgetLocation(){mgDropVisit(this.locationTicket);}
  cancel(path){if(!path||path!==this.locationTicket?.path)this.forgetLocation();const gen=++this.rev;this.releaseChild();return gen;}
  dispose(){this.disposed=true;this.cancel();}
  clear(){
    if(this.disposed)return;
    const gen=this.cancel();
    if(gen!==this.rev)return;
    this.header.empty();this.body.empty();
    this.header.createEl("strong",{text:this.tr("readerTitle")});
    this.body.createEl("p",{cls:"mg-reader-hint",text:this.tr("readerHint")});
  }
  async show(n,resolve=null,isCurrent=()=>true,onResolved=null){
    if(this.disposed||!isCurrent())return;
    const gen=this.cancel(n?.neighborhoodSource?null:n?.path),
      alive=()=>!this.disposed&&gen===this.rev&&isCurrent();
    let settings=this.locationSettings,ticket=n?.path&&!n.neighborhoodSource?mgBeginVisit(this,n.path):null;
    const expired=()=>{
      if(!alive())return true;
      if(!ticket?.stale)return false;
      this.releaseChild();if(alive())this.body.empty();return true;
    };
    const titleFor=node=>node?.title||node?.label||node?.heading||this.tr("readerTitle");
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    const header=this.header.createEl("strong",{cls:"mg-reader-title",text:titleFor(n)});
    if(n?.neighborhoodSource){
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      actions.createSpan({text:n.path+n.subpath});
      button(actions,this.tr("readerOpen"),async()=>{
        try{await openOverviewSource(this.app,n,this.tr,alive);}
        catch(e){if(alive())new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
      });
      this.body.createEl("p",{text:this.tr("neighborhoodNativeSource")});
      return;
    }
    const pending=this.body.createEl("p",{text:this.tr("readerLoading")});
    const id=n?.id;
    let neighbors=null;
    try{
      if(resolve&&id){
        const current=await resolve(id,alive);
        if(!alive())return;
        if(expired())return;
        onResolved?.(current);
        if(expired())return;
        settings=current?.locationSettings??settings;
        if(!current?.node)this.forgetLocation();
        if(!current?.node){
          pending.textContent=this.tr(current?.duplicate?"nodeDuplicate":"nodeUnresolved");return;
        }
        n=current.node;
        neighbors=current.neighbors;
      }
      const title=titleFor(n);
      header.textContent=title===n?.heading?graphHeadingDisplay(title):title;
      if(!n?.path||!n.id&&!n.heading&&!n.anchor){this.forgetLocation();pending.textContent=this.tr("readerHeadingMissing");return;}
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      if(n.kind){
        const info=nodeKindInfo(n.kind,settings);
        const badge=actions.createEl("span",{cls:"mg-reader-kind",text:info.label});
        badge.style?.setProperty("--mg-kind",info.color);
        if(n.heading&&n.heading!==title)actions.createEl("span",{cls:"mg-reader-section",text:graphHeadingDisplay(n.heading)});
      }
      if(n.remark)this.header.createEl("p",{text:this.tr("remarkPrefix")+n.remark});
      const path=n.path,file=this.app.vault.getAbstractFileByPath(path);
      if(!file||!file.path?.endsWith(".md"))throw Error(this.tr("readerFileGone"));
      ticket=mgBeginVisit(this,path);
      const mtime=file.stat?.mtime,size=file.stat?.size;
      const preview={path,ticket,matches:()=>file.path===path&&file.stat?.mtime===mtime&&file.stat?.size===size&&
        this.app.vault.getAbstractFileByPath(path)===file};
      const open=button(actions,this.tr("readerOpen"),()=>
        mgReaderJump(this,id,resolve||(()=>({node:n})),alive,preview));
      open.disabled=true;
      const text=await this.app.vault.cachedRead(file);
      if(expired())return;
      if(file.path!==path||file.stat?.mtime!==mtime||file.stat?.size!==size||
         file.stat&&this.app.vault.getAbstractFileByPath(path)!==file)throw Error(this.tr("readerFileGone"));
      const body=mgReaderBody(this,text,n,settings);
      if(body===null)throw Error(this.tr("readerChanged"));
      open.disabled=false;
      pending.remove();
      const renderEl=body?this.body.createDiv({cls:"markdown-preview-view mg-rendered-excerpt"}):null;
      if(!body)this.body.createEl("p",{text:this.tr("readerEmpty")});
      if(neighbors){
        const links=this.body.createDiv({cls:"mg-reader-links"});
        for(const [key,label] of [["incoming","incomingLabel"],["outgoing","outgoingLabel"],["related","otherLabel"]]){
          const {count,labels}=neighbors[key];if(!count&&key==="related")continue;
          const line=links.createEl("p",{cls:"mg-direct-"+key});
          line.createEl("strong",{text:this.tr(label)+" ("+count+")"});
          if(count)line.createEl("span",{text:" "+labels.join(this.tr("sepList"))+(count>labels.length?" …":"")});
        }
      }
      if(!body)return;
      if(!MarkdownRenderer){renderEl.createEl("pre",{text:body});return;}
      const comp=new MarkdownRenderChild(renderEl);
      this.child=comp;comp.load();
      if(!alive())return;
      bindGraphReaderHover(this.app,this,renderEl,path,comp,()=>alive()&&!ticket?.invalidated);
      await MarkdownRenderer.render(this.app,body,renderEl,path,comp);
      expired();
    }catch(e){
      if(!alive())return;
      this.forgetLocation();this.releaseChild();
      if(!alive())return;
      this.body.empty();
      this.body.createEl("p",{text:this.tr("readerFail")+(e?.message??String(e)) ,cls:"mg-warning"});
    }
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
}
class BasesProofReader {
  constructor(app,parent,settings,sourceLabels,connections,onBundle,isCurrent,resolve){
    this.app=app;this.tr=graphTranslator(settings);this.sourceLabels=sourceLabels;this.connections=connections;this.resolve=resolve;
    this.onBundle=onBundle;this.isCurrent=isCurrent;this.rev=0;this.disposed=false;
    this.panel=parent.createEl("section",{cls:"mg-source-reader mg-bases-proof-panel"});
    this.panel.setAttribute("role","region");
    this.panel.setAttribute("aria-label",this.tr("basesProofPanel"));
    this.header=this.panel.createDiv({cls:"mg-reader-head"});
    this.body=this.panel.createDiv({cls:"mg-reader-body"});
    this.clear();
  }
  reset(title){
    this.rev++;
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    this.header.createEl("strong",{text:title});
  }
  clear(){this.reset(this.tr("basesProofPanel"));this.body.createEl("p",{text:this.tr("basesProofHint")});}
  async show(node){
    if(!node){this.clear();return;}
    this.reset(this.tr("basesGroupSummary",{name:node.label,nodes:node.memberCount,inner:node.innerCount}));
    const edges=this.connections.get(node.id)||[];
    if(!edges.length){this.body.createEl("p",{text:this.tr("basesNoCross")});return;}
    const list=this.body.createEl("ul",{cls:"mg-bases-bundles"});
    for(const edge of edges)button(list.createEl("li"),this.description(edge),()=>this.onBundle(edge));
  }
  description(edge){return this.tr("basesBundle",{from:edge.from,to:edge.to,count:edge.pairs.length});}
  showBundle(edge,showGroup,page=0){
    if(this.disposed||!this.isCurrent())return;
    this.reset(this.description(edge));
    const controls=this.body.createDiv({cls:"mg-controls"});
    button(controls,this.tr("basesShowGroup",{name:edge.from}),()=>showGroup(edge.target));
    this.body.createEl("p",{text:this.tr("basesProofDirection"),cls:"mg-overview-status"});
    const perPage=20,start=page*perPage,end=Math.min(start+perPage,edge.pairs.length),rev=this.rev;
    const list=this.body.createEl("ol",{cls:"mg-bases-pairs"});
    list.setAttribute("start",String(start+1));
    for(let i=start;i<end;i++){
      const [from,to]=edge.pairs[i];
      const row=list.createEl("li");
      const entry=row.createDiv({cls:"mg-bases-pair"});
      this.sourceButton(entry,from,rev);
      entry.createSpan({text:"→"});
      this.sourceButton(entry,to,rev);
    }
    if(edge.pairs.length<=perPage)return;
    const pageBar=this.body.createDiv({cls:"mg-controls mg-bases-pages"});
    button(pageBar,this.tr("basesPrevious"),()=>this.showBundle(edge,showGroup,page-1)).disabled=page===0;
    pageBar.createSpan({text:this.tr("basesProofRange",{start:start+1,end,count:edge.pairs.length})});
    button(pageBar,this.tr("basesNext"),()=>this.showBundle(edge,showGroup,page+1)).disabled=end>=edge.pairs.length;
  }
  sourceButton(parent,id,rev){
    const title=this.sourceLabels.get(id)||id;
    const b=button(parent,title,()=>mgReaderJump(this,id,this.resolve,
      ()=>!this.disposed&&this.rev===rev&&this.isCurrent()));
    b.setAttribute("data-proof-source-id",id);
    b.setAttribute("title",this.tr("basesSourceTip",{name:title}));
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
  dispose(){this.disposed=true;this.rev++;}
}

