class BookScopePicker extends GraphScopedPicker{
  constructor(plugin,items){
    super(plugin);this.items=items;this.tr=graphTranslator(plugin.settings);
    this.setPlaceholder(this.tr("bookChoose"));
  }
  getItems(){return this.items;}
  getItemText(item){return this.tr(item.kind==="folder"?"bookFolder":"bookTag",{name:item.value});}
  commitGraphChoice(item){
    void this.plugin.openBookView(item).catch(e=>this.isCurrentGraph()&&new Notice(this.tr("bookScopeFail")+e.message));
  }
}
class PaperPicker extends GraphScopedPicker{
  constructor(plugin,items,scope){super(plugin);this.items=items;this.scope=scope;this.setPlaceholder(graphText(plugin.settings,"choosePaper"));}
  getItems(){return this.items;}
  getItemText(item){return item.id+graphTranslator(this.plugin.settings)("nodeCountSuffix",{count:item.count});}
  commitGraphChoice(item){void this.plugin.openPaperView(item.id,item.sourcePath,this.scope).catch(e=>this.isCurrentGraph()&&new Notice(graphText(this.plugin.settings,"paperOpenFail")+e.message));}
}
function sameBasesScope(a,b){
  if(!a||a.groups.length!==b.groups.length||a.byPath.size!==b.byPath.size||
    a.groups.some((name,i)=>name!==b.groups[i]))return false;
  const previous=a.byPath.entries();
  for(const [path,group] of b.byPath){
    const [oldPath,oldGroup]=previous.next().value;
    if(path!==oldPath||group!==oldGroup)return false;
  }
  return true;
}
function registerMathBasesView(plugin){
  if(typeof BasesView!=="function"||typeof plugin.registerBasesView!=="function")return null;
  const mounted=new Set();
  class MathBasesView extends BasesView{
    constructor(controller,parent){
      super(controller);
      this.root=parent.createDiv({cls:"mg-bases-root"});
      this.requestRevision=0;this.paintRevision=0;this.readyRevision=-1;this.closed=false;this.timer=null;
      this.graphChild=null;this.rendered=null;this.force=false;this.layoutState={};
    }
    get type(){return BASES_GRAPH_TYPE;}
    onload(){this.closed=false;mounted.add(this);}
    onunload(){
      mounted.delete(this);this.closed=true;this.requestRevision++;this.force=false;
      clearTimeout(this.timer);this.timer=null;this.clearSurface();
    }
    onDataUpdated(){this.schedule();}
    schedule(force=false){
      if(this.closed)return;
      const rev=++this.requestRevision;
      this.force=this.force||force;
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>{this.timer=null;void this.draw(rev);},45);
    }
    clearGraph(){
      if(this.graphChild){this.removeChild(this.graphChild);this.graphChild=null;}
    }
    clearSurface(){
      this.paintRevision++;
      this.clearGraph();this.root.empty();this.rendered=null;
    }
    drawMessage(text,warning=false){
      this.clearSurface();
      this.root.createEl("p",{text,cls:warning?"mg-warning":"mg-overview-status"});
    }
    mountProjection(rev,scope,projection,settings,identity){
      this.clearSurface();
      const paint=this.paintRevision;
      const isCurrent=()=>!this.closed&&this.paintRevision===paint;
      this.readyRevision=rev;
      const ctx={isCurrent,proofIsCurrent:()=>isCurrent()&&this.readyRevision===this.requestRevision,
        addChild:child=>{if(isCurrent())this.graphChild=this.addChild(child);}};
      mountGraphOverview(this.app,this.root,ctx,{scope:"bases",layoutState:this.layoutState,onRefresh:()=>this.schedule(true)},valid=>plugin.getLatestIndex(valid),settings,projection);
      if(isCurrent())this.rendered={scope,identity,settings};
    }
    async draw(rev){
      const current=()=>!this.closed&&rev===this.requestRevision;
      if(!current())return;
      const settings=plugin.settings,tr=graphTranslator(settings);
      try{
        // Do not retain BasesEntry objects; only their current paths and group labels.
        const scope=basesScope(this.data,settings);
        if(!scope.byPath.size){this.drawMessage(tr("basesEmpty"));return;}
        const generation=plugin.generation;
        const index=await plugin.getIndex();
        if(!current())return;
        if(generation!==plugin.generation||
            (plugin.snapshotGeneration>=0&&plugin.snapshotGeneration!==generation)){
          if(!this.rendered)this.drawMessage(tr("basesChanged"));
          this.schedule();return;
        }
        if(plugin.snapshotGeneration<0)throw Error(index.errors[0]||tr("quickReadFail"));
        const force=this.force;this.force=false;
        const identity=index.nodeRevision;
        if(!force&&this.rendered?.identity===identity&&this.rendered?.settings===index.settings&&
          sameBasesScope(this.rendered.scope,scope)){this.readyRevision=rev;return;}
        const projection=basesProjection(index,scope,path=>plugin.cache.get(path)?.parsed.nodes,settings);
        if(!projection.nodes.length){this.drawMessage(tr("basesEmpty"));return;}
        const sourceLabels=new Map();
        for(const edge of projection.links)for(const pair of edge.pairs)for(const id of pair)
          if(!sourceLabels.has(id))sourceLabels.set(id,index.nodes.get(id)?.title||id);
        this.mountProjection(rev,scope,{...projection,sourceLabels},settings,identity);
      }catch(e){
        if(current()){
          this.force=false;
          this.drawMessage(tr("basesReadFail")+(e?.message??String(e)),true);
        }
      }
    }
  }
  try{
    const registered=plugin.registerBasesView(BASES_GRAPH_TYPE,{
      name:graphText(plugin.settings,"basesGraph"),icon:"network",
      factory:(controller,containerEl)=>new MathBasesView(controller,containerEl)
    });
    if(registered)return ()=>{for(const view of mounted)view.schedule();};
  }catch(e){console.warn("Could not register the optional Math Graph Bases view.",e);}
  return null;
}

