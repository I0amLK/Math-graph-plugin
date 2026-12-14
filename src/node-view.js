const MAX_FOCUS_HISTORY=50;
function focusProjection(index,root,mode,limit){
  if(!index)return null;
  const graph=connections(index,root,mode,limit,31),ids=new Set(graph.depths.keys());
  for(const id of index.nodes.get(root)?.deps||[])ids.add(id);
  const nodes=new Map();
  for(const id of ids){const node=index.nodes.get(id);if(node)nodes.set(id,node);}
  return {nodes,graph,settings:index.settings,errors:index.errors};
}
class NodeGraphSurface {
  constructor(app,getIndex,root,contentEl,onExit=null,exitLabel,settings=null,layout="overview") {
    this.app=app;this.getIndex=getIndex;this.root=root;this.contentEl=contentEl;this.settings=settings;
    this.selected=root;this.limit=1;this.mode="all";this.previous=[];
    this.onExit=onExit;this.exitLabel=exitLabel;this.reader=null;this.holder=null;
    this.closed=false;this.revision=0;this.index=null;
    this.layoutMode=layout==="proof"?"proof":"overview";this.diagramCameras=new Map();this.diagramKey=null;
    this.diagramQueries=new Map();this.keywordControl=null;this.hiddenKinds=new Set();
  }
  rememberDiagram(){
    if(!this.diagramKey||!this.holder)return;
    this.diagramCameras.delete(this.diagramKey);
    this.diagramCameras.set(this.diagramKey,{left:this.holder.scrollLeft,top:this.holder.scrollTop,
      zoom:diagramPainters.get(this.holder)?.zoomLevel()??FOCUS_ZOOM_DEFAULT});
    if(this.diagramCameras.size>48)this.diagramCameras.delete(this.diagramCameras.keys().next().value);
  }
  isCurrent(rev){return !this.closed&&this.revision===rev;}
  async draw(restore=null,initial=null) {
    if(this.closed)return;
    const rev=++this.revision,alive=()=>this.isCurrent(rev),root=this.root,mode=this.mode,limit=this.limit;
    this.clickOrigin=null;this.keywordControl?.dispose();this.keywordControl=null;this.rememberDiagram();
    disposeDiagram(this.holder);this.holder=null;this.diagramKey=null;
    const content=this.contentEl;
    this.reader?.dispose();this.reader=null;this.index=null;content.empty();
    content.createEl("p",{text:graphText(this.settings,"readerLoading"),cls:"mg-overview-status"});
    if(this.onExit||this.previous.length)button(content,this.previous.length?graphText(this.settings,"backFocus"):this.exitLabel||graphText(this.settings,"backOverview"),()=>this.back());
    try{
      const index=initial?null:await this.getIndex(alive);
      if(!alive())return;
      const local=initial||focusProjection(index,root,mode,limit);
      if(!alive()||!local)return;
      this.index=local;this.settings=local.settings;content.empty();this.mount(local,restore,alive);
    }catch(e){
      if(!alive())return;
      content.empty();content.createEl("p",{text:graphText(this.settings,"readerFail")+(e?.message??String(e)),cls:"mg-warning"});
    }
  }
  mount(local,restore,alive){
    const content=this.contentEl,settings=local.settings,tr=graphTranslator(settings),root=local.nodes.get(this.root);
    content.createEl("h2",{text:tr("focusHeader",{title:root?.title||this.root})});
    const controls=content.createDiv({cls:"mg-controls"});
    for(const [mode,label] of [["before",tr("before")],["after",tr("after")],["related",tr("relatedTab")],["all",tr("all")]]){
      const b=button(controls,label,()=>{this.mode=mode;this.draw();});
      b.setAttribute("aria-pressed",String(this.mode===mode));
    }
    if(this.mode!=="related")for(const [caption,max] of [[tr("depth1"),1],[tr("depth2"),2],[tr("depthMax"),Infinity]]) {
      const b=button(controls,caption,()=>{ this.limit=max; this.selected=this.root; this.draw(); });
      b.setAttribute("aria-pressed",String(this.limit===max));
    }
    if(this.previous.length||this.onExit)
      button(controls,this.previous.length?tr("backFocus"):this.exitLabel||tr("backOverview"),()=>this.back());
    const g=local.graph;
    const filters=content.createDiv({cls:"mg-overview-filters"});
    const showDeps=(this.mode==="before"||this.mode==="all")&&root?.deps.length>30;
    const kindsById=new Map();
    for(const id of g.depths.keys())kindsById.set(id,nodeKind(local.nodes.get(id),settings));
    if(showDeps)for(const id of root.deps)if(!kindsById.has(id))kindsById.set(id,nodeKind(local.nodes.get(id),settings));
    const kindVisible=id=>!this.hiddenKinds.has(kindsById.get(id));
    if(this.selected!=null&&!kindVisible(this.selected))this.selected=null;
    let refreshGraph,refreshDeps,result=null;
    nodeLegend(filters,kindsById,this.hiddenKinds,()=>{
      if(!alive())return;
      const id=this.selected,wasShown=result?.visible.has(id);
      refreshGraph();refreshDeps?.();
      if(id!=null&&(!kindVisible(id)||(wasShown&&!result.visible.has(id))))select(null);
    },settings);
    relationLegend(filters,false,settings);
    const summary=content.createEl("p");
    const summarize=(nodes,edges)=>{
      const names=[...new Set(edges.map(e=>e.kind||e[2]||"proof"))].map(kind=>relationshipLabel(kind,settings));
      summary.textContent=tr("localSummary",{nodes,edges:edges.length,relations:names.length?tr("relationsSummary",{names:names.join(tr("sepList"))}):""});
    };
    if(this.mode==="related"&&g.edges.length===0)content.createEl("p",{text:tr("noAssociated")});
    if(g.capped) content.createEl("p",{text:tr("localCap")});
    if(g.cyclic) content.createEl("p",{text:tr("cycles"),cls:"mg-warning"});
    const {graph:graphCol,split}=readerSplit(content);
    const readerSpace=split.createDiv({cls:"mg-reader-side"});
    this.reader=new SourceReader(this.app,readerSpace,settings);
    const detail=readerSpace.createDiv({cls:"mg-detail"});
    const read=()=>this.reader.scrollTo();
    const show=(readTop=0)=>{
      const id=this.selected,reader=this.reader,n=local.nodes.get(id)||{id,title:id};
      if(id==null){this.clickOrigin=null;reader.clear();detail.empty();detail.hidden=true;return;}
      detail.hidden=false;
      const current=()=>alive()&&this.reader===reader&&this.selected===id;
      detail.empty();detail.createEl("strong",{text:n.title||id});
      const selectedRev=reader.rev+1;
      void reader.show(n,(key,valid)=>resolveGraphSource(this.getIndex,key,valid,true),current,result=>{
        if(!result?.node){
          detail.createEl("p",{text:tr(result?.duplicate?"nodeDuplicate":"nodeUnresolved"),cls:"mg-warning"});return;
        }
        const {node,tags}=result;
        detail.empty();detail.createEl("strong",{text:node.title||id});
        if(tags?.length)detail.createEl("p",{text:tr("tagsPrefix")+tags.join(" · ")});
        if(id!==this.root)button(detail.createDiv({cls:"mg-controls"}),tr("focusNode"),()=>this.focusNode(id));
      }).then(()=>{if(current()&&reader.rev===selectedRev&&readTop)reader.body.scrollTop=readTop;});
    };
    const canvas=graphCol.createDiv();
    let dependencyScope=null;
    this.scopeRoot=null;
    const select=(id,event)=>{
      if(event?.type==="click"&&event.detail===1){
        this.clickOrigin={id,selected:this.selected,scopeRoot:this.scopeRoot,readTop:this.reader.body.scrollTop};
      }else if(!event||event.detail===0)this.clickOrigin=null;
      this.selected=id; show();
      diagramPainters.get(this.holder)?.select(id);
      dependencyScope?.select(g.depths.has(id)?id:null);
    };
    if(g.depths.size<=150 && g.edges.length<=400) {
      const key=JSON.stringify([this.root,this.mode,String(this.limit)]);
      const keywordSettings=this.diagramQueries.get(key)||{value:"",context:true};
      this.diagramQueries.delete(key);this.diagramQueries.set(key,keywordSettings);
      if(this.diagramQueries.size>32)this.diagramQueries.delete(this.diagramQueries.keys().next().value);
      const keywordIndex=graphKeywordEntries([...g.depths.keys()].map(id=>local.nodes.get(id)||{id}));
      const adjacent=new Map([...g.depths.keys()].map(id=>[id,new Set()]));
      for(const [a,b] of g.edges){adjacent.get(a).add(b);adjacent.get(b).add(a);}
      // Only inspect the loaded edges. A node can also have dependencies
      // outside this depth or direction; do not fetch those into the diagram.
      let proof=null,scopeIds=null,visibleIds=null;
      const prerequisites=id=>{
        if(!proof){
          proof=new Map([...g.depths.keys()].map(key=>[key,{deps:[],near:new Set()}]));
          for(const [a,b,kind] of g.edges)if(!kind||kind==="proof"){
            proof.get(a).deps.push(b);
            proof.get(a).near.add(b);proof.get(b).near.add(a);
          }
        }
        return proof.get(id).deps;
      };
      const baseVisible=id=>(scopeIds?scopeIds.has(id):g.depths.has(id))&&kindVisible(id);
      const neighbors=id=>scopeIds?proof.get(id).near:adjacent.get(id);
      const setResult=()=>{
        if(!alive())return;
        // Filtering is a mask on the existing projection. Never prune the
        // proof traversal itself or treat type masking as a proof-only scope.
        visibleIds=this.hiddenKinds.size?new Set([...g.depths.keys()].filter(baseVisible)):scopeIds;
        result=graphKeywordMembership(graphKeywordMatches(keywordIndex,keywordSettings.value),baseVisible,neighbors,keywordSettings.context);
        this.keywordControl?.setResult(result);
        const painter=diagramPainters.get(this.holder);
        if(!painter)return;
        painter.filter(result,visibleIds,!!scopeIds);
        summarize(result?.visible.size??visibleIds?.size??g.depths.size,painter.curves);
      };
      refreshGraph=setResult;
      const getPainter=()=>diagramPainters.get(this.holder);
      const adjustZoom=offset=>{
        const p=getPainter();
        if(!alive()||!p)return;
        p.zoomTo(offset?p.zoomLevel()+offset:FOCUS_ZOOM_DEFAULT);
        syncZoom();
      };
      const {bar,actions,search,scope,out:zoomOut,plus:zoomIn,reset:zoomReset}=graphToolbar(content,tr,{
        dependencies:this.mode==="related"?null:{selected:g.depths.has(this.selected)?this.selected:null,prerequisites,
          refresh:ids=>{scopeIds=ids;this.scopeRoot=scope.root;setResult();}},
        keyword:keywordSettings,onKeyword:setResult,readerLabel:tr("readText"),onRead:read,
        onStep:adjustZoom,onReset:()=>adjustZoom(0)
      });
      dependencyScope=scope;
      if(g.depths.has(restore?.scopeRoot))scope?.setRoot(restore.scopeRoot);
      content.insertBefore(bar,filters);
      this.keywordControl=search;
      const syncZoom=()=>{
        const zoom=getPainter()?.zoomLevel()??FOCUS_ZOOM_DEFAULT,percent=FOCUS_ZOOM_STEPS[zoom];
        const label=tr("focusZoomReset",{percent});
        zoomOut.disabled=zoom===0;zoomIn.disabled=zoom===FOCUS_ZOOM_STEPS.length-1;
        zoomReset.textContent=percent+"%";graphAttrs(zoomReset,{"aria-label":label,title:label});
      };
      let restoringCamera=restore;
      const mountDiagram=()=>{
        this.rememberDiagram();disposeDiagram(this.holder);canvas.empty();
        this.diagramKey=JSON.stringify([this.root,this.mode,String(this.limit),this.layoutMode]);
        const prior=restoringCamera??this.diagramCameras.get(this.diagramKey);
        restoringCamera=null;
        this.holder=renderDiagram(canvas,local,g,this.selected,select,(id,fromDouble)=>this.focusNode(id,fromDouble),this.layoutMode,prior,adjacent,neighbors);
        if(result||visibleIds)getPainter()?.filter(result,visibleIds,!!scopeIds);
        syncZoom();
      };
      layoutSelect(actions,tr,this.layoutMode,value=>{
        if(alive()&&value!==this.layoutMode&&(value==="overview"||value==="proof")){
          this.layoutMode=value;mountDiagram();
        }
        return this.layoutMode;
      },"mg-focus-layout");
      mountDiagram();setResult();
    } else {
      button(controls,tr("readText"),read).addClass("mg-scroll-to-reader");
      canvas.createEl("p",{text:tr("tooDense")});
      const list=canvas.createDiv(), nav=canvas.createDiv({cls:"mg-controls"});
      let ids,page;
      const paginate=()=>{
        list.empty(); nav.empty();
        const size=40,pages=Math.ceil(ids.length/size);
        for(const id of ids.slice(page*size,(page+1)*size)){
          const n=this.index.nodes.get(id), row=list.createDiv({cls:"mg-controls"});
          button(row,(n?.title||id)+tr("depthSuffix",{depth:g.depths.get(id)}),()=>select(id));
        }
        if(page>0) button(nav,tr("previousPage"),()=>{page--;paginate();});
        if(pages)nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextPage"),()=>{page++;paginate();});
      };
      refreshGraph=()=>{
        ids=[...g.depths.keys()].filter(kindVisible);page=0;paginate();
        summarize(ids.length,g.edges.filter(([a,b])=>kindVisible(a)&&kindVisible(b)));
      };
      refreshGraph();
    }
    show(restore?.readTop);
    if(showDeps){
      const details=graphCol.createEl("details");
      const heading=details.createEl("summary");
      const group=details.createDiv(), nav=details.createDiv({cls:"mg-controls"});
      let page,deps;
      const build=()=>{
        group.empty();nav.empty();
        const pages=Math.ceil(deps.length/20);
        for(const id of deps.slice(page*20,(page+1)*20)){
          const node=this.index.nodes.get(id);
          button(group.createDiv({cls:"mg-controls"}),node?.title||id,()=>select(id));
        }
        if(page>0) button(nav,tr("previousDependencies"),()=>{page--;build();});
        if(pages)nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextDependencies"),()=>{page++;build();});
      };
      refreshDeps=()=>{
        deps=this.hiddenKinds.size?root.deps.filter(kindVisible):root.deps;
        heading.textContent=tr("dependenciesTitle",{count:deps.length});
        page=0;build();
      };
      refreshDeps();
    }
    if(this.index.errors.length) {
      const details=content.createEl("details");
      details.createEl("summary",{text:tr("indexIssues",{count:this.index.errors.length})});
      const ul=details.createEl("ul");
      for(const err of this.index.errors) ul.createEl("li",{text:err});
    }
    if(restore)this.contentEl.scrollTop=restore.hostTop;
  }
  focusNode(id,fromDouble=false){
    if(this.closed||id===this.root||!this.index?.nodes.has(id))return;
    const prior=fromDouble&&this.clickOrigin?.id===id?this.clickOrigin:null;
    const prev={root:this.root,limit:this.limit,mode:this.mode,layout:this.layoutMode,selected:prior?prior.selected:this.selected,
      scopeRoot:prior?prior.scopeRoot:this.scopeRoot,
      left:this.holder?.scrollLeft??0,top:this.holder?.scrollTop??0,
      zoom:diagramPainters.get(this.holder)?.zoomLevel()??FOCUS_ZOOM_DEFAULT,hostTop:this.contentEl.scrollTop,
      readTop:prior?.readTop??this.reader?.body.scrollTop??0};
    this.previous.push(prev);
    if(this.previous.length>MAX_FOCUS_HISTORY)this.previous.shift();
    this.root=id;this.selected=id;this.contentEl.scrollTop=0;this.draw();
  }
  back(){
    const p=this.previous.pop();
    if(!p){this.onExit?.();return;}
    this.root=p.root;this.limit=p.limit;this.mode=p.mode;this.layoutMode=p.layout;this.selected=p.selected;this.draw(p);
  }
  dispose(){this.closed=true;this.revision++;this.index=null;this.keywordControl?.dispose();this.keywordControl=null;this.diagramQueries.clear();disposeDiagram(this.holder);this.holder=null;this.reader?.dispose();this.reader=null;this.contentEl.empty();this.previous.length=0;this.diagramCameras.clear();this.diagramKey=null;}
}
class GraphModal extends Modal {
  constructor(app,getIndex,root,settings){super(app);this.getIndex=getIndex;this.root=root;this.settings=settings;}
  onOpen(){
    if(this.graphWindows===null)return;
    this.modalEl.addClass("mg-modal");
    this.surface=new NodeGraphSurface(this.app,this.getIndex,this.root,this.contentEl,null,null,this.settings);
    const initial=this.initial;this.initial=null;
    if(initial)this.surface.mode=initial.graph.mode;
    void this.surface.draw(null,initial);
  }
  onClose(){this.graphWindows?.delete(this);this.graphWindows=null;const surface=this.surface;this.surface=null;surface?.dispose();}
}
