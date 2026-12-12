class PaperGraphView extends ItemView{
  constructor(leaf,plugin){
    super(leaf);this.plugin=plugin;this.paper="";this.scope="paper";this.sourcePath="";this.center=null;this.history=[];
    this.wiki=false;this.revision=0;this.renderChild=null;this.bookScope=null;this.bookState={};this.layoutViews=new Map();
    this.bookLayoutMemo={key:null,seeds:new Map()};
  }
  getViewType(){return PAPER_VIEW;}
  getDisplayText(){
    if(this.scope==="book")return graphText(this.plugin.settings,"bookGraph")+" · "+(this.bookScope?.value||"");
    if(this.scope==="note")return graphText(this.plugin.settings,"noteGraph")+" · "+this.sourcePath.split("/").at(-1);
    if(this.scope==="neighborhood")return graphText(this.plugin.settings,"neighborhoodGraph")+" · "+neighborhoodName(this.sourcePath);
    return graphText(this.plugin.settings,"paperGraph")+(this.paper?" · "+this.paper:"");
  }
  getIcon(){return "network";}
  getState(){return {...super.getState(),paper:this.paper,scope:this.scope,sourcePath:this.sourcePath,...(this.scope==="book"?{bookScope:this.bookScope}:{})};}
  async setState(state,result){
    await super.setState(state,result);
    this.scope=["note","neighborhood","cross","book"].includes(state?.scope)?state.scope:"paper";
    const next=this.scope==="book"&&bookScopeValid(state?.bookScope)?state.bookScope:null;
    if(this.bookScope?.kind!==next?.kind||this.bookScope?.value!==next?.value){this.bookState={};this.clearBookLayoutMemo();}
    this.bookScope=next;
    this.paper=(this.scope==="paper"||this.scope==="cross")&&typeof state?.paper==="string"&&ID.test(state.paper)?state.paper:"";
    this.sourcePath=typeof state?.sourcePath==="string"?state.sourcePath:"";
    this.center={path:this.sourcePath};this.history=[];this.wiki=false;
    await this.render();
  }
  async onOpen(){await this.render();}
  async onClose(){this.revision++;this.clearGraphChild();this.clearBookLayoutMemo();this.contentEl.empty();}
  clearBookLayoutMemo(){this.bookLayoutMemo.key=null;this.bookLayoutMemo.seeds.clear();}
  clearGraphChild(){
    if(this.renderChild){this.removeChild(this.renderChild);this.renderChild=null;}
  }
  layoutView(key){
    const state=this.layoutViews.get(key)||{};
    this.layoutViews.delete(key);this.layoutViews.set(key,state);
    if(this.layoutViews.size>24)this.layoutViews.delete(this.layoutViews.keys().next().value);
    return state;
  }
  async render(){
    const rev=++this.revision,settings=this.plugin.settings,tr=graphTranslator(settings);this.clearGraphChild();this.contentEl.empty();
    const note=this.scope==="note",hood=this.scope==="neighborhood",book=this.scope==="book";
    if(book?!this.bookScope:(note||hood)?!this.sourcePath:!this.paper)return;
    this.contentEl.createEl("h2",{text:book?tr("bookGraph")+" · "+this.bookScope.value:hood?tr("neighborhoodGraph")+" · "+this.center.path+(this.center.subpath||"")+(this.center.id?" · "+this.center.id:""):
      note?tr("noteGraph")+" · "+this.sourcePath:tr("paperGraph")+" · "+this.paper});
    if(hood){
      const tools=this.contentEl.createDiv({cls:"mg-controls"});
      if(this.history.length)button(tools,tr("neighborhoodBack"),()=>{this.center=this.history.pop();void this.render();});
      const toggle=button(tools,tr(this.wiki?"neighborhoodHideWiki":"neighborhoodShowWiki"),()=>{this.wiki=!this.wiki;void this.render();});
      toggle.setAttribute("aria-pressed",String(this.wiki));
      if(!this.center.id)button(tools,tr("neighborhoodOpen"),async()=>{
        try{await this.app.workspace.openLinkText(this.center.path+(this.center.subpath||""),this.center.path,true);}
        catch(e){new Notice(tr("readerOpenFail")+(e?.message??String(e)));}
      });
    }else if(!note&&!book){
      const scopeToggle=this.contentEl.createDiv({cls:"mg-controls"});
      button(scopeToggle,this.scope==="cross"?tr("viewSingle"):tr("viewCross"),()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.render();
      });
    }
    if(book||this.scope==="paper")mgChapterToggle(this,book,settings);
    const body=this.contentEl.createDiv();
    const ctx={
      sourcePath:this.sourcePath,
      isCurrent:()=>rev===this.revision,
      releaseGraph:()=>{if(rev===this.revision)this.clearGraphChild();},
      addChild:child=>{
        if(rev!==this.revision)return;
        this.clearGraphChild();this.renderChild=this.addChild(child);
      }
    };
    const key=JSON.stringify([this.scope,this.paper,this.sourcePath,hood?this.center:null,hood&&this.wiki]);
    const request={scope:this.scope,paper:this.paper,sourcePath:this.sourcePath,bookScope:this.bookScope,
      bookLayoutMemo:book?this.bookLayoutMemo:null,layoutState:book?this.bookState:this.layoutView(key)};
    if(hood)Object.assign(request,{
      center:this.center,wiki:this.wiki,
      localNodes:path=>this.plugin.cache.get(path)?.parsed.nodes,
      wikiIncoming:path=>this.plugin.neighborhoodWikiIncoming(path),
      onCenter:target=>{
        if(rev!==this.revision)return;
        if(this.history.length===24)this.history.shift();
        this.history.push(this.center);this.center=target;void this.render();
      }
    });
    try{if(this.mgChapterMode&&(book||this.scope==="paper"))await mgShowChapters(this,body,ctx,request,settings);
      else await showGraphOverview(this.app,body,ctx,request,valid=>this.plugin.getLatestIndex(valid),settings);}
    catch(e){if(rev===this.revision)body.createEl("p",{text:tr(book?"bookScopeFail":note||hood?"noteViewFail":"paperViewFail")+e.message,cls:"mg-warning"});}
  }
}
class QuickGraphModal extends Modal{
  constructor(plugin,scope){
    // Preview starts on the verified paper, never the first vault entry.
    super(plugin.app);this.plugin=plugin;this.initialScope=scope;this.opened=false;this.rev=0;this.graphChild=null;this.scope="paper";
  }
  async onOpen(){
    const tr=graphTranslator(this.plugin.settings);
    if(this.graphWindows===null)return;
    this.opened=true;this.modalEl.addClass("mg-modal");this.contentEl.empty();
    this.contentEl.createEl("h2",{text:tr("quickHeader")});
    const loading=this.contentEl.createEl("p",{text:tr("quickLoading")});
    try{
      const scope=this.initialScope;
      this.initialScope=null;
      const [current,choices]=await Promise.all([scope||this.plugin.activePaperContext(),this.plugin.paperChoices()]);
      if(!this.opened)return;
      const choice=choices.find(v=>v.id===current?.paper);
      if(!choice||scope&&!graphPreviewFresh(this.plugin,scope)){
        loading.textContent=tr(scope?"graphEntryChanged":"noPaperIds");return;
      }
      this.choices=choices;
      this.choice=scope?{...choice,sourcePath:scope.path}:choice;
      loading.remove();
      new Setting(this.contentEl).setName(tr("paperName")).addDropdown(drop=>{
        for(const v of choices)drop.addOption(v.id,v.id+tr("nodeCountSuffix",{count:v.count}));
        drop.setValue(this.choice.id).onChange(id=>{
          this.choice=choices.find(v=>v.id===id)||this.choice;
          this.scope="paper";void this.drawGraph();
        });
      });
      const controls=this.contentEl.createDiv({cls:"mg-controls"});
      this.scopeButton=button(controls,tr("quickCross"),()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.drawGraph();
      });
      button(controls,tr("openInTab"),async()=>{
        try{
          await this.plugin.openPaperView(this.choice.id,this.choice.sourcePath,this.scope);
          this.close();
        } catch(e){new Notice(tr("paperOpenFail")+e.message);}
      });
      this.graphWrap=this.contentEl.createDiv();
      await this.drawGraph();
    }catch(e){if(this.opened)loading.textContent=tr("quickReadFail")+e.message;}
  }
  clearGraphChild(){if(this.graphChild){this.graphChild.unload();this.graphChild=null;}}
  async drawGraph(){
    const rev=++this.rev,settings=this.plugin.settings,tr=graphTranslator(settings);
    this.clearGraphChild();this.graphWrap.empty();
    this.scopeButton.textContent=this.scope==="cross"?tr("quickSingle"):tr("quickCross");
    const body=this.graphWrap.createDiv(), choice=this.choice, scope=this.scope;
    const ctx={
      sourcePath:choice.sourcePath,
      isCurrent:()=>this.opened&&rev===this.rev,
      releaseGraph:()=>{if(this.opened&&rev===this.rev)this.clearGraphChild();},
      addChild:child=>{
        if(!this.opened||rev!==this.rev)return;
        this.clearGraphChild();this.graphChild=child;child.load();
      }
    };
    try{await showPaperGraph(this.app,body,ctx,"paper: "+choice.id+(scope==="cross"?"\nscope: cross":""),valid=>this.plugin.getLatestIndex(valid),settings);}
    catch(e){if(ctx.isCurrent())body.createEl("p",{text:tr("quickDisplayFail")+e.message,cls:"mg-warning"});}
  }
  onClose(){
    this.graphWindows?.delete(this);this.graphWindows=null;
    this.opened=false;this.rev++;this.clearGraphChild();this.contentEl.empty();
    if(this.plugin.quickGraph===this)this.plugin.quickGraph=null;
  }
}
