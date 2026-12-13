// A scope is a visibility mask on the current projection, not a new graph.
// Iterating a growing Set visits each prerequisite once, even with cycles.
function graphDependencyControl(actions,tr,{selected,prerequisites,refresh}){
  const group=graphAttrs(actions.createDiv({cls:"mg-dependency-scope"}),{role:"group","aria-label":tr("graphScope")});
  const all=graphAttrs(button(group,tr("graphFull"),()=>setRoot(null)),{"data-scope":"all","aria-pressed":true});
  const only=graphAttrs(button(group,tr("graphDependencies"),()=>{if(selected!=null)setRoot(selected);}),
    {"data-scope":"dependencies","aria-pressed":false,title:tr("graphDependenciesHelp")});
  let root=null;
  only.disabled=selected==null;
  function setRoot(id){
    if(id===root)return;
    root=id;
    const keep=root==null?null:new Set([root]);
    if(keep)for(const node of keep)for(const dep of prerequisites(node))keep.add(dep);
    all.setAttribute("aria-pressed",String(!keep));
    only.setAttribute("aria-pressed",String(!!keep));
    only.disabled=!keep&&selected==null;
    refresh(keep);
  }
  return {get root(){return root;},setRoot,select(id){
    selected=id;
    only.disabled=root==null&&selected==null;
    // Dismissing the reader must not widen a previously chosen scope.
    if(root!=null&&selected!=null)setRoot(selected);
  }};
}

