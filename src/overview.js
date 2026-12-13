// Changing an inherited variable on the graph invalidates every node on zoom.
// Only the compact label roles in styles.css consume it (at most 6 + 4 IDs).
function overviewLabelSizer(labels,featured){
  const sized=new Map();
  return (size,inspected,pinned,focused,dragged)=>{
    for(const id of sized.keys()){
      if(size&&(featured.has(id)||id===inspected||id===pinned||id===focused||id===dragged))continue;
      labels.get(id).style.setProperty("--mg-readable-label","");
      sized.delete(id);
    }
    if(!size)return;
    const apply=id=>{
      if(id==null||sized.get(id)===size)return;
      const label=labels.get(id);
      if(!label)return;
      label.style.setProperty("--mg-readable-label",size);
      sized.set(id,size);
    };
    for(const id of featured)apply(id);
    apply(inspected);apply(pinned);apply(focused);apply(dragged);
  };
}

function mountGraphOverview(app,el,ctx,request,getIndex,settings,projection){
  const {scope}=request,note=scope==="note",cross=scope==="cross",hood=scope==="neighborhood",grouped=scope==="bases",book=scope==="book";
  const tr=graphTranslator(settings);
  const {nodes,links,outside,papers,dropped,capped,centerId,memberCount,crossCount,bookGroups,metrics,proof,sourceLabels}=projection;
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const recenterable=id=>hood&&id!==centerId&&byId.has(id);
  const counts=book?metrics.direct:directCounts(nodes,links);
  const groupState=request.layoutState??=(request.bookState||{});
  const keywordSettings=groupState.keyword??={value:"",context:true};
  const keywordIndex=graphKeywordEntries(nodes);
  let allKeywordMatches=graphKeywordMatches(keywordIndex,keywordSettings.value),keyword=null,keywordControl=null;
  let metric=groupState?.metric==="total"?"total":"direct",depth=[2,3].includes(groupState?.depth)?groupState.depth:1;
  const depthScores=book?new Map([[1,metrics.direct]]):null;
  function proofScores(){
    if(!depthScores.has(depth))depthScores.set(depth,bookProofReach(nodes,links,depth));
    return depthScores.get(depth);
  }
  const rankRows=book?{direct:bookRankRows(nodes,proofScores()),total:bookRankRows(nodes,metrics.total)}:null;
  const selectedScores=()=>metric==="total"?metrics.total:proofScores();
  const score=id=>(book?selectedScores():counts).get(id);
  let layoutMode=groupState?.layoutMode==="proof"?"proof":"overview";
  const layoutSeeds=book?bookLayoutSeedCache(projection,request.bookLayoutMemo):new Map(),layoutDrafts=new Map();
  groupState.layoutCameras??={};
  groupState.layoutMode=layoutMode;
  const layoutProjection=book?projection:overviewLayoutProjection(scope,nodes,links,counts);
  const layoutCenter=book||grouped?null:(byId.has(centerId)?centerId:null)||(layoutProjection.bookGroups.length===1?
    nodes.reduce((best,n)=>!best||score(n.id)>score(best.id)||score(n.id)===score(best.id)&&n.id.localeCompare(best.id)<0?n:best,null)?.id:null);
  const radius=id=>book?null:graphRadius(counts.get(id));
  function seedLayout(mode){
    if(!layoutSeeds.has(mode)){
      const options=book?{}:{centerId:layoutCenter,radius};
      const seeded=mode==="proof"?bookGraphLayout(layoutProjection.nodes,links,counts):organicBookLayout(layoutProjection,options);
      layoutSeeds.set(mode,seeded);
    }
    return layoutSeeds.get(mode);
  }
  let rawLayout=seedLayout(layoutMode);
  const collapsed=new Set(book?(groupState.collapsed||[]).filter(key=>bookGroups.some(g=>g.key===key)):[]);
  const featured=new Set();
  function refreshFeatured(){
    featured.clear();
    const ordered=book?rankRows[metric].map(r=>r.node):[...nodes].sort((a,b)=>score(b.id)-score(a.id)||a.id.localeCompare(b.id));
    for(const {id} of ordered){
      const p=rawLayout.get(id);
      if(book||[...featured].every(key=>{const q=rawLayout.get(key);return Math.hypot(p.x-q.x,p.y-q.y)>135;}))featured.add(id);
      if(featured.size>=(book?6:4))break;
    }
  }
  refreshFeatured();
  const initial=new Map(), positions=new Map(), vertices=new Map(), lines=[],incident=new Map();
  const midX=GRAPH_WIDTH/2,midY=GRAPH_HEIGHT/2;
  const defaultSpacing=100;
  let spacing=defaultSpacing;
  const initialMax=book?Math.max(1,...selectedScores().values()):1;
  for(const [id,p] of rawLayout){
    const r=book?bookNodeRadius(score(id),initialMax):radius(id);
    const v={...p,x:midX+(p.x-midX)*spacing/100,y:midY+(p.y-midY)*spacing/100,r};
    initial.set(id,v);positions.set(id,{...v});
  }
  const surface=el.createDiv({cls:"mg-overview-surface"});
  const pane=surface.createDiv({cls:book?"mg-overview mg-book-overview":grouped?"mg-overview mg-bases-overview":cross?"mg-overview mg-cross-paper-overview":"mg-overview"});
  const focusTools=surface.createDiv({cls:"mg-controls mg-fullscreen-focus-controls"});
  focusTools.hidden=true;
  const focusPane=surface.createDiv({cls:"mg-focus-pane"});
  focusPane.hidden=true;
  let focused=null,focusButton=null,arrangeButton=null,undoButton=null,arrangeUndo=null,mouseClicks=[],released=false,centerRevision=0;
  const alive=()=>!released&&pane.isConnected!==false&&(!ctx.isCurrent||ctx.isCurrent());
  const resolve=(id,current)=>resolveGraphSource(getIndex,id,current);
  const kindsById=new Map(nodes.map(n=>[n.id,n.kind])),hiddenKinds=new Set();
  const {shell,graph:graphCol,split}=readerSplit(pane);
  const display=graphCol.createDiv({cls:"mg-overview-display mg-graph-frame"});
  const syncNeighbors=graphNeighbors(display,vertices);
  // Keep the full, selectable title outside the moving scene.
  const fullTitle=graphCol.createEl("p",{cls:"mg-overview-full-title"});
  fullTitle.hidden=true;
  const status=graphCol.createEl("p",{text:tr("overviewHint"),cls:"mg-overview-status"});
  if(book)status.setAttribute("aria-live","polite");
  const bookStats=book?graphCol.createEl("p",{cls:"mg-book-node-stats"}):null;
  if(bookStats)bookStats.hidden=true;
  const groupConnections=new Map(),bundleTargets=new Map();
  if(grouped)for(const e of links)for(const id of [e.target,e.source]){
    if(!groupConnections.has(id))groupConnections.set(id,[]);
    groupConnections.get(id).push(e);
  }
  let selectedBundle=null;
  const clearBundle=()=>{
    if(selectedBundle)bundleTargets.get(selectedBundle)?.setAttribute("aria-pressed","false");
    selectedBundle=null;
  };
  const proofIsCurrent=()=>alive()&&(!ctx.proofIsCurrent||ctx.proofIsCurrent());
  const openBundle=e=>{
    if(!proofIsCurrent())return;
    clearBundle();selectedBundle=e;
    bundleTargets.get(e)?.setAttribute("aria-pressed","true");updatePaintStyle();
    reader.showBundle(e,activate);
  };
  const aside=book?split.createDiv({cls:"mg-book-aside"}):split;
  const controlsMount=book?aside.createDiv({cls:"mg-book-tools"}):null;
  const reader=request.chapter?mgChapterReader(app,split,settings,request.chapter,groupConnections,openBundle,proofIsCurrent,resolve):grouped?new BasesProofReader(app,split,settings,sourceLabels||new Map(),groupConnections,openBundle,proofIsCurrent,resolve):new SourceReader(app,aside,settings);
  const bridgeDetail=cross||hood?graphCol.createDiv({cls:"mg-bridge-detail"}):null;
  const pic=graphAttrs(display.createDiv({cls:"mg-overview-stage"}),{role:"group","aria-label":tr("overviewAria")});
  if(layoutCenter)pic.setAttribute("data-centered-node",layoutCenter);
  const layer=pic.createDiv({cls:"mg-graph-layer"});
  let x=0,y=0,z=1,minZoom=.4,drag=null,pinch=null,dragInk=null,showAux=true,selected=null,pinned=null,allLabels=false,sizeObserver=null;
  let activeEdges=new Set(),nearNodes=new Set(),bundleHover=null,bundleFocus=null;
  const inks=new Map(),paintScene={nodes:[],batches:[],inks,selected:null,pinned:null,dragInk:null,nearNodes};
  let visibleScene={nodes:[],edges:[]},paintInk=null;
  const samePaintInk=()=>paintInk&&paintInk.scene===visibleScene&&paintInk.selected===selected&&
    paintInk.pinned===pinned&&paintInk.drag===dragInk&&paintInk.layout===layoutMode&&
    paintInk.bundleHover===bundleHover&&paintInk.bundleFocus===bundleFocus&&paintInk.selectedBundle===selectedBundle;
  function updatePaintStyle(){
    if(!released&&!samePaintInk())canvas.invalidate();
  }
  function syncPaintStyle(){
    if(samePaintInk())return;
    // Hover can change several times in one frame. Style only the state Canvas will actually draw.
    paintInk={scene:visibleScene,selected,pinned,drag:dragInk,layout:layoutMode,bundleHover,bundleFocus,selectedBundle};
    const target=bundleHover?.e||bundleFocus?.e||(!selected||selected===pinned?selectedBundle:null);
    const bundle=target&&bundleTargets.has(target)&&edgeVisible(target)?target:null;
    paintScene.selected=selected;paintScene.pinned=pinned;paintScene.dragInk=dragInk;paintScene.bundle=bundle;
    paintScene.nearNodes=bundle?new Set([bundle.source,bundle.target]):nearNodes;
    if(grouped)syncNeighbors(paintScene.nearNodes);
    paintScene.batches=overviewStyleBatches(visibleScene.edges,{
      activeEdges,dragInk,bundle
    });
  }
  const canvas=createGraphCanvas(pic,()=>{
    if(pane.hidden||!alive())return null;
    const width=pic.clientWidth,height=pic.clientHeight;
    if(width<1||height<1)return null;
    const scale=Math.min(width/GRAPH_WIDTH,height/GRAPH_HEIGHT);
    return {width,height,x:(width-GRAPH_WIDTH*scale)/2+x*scale,y:(height-GRAPH_HEIGHT*scale)/2+y*scale,scale:scale*z};
  },(ctx,colors,viewport)=>{syncPaintStyle();paintOverview(ctx,colors,viewport,paintScene);});
  const fingers=new Map();
  let pixelScale=1,letterX=0,letterY=0,bookControls=null,bookTabId=null,syncKinds=null;
  const labelEls=new Map(),caption=overviewCaptionMap(nodes),widthCache=new Map(),labelGeometry=new Map();
  const sizeLabels=grouped?null:overviewLabelSizer(labelEls,featured);
  let readablePx="",labelFocus=null;
  function syncReadableLabels(){
    if(!released)sizeLabels?.(readablePx,selected,pinned,labelFocus,dragInk?.id);
  }
  let labelsPlaced=new Set();
  let labelTimer=null,labelMeasure=null,labelFont="sans-serif",labelMeasureReady=false;
  const clearLabels=()=>{if(labelTimer!==null)clearTimeout(labelTimer);labelTimer=null;};
  function labelWidth(id,fontSize){
    const text=caption.get(id),prior=widthCache.get(id);
    if(prior?.size===fontSize)return prior.width;
    if(!labelMeasureReady){
      labelMeasureReady=true;
      const doc=pic.ownerDocument;
      labelMeasure=canvas.canvas.getContext?.("2d")||null;
      labelFont=doc.defaultView?.getComputedStyle?.(display)?.fontFamily||labelFont;
    }
    if(labelMeasure)labelMeasure.font="550 "+fontSize+"px "+labelFont;
    // The fallback is used only when a host does not provide a canvas context.
    const width=labelMeasure?.measureText(text).width??[...text].reduce((sum,c)=>sum+(c===" "?.32:c.charCodeAt(0)>255?1:.58)*fontSize,0);
    widthCache.set(id,{size:fontSize,width});
    return width;
  }
  function readableSize(){return Math.min(book?720:64,12/(pixelScale*z));}
  const completeSmallGraph=()=>nodes.length>=2&&nodes.length<=8&&visibleScene.nodes.length===nodes.length&&visibleScene.edges.length===lines.length&&!keyword;
  function layoutLabels(){
    if(pane.hidden||!alive()||drag||pinch)return;
    const compact=!allLabels&&11*pixelScale*z<12,cards=[],margin=compact?36:90;
    const left=(-x-letterX)/z,top=(-y-letterY)/z,w=(GRAPH_WIDTH+2*letterX)/z,h=(GRAPH_HEIGHT+2*letterY)/z;
    const visible={left,top,right:left+w,bottom:top+h};
    for(const [id,p] of visibleScene.nodes){
      const force=id===pinned||id===centerId||(book&&(id===selected||vertices.get(id)===pic.ownerDocument.activeElement||!selected&&id===rankRows[metric][0]?.node.id));
      const priority=force?2:featured.has(id)||keyword&&keyword.matches.size<=10&&keyword.matches.has(id)?1:0;
      if(book&&(!force&&compact&&!priority||!visibleSegment(p.x,p.y,p.x,p.y,visible,p.r+margin)))continue;
      const fontSize=11+(p.r-8)*.24;
      const size=Math.ceil(compact&&priority?readableSize():fontSize);
      cards.push({id,x:p.x,y:p.y,r:p.r,size,width:labelWidth(id,size),force,count:score(id),priority});
    }
    const next=new Set();
    for(const [id,pos] of placeOverviewLabels(cards,w,h,allLabels,left,top,completeSmallGraph()?visibleScene.edges:null)){
      const label=labelEls.get(id),old=labelGeometry.get(id);
      if(!labelsPlaced.has(id))label.classList.remove("mg-label-offscreen");
      next.add(id);
      if(!old||old.hidden!==pos.hidden)label.classList.toggle("mg-overview-label-occluded",pos.hidden);
      if(!old||old.x!==pos.x||old.y!==pos.y||old.anchor!==pos.anchor){
        const anchor={start:"0%",middle:"-50%",end:"-100%"}[pos.anchor]||"-50%";
        Object.assign(label.style,{left:pos.x+"px",top:pos.y+"px",transform:"translate("+anchor+", -84%)"});
      }
      labelGeometry.set(id,pos);
    }
    for(const id of labelsPlaced)if(!next.has(id))labelEls.get(id).classList.add("mg-label-offscreen");
    labelsPlaced=next;
  }
  function scheduleLabels(){
    clearLabels();
    labelTimer=setTimeout(()=>{labelTimer=null;layoutLabels();},90);
  }
  const transform=()=>{
    const width=pic.clientWidth,height=pic.clientHeight;
    pixelScale=Math.min(width/GRAPH_WIDTH,height/GRAPH_HEIGHT)||1;
    const bx=(width-GRAPH_WIDTH*pixelScale)/2,by=(height-GRAPH_HEIGHT*pixelScale)/2;
    letterX=Math.max(0,bx/pixelScale);letterY=Math.max(0,by/pixelScale);
    layer.style.transform="translate("+(bx+x*pixelScale)+"px,"+(by+y*pixelScale)+"px) scale("+(pixelScale*z)+")";
    const compact=!allLabels&&11*pixelScale*z<12;
    display.classList.toggle("mg-overview-compact",compact);
    // Chapter edge counts also inherit this value, even outside compact mode.
    if(grouped)display.style.setProperty("--mg-readable-label",readableSize()+"px");
    else{
      const size=compact?readableSize()+"px":"";
      if(readablePx!==size){readablePx=size;syncReadableLabels();}
    }
    if(grouped)for(const target of bundleTargets.values())target.style.height=(16/(pixelScale*z))+"px";
    groupState.layoutCameras[layoutMode]={x,y,z,minZoom};
    canvas.invalidate();
  };
  function renderPositions(changed=null){
    const ids=changed||vertices.keys(),updated=changed?new Set():lines;
    for(const id of ids){
      const p=positions.get(id),g=vertices.get(id);
      g.style.transform="translate("+p.x+"px,"+p.y+"px)";
      if(changed)for(const item of incident.get(id)||[])updated.add(item);
    }
    for(const record of updated){
      const {e,target,badge}=record;
      // Proof flow is prerequisite to result; index directions stay unchanged.
      const [from,to]=relationDrawEndpoints(e.source,e.target,e.aux);
      const a=positions.get(from),b=positions.get(to);
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d,offset=e.lane??(e.opposite?7:0);
      const x1=a.x+nx*(a.r+1)-ny*offset,y1=a.y+ny*(a.r+1)+nx*offset;
      const x2=b.x-nx*(b.r+4)-ny*offset,y2=b.y-ny*(b.r+4)+nx*offset;
      Object.assign(record,{x1,y1,x2,y2,nx,ny});
      if(target){
        const theta=Math.atan2(y2-y1,x2-x1),len=Math.max(6,Math.hypot(x2-x1,y2-y1));
        Object.assign(target.style,{left:x1+"px",top:y1+"px",width:len+"px",transform:"rotate("+theta+"rad) translateY(-50%)"});
        badge.style.transform="translate(-50%,-50%) rotate("+(-theta)+"rad)";
      }
    }
    canvas.invalidate();
  }
  const foldedNode=id=>book&&collapsed.has(byId.get(id)?.bookGroup);
  let dependencyIds=null,auxButton=null;
  const inScope=id=>!dependencyIds||dependencyIds.has(id);
  const baseNodeVisible=id=>inScope(id)&&byId.has(id)&&!hiddenKinds.has(kindsById.get(id))&&!foldedNode(id);
  const nodeVisible=id=>baseNodeVisible(id)&&(!keyword||keyword.visible.has(id));
  const includeEdge=e=>!e.aux||showAux&&!dependencyIds;
  const edgeVisible=e=>includeEdge(e)&&nodeVisible(e.source)&&nodeVisible(e.target);
  function* prerequisitesOf(id){
    // Index direction is result -> prerequisite, opposite the arrows drawn.
    for(const {e} of incident.get(id)||[])if(!e.aux&&e.source===id)yield e.target;
  }
  function setDependencyScope(ids){
    if(!alive())return;
    stopOverviewMotion();
    dependencyIds=ids;
    auxButton.disabled=!!ids;
    bookControls?.syncTypes();
    updateVisibility();highlight(pinned);
  }
  function* keywordNeighbors(id){
    for(const {e} of incident.get(id)||[]){
      if(!includeEdge(e))continue;
      yield e.source===id?e.target:e.source;
    }
  }
  function applyKeyword(){
    if(!alive())return;
    stopOverviewMotion();
    allKeywordMatches=graphKeywordMatches(keywordIndex,keywordSettings.value);
    updateVisibility();highlight(pinned&&nodeVisible(pinned)?pinned:null);
  }
  const motion=createOverviewMotion({positions,incident,nodeVisible,edgeVisible,visiblePositions:()=>visibleScene.nodes,paint:renderPositions,win:pic.ownerDocument.defaultView,onSettle:scheduleLabels,
    isLive:()=>!pane.hidden&&alive()});
  function dragMark(id){
    if(dragInk||!nodeVisible(id))return;
    const neighbors=new Set(),edges=new Set();
    for(const record of incident.get(id)||[]){
      const {e}=record;if(!edgeVisible(e))continue;
      const other=e.source===id?e.target:e.source;
      if(other!==id)neighbors.add(other);
      edges.add(record);
    }
    dragInk={id,neighbors,edges};
    syncReadableLabels();
    vertices.get(id)?.classList.add("mg-drag-node");
    for(const other of neighbors)vertices.get(other)?.classList.add("mg-drag-neighbor");
    display.classList.add("mg-overview-dragging");updatePaintStyle();
  }
  function clearDragMark(){
    if(!dragInk)return;
    const {id,neighbors}=dragInk;dragInk=null;
    syncReadableLabels();
    display.classList.remove("mg-overview-dragging");
    vertices.get(id)?.classList.remove("mg-drag-node");
    for(const other of neighbors)vertices.get(other)?.classList.remove("mg-drag-neighbor");
    updatePaintStyle();
  }
  const stopOverviewMotion=()=>{clearDragMark();motion.stop();};
  const clearArrangeUndo=()=>{arrangeUndo=null;if(undoButton)undoButton.disabled=true;};
  function tidy(){
    if(drag||pinch)return;
    motion.stop();
    const visible=nodes.filter(n=>nodeVisible(n.id));
    if(visible.length<2)return;
    const next=new Map(visible.map(n=>[n.id,{...rawLayout.get(n.id)}]));
    if(spacing!==100)for(const p of next.values()){
      p.x=midX+(p.x-midX)*spacing/100;p.y=midY+(p.y-midY)*spacing/100;
    }
    const anchor=next.get(pinned),old=positions.get(pinned);
    let dx=0,dy=0;
    if(anchor&&old){
      // Keep the viewport unchanged; move the lane layout around the selected node instead.
      const margin=old.r*z+8;
      const atX=Math.max((margin-x)/z,Math.min((GRAPH_WIDTH-margin-x)/z,old.x));
      const atY=Math.max((margin-y)/z,Math.min((GRAPH_HEIGHT-margin-y)/z,old.y));
      dx=atX-anchor.x;dy=atY-anchor.y;
    }
    const previous=new Map();
    for(const [id,p] of next){
      const point=positions.get(id),nx=p.x+dx,ny=p.y+dy;
      if(Math.abs(point.x-nx)<.001&&Math.abs(point.y-ny)<.001)continue;
      previous.set(id,{x:point.x,y:point.y});point.x=nx;point.y=ny;
    }
    if(!previous.size)return;
    arrangeUndo=previous;undoButton.disabled=false;renderPositions(previous.keys());scheduleLabels();
  }
  function undoTidy(){
    if(!arrangeUndo||drag||pinch)return;
    motion.stop();
    const previous=arrangeUndo;
    for(const [id,p] of previous)Object.assign(positions.get(id),p);
    clearArrangeUndo();renderPositions(previous.keys());scheduleLabels();
  }
  let visibleNodes=0,visibleEdges=0,lastPinned=null,inspectedScene=null,prerequisites=0;
  function updateVisibility(){
    keyword=graphKeywordMembership(allKeywordMatches,baseNodeVisible,keywordNeighbors,keywordSettings.context,foldedNode);
    paintScene.keyword=keyword;keywordControl?.setResult(keyword);
    visibleScene=visibleOverviewScene(positions,lines,nodeVisible,edgeVisible);
    // Small scenes can show all non-overlapping labels. This never switches the skin.
    display.classList.toggle("mg-label-room",completeSmallGraph());
    paintScene.nodes=visibleScene.nodes;visibleNodes=visibleScene.nodes.length;visibleEdges=visibleScene.edges.length;
    if(grouped)for(const [e,target] of bundleTargets)target.hidden=!edgeVisible(e);
    for(const [id,g] of vertices){
      const shown=nodeVisible(id);if(g.hidden===shown)g.hidden=!shown;
      const hit=shown&&keyword?.matches.has(id),priority=hit&&keyword.matches.size<=10;
      const badge=keyword&&shown?(hit?"match":"neighbor"):null;
      if(g.getAttribute("data-graph-keyword-role")!==badge){
        if(badge)g.setAttribute("data-graph-keyword-role",badge);else g.removeAttribute("data-graph-keyword-role");
      }
      const isPriority=g.classList.contains("mg-keyword-priority");
      if(isPriority!==!!priority)g.classList.toggle("mg-keyword-priority",!!priority);
    }
    if(book&&(!bookTabId||!nodeVisible(bookTabId)))setBookTab(rankRows[metric].find(r=>nodeVisible(r.node.id))?.node.id);
    // Every caller resolves its selected/hover state with highlight before a frame can run.
    scheduleLabels();
  }
  function highlight(id){
    if(id&&!nodeVisible(id))id=null;
    if(selected!==id){
      if(selected)vertices.get(selected)?.classList.remove("mg-inspected");
      if(id)vertices.get(id)?.classList.add("mg-inspected");
    }
    const changed=selected!==id||inspectedScene!==visibleScene;
    selected=id;
    if(changed){
      inspectedScene=visibleScene;prerequisites=0;
      const near=new Set(id?[id]:[]),hot=new Set();
      for(const record of id?incident.get(id)||[]:[]){
        const {e}=record;
        if(!edgeVisible(e))continue;
        hot.add(record);near.add(e.source);near.add(e.target);if(!e.aux&&e.source===id)prerequisites++;
      }
      activeEdges=hot;
      if(!grouped)syncNeighbors(near);
      nearNodes=near;
    }
    updatePaintStyle();
    if(lastPinned!==pinned){
      if(lastPinned)vertices.get(lastPinned)?.setAttribute("aria-pressed","false");
      if(pinned)vertices.get(pinned)?.setAttribute("aria-pressed","true");
      lastPinned=pinned;
    }
    syncReadableLabels();
    if(focusButton)focusButton.disabled=!pinned||!nodeVisible(pinned)||(hood&&!recenterable(pinned));
    if(arrangeButton)arrangeButton.disabled=visibleNodes<2;
    if(bridgeDetail&&changed){
      bridgeDetail.empty();
      const visibleLinks=[...activeEdges].filter(({e})=>hood||e.bridge);
      if(visibleLinks.length){
        const list=bridgeDetail.createEl("ul");
        for(const {e} of visibleLinks){
          const [fromId,toId]=relationDrawEndpoints(e.source,e.target,e.aux);
          const from=byId.get(fromId),to=byId.get(toId);
          const connector=hasRelationArrow(e.kind)?"→":"—";
          const label=e.kind==="wiki"?tr("neighborhoodWiki"):relationshipLabel(e.kind||"proof",settings);
          list.createEl("li",{text:hood?`${from?.label} ${connector} ${to?.label} · ${label}`:
            `${from?.paper} ${from?.label} ${connector} ${to?.paper} ${to?.label} · ${label}`});
        }
      }
    }
    const selectedNode=byId.get(id);
    const shownTitle=selectedNode?overviewFullTitle(selectedNode):"";
    if(fullTitle.textContent!==shownTitle)fullTitle.textContent=shownTitle;
    if(fullTitle.hidden===!!shownTitle)fullTitle.hidden=!shownTitle;
    if(book){
      bookStats.hidden=!id;
      if(id)bookStats.textContent=tr("bookNodeStats",{direct:metrics.direct.get(id),total:metrics.total.get(id)})+
        (metric==="direct"&&depth>1?" "+tr("bookReachStat",{depth,count:proofScores().get(id)}):"");
      const summary=tr("bookSummary",{shown:visibleNodes,nodes:nodes.length,visible:visibleEdges,links:links.length,proof});
      if(status.textContent!==summary)status.textContent=summary;
      scheduleLabels();
    }else status.textContent=request.chapter?reader.summary(selectedNode):grouped?(selectedNode?tr("basesGroupSummary",{name:selectedNode.label,nodes:selectedNode.memberCount,inner:selectedNode.innerCount}):
      tr("basesSummary",{groups:nodes.length,nodes:memberCount,links:links.length,cross:crossCount})):
      id?(cross&&selectedNode?.paper?selectedNode.paper+" · ":"")+tr("overviewActive",{prerequisites,inbound:counts.get(id)}):tr("overviewSummary",{visibleNodes,nodes:nodes.length,edges:visibleEdges,hint:tr(visibleNodes?"overviewMouseHelp":"overviewNothingVisible")});
  }
  function pointer(ev){
    const box=pic.getBoundingClientRect(), scale=Math.min(box.width/GRAPH_WIDTH,box.height/GRAPH_HEIGHT)||1;
    return [(ev.clientX-box.left-(box.width-GRAPH_WIDTH*scale)/2)/scale,(ev.clientY-box.top-(box.height-GRAPH_HEIGHT*scale)/2)/scale];
  }
  const zoom=(factor,px=GRAPH_WIDTH/2,py=GRAPH_HEIGHT/2)=>{
    const next=Math.min(4,Math.max(minZoom,z*factor));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;transform();scheduleLabels();
  };
  function fitGraph(){
    if(drag||pinch)return;
    const visible=visibleScene.nodes.map(([,p])=>p);
    if(!visible.length)return;
    stopOverviewMotion();
    const left=Math.min(...visible.map(p=>p.x-p.r)),right=Math.max(...visible.map(p=>p.x+p.r));
    const top=Math.min(...visible.map(p=>p.y-p.r)),bottom=Math.max(...visible.map(p=>p.y+p.r));
    // A single chapter/note and a selected neighbourhood have a meaningful central node.
    const center=layoutMode==="overview"&&layoutCenter&&nodeVisible(layoutCenter)?positions.get(layoutCenter):null;
    const cx=center?.x??(left+right)/2,cy=center?.y??(top+bottom)/2;
    const w=2*Math.max(cx-left,right-cx),h=2*Math.max(cy-top,bottom-cy);
    const scale=Math.min(completeSmallGraph()?2.6:1.25,(GRAPH_WIDTH-90)/Math.max(1,w),(GRAPH_HEIGHT-90)/Math.max(1,h));
    minZoom=Math.min(.4,scale);z=scale;x=midX-cx*z;y=midY-cy*z;
    transform();scheduleLabels();
  }
  function setBookTab(id){
    if(id===bookTabId)return;
    vertices.get(bookTabId)?.setAttribute("tabindex","-1");
    bookTabId=id||null;
    vertices.get(bookTabId)?.setAttribute("tabindex","0");
  }
  function centerBookFocus(id,zoomToRead){
    const p=positions.get(id);
    if(!p)return;
    const sx=x+p.x*z,sy=y+p.y*z;
    if(!zoomToRead&&sx>=25&&sx<=GRAPH_WIDTH-25&&sy>=25&&sy<=GRAPH_HEIGHT-25)return;
    if(zoomToRead)z=Math.max(z,Math.min(2.2,1/pixelScale));
    x=midX-p.x*z;y=midY-p.y*z;transform();scheduleLabels();
  }
  function nextBookFocus(id,key){
    const origin=positions.get(id),horizontal=key==="ArrowLeft"||key==="ArrowRight",sign=key==="ArrowLeft"||key==="ArrowUp"?-1:1;
    let best=null,cost=Infinity;
    for(const [other,p] of visibleScene.nodes){
      if(other===id)continue;
      const dx=p.x-origin.x,dy=p.y-origin.y,axis=sign*(horizontal?dx:dy),crossing=horizontal?dy:dx;
      if(axis<1)continue;
      const score=axis+Math.abs(crossing)*2.4;
      if(score<cost){best=other;cost=score;}
    }
    if(best){centerBookFocus(best,false);setBookTab(best);vertices.get(best)?.focus({preventScroll:true});}
  }
  function revealBook(id){
    if(!byId.has(id))return;
    stopOverviewMotion();
    const node=byId.get(id),groupChanged=collapsed.delete(node.bookGroup),kindChanged=hiddenKinds.delete(node.kind);
    if(groupChanged){groupState.collapsed=[...collapsed];bookControls.syncChapters();}
    if(kindChanged){syncKinds?.();bookControls.syncTypes();}
    if(groupChanged||kindChanged){clearArrangeUndo();updateVisibility();}
    // The existing locator still reveals its exact hit even if a different diagram keyword is active.
    if(keyword&&!nodeVisible(id))keywordControl?.reset();
    centerBookFocus(id,true);activate(id);vertices.get(id)?.focus({preventScroll:true});
  }
  function setBookGroups(key,hide){
    stopOverviewMotion();clearArrangeUndo();
    for(const group of bookGroups){
      if(key!==null&&key!==group.key)continue;
      if(hide)collapsed.add(group.key);else collapsed.delete(group.key);
    }
    groupState.collapsed=[...collapsed];bookControls.syncChapters();
    updateVisibility();
    if(pinned&&!baseNodeVisible(pinned))resetSelection();
    else highlight(selected||pinned);
  }
  function setOverviewLayout(value){
    if((value!=="overview"&&value!=="proof")||value===layoutMode||drag||pinch)return layoutMode;
    stopOverviewMotion();clearArrangeUndo();
    layoutDrafts.set(layoutMode,{spacing,points:new Map([...positions].map(([id,p])=>[id,{x:p.x,y:p.y}]))});
    layoutMode=value;groupState.layoutMode=value;rawLayout=seedLayout(value);
    const draft=layoutDrafts.get(value),max=book?Math.max(1,...selectedScores().values()):1;
    spacing=draft?.spacing??defaultSpacing;
    spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of rawLayout){
      const start={...p,r:book?bookNodeRadius(score(id),max):radius(id)};
      initial.set(id,start);
      Object.assign(positions.get(id),start,draft?.points.get(id));
    }
    const prior=groupState.layoutCameras[value];
    if(prior){({x,y,z,minZoom}=prior);transform();}
    else{
      x=0;y=0;z=1;minZoom=.4;
      fitGraph();transform();
    }
    refreshFeatured();syncReadableLabels();
    for(const [id,g] of vertices){
      g.classList.toggle("mg-featured",featured.has(id));
    }
    renderPositions();updatePaintStyle();clearLabels();layoutLabels();return layoutMode;
  }
  function setBookMetric(value){
    if((value!=="direct"&&value!=="total")||metric===value)return;
    metric=value;groupState.metric=metric;updateBookMetric();
  }
  function setBookDepth(value){
    if(![1,2,3].includes(value)||value===depth)return;
    depth=value;groupState.depth=depth;
    rankRows.direct=bookRankRows(nodes,proofScores());
    updateBookMetric();
  }
  function updateBookMetric(){
    stopOverviewMotion();refreshFeatured();
    const max=Math.max(1,...selectedScores().values());
    for(const [id,p] of positions){
      const g=vertices.get(id),r=bookNodeRadius(score(id),max);
      p.r=r;initial.get(id).r=r;
      g.classList.toggle("mg-featured",featured.has(id));
      g.setAttribute("data-book-score",String(score(id)));
      g.style.setProperty("--mg-hit-radius",Math.max(r+4,17)+"px");
      labelEls.get(id).style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    }
    renderPositions();bookControls.syncMetric(metric,depth);highlight(selected||pinned);
  }
  const pair=()=>{
    const [a,b]=[...fingers.values()];
    return a&&b?{px:(a[0]+b[0])/2,py:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1]))}:null;
  };
  const activate=(id,readTop=0)=>{
    if(!alive()||grouped&&!proofIsCurrent())return;
    centerRevision++;
    if(book)setBookTab(id);
    const shown=byId.get(id);
    clearBundle();pinned=id;dependencyScope?.select(shown.neighborhoodSource?null:id);highlight(id);
    scheduleLabels();
    const rev=reader.rev+1;
    const result=grouped?reader.show(shown):reader.show(shown,resolve,alive);
    void result.then(()=>{
      if(alive()&&readTop&&pinned===id&&reader.rev===rev)reader.body.scrollTop=readTop;
    });
  };
  const startPointer=(ev,node)=>{
    if(ev.pointerType!=="touch"&&ev.button!==0)return;
    stopOverviewMotion();
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    // Capture on the HTML hit target so native mouse double-clicks keep their target.
    (vertices.get(node)||pic).setPointerCapture?.(ev.pointerId);
    if(fingers.size>=2){mouseClicks=[];pinch={...pair(),x,y,z};drag=null;return;}
    const tap=!node&&ev.target===pic&&ev.isPrimary!==false&&(pinned||selectedBundle)?{x:ev.clientX,y:ev.clientY}:null;
    drag={node,p,tap,base:node?{...positions.get(node)}:{x,y},moved:false,id:ev.pointerId};
  };
  const resetSelection=()=>{centerRevision++;clearBundle();pinned=null;dependencyScope?.select(null);highlight(null);reader.clear();};
  const focusNode=(id,prior=null)=>{
    if(grouped||!alive())return;
    if(hood){
      if(!recenterable(id))return;
      const center=byId.get(id).center,rev=++centerRevision,current=()=>alive()&&rev===centerRevision;
      if(!center.id){request.onCenter(center);return;}
      void resolve(center.id,current).then(result=>{
        if(current()&&result?.node)request.onCenter({...center,path:result.node.path});
      }).catch(e=>{if(current())new Notice(tr("noteViewFail")+(e?.message??String(e)));});
      return;
    }
    if(!id||!byId.has(id)||focused&&(focused.index||focused.root===id))return;
    if(focused){focused.dispose();focused=null;}
    stopOverviewMotion();
    const oldSelection=prior?prior.selected:pinned;
    const exit=()=>{
      const surface=focused;focused=null;surface?.dispose();
      focusTools.hidden=true;focusPane.hidden=true;pane.hidden=false;
      if(prior?.scopeRoot!=null)dependencyScope?.setRoot(prior.scopeRoot);
      if(oldSelection!==pinned){
        if(oldSelection&&nodeVisible(oldSelection))activate(oldSelection,prior?.readTop);
        else resetSelection();
      }else highlight(pinned);
      transform();
    };
    reader.forgetLocation?.();closeGraphReaderHover(reader);
    mouseClicks=[];pane.hidden=true;focusTools.hidden=false;focusPane.hidden=false;canvas.invalidate();
    focused=new NodeGraphSurface(app,getIndex,id,focusPane,exit,tr(book?"backOverview":note?"backNote":cross?"backCross":"backPaper"),settings,layoutMode);
    void focused.draw();
  };
  const {bar:controls,actions,search,focus,scope:dependencyScope}=graphToolbar(pane,tr,{
    dependencies:grouped?null:{selected:pinned,prerequisites:prerequisitesOf,refresh:setDependencyScope},
    keyword:keywordSettings,onKeyword:applyKeyword,
    readerLabel:request.chapter?reader.caption:tr(grouped?"basesProofPanel":"readText"),
    onRead:()=>reader.scrollTo(),onFocus:grouped?null:()=>focusNode(pinned),
    onStep:delta=>zoom(delta>0?1.22:1/1.22),onReset:fitGraph,fit:true
  });
  pane.insertBefore(controls,shell);
  keywordControl=search;focusButton=focus;
  const fullSlot=actions.createDiv({cls:"mg-view-fullscreen"});
  const {panel:options,dismiss}=overviewOptions(controls,actions,tr);
  const fullscreen=createGraphFullscreen(surface,tr,()=>{transform();scheduleLabels();},dismiss);
  fullscreen.addButton(fullSlot);fullscreen.addButton(focusTools);
  layoutSelect(options,tr,layoutMode,setOverviewLayout,book?"mg-book-layout":"");
  const spacingWrap=options.createEl("label",{cls:"mg-spacing-control"});
  const spacingLabel=spacingWrap.createSpan({text:tr("spacingLabel",{percent:spacing})});
  const spacingInput=spacingWrap.createEl("input");
  spacingInput.type="range";spacingInput.min="80";spacingInput.max="155";spacingInput.step="1";spacingInput.value=String(spacing);
  spacingInput.setAttribute("aria-label",tr("spacing"));
  spacingInput.addEventListener("input",()=>{
    stopOverviewMotion();
    const value=Math.min(155,Math.max(80,Number(spacingInput.value)||defaultSpacing));
    if(value===spacing)return;
    clearArrangeUndo();
    const ratio=value/spacing;
    for(const p of positions.values()){p.x=midX+(p.x-midX)*ratio;p.y=midY+(p.y-midY)*ratio;}
    spacing=value;spacingLabel.textContent=tr("spacingLabel",{percent:spacing});renderPositions();scheduleLabels();
  });
  const arrangeTools=options.createDiv({cls:"mg-arrange-tools"});
  arrangeButton=button(arrangeTools,tr("arrange"),tidy);
  arrangeButton.addClass("mg-arrange-trigger");
  arrangeButton.setAttribute("title",tr("arrangeHelp"));
  undoButton=button(arrangeTools,tr("undoArrange"),undoTidy);
  undoButton.disabled=true;
  undoButton.setAttribute("title",tr("undoArrangeHelp"));
  if(!grouped){
    auxButton=button(options,tr("hideAux"),()=>{
      stopOverviewMotion();
      showAux=!showAux; auxButton.textContent=showAux?tr("hideAux"):tr("showAux");updateVisibility();highlight(selected);
    });
  }
  const labelButton=button(options,tr("allLabels"),()=>{
    allLabels=!allLabels; labelButton.textContent=allLabels?tr("zoomLabels"):tr("allLabels");transform();clearLabels();layoutLabels();
  });
  button(options,tr("resetView"),()=>{
    stopOverviewMotion();clearArrangeUndo();
    x=0;y=0;z=1;minZoom=.4;spacing=defaultSpacing;spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of initial)Object.assign(positions.get(id),p);renderPositions();resetSelection();
    fitGraph();transform();scheduleLabels();
  });
  button(options,tr("reread"),async()=>{
    if(grouped){request.onRefresh();return;}
    if(ctx.isCurrent&&!ctx.isCurrent())return;
    if(ctx.releaseGraph)ctx.releaseGraph();
    else release();
    el.empty();
    try { await showGraphOverview(app,el,ctx,request,getIndex,settings); }
    catch(e){if(!ctx.isCurrent||ctx.isCurrent())el.createEl("p",{text:tr(note||hood?"noteViewFail":"overviewError")+e.message,cls:"mg-warning"});}
  });
  options.createSpan({cls:"mg-view-help",text:request.chapter?reader.help:tr(grouped?"basesHelp":hood?"neighborhoodHelp":note?"noteOverviewHelp":cross?"crossHelp":"hubHelp")});
  if(hood&&request.wiki)options.createSpan({cls:"mg-view-help",text:tr("neighborhoodWikiHelp")});
  if(capped)graphCol.createEl("p",{text:tr("neighborhoodCapped"),cls:"mg-overview-status"});
  else if(hood&&!links.length)graphCol.createEl("p",{text:tr("neighborhoodEmpty"),cls:"mg-overview-status"});
  const filters=pane.createDiv({cls:"mg-overview-filters"});
  pane.insertBefore(filters,shell);
  if(!grouped){
    syncKinds=nodeLegend(filters,{
      available:new Set(kindsById.values()),
      visible:kind=>!hiddenKinds.has(kind),
      toggle:kind=>{
        stopOverviewMotion();clearArrangeUndo();
        if(hiddenKinds.has(kind))hiddenKinds.delete(kind);else hiddenKinds.add(kind);
        bookControls?.syncTypes();updateVisibility();
        if(pinned&&!baseNodeVisible(pinned))resetSelection();
        else highlight(selected||pinned);
      },
      clear:()=>{stopOverviewMotion();if(hiddenKinds.size){clearArrangeUndo();hiddenKinds.clear();bookControls?.syncTypes();}updateVisibility();highlight(selected||pinned);}
    },settings);
    relationLegend(filters,cross,settings);
  }else{
    const key=filters.createDiv({cls:"mg-relation-legend"});
    key.createSpan({text:request.chapter?reader.legend:tr("basesProofDirection")});
  }
  if(book){
    bookControls=buildBookControls(controlsMount,filters,tr,bookGroups,rankRows,collapsed,
      {setMetric:setBookMetric,setDepth:setBookDepth,setGroups:setBookGroups,reveal:revealBook,
        hasRankFilter:()=>hiddenKinds.size>0||!!dependencyIds,rankNodeVisible:n=>inScope(n.id)&&!hiddenKinds.has(n.kind)});
    bookControls.syncMetric(metric,depth);
  }
  if(cross){
    const groups=graphCol.createDiv({cls:"mg-paper-badges"});
    groups.setAttribute("aria-label",tr("paperGroupAria"));
    for(const name of papers)groups.createSpan({text:name.replace(/[-_]+/g," ")});
    graphCol.insertBefore(groups,display);
    if(dropped)pane.createEl("p",{text:tr("crossDropped",{count:dropped}),cls:"mg-overview-status"});
  }
  if(outside.length)pane.createEl("p",{text:tr("outsideTargets",{count:outside.length}),cls:"mg-overview-status"});
  for(const e of links){
    const record={e};
    if(grouped){
      const description=reader.description(e);
      const count=e.count??e.pairs.length;
      const target=graphAttrs(layer.createDiv({cls:request.chapter?"mg-bases-edge mg-chapter-bundle":"mg-bases-edge"}),
        {tabindex:0,role:"button","aria-label":description,"aria-pressed":false,...(request.chapter?{"data-bundle-count":count,"data-bundle-kind":e.kind,"data-bundle-from":e.bundle.from,"data-bundle-to":e.bundle.to,"data-bundle-origin":e.bundle.origin}:{"data-proof-count":count}),title:description});
      record.width=Math.min(3.4,1.25+Math.log2(count)*.32);
      record.target=target;bundleTargets.set(e,target);
      record.badge=graphAttrs(target.createSpan({cls:"mg-bases-edge-count",text:String(count)}),{"aria-hidden":true});
      target.addEventListener("pointerenter",()=>{bundleHover=record;updatePaintStyle();});
      target.addEventListener("pointerleave",()=>{if(bundleHover===record){bundleHover=null;updatePaintStyle();}});
      target.addEventListener("focus",()=>{bundleFocus=record;updatePaintStyle();});
      target.addEventListener("blur",()=>{if(bundleFocus===record){bundleFocus=null;updatePaintStyle();}});
      target.addEventListener("pointerdown",ev=>ev.stopPropagation());
      target.addEventListener("click",()=>openBundle(e));
      target.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();openBundle(e);}});
    }
    lines.push(record);
    for(const id of (e.source===e.target?[e.source]:[e.source,e.target])){
      if(!incident.has(id))incident.set(id,[]);
      incident.get(id).push(record);
    }
  }
  for(const records of incident.values())records.sort((a,b)=>Number(a.e.aux)-Number(b.e.aux));
  for(const n of nodes){
    const title=overviewFullTitle(n);
    const g=graphAttrs(layer.createDiv({cls:"mg-overview-node mg-graph-item mg-kind-"+n.kind+(featured.has(n.id)?" mg-featured":"")}),
      {tabindex:book?-1:0,role:"button","aria-label":title,"aria-pressed":false,"data-node-id":n.code,"data-stable-id":n.id});
    if(book){g.setAttribute("data-book-group",n.bookGroup);g.setAttribute("data-book-score",String(score(n.id)));}
    const r=positions.get(n.id).r,info=nodeKindInfo(n.kind,settings);
    inks.set(n.id,info.color);
    const tip=request.chapter?reader.summary(n):grouped?tr("basesGroupSummary",{name:n.label,nodes:n.memberCount,inner:n.innerCount}):
      tr("overviewNodeTooltip",{label:title+" · "+info.label+(cross?" · "+n.paper:hood?" · "+n.path+(n.subpath||""):""),count:counts.get(n.id)});
    g.setAttribute("title",book?title+" · "+tr("bookNodeStats",{direct:metrics.direct.get(n.id),total:metrics.total.get(n.id)}):tip);
    g.setAttribute("data-incoming",String(counts.get(n.id)));
    g.style.setProperty("--mg-hit-radius",Math.max(r+4,17)+"px");
    const label=g.createSpan({cls:"mg-overview-label"+(book?" mg-label-offscreen":""),text:caption.get(n.id)});
    labelEls.set(n.id,label);
    Object.assign(label.style,{left:"0px",top:(r+16)+"px"});
    label.style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    vertices.set(n.id,g);
    g.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(n.id);});
    g.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(pinned);});
    g.addEventListener("focus",()=>{labelFocus=n.id;if(book){setBookTab(n.id);centerBookFocus(n.id,false);}if(!dragInk)highlight(n.id);else syncReadableLabels();});
    g.addEventListener("blur",()=>{if(labelFocus===n.id)labelFocus=null;if(!drag&&!pinch)highlight(pinned);else syncReadableLabels();});
    g.addEventListener("keydown",ev=>{
      if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();if(ev.shiftKey)focusNode(n.id);else activate(n.id);}
      else if(book&&/^Arrow(Up|Down|Left|Right)$/.test(ev.key)){ev.preventDefault();nextBookFocus(n.id,ev.key);}
    });
    g.addEventListener("pointerdown",ev=>{ev.stopPropagation();startPointer(ev,n.id);});
    g.addEventListener("click",ev=>{if(ev.detail===0&&!drag&&!pinch)activate(n.id);});
  }
  pic.addEventListener("pointerdown",ev=>startPointer(ev,null));
  pic.addEventListener("pointermove",ev=>{
    if(!fingers.has(ev.pointerId))return;
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    if(pinch){
      const now=pair();
      if(now){
        z=Math.min(4,Math.max(minZoom,pinch.z*now.d/pinch.d));
        x=now.px-(pinch.px-pinch.x)*z/pinch.z;y=now.py-(pinch.py-pinch.y)*z/pinch.z;transform();
      }
      return;
    }
    if(!drag||drag.id!==ev.pointerId)return;
    const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
    if(!drag.moved&&Math.hypot(dx,dy)*pixelScale<(ev.pointerType==="touch"?7:4))return;drag.moved=true;
    if(drag.node){
      if(!nodeVisible(drag.node))return;
      dragMark(drag.node);
      if(arrangeUndo)clearArrangeUndo();
      const v=positions.get(drag.node);v.x=drag.base.x+dx/z;v.y=drag.base.y+dy/z;
      renderPositions([drag.node]);motion.move(drag.node,drag.base);
    }else{x=drag.base.x+dx;y=drag.base.y+dy;transform();}
  });
  const finish=(ev,commit)=>{
    if(!fingers.has(ev.pointerId))return;
    fingers.delete(ev.pointerId);
    if(pinch){pinch=fingers.size>=2?{...pair(),x,y,z}:null;drag=null;if(!pinch)scheduleLabels();return;}
    if(!drag||drag.id!==ev.pointerId)return;
    const old=drag;drag=null;
    clearDragMark();
    if(!commit){motion.stop();if(old.moved)scheduleLabels();}
    else if(old.moved&&(!old.node||!motion.release()))scheduleLabels();
    if(commit&&old.node&&!old.moved){
      if(ev.pointerType==="mouse"){
        mouseClicks.push({id:old.node,selected:pinned,scopeRoot:dependencyScope?.root,readTop:reader.body.scrollTop});
        if(mouseClicks.length>2)mouseClicks.shift();
      }else mouseClicks=[];
      activate(old.node);
    }else{
      mouseClicks=[];
      if(commit&&!old.moved&&old.tap&&(pinned||selectedBundle)&&alive()&&
         graphBlankTap(ev,old.tap,pic,layer,canvas.canvas,pixelScale*z,visibleScene.edges))resetSelection();
    }
  };
  pane.addEventListener("keydown",ev=>{
    if((pinned||selectedBundle)&&!drag&&!pinch&&alive()&&graphSelectionEscape(ev,pic)){
      bundleFocus=bundleHover=null;resetSelection();
    }
  });
  pic.addEventListener("pointerup",ev=>finish(ev,true));
  pic.addEventListener("pointercancel",ev=>finish(ev,false));
  pic.addEventListener("lostpointercapture",ev=>finish(ev,false));
  pic.addEventListener("dblclick",ev=>{
    if(ev.button!==0||mouseClicks.length!==2)return;
    const [a,b]=mouseClicks;
    const targetId=ev.target.closest?.("[data-stable-id]")?.getAttribute("data-stable-id");
    if(a.id!==b.id||(targetId&&targetId!==b.id))return;
    ev.preventDefault();focusNode(b.id,a);
  });
  pic.addEventListener("wheel",ev=>{if(drag)drag.tap=null;ev.preventDefault();const [px,py]=pointer(ev);zoom(Math.exp(Math.max(-.3,Math.min(.3,-ev.deltaY*.002))),px,py);},{passive:false});
  renderPositions();updateVisibility();
  if(groupState.layoutCameras[layoutMode]){({x,y,z,minZoom}=groupState.layoutCameras[layoutMode]);transform();}
  else{fitGraph();transform();}
  highlight(null);clearLabels();layoutLabels();
  const Resize=pic.ownerDocument.defaultView?.ResizeObserver;
  if(Resize){sizeObserver=new Resize(()=>{transform();scheduleLabels();});sizeObserver.observe(display);}
  if(request.chapter)request.chapter.refreshCounts=changes=>{
    const m=request.chapter.model;
    if(m.bundles.length!==links.length||links.some((e,i)=>e.bundle!==m.bundles[i])||m.innerBundles.length!==request.chapter.innerBundleCount)return false;
    for(const edges of projection.inner.values())if(edges.some(e=>e.bundle.count===0))return false;
    for(const {key,innerCount} of m.chapters){const n=byId.get(key);if(n.innerCount!==innerCount){n.innerCount=innerCount;vertices.get(key).setAttribute("title",reader.summary(n));}}
    for(const row of lines){const e=row.e;if(e.count===e.bundle.count)continue;
      e.count=e.bundle.count;row.badge.textContent=String(e.count);row.width=Math.min(3.4,1.25+Math.log2(e.count)*.32);
      row.target.setAttribute("data-bundle-count",String(e.count));row.target.setAttribute("title",reader.description(e));row.target.setAttribute("aria-label",reader.description(e));paintInk=null;}
    reader.refresh(changes);
    updatePaintStyle();return true;
  };
  function release(){
    if(released)return;released=true;centerRevision++;
    sizeLabels?.("");labelFocus=null;
    keywordControl?.dispose();fullscreen.dispose();stopOverviewMotion();clearLabels();clearArrangeUndo();sizeObserver?.disconnect();canvas.dispose();
    reader.dispose();focused?.dispose();focused=null;
  }
  if(MarkdownRenderChild&&ctx.addChild){
    const child=new MarkdownRenderChild(pane);
    child.register(release);ctx.addChild(child);
  }
}

