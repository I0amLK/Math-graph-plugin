const RELATION_LANES={root:"laneRoot",before:"laneBefore",after:"laneAfter",related:"laneRelated"};
function hasRelationArrow(kind){return kind!=="related"&&kind!=="note";}
// The index stores result-to-prerequisite. Proof arrows are rendered in the reverse direction.
function relationDrawEndpoints(source,target,aux){return aux?[source,target]:[target,source];}
function relationLegend(parent,cross=false,settings){
  const tr=graphTranslator(settings);
  const key=parent.createDiv({cls:"mg-relation-legend"});
  key.setAttribute("aria-label",tr("lineLegend"));
  for(const [cls,caption] of [["proof",tr("lineVisualProof",{label:relationshipLabel('proof',settings)})],["aux",tr("lineAux")],...(cross?[["bridge",tr("lineCross")]]:[])]){
    const item=key.createSpan();
    item.createSpan({cls:"mg-relation-swatch "+cls});
    item.createSpan({text:caption});
  }
}
function shortGraphText(value,max){
  const chars=[...value];
  return chars.length>max?chars.slice(0,max-1).join("")+"…":value;
}
function localCardSize(available){
  const narrow=available<460;
  return {narrow,w:narrow?Math.min(240,Math.max(126,available-68)):166,h:48};
}
function localGeometry(graph,available,settings){
  const tr=graphTranslator(settings);
  const {narrow,w,h}=localCardSize(available),dy=64;
  const positions=new Map(), captions=[], lanes={root:[],before:[],after:[],related:[]};
  for(const [id,depth] of graph.depths){
    const lane=depth===0?"root":graph.lanes?.get(id)||graph.mode;
    (lanes[lane]||lanes.related).push({id,depth});
  }
  const root=lanes.root[0]?.id;
  if(narrow){
    const width=Math.max(w+56,available),x=Math.round((width-w)/2);
    let y=12;
    for(const lane of ["root","before","after","related"]){
      if(!lanes[lane].length)continue;
      captions.push({x:x+w/2,y:y+12,text:tr(RELATION_LANES[lane])});
      y+=22;
      for(const {id} of lanes[lane].sort((a,b)=>a.depth-b.depth)){
        positions.set(id,{x,y});y+=dy;
      }
      y+=4;
    }
    return {narrow,w,h,width,height:y,positions,captions,root};
  }
  const columns=new Map();
  const put=(key,entry)=>{if(!columns.has(key))columns.set(key,[]);columns.get(key).push(entry);};
  for(const entry of lanes.root)put(0,entry);
  for(const entry of lanes.after)put(-entry.depth,entry);
  for(const entry of lanes.before)put(entry.depth,entry);
  const relatedColumn=Math.max(0,...columns.keys())+1;
  for(const entry of lanes.related)put(relatedColumn,entry);
  const keys=[...columns.keys()].sort((a,b)=>a-b);
  const left=keys[0]||0,right=keys[keys.length-1]||0,dx=208,pad=24;
  const width=Math.max(214,(right-left)*dx+w+pad*2);
  let height=106;
  const first=[...keys.filter(k=>k<0).slice(-1),0,...keys.filter(k=>k>0&&k!==relatedColumn).slice(0,1)];
  if(lanes.related.length)first.push(relatedColumn);
  for(const k of keys){
    const x=pad+(k-left)*dx,items=columns.get(k);
    height=Math.max(height,45+dy*items.length);
    if(first.includes(k)) captions.push({x:x+w/2,y:21,text:tr(RELATION_LANES[k===0?"root":k<0?"after":k===relatedColumn?"related":"before"])});
    items.forEach(({id},i)=>positions.set(id,{x,y:32+i*dy}));
  }
  return {narrow,w,h,width,height,positions,captions,root};
}
const diagramPainters=new WeakMap();
function disposeDiagram(holder){
  const painter=diagramPainters.get(holder);
  if(painter){painter.dispose();diagramPainters.delete(holder);}
}
function graphCompositionKey(ev){
  return !!ev?.isComposing||ev?.keyCode===229||!!ev?.target?.hasAttribute?.("data-graph-composing");
}
function normalizeGraphKeywords(value){
  return String(value??"").normalize("NFKC").toLowerCase();
}
function graphKeywordEntries(nodes){
  return new Map(nodes.map(node=>{
    const tags=node.tags||[],indexed=tags.map(t=>String(t).startsWith("#")?t:"#"+t);
    return [node.id,normalizeGraphKeywords([node.title,node.label,node.heading,node.id,node.code,...indexed].filter(Boolean).join("\n"))];
  }));
}
function graphKeywordMatches(index,value){
  const words=normalizeGraphKeywords(value).trim().split(/\s+/).filter(Boolean);
  if(!words.length)return null;
  const matched=new Set();
  for(const [id,wordsInNode] of index)if(words.every(word=>wordsInNode.includes(word)))matched.add(id);
  return matched;
}
function graphKeywordMembership(allMatches,baseVisible,neighbors,context,isFolded=()=>false){
  if(!allMatches)return null;
  const matches=new Set(),visible=new Set();
  let hidden=0,folded=0;
  for(const id of allMatches){
    if(baseVisible(id)){matches.add(id);visible.add(id);}
    else{hidden++;if(isFolded(id))folded++;}
  }
  // Expand only from the matching seeds, not from added neighbours.
  if(context)for(const id of matches)for(const other of neighbors(id))if(baseVisible(other))visible.add(other);
  return {matches,visible,hidden,folded};
}
function graphKeywordControl(parent,tr,settings,apply){
  const root=parent.createDiv({cls:"mg-keyword-tools"});
  const details=root.createEl("details",{cls:"mg-keyword-details"});details.open=!!settings.value.trim();
  const summary=details.createEl("summary",{text:tr("keywordFilter")});
  const fields=details.createDiv({cls:"mg-keyword-fields"});
  const label=fields.createEl("label",{cls:"mg-keyword-entry"});
  label.createSpan({text:tr("keywordEntryLabel")});
  const field=label.createEl("input");field.type="search";field.placeholder=tr("keywordPlaceholder");field.value=settings.value;
  const option=fields.createEl("label",{cls:"mg-keyword-context"});
  const check=option.createEl("input");check.type="checkbox";check.checked=settings.context;
  option.createSpan({text:tr("keywordContext")});
  const clear=button(root,tr("keywordClear"),()=>{reset();(details.open?field:summary).focus?.({preventScroll:true});});
  clear.hidden=!field.value;
  const status=root.createEl("span",{cls:"mg-keyword-status"});
  status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.setAttribute("aria-atomic","true");
  status.hidden=true;
  let timer=null,closed=false,composing=false;
  function cancel(){if(timer!==null)clearTimeout(timer);timer=null;}
  function flush(){
    cancel();if(closed||composing)return;
    clear.hidden=!field.value;
    if(settings.value===field.value&&settings.context===check.checked)return;
    settings.value=field.value;settings.context=check.checked;apply();
  }
  function queue(){
    cancel();clear.hidden=!field.value;
    if(!field.value.trim()){flush();return;}
    timer=setTimeout(flush,95);
  }
  function reset(){composing=false;field.removeAttribute("data-graph-composing");field.value="";flush();}
  field.addEventListener("compositionstart",()=>{composing=true;field.setAttribute("data-graph-composing","");cancel();});
  field.addEventListener("compositionend",()=>{composing=false;field.removeAttribute("data-graph-composing");queue();});
  field.addEventListener("input",ev=>{if(!composing&&!graphCompositionKey(ev))queue();});
  field.addEventListener("keydown",ev=>{
    if(composing||graphCompositionKey(ev))return;
    if(ev.key==="Enter"){ev.preventDefault();flush();}
    else if(ev.key==="Escape"&&field.value){ev.preventDefault();ev.stopPropagation();reset();}
  });
  check.addEventListener("change",flush);
  return {reset,setResult(result){
    status.hidden=!result;if(!result){status.textContent="";return;}
    const direct=result.matches.size,near=result.visible.size-direct;
    const text=direct?tr("keywordResults",{direct,near}):result.hidden?tr("keywordNoneVisible"):tr("keywordNoMatch");
    const hidden=result.hidden?" "+tr("keywordHidden",{count:result.hidden}):"";
    const folded=result.folded?" "+tr("keywordFolded",{count:result.folded}):"";
    const message=text+hidden+folded;
    if(status.textContent!==message)status.textContent=message;
  },dispose(){closed=true;cancel();field.removeAttribute("data-graph-composing");}};
}
function organicLocalGeometry(graph,available,settings){
  if(!graph.depths.size)return localGeometry(graph,available,settings);
  const nodes=[];
  let root;
  for(const [id,depth] of graph.depths){
    nodes.push({id});
    if(root===undefined&&(depth===0||(graph.lanes?.get(id)||graph.mode)==="root"))root=id;
  }
  const links=graph.edges.map(([source,target,kind])=>({source,target,kind,aux:!!kind&&kind!=="proof"}));
  const projection=overviewLayoutProjection("focus",nodes,links,directCounts(nodes,links));
  const raw=organicBookLayout(projection,{centerId:root,radius:()=>18});
  const {narrow,w:cardWidth,h}=localCardSize(available);
  const w=narrow?Math.min(cardWidth,Math.max(125,Math.round(available*.54))):cardWidth;
  const hub=raw.get(root)||raw.values().next().value,sx=(w+22)*Math.SQRT2/60,sy=(h+18)*Math.SQRT2/60;
  const pts=[...raw].map(([id,p])=>[id,{x:(p.x-hub.x)*sx,y:(p.y-hub.y)*sy}]);
  const width=Math.max(available,2*Math.ceil(Math.max(0,...pts.map(([,p])=>Math.abs(p.x))))+w+48);
  const height=2*Math.ceil(Math.max(0,...pts.map(([,p])=>Math.abs(p.y))))+h+48;
  const positions=new Map(pts.map(([id,p])=>[id,{x:p.x+(width-w)/2,y:p.y+(height-h)/2}]));
  // Keep the HTML cards at normal reading size rather than squeezing them on phones.
  return {narrow:false,w,h,width,height,positions,captions:[],root};
}
const FOCUS_ZOOM_STEPS=Object.freeze([75,90,100,125,150,175,200]);
const FOCUS_ZOOM_DEFAULT=2;
function renderDiagram(container,index,graph,selected,onSelect,onFocus,layoutMode="overview",camera=null,adjacent,neighbors=id=>adjacent.get(id)) {
  const settings=index.settings,tr=graphTranslator(settings);
  const available=Math.round(container.clientWidth||container.getBoundingClientRect().width||600);
  const organic=layoutMode==="overview";
  const {narrow,w,h,width,height,positions,captions,root}=(organic?organicLocalGeometry:localGeometry)(graph,available,settings);
  const holder=container.createDiv({cls:"mg-graph mg-graph-frame"+(narrow?" mg-graph-vertical":"")});
  holder.setAttribute("data-graph-layout",layoutMode);
  const stage=graphAttrs(holder.createDiv({cls:"mg-local-stage"}),{role:"group","aria-label":tr("diagramAria",{label:relationshipLabel("proof",settings)})});
  let zoom=Number.isInteger(camera?.zoom)&&FOCUS_ZOOM_STEPS[camera.zoom]?camera.zoom:FOCUS_ZOOM_DEFAULT;
  const worldScale=()=>stage.clientWidth/width;
  const applyZoomSize=()=>{
    const percent=FOCUS_ZOOM_STEPS[zoom];
    stage.style.width=narrow?percent+"%":(width*percent/100)+"px";
  };
  applyZoomSize();
  stage.style.aspectRatio=width+" / "+height;
  // Mouse dragging the diagram background drives the same camera as native scrolling.
  // Leave node cards, touch gestures, wheel events and actual scrollbar grabs alone.
  let pan=null;
  const canPan=()=>holder.scrollWidth>holder.clientWidth||holder.scrollHeight>holder.clientHeight;
  const updatePanReady=()=>holder.classList.toggle("mg-graph-pan-ready",canPan());
  const finishPan=(event)=>{
    if(!pan||(event&&event.pointerId!==pan.id))return;
    const old=pan,{id}=old;
    pan=null;
    holder.classList.remove("mg-graph-pan-active");
    if(stage.hasPointerCapture?.(id))stage.releasePointerCapture(id);
    if(event?.type==="pointerup"&&!old.moved&&selected!=null&&
       graphBlankTap(event,old,stage,layer,canvas.canvas,worldScale(),painter.curves))onSelect(null);
  };
  const startPan=(event)=>{
    if(pan){pan.moved=true;return;}
    if(event.button!==0||event.isPrimary===false||event.target!==stage)return;
    const scroll=event.pointerType==="mouse"&&canPan();
    if(!scroll&&selected==null)return;
    pan={id:event.pointerId,scroll,x:event.clientX,y:event.clientY,left:holder.scrollLeft,top:holder.scrollTop,moved:false};
    try{stage.setPointerCapture?.(event.pointerId);}catch{}
  };
  const movePan=(event)=>{
    if(!pan||event.pointerId!==pan.id)return;
    if(!(event.buttons&1)){finishPan(event);return;}
    const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
    if(!pan.moved){
      if(Math.hypot(dx,dy)<(event.pointerType==="touch"?7:4))return;
      pan.moved=true;
      if(!pan.scroll)return;
      holder.classList.add("mg-graph-pan-active");
    }
    if(!pan.scroll)return;
    if(event.cancelable)event.preventDefault();
    holder.scrollLeft=pan.left-dx;
    holder.scrollTop=pan.top-dy;
  };
  const stopTap=()=>finishPan();
  const escape=ev=>{if(!pan&&selected!=null&&graphSelectionEscape(ev,stage))onSelect(null);};
  const keys=stage.closest?.(".mg-focus-pane, .mg-modal")||stage;
  keys.addEventListener("keydown",escape);
  stage.addEventListener("wheel",stopTap,{passive:true});
  stage.addEventListener("pointerdown",startPan);
  stage.addEventListener("pointermove",movePan);
  stage.addEventListener("pointerup",finishPan);
  stage.addEventListener("pointercancel",finishPan);
  stage.addEventListener("lostpointercapture",finishPan);
  const layer=stage.createDiv({cls:"mg-graph-layer"});
  const curves=graph.edges.map(([source,target,relation])=>{
    const kind=relation==="proof"?undefined:relation;
    const [a,b]=relationDrawEndpoints(source,target,!!kind);
    const p=positions.get(a),q=positions.get(b),y=p.y+h/2,yy=q.y+h/2;
    let start,curves,end,previous;
    if(a===b){
      const x=p.x+w;
      start=[x,y+6];curves=[[x+24,y+30,x+24,y-30,x+3,y-6]];previous=[x+24,y-30];end=[x+3,y-6];
    }else if(organic){
      const dx=q.x-p.x,dy=yy-y,d=Math.hypot(dx,dy)||1,nx=dx/d,ny=dy/d;
      const rim=Math.min(w/2/Math.max(.0001,Math.abs(nx)),h/2/Math.max(.0001,Math.abs(ny)));
      start=[p.x+w/2+nx*rim,y+ny*rim];
      end=[q.x+w/2-nx*(rim+3),yy-ny*(rim+3)];curves=[end];previous=start;
    }else if(narrow||q.x===p.x){
      const dir=yy>y?1:-1,x=dir>0?p.x+w:p.x,rail=x+dir*(13+Math.min(12,Math.abs(yy-y)/30));
      start=[x,y];curves=[[rail,y,rail,y,rail,y+dir*12],[rail,yy-dir*12],[rail,yy,rail,yy,x+dir*3,yy]];
      previous=[rail,yy];end=[x+dir*3,yy];
    }else{
      const dir=q.x>p.x?1:-1,x=dir>0?p.x+w:p.x,target=dir>0?q.x-3:q.x+w+3,c=(x+target)/2;
      start=[x,y];curves=[[c,y,c,yy,target,yy]];previous=[c,yy];end=[target,yy];
    }
    const length=Math.hypot(end[0]-previous[0],end[1]-previous[1])||1;
    return {a,b,kind,start,curves,end,nx:(end[0]-previous[0])/length,ny:(end[1]-previous[1])/length};
  });
  const painter={curves};
  const cards=new Map(),syncNeighbors=graphNeighbors(holder,cards);
  let inspected=null,hover=null,focused=null,filter=null,scope=null,proofOnly=false;
  function inspect(refresh=false){
    const id=[hover,focused,selected].find(key=>cards.has(key)&&!cards.get(key).hidden)??null;
    if(!refresh&&inspected===id)return;
    cards.get(inspected)?.classList.remove("mg-inspected");
    inspected=id;
    cards.get(id)?.classList.add("mg-inspected");
    const near=new Set(id?[id]:[]);
    if(id)for(const key of neighbors(id)||[])if(!cards.get(key)?.hidden)near.add(key);
    syncNeighbors(near);
    canvas.invalidate();
  }
  const canvas=createGraphCanvas(stage,()=>{
    const scale=worldScale()||1;
    layer.style.transform="scale("+scale+")";
    const x=holder.scrollLeft,y=holder.scrollTop;
    const vw=Math.min(stage.clientWidth,holder.clientWidth),vh=Math.min(stage.clientHeight,holder.clientHeight);
    Object.assign(canvas.canvas.style,{width:vw+"px",height:vh+"px",transform:"translate("+x+"px,"+y+"px)"});
    return {width:vw,height:vh,x:-x,y:-y,scale};
  },(ctx,colors)=>{
    ctx.save();
    for(const active of [false,true])for(const entry of painter.curves){
      const {a,b,kind,start,curves,end,nx,ny}=entry;
      if((a===inspected||b===inspected)!==active)continue;
      ctx.strokeStyle=ctx.fillStyle=kind?colors.aux:colors.proof;
      ctx.lineWidth=active?2.2:1.75;ctx.globalAlpha=graphLineOpacity(colors,kind,active,inspected);
      ctx.setLineDash(kind?OVERVIEW_DASH.aux:OVERVIEW_DASH.solid);ctx.beginPath();ctx.moveTo(...start);
      for(const values of curves)if(values.length===2)ctx.lineTo(...values);else ctx.bezierCurveTo(...values);
      ctx.stroke();
      if(hasRelationArrow(kind)){ctx.beginPath();graphArrow(ctx,end[0],end[1],nx,ny,8);ctx.fill();}
    }
    ctx.restore();
  });
  for(const {x,y,text} of captions){
    const label=layer.createSpan({cls:"mg-lane-label",text});
    Object.assign(label.style,{left:x+"px",top:y+"px"});
  }
  for(const [id,p] of positions){
    const node=index.nodes.get(id),title=node?.title||id,missing=!node,active=id===selected;
    const type=nodeKind(node,settings),info=nodeKindInfo(type,settings);
    const card=graphAttrs(layer.createDiv({cls:"mg-node mg-graph-item mg-kind-"+type+(id===root?" mg-root":"")+(missing?" is-missing":"")}),
      {role:"button",tabindex:0,"data-node-id":id,"aria-label":title,"aria-pressed":active,title:title+" · "+info.label});
    cards.set(id,card);
    Object.assign(card.style,{left:p.x+"px",top:p.y+"px",width:w+"px",height:h+"px"});
    card.style.setProperty("--mg-kind",info.color);
    card.createSpan({cls:"mg-kind-dot","text":""});
    card.createSpan({cls:"mg-card-title",text:shortGraphText(title,Math.max(8,Math.floor((w-32)/10.6)))});
    card.createSpan({cls:"mg-id",text:shortGraphText(missing?id+tr("missingSuffix"):id,Math.max(14,Math.floor((w-24)/6.4)))});
    let pointerType="";
    card.addEventListener("pointerdown",e=>{pointerType=e.pointerType;});
    card.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch"&&!pan){hover=id;inspect();}});
    card.addEventListener("pointerleave",()=>{if(hover===id){hover=null;inspect();}});
    card.addEventListener("focus",()=>{focused=id;hover=null;inspect();});
    card.addEventListener("blur",()=>{if(focused===id){focused=null;inspect();}});
    card.addEventListener("click",e=>onSelect(id,e));
    card.addEventListener("dblclick",e=>{
      if(pointerType==="touch"||e.button!==0)return;
      e.preventDefault();onFocus(id,true);
    });
    card.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();if(e.shiftKey)onFocus(id,false);else onSelect(id);}
    });
  }
  const Resize=holder.ownerDocument.defaultView?.ResizeObserver;
  const observer=Resize?new Resize(()=>{updatePanReady();canvas.invalidate();}):null;
  observer?.observe(holder);observer?.observe(stage);
  updatePanReady();
  holder.addEventListener("scroll",canvas.invalidate,{passive:true});
  painter.select=id=>{
    if(selected===id)return;
    if(id==null)hover=focused=null;
    cards.get(selected)?.setAttribute("aria-pressed","false");
    cards.get(id)?.setAttribute("aria-pressed","true");
    selected=id;inspect();
  };
  painter.zoomLevel=()=>zoom;
  painter.zoomTo=level=>{
    const next=Math.max(0,Math.min(FOCUS_ZOOM_STEPS.length-1,level));
    if(!Number.isInteger(next)||next===zoom)return;
    const midX=()=>Math.min(holder.clientWidth,stage.clientWidth)/2;
    const midY=()=>Math.min(holder.clientHeight,stage.clientHeight)/2;
    const oldScale=worldScale(),cx=holder.scrollLeft+midX(),cy=holder.scrollTop+midY();
    finishPan();
    zoom=next;
    applyZoomSize();
    const newScale=worldScale();
    if(oldScale>0&&newScale>0){
      const ratio=newScale/oldScale;
      holder.scrollLeft=cx*ratio-midX();
      holder.scrollTop=cy*ratio-midY();
    }
    updatePanReady();canvas.invalidate();
  };
  painter.filter=(result,ids=null,onlyProof=!!ids)=>{
    if(result===filter&&scope===ids&&proofOnly===onlyProof)return;
    filter=result;scope=ids;proofOnly=onlyProof;
    const visible=id=>(!scope||scope.has(id))&&(!result||result.visible.has(id));
    painter.curves=result||scope?curves.filter(e=>(!proofOnly||!e.kind)&&visible(e.a)&&visible(e.b)):curves;
    for(const [id,card] of cards){
      const shown=visible(id);
      if(card.hidden===shown)card.hidden=!shown;
      if(result&&shown)card.setAttribute("data-graph-keyword-role",result.matches.has(id)?"match":"neighbor");
      else card.removeAttribute("data-graph-keyword-role");
    }
    if(cards.get(hover)?.hidden)hover=null;
    if(cards.get(focused)?.hidden)focused=null;
    inspect(true);
  };
  painter.dispose=()=>{
    finishPan();
    keys.removeEventListener("keydown",escape);
    stage.removeEventListener("wheel",stopTap);
    stage.removeEventListener("pointerdown",startPan);
    stage.removeEventListener("pointermove",movePan);
    stage.removeEventListener("pointerup",finishPan);
    stage.removeEventListener("pointercancel",finishPan);
    stage.removeEventListener("lostpointercapture",finishPan);
    holder.classList.remove("mg-graph-pan-ready");
    observer?.disconnect();holder.removeEventListener("scroll",canvas.invalidate);canvas.dispose();
  };
  diagramPainters.set(holder,painter);
  inspect();canvas.invalidate();
  if(camera){holder.scrollLeft=camera.left;holder.scrollTop=camera.top;}
  else if(!narrow&&holder.clientWidth&&positions.has(root)){
    const p=positions.get(root);
    holder.scrollLeft=Math.max(0,p.x+(w-holder.clientWidth)/2);
    if(organic)holder.scrollTop=Math.max(0,p.y+(h-holder.clientHeight)/2);
  }
  return holder;
}
