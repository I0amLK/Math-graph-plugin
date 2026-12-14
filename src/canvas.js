// Canvas owns the painted scene; HTML owns readable labels and interaction.
// Use a viewport-size backing store, one invalidation frame, and no idle loop.
function createGraphCanvas(parent,readViewport,draw){
  const canvas=parent.createEl("canvas",{cls:"mg-render-canvas"});
  canvas.setAttribute("aria-hidden","true");
  canvas.width=canvas.height=1;
  const win=canvas.ownerDocument.defaultView,doc=canvas.ownerDocument;
  const context=canvas.getContext?.("2d");
  let frame=null,disposed=false,colors=null;
  function palette(){
    if(colors)return colors;
    const css=win.getComputedStyle(parent),color=(key,fallback)=>css.getPropertyValue(key).trim()||fallback;
    return colors={
      proof:color("--mg-line-proof","#2D6A58"),bridge:color("--mg-line-bridge","#155042"),
      aux:color("--mg-line-aux","#657273"),normal:color("--text-normal","#29303a"),
      dim:Number(color("--mg-dim-line",".35")),unrelated:Number(color("--mg-unrelated-opacity",".46")),
      paper:color("--background-primary","#fff")
    };
  }
  function flush(){
    frame=null;
    if(disposed||!context)return;
    const v=readViewport();
    if(!v||v.width<1||v.height<1){if(canvas.width!==1||canvas.height!==1)canvas.width=canvas.height=1;return;}
    // Bound both max dimension and area (4M RGBA pixels ~16 MiB per visible surface).
    const dpr=Math.min(win.devicePixelRatio||1,2,4096/v.width,4096/v.height,Math.sqrt(4000000/(v.width*v.height)));
    const w=Math.max(1,Math.floor(v.width*dpr)),h=Math.max(1,Math.floor(v.height*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    context.setTransform(1,0,0,1,0,0);
    context.clearRect(0,0,w,h);
    const dx=w/v.width,dy=h/v.height;
    context.setTransform(dx*v.scale,0,0,dy*v.scale,dx*v.x,dy*v.y);
    draw(context,palette(),{left:-v.x/v.scale,top:-v.y/v.scale,right:(v.width-v.x)/v.scale,bottom:(v.height-v.y)/v.scale});
  }
  function invalidate(){
    if(disposed||!context||frame!==null)return;
    if(win?.requestAnimationFrame)frame=win.requestAnimationFrame(flush);else flush();
  }
  function themeChanged(){colors=null;invalidate();}
  const theme=win?.MutationObserver&&context?new win.MutationObserver(themeChanged):null;
  if(theme){for(const target of [doc.body,doc.documentElement])if(target)theme.observe(target,{attributes:true,attributeFilter:["class","style"]});}
  win?.addEventListener?.("resize",themeChanged);
  return {canvas,invalidate,dispose(){
    if(disposed)return;
    disposed=true;if(frame!==null)win?.cancelAnimationFrame?.(frame);frame=null;
    theme?.disconnect();win?.removeEventListener?.("resize",themeChanged);
    canvas.width=canvas.height=1;
  }};
}
function graphAttrs(el,attrs){
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,String(value));
  return el;
}
function graphArrow(ctx,x,y,nx,ny,size=7){
  ctx.moveTo(x,y);
  ctx.lineTo(x-nx*size-ny*size*.48,y-ny*size+nx*size*.48);
  ctx.lineTo(x-nx*size+ny*size*.48,y-ny*size-nx*size*.48);
  ctx.closePath();
}
// Capture retargets pointerup to the stage, even over a card. Hit-test both
// ends against existing, visible Canvas geometry only on an otherwise valid tap.
function graphBlankTap(ev,press,stage,layer,canvas,scale,edges){
  if(!press||ev.button!==0||ev.target!==stage||ev.isPrimary===false||
    Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>=(ev.pointerType==="touch"?7:4))return false;
  const doc=stage.ownerDocument;
  if(doc.elementFromPoint&&doc.elementFromPoint(ev.clientX,ev.clientY)!==stage)return false;
  if(!edges.length)return true;
  const ctx=canvas.getContext?.("2d");
  if(!ctx||!scale)return true;
  const {left,top}=layer.getBoundingClientRect();
  const x=(ev.clientX-left)/scale,y=(ev.clientY-top)/scale;
  const sx=(press.x-left)/scale,sy=(press.y-top)/scale;
  const area={left:Math.min(x,sx),right:Math.max(x,sx),top:Math.min(y,sy),bottom:Math.max(y,sy)};
  const pad=Math.max(8,1.5/scale);
  let lines,tips;
  for(const e of edges){
    // Endpoints can bound a straight line and its arrow, but not a Bézier.
    if(!e.start&&!visibleSegment(e.x1,e.y1,e.x2,e.y2,area,pad))continue;
    lines??=new doc.defaultView.Path2D();
    tips??=new doc.defaultView.Path2D();
    if(e.start){
      lines.moveTo(...e.start);
      for(const c of e.curves)if(c.length===2)lines.lineTo(...c);else lines.bezierCurveTo(...c);
      if(hasRelationArrow(e.kind))graphArrow(tips,...e.end,e.nx,e.ny,8);
    }else{
      lines.moveTo(e.x1,e.y1);lines.lineTo(e.x2,e.y2);
      if(hasRelationArrow(e.e.kind))graphArrow(tips,e.x2,e.y2,e.nx,e.ny);
    }
  }
  if(!lines)return true;
  ctx.save();
  try{
    ctx.resetTransform();ctx.lineWidth=Math.max(2.8,3/scale);ctx.setLineDash([]);
    const hit=(px,py)=>ctx.isPointInStroke(lines,px,py)||ctx.isPointInPath(tips,px,py);
    return !hit(x,y)&&(x===sx&&y===sy||!hit(sx,sy));
  }finally{ctx.restore();}
}
function graphSelectionEscape(ev,stage){
  const doc=stage.ownerDocument;
  if(ev.key!=="Escape"||ev.defaultPrevented||ev.repeat||graphCompositionKey(ev)||
     ev.ctrlKey||ev.altKey||ev.metaKey||ev.shiftKey||doc.fullscreenElement||
     fullscreenGraphOwners.has(doc)||stage.closest?.(".modal, [role=dialog]"))return false;
  if(!stage.contains(ev.target)&&!ev.target?.closest?.(".mg-dependency-scope"))return false;
  ev.preventDefault();ev.stopPropagation();return true;
}
function visibleSegment(x1,y1,x2,y2,v,pad=10){
  const left=v.left-pad,right=v.right+pad,top=v.top-pad,bottom=v.bottom+pad;
  if(Math.max(x1,x2)<left||Math.min(x1,x2)>right||Math.max(y1,y2)<top||Math.min(y1,y2)>bottom)return false;
  // Clip the segment, not just its endpoints: keep genuine viewport crossings.
  if((x1>=left&&x1<=right&&y1>=top&&y1<=bottom)||(x2>=left&&x2<=right&&y2>=top&&y2<=bottom))return true;
  const dx=x2-x1,dy=y2-y1;
  let a=0,b=1;
  if(dx){
    const t=(left-x1)/dx,u=(right-x1)/dx;
    a=Math.max(a,Math.min(t,u));b=Math.min(b,Math.max(t,u));
  }
  if(dy){
    const t=(top-y1)/dy,u=(bottom-y1)/dy;
    a=Math.max(a,Math.min(t,u));b=Math.min(b,Math.max(t,u));
  }
  return a<=b;
}
// Membership changes only on filters/visibility changes, never on pan/zoom frames.
function visibleOverviewScene(positions,lines,nodeVisible,edgeVisible){
  const nodes=[],edges=[];
  for(const pair of positions)if(nodeVisible(pair[0]))nodes.push(pair);
  for(const rec of lines)if(edgeVisible(rec.e))edges.push(rec);
  return {nodes,edges};
}
const OVERVIEW_DASH={wiki:[2,5],aux:[4,4],solid:[]};
// The two renderers share a visual vocabulary, not camera or layout state.
// A hover updates only the old/new one-hop sets, never the whole graph.
function graphNeighbors(frame,items){
  let previous=new Set();
  return near=>{
    if(previous===near)return;
    if(!!previous.size!==!!near.size)frame.classList.toggle("mg-graph-focused",!!near.size);
    for(const id of previous)if(!near.has(id))items.get(id)?.classList.remove("mg-near");
    for(const id of near)if(!previous.has(id))items.get(id)?.classList.add("mg-near");
    previous=near;
  };
}
function graphLineOpacity(colors,aux,active,dim){
  if(active||colors.proof===colors.aux)return 1;
  return dim?colors.dim:aux ? .78 : .90;
}
function overviewStyleBatches(edges,ink){
  const byStyle=new Map(),base=[],raised=[];
  for(const [ordinal,rec] of edges.entries()){
    const {e}=rec;
    const top=ink.dragInk?ink.dragInk.edges.has(rec):ink.bundle?ink.bundle===e:ink.activeEdges.has(rec);
    // Cross-paper bridges and ordinary links keep their meaning while inspecting a node.
    const color=e.aux||e.kind==="wiki"?"aux":e.bridge?"bridge":"proof";
    const width=top&&!ink.bundle?(ink.dragInk?2.8:e.bridge?2.7:2.2):(rec.width??(e.bridge?2.1:1.75));
    const dash=e.kind==="wiki"?"wiki":e.aux?"aux":"solid";
    const key=color+"|"+width+"|"+dash+"|"+top;
    let batch=byStyle.get(key);
    if(!batch){
      batch={color,width,dash:OVERVIEW_DASH[dash],top,items:[],visible:[],first:-1};
      byStyle.set(key,batch);(top?raised:base).push(batch);
    }
    batch.items.push({rec,ordinal});
  }
  return base.concat(raised);
}
function paintOverview(ctx,colors,viewport,scene){
  ctx.save();
  const dim=!!(scene.selected||scene.dragInk||scene.bundle);
  const ordered=scene.orderedBatches??(scene.orderedBatches=[]);
  ordered.length=0;
  for(const batch of scene.batches){
    const visible=batch.visible;visible.length=0;batch.first=-1;
    for(const {rec,ordinal} of batch.items){
      const {x1,y1,x2,y2}=rec;
      if(!visibleSegment(x1,y1,x2,y2,viewport))continue;
      if(batch.first<0)batch.first=ordinal;
      visible.push(rec);
    }
    if(visible.length)ordered.push(batch);
  }
  // Match the original back-to-front order even if the first record in a batch moves offscreen.
  // This sorts a handful of already styled batches, not edges or nodes.
  ordered.sort((a,b)=>Number(a.top)-Number(b.top)||a.first-b.first);
  for(const batch of ordered){
    ctx.beginPath();
    for(const {x1,y1,x2,y2} of batch.visible){ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);}
    ctx.globalAlpha=graphLineOpacity(colors,batch.dash.length,batch.top,dim);
    ctx.strokeStyle=ctx.fillStyle=colors[batch.color];
    ctx.lineWidth=batch.width;
    ctx.setLineDash(batch.dash);ctx.stroke();
    ctx.beginPath();
    for(const {e,x2,y2,nx,ny} of batch.visible)if(hasRelationArrow(e.kind))graphArrow(ctx,x2,y2,nx,ny);
    ctx.fill();batch.visible.length=0;
  }
  ordered.length=0;
  ctx.setLineDash(OVERVIEW_DASH.solid);
  for(const [id,p] of scene.nodes){
    if(!visibleSegment(p.x,p.y,p.x,p.y,viewport,p.r+4))continue;
    const drag=scene.dragInk,mark=drag?.id===id,near=drag?.neighbors.has(id),hot=scene.selected===id;
    const active=mark||scene.pinned===id,match=scene.keyword?.matches.has(id);
    const unrelated=drag?!mark&&!near:dim&&!scene.nearNodes.has(id)&&!active;
    ctx.globalAlpha=unrelated?colors.unrelated:!dim&&scene.keyword&&!match&&!active ? .68 : 1;
    ctx.fillStyle=scene.inks.get(id);ctx.strokeStyle=active||match?colors.proof:hot?colors.normal:colors.paper;
    ctx.lineWidth=mark?3.8:scene.pinned===id?3.3:hot||match?3:2.5;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
function button(parent,label,fn) {
  const b=parent.createEl("button",{text:label});
  b.type="button";
  b.addEventListener("click",fn);
  return b;
}
function nodeKind(n,settings){
  if(n?.kind)return GRAPH_KIND_KEY.test(n.kind)?n.kind:"unknown";
  if(!recognizesMathHeadings(settings))return "unknown";
  const h=(n?.heading||"").trim(),t=(n?.title||"").trim();
  for(const text of [h,t]){
    const eng=/^(theorem|lemma|proposition|corollary|definition|example|remark)\b/i.exec(text);
    if(eng)return eng[1].toLowerCase();
    for(const [kind,alias] of [["theorem","定理"],["lemma","引理"],["proposition","命题"],["corollary","推论"],["definition","定义"],["example","例"],["remark","附注"],["remark","注"]]){
      if(text.startsWith(alias))return kind;
    }
  }
  return "unknown";
}
function connections(index,root,mode,limit=Infinity,max=31){
  if(mode==="before")return {...subgraph(index,root,limit,max),mode};
  const assoc=[
    ...(index.nodes.get(root)?.related||[]).map(v=>({source:root,target:v.id,kind:v.kind})),
    ...(index.relatedBy.get(root)||[])
  ].filter(e=>e.source!==e.target);
  const depths=new Map([[root,0]]), edges=[], edgeKeys=new Set();
  let capped=false;
  const add=(id,d)=>{
    if(depths.has(id)){if(depths.get(id)>d)depths.set(id,d);return true;}
    if(depths.size>=max){capped=true;return false;}
    depths.set(id,d);return true;
  };
  const directions=mode==="after"?["after"]:mode==="all"?["before","after"]:[];
  const todo=directions.map(dir=>({id:root,dir,d:0})), seen=new Map(directions.map(dir=>[dir,new Set([root])]));
  for(let i=0;i<todo.length;i++){
    const {id,dir,d}=todo[i];
    if(d>=limit)continue;
    const next=dir==="before"?(index.nodes.get(id)?.deps||[]):(index.usedBy.get(id)||[]);
    for(const other of next){
      if(seen.get(dir).has(other))continue;
      if(add(other,d+1)){seen.get(dir).add(other);todo.push({id:other,dir,d:d+1});}
    }
  }
  if(mode==="related"||mode==="all"){
    for(const e of assoc)add(e.source===root?e.target:e.source,1);
    for(const e of assoc){
      if(!depths.has(e.source)||!depths.has(e.target))continue;
      const unordered=e.kind==="related"||e.kind==="note";
      const pair=unordered?[e.source,e.target].sort():[e.source,e.target];
      const key=pair.join("|")+"|"+e.kind;
      if(edgeKeys.has(key))continue;edgeKeys.add(key);
      edges.push([e.source,e.target,e.kind]);
    }
  }
  const visibleBefore=seen.get("before"),visibleAfter=seen.get("after");
  const degree=new Map([...depths].map(([id])=>[id,0])), outgoing=new Map();
  for(const a of depths.keys()){
    for(const b of index.nodes.get(a)?.deps||[]){
      if(!(visibleBefore?.has(a)&&visibleBefore?.has(b))&&!(visibleAfter?.has(a)&&visibleAfter?.has(b)))continue;
      edges.push([a,b]);degree.set(b,degree.get(b)+1);
      if(!outgoing.has(a))outgoing.set(a,[]);outgoing.get(a).push(b);
    }
  }
  const ready=[...degree].filter(([,n])=>n===0).map(([id])=>id);
  for(let i=0;i<ready.length;i++)for(const b of outgoing.get(ready[i])||[]){
    degree.set(b,degree.get(b)-1);if(!degree.get(b))ready.push(b);
  }
  const lanes=new Map([...depths.keys()].map(id=>[id,visibleBefore?.has(id)?"before":visibleAfter?.has(id)?"after":"related"]));
  return {depths,edges,capped,cyclic:ready.length!==depths.size,mode,lanes};
}
function nodeLegend(el,kindsById,hiddenKinds,apply,settings){
  const tr=graphTranslator(settings);
  const key=el.createDiv({cls:"mg-kind-legend mg-kind-filters"});
  graphAttrs(key,{role:"group","aria-label":tr("kindFilter")});
  const actual=new Set(kindsById.values());
  function change(kind){
    if(kind==null)hiddenKinds.clear();
    else if(!hiddenKinds.delete(kind))hiddenKinds.add(kind);
    apply();sync();
  }
  const ordered=[
    ...Object.keys(GRAPH_BUILTIN_KINDS).filter(k=>k!=="unknown"&&actual.has(k)),
    ...[...actual].filter(k=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,k)).sort(),
    ...(actual.has("unknown")?["unknown"]:[])
  ];
  const chips=new Map();
  for(const type of ordered){
    const info=nodeKindInfo(type,settings);
    const item=button(key,"",()=>change(type));
    item.addClass("mg-kind-label","mg-kind-"+type);
    item.style.setProperty?.("--mg-kind",info.color);
    item.createSpan({cls:"mg-kind-swatch"});
    item.createSpan({text:info.label});
    item.setAttribute("aria-label",info.label);chips.set(type,item);
  }
  const showAll=button(key,tr("showKinds"),()=>change(null));
  function sync(){
    let hidden=0;
    for(const [kind,chip] of chips){
      const visible=!hiddenKinds.has(kind);
      chip.setAttribute("aria-pressed",String(visible));
      chip.classList.toggle("is-hidden-type",!visible);
      if(!visible)hidden++;
    }
    showAll.disabled=hidden===0;
  }
  sync();return sync;
}