function proofAffectedPaths(file,oldPath,event,known){
  const touched=new Set(),isMarkdown=path=>typeof path==="string"&&/\.md$/i.test(path);
  if(!Array.isArray(file?.children)){
    if(typeof file?.path==="string"&&(file.extension?.toLowerCase()==="md"||isMarkdown(file.path)))touched.add(file.path);
    if(event==="rename"&&isMarkdown(oldPath))touched.add(oldPath);
    return touched;
  }
  if(event==="modify")return touched;
  const prefixes=[file.path,event==="rename"?oldPath:null].filter(p=>p&&typeof p==="string").map(p=>p+"/");
  if(event==="rename"||event==="delete")for(const path of known.keys()){
    if(prefixes.some(prefix=>path.startsWith(prefix)))touched.add(path);
  }
  // Real Obsidian TFolder delete events may have an emptied children list, so use the known-cache
  // prefix above as the authoritative fallback. For creates/renames, also include new paths.
  const stack=[...file.children];
  while(stack.length){
    const item=stack.pop();
    if(Array.isArray(item.children)){for(const child of item.children)stack.push(child);}
    else if(isMarkdown(item.path)||item.extension?.toLowerCase()==="md")touched.add(item.path);
  }
  return touched;
}
// Fast launcher: only the current file, metadata, cursor and already available index state.
function graphLauncherHeadingKey(value){return graphAuthorHeadingKey(graphHeadingDisplay(value||""));}
function graphLauncherContext(plugin,options={}){
  const ws=plugin.app.workspace,explicit=Object.hasOwn(options,"file");
  // File-menu contexts never fall back to whichever note happens to be active.
  const file=explicit?options.file:options.source==="file"?null:ws.getActiveFile();
  if(file?.extension!=="md"||typeof file.path!=="string"||!file.path)return null;
  const path=file.path,meta=plugin.app.metadataCache.getFileCache(file)||null;
  const owner=options.source==="file"?null:options.view||ws.activeEditor||ws.activeLeaf?.view;
  const editor=owner?.file===file&&ws.activeLeaf?.view?.getMode?.()!=="preview"?(options.editor||owner.editor):null;
  const cursor=graphEntryCaret(editor);
  const entry=plugin.cache?.get(path),freshMemo=entry&&file.stat&&entry.mtime===file.stat.mtime&&entry.size===file.stat.size&&!plugin.dirty?.has(path);
  const snapshot=plugin.snapshotGeneration===plugin.generation?plugin.snapshot:null;
  const local=freshMemo?(entry.parsed?.nodes||[]).filter(n=>!snapshot||snapshot.nodes.get(n.id)?.path===path):null;
  const paperId=[meta?.frontmatter?.paper_id,...(local||[]).map(n=>n.paper)].find(v=>typeof v==="string"&&ID.test(v));
  const book=bookScopeItems(plugin.app,file,meta);
  const line=cursor?.line;
  const hint=graphLaunchSpot(local,entry?.parsed?.ranges,line);
  const spot=hint&&graphLaunchStable(plugin,editor,path,entry,hint)?hint:null;
  const inspect=cursor&&(!local||!!hint||!plugin.graphRefresh?.witnesses?.stable?.(path,entry));
  const current=ws.activeLeaf?.view?.file===file&&ws.getActiveFile()===file;
  const scope=current?graphEntryScope(plugin,file):null;
  const route=inspect?{...cursor,...(scope||graphEntryScope(plugin,file))}:null;
  const readScope=!editor&&options.source!=="file"&&local?.length===1?(scope||graphEntryScope(plugin,file)):null;
  return {file,path,cursor,local,paperId,book,snapshot,line,spot,route,readScope,editing:!!editor,scope};
}
function graphLauncherActions(context){
  if(!context)return [];
  const {local,paperId,book,snapshot,spot,route,readScope,editing}=context,actions=[];
  const focus=spot||(!editing&&local?.length===1?local[0]:null);
  if(focus)actions.push({...route,readScope,kind:"node",id:focus.id,precise:!!spot,
    title:shortGraphText(focus.title||focus.id,75),label:"graphLauncherNode",icon:"circle-dot"});
  else if(route)actions.push({...route,kind:"node",label:"graphLauncherCursor",icon:"circle-dot"});
  if(context.scope)actions.push({kind:"dependencies",scope:context.scope,label:"graphLauncherDependencies",icon:"list-tree"});
  if(!local||local.length)actions.push({kind:"note",label:"graphLauncherNote",icon:"file-text"});
  actions.push({kind:"neighborhood",label:"graphLauncherNeighborhood",icon:"waypoints"});
  if(paperId){
    const size=snapshot?.papers.get(paperId)?.size;
    if(!snapshot||size&&size<=150)actions.push({kind:"paper",paper:paperId,label:"graphLauncherPaper",icon:"network"});
    if(!snapshot||snapshot.crossByPaper.get(paperId)?.length)actions.push({kind:"cross",paper:paperId,label:"graphLauncherCross",icon:"git-branch"});
  }
  if(book.length)actions.push({kind:"book",label:"graphLauncherBook",icon:"layers"});
  return actions;
}
function graphLauncherPosition(event,ribbon){
  const touch=event?.changedTouches?.[0]||event?.touches?.[0];
  const target=event?.target?.ownerDocument?event.target:event?.currentTarget||ribbon;
  const doc=target?.ownerDocument||ribbon?.ownerDocument;
  const point=touch||event;
  if(Number.isFinite(point?.clientX)&&Number.isFinite(point?.clientY)&&(point.clientX||point.clientY||point.detail>0||touch))
    return {position:{x:point.clientX,y:point.clientY},doc};
  const rect=target?.getBoundingClientRect?.()||ribbon?.getBoundingClientRect?.();
  return {position:{x:rect?rect.left+rect.width/2:12,y:rect?rect.bottom:12},doc};
}
function installGraphFileMenu(plugin, TFile, title) {
  const workspace = plugin.app.workspace;
  if (typeof workspace?.on !== "function" || typeof TFile !== "function") return;
  const isMarkdownFile = file =>
    file instanceof TFile && file.extension === "md" && typeof file.path === "string" && file.path !== "";
  let live = true;
  // Event cleanup prevents future app events; this also disables menu items
  // already drawn at the time the plugin is unloaded.
  plugin.register(() => { live = false; });
  plugin.registerEvent(workspace.on("file-menu", (menu, file) => {
    if (!live || !isMarkdownFile(file) || typeof menu?.addItem !== "function") return;
    menu.addItem(item => item.setTitle(title()).setIcon("network").onClick(event => {
      if (!live || !isMarkdownFile(file)) return;
      void plugin.openGraphLauncher({ file, event: event ?? null, source: "file" });
    }));
  }));
}
