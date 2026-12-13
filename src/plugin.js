class MathGraphPrototype extends Plugin {
  async onload() {
    const windows=this.graphWindows=installGraphWindows(this);
    let settings;
    try{settings=normalizeGraphSettings(await this.loadData());}
    catch{
      if(this.graphWindows!==windows)return;
      settings=normalizeGraphSettings();new Notice(graphText(settings,"settingsReadFail"));
    }
    if(this.graphWindows!==windows)return;
    this.settings=settings;
    this.graphRefresh=MGIndex.installGraphRefresh(this,{...MGIndex,scan,proofAffectedPaths,graphText,invalidateReaders:(vault,paths)=>{
      mgInvalidateVisits(vault,paths);this.rangeFrames?.vaultChanged(paths);
    },editorAPI:graphHostEditorAPI()});
    try{registerQueryApi(this,window);}
    catch(e){new Notice(graphText(this.settings,"apiFail")+e.message);}
    this.wikiBacklinks=null;
    if(this.app.metadataCache?.on)this.registerEvent(this.app.metadataCache.on("resolved",()=>{this.wikiBacklinks=null;}));
    this.register(()=>{this.wikiBacklinks=null;});
    mgInstallReaderHost(this);
    this.registerHoverLinkSource?.(GRAPH_READER_HOVER,{display:this.manifest?.name||"Math Dependency Prototype",defaultMod:false});
    this.registerView(PAPER_VIEW,leaf=>new PaperGraphView(leaf,this));
    this.notifyBasesGraph=registerMathBasesView(this);
    this.register(()=>{this.notifyBasesGraph=null;});
    this.addSettingTab(new MathGraphSettingsTab(this));
    try{this.rangeFrames=installRangeFrames(this,MGIndex.rangeGrammar);}
    catch(e){console.error(e);new Notice(graphText(this.settings,"framesUnavailable"));}
    this.authorEpoch=0;
    if(this.app.workspace.on){
      const invalidateAuthor=()=>{this.authorEpoch++;};
      this.registerEvent(this.app.workspace.on("active-leaf-change",invalidateAuthor));
      this.registerEvent(this.app.workspace.on("editor-change",invalidateAuthor));
    }
    this.register(()=>{this.authorRequest=null;this.templatePicker?.close?.();this.templatePicker=null;});
    this.localeCommandsRegistered=false;
    this.installLocaleCommands();
    installLocalTheoremWrapper(this);
    this.graphLauncherLive=true;this.graphLauncherMenu=null;
    this.register(()=>{this.graphLauncherLive=false;this.graphLauncherMenu?.hide();this.graphLauncherMenu=null;});
    this.localeRibbon=this.addRibbonIcon("network",graphText(this.settings,"ribbon"),event=>this.graphWindows===windows&&this.openGraphLauncher({event,source:"ribbon"}));
    this.localeRibbon.setAttribute("aria-haspopup","menu");
    if(!this.localeRibbon.hasAttribute("tabindex"))this.localeRibbon.setAttribute("tabindex","0");
    if(!this.localeRibbon.hasAttribute("role"))this.localeRibbon.setAttribute("role","button");
    this.registerDomEvent(this.localeRibbon,"keydown",event=>{
      if(this.graphWindows!==windows||event.defaultPrevented||event.repeat||graphCompositionKey(event)||(event.key!=="Enter"&&event.key!==" "))return;
      event.preventDefault();event.stopImmediatePropagation();
      this.openGraphLauncher({event,source:"ribbon"});
    },true);
    installGraphFileMenu(this,TFile,()=>graphText(this.settings,"graphFileMenu"));
    this.registerMarkdownCodeBlockProcessor("math-overview",async(src,el,ctx)=>{
      // Register once before awaiting the index so leaving the note also cancels a pending render.
      let live=true, graph=null, renderCtx=ctx;
      if(MarkdownRenderChild&&ctx.addChild){
        const owner=new MarkdownRenderChild(el);
        const releaseGraph=()=>{if(graph){owner.removeChild(graph);graph=null;}};
        owner.register(()=>{live=false;graph=null;});
        ctx.addChild(owner);
        renderCtx={sourcePath:ctx.sourcePath,isCurrent:()=>live,releaseGraph,addChild(child){
          if(live){releaseGraph();graph=owner.addChild(child);}
        }};
      }
      try { await showPaperGraph(this.app,el,renderCtx,src,valid=>this.getLatestIndex(valid),this.settings); }
      catch(e){if(live)el.createEl("p",{text:graphText(this.settings,"overviewError")+e.message,cls:"mg-warning"});}
    });
  }
  openGraphLauncher(options={}){
    if(!this.graphLauncherLive)return false;
    const context=graphLauncherContext(this,options);
    if(!context){
      if(options.source!=="file")new Notice(graphText(this.settings,"graphLauncherNeedNote"));
      return false;
    }
    const tr=graphTranslator(this.settings),actions=graphLauncherActions(context);
    // Menu closures keep only the chosen file path, scalar routing hints and folder/tag choices.
    const owner=this.graphWindows,captured={file:context.file,path:context.path,book:context.book};
    const {position,doc}=graphLauncherPosition(options.event,this.localeRibbon);
    this.graphLauncherMenu?.hide();
    const menu=new Menu();
    if(Platform?.isDesktopApp)menu.setUseNativeMenu?.(true);
    this.graphLauncherMenu=menu;
    menu.onHide?.(()=>{if(this.graphLauncherMenu===menu)this.graphLauncherMenu=null;});
    for(const action of actions)menu.addItem(item=>item.setTitle(tr(action.label,{title:action.title||""})).setIcon(action.icon)
      .onClick(()=>{if(owner===this.graphWindows)void this.runGraphLauncherAction(captured,action);}));
    const show=()=>{
      if(this.graphLauncherLive&&this.graphLauncherMenu===menu)menu.showAtPosition(position,doc);
    };
    // Let the enclosing file menu finish dismissing before opening a second host menu.
    if(options.source==="file")queueMicrotask(show);else show();
    return true;
  }
  async runGraphLauncherAction(context,action){
    const {file,path,book}=context;
    const owner=this.graphWindows;
    const valid=()=>owner===this.graphWindows&&this.graphLauncherLive&&file.extension==="md"&&file.path===path&&this.app.vault.getAbstractFileByPath(path)===file;
    if(!valid()){
      if(this.graphLauncherLive)new Notice(graphText(this.settings,"graphLauncherMissingFile"));
      return;
    }
    try{
      if(action.kind==="dependencies"){await graphPreviewHere(this,action.scope);return;}
      if(action.kind==="note"||action.kind==="neighborhood"){await this.launchNoteGraph(action.kind,file);return;}
      if(action.kind==="paper"||action.kind==="cross"){await this.openPaperView(action.paper,path,action.kind);return;}
      if(action.kind==="book"){this.chooseBookScope(file,book);return;}
      if(action.kind!=="node")return;
      const fromEditor=Number.isSafeInteger(action.line);
      const current=()=>valid()&&(!action.readScope||graphEntryCurrent(this,action.readScope))&&
        (!fromEditor||!!graphEntryEditor(this,action));
      const index=current()?await this.getLatestIndex(current):null;
      if(!this.graphLauncherLive||owner!==this.graphWindows)return;
      if(!index||!current()||this.snapshotGeneration!==this.generation){
        new Notice(graphText(this.settings,"graphEntryChanged"));return;
      }
      let node=fromEditor?graphLaunchVerify(this,file,index,action):index.nodes.get(action.id);
      if(node?.path!==path)node=null;
      if(!node){
        new Notice(graphText(this.settings,"graphLauncherNoNode"));return;
      }
      this.graphWindows?.node(node.id);
    }catch(e){if(valid())new Notice(graphText(this.settings,"nodeOpenFail")+(e?.message??String(e)));}
  }
  async openReadingNodeDependencies(id,path,isSourceCurrent,hotSource=null){
    const owner=this.graphWindows,ws=this.app.workspace,file=ws.getActiveFile();
    if(!owner||file?.extension!=="md"||file.path!==path||typeof isSourceCurrent!=="function")return;
    const scope={...graphEntryScope(this,file),dependencies:true};
    const current=()=>graphEntryCurrent(this,scope)&&ws.activeLeaf?.view?.file===file&&
      ws.activeLeaf.view.getMode?.()==="preview"&&isSourceCurrent();
    try{
      if(!current())return;
      const index=await graphDependencyIndex(this,scope,current,hotSource);
      if(owner!==this.graphWindows)return;
      if(!index||index!==this.snapshot||!current()||!graphPreviewFresh(this,scope)){
        new Notice(graphText(this.settings,"graphEntryChanged"));return;
      }
      const node=index.nodes.get(id);
      if(!node||node.path!==path||index.duplicates.has(id)){
        new Notice(graphText(this.settings,index.duplicates.has(id)?"nodeDuplicate":"graphEntryChanged"));return;
      }
      owner.node(id,"before");
    }catch(e){if(owner===this.graphWindows)new Notice(graphText(this.settings,"nodeOpenFail")+(e?.message??String(e)));}
  }
  launchPaper(scope){
    const owner=this.graphWindows;
    return this.openFromActiveNote(scope).catch(e=>{
      if(owner===this.graphWindows)new Notice(graphText(this.settings,scope==="cross"?"openCrossFail":"paperOpenFail")+e.message);
    });
  }
  installLocaleCommands(){
    const owner=this.graphWindows,current=()=>owner!==null&&this.graphWindows===owner;
    const entries=[["open-paper-graph","openPaper","paper"],["open-paper-bridge","openCross","cross"],["open-note-graph","openNote","note"],["open-note-neighborhood","openNeighborhood","neighborhood"],["open-whole-group-graph","openBook","book"]];
    if(this.localeCommandsRegistered){
      if(typeof this.removeCommand!=="function")return;
      for(const [id] of entries)this.removeCommand(id);
      this.removeCommand("add-graph-relationship");
      this.removeCommand("register-wikilink-dependency");
      this.removeCommand("insert-graph-node-template");
      if(this.registerMarkCommand){this.removeCommand("wrap-theorem-selection");this.registerMarkCommand();}
    }
    for(const [id,key,scope] of entries)this.addCommand({id,name:graphText(this.settings,key),callback:()=>current()&&void
      (scope==="book"?this.chooseBookScope():scope==="note"||scope==="neighborhood"?this.launchNoteGraph(scope):this.launchPaper(scope))});
    this.addCommand({id:"add-graph-relationship",name:graphText(this.settings,"addRelationship"),
      editorCallback:(editor,ctx)=>current()&&void openGraphAuthoring(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"register-wikilink-dependency",name:graphText(this.settings,"registerWikiDependency"),
      hotkeys:[{modifiers:["Mod","Alt","Shift"],key:"D"}],
      editorCallback:(editor,ctx)=>current()&&void registerGraphWikiDependency(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"insert-graph-node-template",name:graphText(this.settings,"insertNodeTemplate"),
      editorCallback:(editor,ctx)=>current()&&void openGraphNodeTemplate(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"templateSavedErrorInsert"))});
    this.localeCommandsRegistered=true;
  }
  openQuickGraph(scope){
    this.graphWindows?.quick(scope);
  }
  openSettingsPreview(){return graphPreviewHere(this);}
  updateGraphSettings(change,owner=this.graphWindows){
    // A write already handed to the host cannot be cancelled. Drop queued
    // changes and late UI work from its original load, not the next load.
    const current=()=>owner!==null&&owner===this.graphWindows;
    if(!current())return Promise.resolve(null);
    const previous=this.settingsWrite||Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      if(!current())return null;
      const next=normalizeGraphSettings(change(this.settings));
      if(JSON.stringify(this.settings)===JSON.stringify(next))return this.settings;
      try{await this.saveData(next);}catch(e){if(!current())return null;throw e;}
      if(!current())return null;
      const languageChanged=this.settings.language!==next.language;
      this.settings=next;
      this.rangeFrames?.reading(next.readingFrames);
      if(this.snapshot)this.snapshot.settings=next;
      if(languageChanged){
        this.indexInventoryDirty=true;
        this.generation++;
        this.installLocaleCommands();
        const title=graphText(next,"ribbon");
        this.localeRibbon?.setAttribute("aria-label",title);
        this.localeRibbon?.setAttribute("title",title);
      }
      return next;
    });
    this.settingsWrite=task;
    const clear=()=>{if(this.settingsWrite===task)this.settingsWrite=null;};
    void task.then(clear,clear);
    return task;
  }
  neighborhoodWikiIncoming(path){
    const map=this.app.metadataCache?.resolvedLinks;
    if(!map)return [];
    if(this.wikiBacklinks?.source!==map){
      const byTarget=new Map();
      for(const [from,destinations] of Object.entries(map)){
        if(!from.endsWith(".md"))continue;
        for(const to of Object.keys(destinations||{})){
          if(!to.endsWith(".md"))continue;
          if(!byTarget.has(to))byTarget.set(to,[]);
          byTarget.get(to).push(from);
        }
      }
      this.wikiBacklinks={source:map,byTarget};
    }
    return this.wikiBacklinks.byTarget.get(path)||[];
  }
  async launchNoteGraph(scope="note",file=this.app.workspace.getActiveFile()){
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    if(file?.extension!=="md"){new Notice(graphText(this.settings,"openNoteFirst"));return;}
    const sourcePath=file.path;
    try{
      let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
        const state=l.getViewState()?.state;
        return state?.scope===scope&&state.sourcePath===sourcePath;
      });
      if(!leaf)leaf=ws.getLeaf("tab");
      await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope,sourcePath}});
      if(this.graphWindows===owner)await ws.revealLeaf(leaf);
    }catch(e){if(this.graphWindows===owner)new Notice(graphText(this.settings,"noteViewFail")+(e?.message??String(e)));}
  }
  async activePaperContext(){
    const file=this.app.workspace.getActiveFile();
    if(file?.extension!=="md")return null;
    const cached=this.app.metadataCache.getFileCache(file)?.frontmatter?.paper_id;
    const paper=typeof cached==="string"&&ID.test(cached)?cached:readPaperId(await this.app.vault.cachedRead(file));
    return paper?{paper,sourcePath:file.path}:null;
  }
  async paperChoices(){
    const idx=await this.getIndex();
    return [...idx.papers].map(([id,ids])=>({id,count:ids.size,sourcePath:idx.nodes.get(ids.values().next().value)?.path||""})).sort((a,b)=>a.id.localeCompare(b.id));
  }
  async openFromActiveNote(scope="paper"){
    const owner=this.graphWindows;
    if(owner===null)return;
    const current=await this.activePaperContext();
    if(owner!==this.graphWindows)return;
    if(current){await this.openPaperView(current.paper,current.sourcePath,scope);return;}
    const choices=await this.paperChoices();
    if(owner!==this.graphWindows)return;
    if(!choices.length){new Notice(graphText(this.settings,"noPaperIdsPicker"));return;}
    new PaperPicker(this,choices,scope).open();
  }
  chooseBookScope(file=this.app.workspace.getActiveFile(),items=bookScopeItems(this.app,file)){
    if(this.graphWindows===null)return;
    if(!items.length){new Notice(graphText(this.settings,"bookNeedNote"));return;}
    new BookScopePicker(this,items).open();
  }
  async openBookView(bookScope){
    if(!bookScopeValid(bookScope))return;
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
      const state=l.getViewState()?.state;
      return state?.scope==="book"&&state.bookScope?.kind===bookScope.kind&&state.bookScope?.value===bookScope.value;
    });
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope:"book",bookScope}});
    if(this.graphWindows===owner)await ws.revealLeaf(leaf);
  }
  async openPaperView(paper,sourcePath,scope="paper"){
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>l.getViewState()?.state?.paper===paper);
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{paper,sourcePath,scope}});
    if(this.graphWindows===owner)await ws.revealLeaf(leaf);
  }
  async getIndex(){return this.graphRefresh.getIndex();}
  async getLatestIndex(isCurrent=()=>true){
    // A read begun before a vault change can finish last; never resolve navigation from that snapshot.
    for(let count=0;count<5&&isCurrent();count++){
      const index=await this.getIndex();
      if(!isCurrent())return null;
      if(this.snapshot===index&&this.snapshotAttemptGeneration===this.generation)return index;
    }
    if(!isCurrent())return null;
    throw Error(graphText(this.settings,"quickReadFail"));
  }
  async refresh(){return this.graphRefresh.refresh();}
}
module.exports=MathGraphPrototype;
module.exports.logic={...MGIndex,...MGChapters,mgNeighbors,scan,makeIndex,subgraph,mgMarkSelection,readPaperId,overviewFromIndex,overviewAcrossPapers,connections,proofSection,queryGraph,registerQueryApi,nodeKind,directCounts,graphRadius,graphLayout,normalizeGraphSettings,applyMathPreset,relationshipLabel,basesScope,basesProjection,registerMathBasesView,bookProjection,bookRankRows,bookGraphLayout,bookScopeItems,bookProofReach,proofAffectedPaths,organicBookLayout,overviewLayoutProjection,organicLocalGeometry,graphKeywordEntries,graphKeywordMatches,graphKeywordMembership,graphLauncherContext,graphLauncherActions,graphLauncherPosition,installGraphFileMenu};


/* nosourcemap */