// Search, the reader shortcut and the zoom group belong to one toolbar.
// Camera actions stay with their renderer: fit a world, or reset card zoom.
function graphToolbar(parent,tr,{keyword,onKeyword,readerLabel,onRead,onFocus,onStep,onReset,fit=false,dependencies}){
  const bar=parent.createDiv({cls:"mg-overview-toolbar"});
  const search=graphKeywordControl(bar,tr,keyword,onKeyword);
  const actions=bar.createDiv({cls:"mg-controls mg-view-actions"});
  const scope=dependencies?graphDependencyControl(actions,tr,dependencies):null;
  const focus=onFocus?button(actions,tr("focusNode"),onFocus):null;
  if(focus){focus.addClass("mg-focus-current");focus.disabled=true;}
  button(actions,readerLabel,onRead).addClass("mg-scroll-to-reader");
  const zoom=graphAttrs(actions.createDiv({cls:"mg-view-zoom"}),{role:"group","aria-label":tr("focusZoom")});
  const step=(sign,delta,key)=>graphAttrs(button(zoom,sign,()=>onStep(delta)),{"aria-label":tr(key),title:tr(key)});
  const out=step("−",-1,"focusZoomOut"),plus=step("＋",1,"focusZoomIn");
  const reset=button(zoom,fit?tr("fitView"):"100%",onReset);
  if(fit)reset.setAttribute("title",tr("fitViewHelp"));
  else reset.addClass("mg-zoom-percent");
  return {bar,search,actions,scope,focus,out,plus,reset};
}
function buildBookControls(aside,filters,tr,groups,rankRows,collapsed,handlers){
  const chapters=filters.createEl("details",{cls:"mg-book-chapters"});
  chapters.createEl("summary",{text:tr("bookChapters")});
  const tools=chapters.createDiv({cls:"mg-controls"});
  const expand=button(tools,tr("bookExpand"),()=>handlers.setGroups(null,false));
  const collapse=button(tools,tr("bookCollapse"),()=>handlers.setGroups(null,true));
  const chapterList=chapters.createDiv({cls:"mg-book-chapter-list"}),chapterButtons=new Map();
  for(const group of groups){
    const b=button(chapterList,tr("bookChapLine",{name:group.label,count:group.size}),
      ()=>handlers.setGroups(group.key,!collapsed.has(group.key)));
    b.setAttribute("data-book-chapter",group.key);chapterButtons.set(group.key,b);
  }
  function syncChapters(){
    for(const [key,b] of chapterButtons)b.setAttribute("aria-pressed",String(!collapsed.has(key)));
    expand.disabled=!collapsed.size;collapse.disabled=collapsed.size===groups.length;
  }
  const panel=aside.createEl("details",{cls:"mg-book-ranking"});panel.open=true;
  panel.createEl("summary",{text:tr("bookRank")});
  const body=panel.createDiv({cls:"mg-book-rank-body"});
  const sizeRow=body.createEl("label",{cls:"mg-book-metric"});
  sizeRow.createSpan({text:tr("bookMetric")});
  const picker=sizeRow.createEl("select");
  for(const [value,key] of [["direct","bookDirect"],["total","bookTotal"]]){
    const option=picker.createEl("option",{text:tr(key)});option.value=value;
  }
  const depthRow=body.createEl("label",{cls:"mg-book-metric mg-book-depth"});
  depthRow.createSpan({text:tr("bookDepth")});
  const depthPicker=depthRow.createEl("select");
  for(const depth of [1,2,3]){
    const item=depthPicker.createEl("option",{text:depth===1?tr("bookDepthOne"):tr("bookDepthN",{depth})});item.value=String(depth);
  }
  const help=body.createEl("p",{cls:"mg-book-metric-help"});
  const search=body.createEl("input");search.type="search";search.placeholder=tr("bookSearch");search.setAttribute("aria-label",tr("bookSearch"));
  const matches=body.createEl("p",{cls:"mg-book-search-count"});
  matches.setAttribute("aria-live","polite");
  const list=body.createEl("ol",{cls:"mg-book-rank-list",attr:{role:"list"}});
  const nav=body.createDiv({cls:"mg-controls"});
  let page=0,metric="direct",eligible=[],results=[];
  const format=s=>s.normalize("NFKC").toLocaleLowerCase();
  const searchIndex=new Map(rankRows.direct.map(({node})=>[node.id,format([overviewFullTitle(node),node.id,node.paper||"",node.path].join("\n"))]));
  function syncTypes(){
    const rows=rankRows[metric];
    eligible=handlers.hasRankFilter()?[]:rows;
    if(eligible!==rows){
      let rank=0,lastScore;
      for(const row of rows){
        if(!handlers.rankNodeVisible(row.node))continue;
        if(!eligible.length||row.score!==lastScore)rank=eligible.length+1;
        eligible.push({...row,rank});
        lastScore=row.score;
      }
    }
    page=0;syncRanking();
  }
  function syncRanking(){
    const words=format(search.value).trim().split(/\s+/).filter(Boolean);
    results=words.length?eligible.filter(({node})=>words.every(word=>searchIndex.get(node.id).includes(word))):eligible;
    list.empty();nav.empty();
    matches.textContent=words.length?tr("bookMatch")+" · "+results.length+(results.length?"":" · "+tr("bookSearchNone")):results.length?tr("bookRankScope"):tr("bookSearchNone");
    const per=8,pages=Math.ceil(results.length/per);
    page=Math.max(0,Math.min(page,pages-1));
    for(const {node,score,rank} of results.slice(page*per,(page+1)*per)){
      const b=button(list.createEl("li"),"",()=>handlers.reveal(node.id));
      b.setAttribute("data-book-rank-id",node.id);
      b.setAttribute("aria-label",tr("bookNodeScore",{rank,score,name:overviewFullTitle(node)}));
      b.createSpan({cls:"mg-book-rank-number",text:"#"+rank});
      b.createSpan({cls:"mg-book-rank-score",text:String(score)});
      b.createSpan({text:overviewFullTitle(node)});
    }
    if(pages>1){
      const prev=button(nav,tr("previousPage"),()=>{page--;syncRanking();nav.querySelector("button:not(:disabled)")?.focus();});
      prev.disabled=!page;nav.createSpan({text:(page+1)+" / "+pages});
      const next=button(nav,tr("nextPage"),()=>{page++;syncRanking();nav.querySelector("button:not(:disabled)")?.focus();});
      next.disabled=page+1===pages;
    }
  }
  function syncMetric(value,depth){
    metric=value;picker.value=value;depthPicker.value=String(depth);depthPicker.disabled=value==="total";page=0;
    help.textContent=value==="total"?tr("bookTotalHelp"):depth===1?tr("bookDirectHelp"):tr("bookDepthHelp",{depth});
    syncTypes();
  }
  picker.addEventListener("change",()=>handlers.setMetric(picker.value));
  depthPicker.addEventListener("change",()=>handlers.setDepth(Number(depthPicker.value)));
  const updateSearch=()=>{page=0;syncRanking();};
  search.addEventListener("compositionstart",()=>search.setAttribute("data-graph-composing",""));
  search.addEventListener("compositionend",()=>{search.removeAttribute("data-graph-composing");updateSearch();});
  search.addEventListener("input",ev=>{if(!graphCompositionKey(ev))updateSearch();});
  search.addEventListener("keydown",ev=>{
    if(!graphCompositionKey(ev)&&ev.key==="Enter"&&results.length){ev.preventDefault();handlers.reveal(results[page*8].node.id);}
  });
  syncChapters();
  return {syncChapters,syncMetric,syncTypes};
}
async function showGraphOverview(app,el,ctx,request,getIndex,startSettings){
  const isCurrent=()=>!ctx.isCurrent||ctx.isCurrent();
  if(!isCurrent())return;
  if(request.scope==="bases"){
    mountGraphOverview(app,el,ctx,request,getIndex,startSettings,request.projection);return;
  }
  // No installed listener lives in this scope: it only constructs the graph projection.
  const data=await getIndex(isCurrent);
  if(!data||!isCurrent())return;
  const {scope,sourcePath,paper}=request,settings=data.settings??startSettings;
  const projection=scope==="book"?bookProjection(data,request.bookScope,path=>bookTagSet(app,path)):
    scope==="neighborhood"?neighborhoodProjection(app,data,request):scope==="note"?overviewFromNote(data,sourcePath):
    scope==="cross"?overviewAcrossPapers(data,paper):overviewFromIndex(data,paper);
  mountGraphOverview(app,el,ctx,request,getIndex,settings,projection);
}
// Keep the disclosure in normal flow: a narrow pane never clips a popup,
// and Tab reaches the existing native select, range and buttons in order.
function overviewOptions(bar,actions,tr){
  const label=tr("overviewOptions");
  const toggle=button(actions,label,()=>show(panel.hidden));
  toggle.addClass("mg-view-toggle");
  const panel=bar.createDiv({cls:"mg-controls mg-view-options"});
  panel.setAttribute("role","group");
  panel.setAttribute("aria-label",label);
  function show(open){
    panel.hidden=!open;
    toggle.setAttribute("aria-expanded",String(open));
  }
  function dismiss(ev){
    if(panel.hidden||ev.key!=="Escape"||graphCompositionKey(ev)||
       (ev.target!==toggle&&!panel.contains(ev.target)))return false;
    ev.preventDefault();ev.stopPropagation();
    show(false);toggle.focus({preventScroll:true});
    return true;
  }
  show(false);
  bar.addEventListener("keydown",dismiss);
  return {panel,dismiss};
}
const fullscreenGraphOwners=new WeakMap();
function createGraphFullscreen(host,tr,onResize,dismissOptions){
  const doc=host.ownerDocument,win=doc.defaultView,buttons=new Set();
  let mode=null,epoch=0,disposed=false,restoreFocus=null,listening=false;
  function sync(resize=true){
    const active=!!mode,show=mode==="native"||mode==="fallback";
    host.classList.toggle("mg-graph-is-fullscreen",show);
    host.classList.toggle("mg-graph-fullscreen-fallback",mode==="fallback");
    for(const b of buttons){
      b.textContent=tr(active?"overviewExitFullscreen":"overviewFullscreen");
      b.setAttribute("title",tr(active?"overviewExitFullscreenTip":"overviewFullscreenTip"));
      b.setAttribute("aria-pressed",String(active));
      if(active)b.setAttribute("aria-keyshortcuts","Escape");else b.removeAttribute("aria-keyshortcuts");
    }
    if(resize&&host.isConnected!==false)onResize();
  }
  function exitOwnedNative(){
    if(doc.fullscreenElement!==host||typeof doc.exitFullscreen!=="function")return;
    try{void Promise.resolve(doc.exitFullscreen()).catch(()=>{});}catch{}
  }
  function listen(state){
    if(listening===state)return;
    listening=state;
    const op=state?"addEventListener":"removeEventListener";
    doc[op]("fullscreenchange",nativeChanged);
    doc[op]("keydown",escape,true);
  }
  function close(restore=true){
    if(!mode)return;
    epoch++;mode=null;listen(false);
    if(fullscreenGraphOwners.get(doc)===controller)fullscreenGraphOwners.delete(doc);
    exitOwnedNative();sync();
    const target=restoreFocus;restoreFocus=null;
    if(restore&&target?.isConnected)target.focus?.({preventScroll:true});
  }
  function escape(ev){
    if(ev.key!=="Escape"||graphCompositionKey(ev)||fullscreenGraphOwners.get(doc)!==controller)return;
    if(dismissOptions?.(ev))return;
    ev.preventDefault();ev.stopPropagation();close();
  }
  function nativeChanged(){
    if(doc.fullscreenElement===host&&mode){mode="native";sync();}
    else if(mode==="native")close();
  }
  function toggle(event){
    if(disposed)return;
    if(mode){close();return;}
    fullscreenGraphOwners.get(doc)?.close(false);
    fullscreenGraphOwners.set(doc,controller);
    restoreFocus=doc.activeElement?.isConnected?doc.activeElement:event?.currentTarget;
    const token=++epoch;
    listen(true);
    const desktop=!win?.matchMedia?.("(pointer: coarse)")?.matches;
    const supported=desktop&&doc.fullscreenEnabled!==false&&typeof host.requestFullscreen==="function";
    if(!supported){mode="fallback";sync();return;}
    mode="pending";sync();
    const rejected=()=>{
      if(disposed||token!==epoch||mode!=="pending")return;
      mode="fallback";sync();
    };
    try{
      void Promise.resolve(host.requestFullscreen()).then(()=>{
        if(disposed||token!==epoch){
          if(!mode||fullscreenGraphOwners.get(doc)!==controller)exitOwnedNative();
          return;
        }
        if(doc.fullscreenElement===host){mode="native";sync();}
        else rejected();
      },rejected);
    }catch{rejected();}
  }
  const controller={close,addButton(parent){
    const control=button(parent,tr("overviewFullscreen"),toggle);
    control.addClass("mg-graph-fullscreen-toggle");
    buttons.add(control);sync(false);return control;
  },dispose(){
    if(disposed)return;
    disposed=true;
    close(false);listen(false);buttons.clear();restoreFocus=null;
  }};
  return controller;
}
function bookLayoutSeedCache(projection,memo){
  if(!memo)return new Map();
  // Match every layout input by value without retaining the projection, notes or index.
  const {nodes,links,bookGroups,metrics}=projection;
  const key=JSON.stringify([bookGroups.map(g=>g.key),nodes.map(n=>[n.id,n.group,metrics.direct.get(n.id)]),
    links.map(e=>[e.source,e.target,!!e.aux])]);
  if(key.length>512000){memo.key=null;memo.seeds.clear();return new Map();}
  if(memo.key!==key){memo.key=key;memo.seeds.clear();}
  return memo.seeds;
}
