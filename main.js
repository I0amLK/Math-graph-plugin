"use strict";
const { Plugin, Modal, MarkdownRenderChild, ItemView, FuzzySuggestModal, Notice, PluginSettingTab, Setting, MarkdownRenderer } = require("obsidian");
const PAPER_VIEW="math-dependency-paper-view";
const TAG = "math-dependency";
const ID = /^[a-zA-Z][a-zA-Z0-9._-]*$/;
function parseFields(text) {
  const data = Object.create(null);
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^(id|title|depends_on|related_to|tags|source|evidence)\s*:\s*(.*?)\s*$/.exec(line);
    if (!m) throw Error("可用字段：id、title、depends_on、related_to、tags、source、evidence。");
    if (Object.hasOwn(data,m[1])) throw Error(`重复字段：${m[1]}`);
    data[m[1]] = m[2];
  }
  if (!ID.test(data.id || "")) throw Error("请为这个定理填写稳定 ID，例如 AG-T01。");
  const raw = (data.depends_on || "").replace(/^\[(.*)\]$/, "$1");
  const deps = [...new Set(raw.split(",").map(s=>s.trim()).filter(Boolean))];
  if (deps.some(id=>!ID.test(id))) throw Error("依赖须为用逗号隔开的定理 ID。");
  const tags = [...new Set((data.tags || "").replace(/^\[(.*)\]$/, "$1").split(",").map(s=>s.trim()).filter(Boolean))];
  const related=[];
  const relText=(data.related_to||"").replace(/^\[(.*)\]$/, "$1");
  for(const term of relText.split(",").map(x=>x.trim()).filter(Boolean)){
    const m=/^([A-Za-z][A-Za-z0-9._-]*)(?:@(related|method|note|example))?$/.exec(term);
    if(!m||deps.includes(m[1])||related.some(r=>r.id===m[1])) throw Error("related_to 填 ID；也可加 @method、@note 或 @example。不能与直接依赖重复。");
    related.push({id:m[1],kind:m[2]||"related"});
  }
  const evidence=Object.create(null);
  for(const part of (data.evidence||"").split(";").map(x=>x.trim()).filter(Boolean)) {
    const i=part.indexOf("@"), id=part.slice(0,i).trim(), proof=part.slice(i+1).trim();
    if(i<1||!(deps.includes(id)||related.some(r=>r.id===id))||!proof) throw Error("evidence 条目须写成依赖 ID@证据，多个条目用分号分开。");
    if(Object.hasOwn(evidence,id)) throw Error(`重复证据条目：${id}`);
    evidence[id]=proof;
  }
  return {id:data.id,title:data.title || data.id,deps,related,tags,source:data.source||"",evidence};
}
function readPaperId(text){
  const front=/^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]||"";
  return /^paper_id:\s*["']?([A-Za-z][A-Za-z0-9._-]*)["']?\s*$/m.exec(front)?.[1]||"";
}
function scan(text,path) {
  const nodes=[],errors=[],paper=readPaperId(text);
  let heading="", fence=null;
  for (const [i,line] of text.split(/\r?\n/).entries()) {
    const m=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (m && m[1][0]===fence.char && m[1].length>=fence.len && !m[2].trim()) {
        if (fence.tag===TAG) {
          try { nodes.push({...parseFields(fence.lines.join("\n")),path,paper,heading:fence.heading}); }
          catch (e) { errors.push(`${path}:${fence.line}：${e.message}`); }
        }
        fence=null;
      } else if (fence.tag===TAG) fence.lines.push(line);
      continue;
    }
    if (m) {
      fence={char:m[1][0],len:m[1].length,tag:m[2].trim(),heading,line:i+1,lines:[]};
    } else {
      const h=/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
      if (h) heading=h[1].trim();
    }
  }
  if (fence?.tag===TAG) errors.push(`${path}:${fence.line}：标注块未闭合。`);
  return {nodes,errors};
}
function makeIndex(notes) {
  const nodes=new Map(), duplicates=new Set(), errors=[];
  for (const {text,path} of notes) {
    const parsed=typeof text==="object" && text!==null ? text : scan(text,path);
    errors.push(...parsed.errors);
    for (const n of parsed.nodes) {
      if (nodes.has(n.id)) duplicates.add(n.id);
      else nodes.set(n.id,n);
    }
  }
  for (const id of duplicates) { nodes.delete(id); errors.push(`重复 ID：${id}`); }
  const tags=new Map(), usedBy=new Map(), papers=new Map(), crossByPaper=new Map(), relatedBy=new Map();
  for(const n of nodes.values()) {
    if(n.paper){if(!papers.has(n.paper))papers.set(n.paper,new Set());papers.get(n.paper).add(n.id);}
    for(const tag of n.tags) { if(!tags.has(tag)) tags.set(tag,new Set()); tags.get(tag).add(n.id); }
    for(const id of n.deps) { if(!usedBy.has(id)) usedBy.set(id,new Set()); usedBy.get(id).add(n.id); }
    for(const r of n.related) {
      if(!relatedBy.has(r.id))relatedBy.set(r.id,[]);
      relatedBy.get(r.id).push({source:n.id,target:r.id,kind:r.kind});
    }
  }
  for(const n of nodes.values()){
    if(!n.paper)continue;
    for(const e of [...n.deps.map(id=>({id,aux:false})),...n.related.map(r=>({id:r.id,aux:true,kind:r.kind}))]){
      const target=nodes.get(e.id);
      if(!target?.paper||target.paper===n.paper)continue;
      const rel={source:n.id,target:target.id,aux:e.aux,kind:e.kind,bridge:true};
      for(const paper of [n.paper,target.paper]){
        if(!crossByPaper.has(paper))crossByPaper.set(paper,[]);
        crossByPaper.get(paper).push(rel);
      }
    }
  }
  return {nodes,duplicates,errors,tags,usedBy,papers,crossByPaper,relatedBy};
}
function subgraph(index,root,limit=Infinity,maxNodes=Infinity,relations="proof") {
  const depths=new Map([[root,0]]), edges=[], queue=[root];
  let capped=false;
  for (let i=0;i<queue.length;i++) {
    const id=queue[i], depth=depths.get(id);
    if (depth>=limit) continue;
    const node=index.nodes.get(id);
    const next=relations==="all"?[...(node?.deps||[]),...(node?.related||[]).map(r=>r.id)]:(node?.deps||[]);
    for (const dep of next) {
      if(!depths.has(dep)&&depths.size>=maxNodes){capped=true;continue;}
      edges.push([id,dep]);
      if (!depths.has(dep)) { depths.set(dep,depth+1); queue.push(dep); }
    }
  }
  const indeg=new Map([...depths].map(([id])=>[id,0])), out=new Map();
  for (const [a,b] of edges) {
    indeg.set(b,indeg.get(b)+1);
    if (!out.has(a)) out.set(a,[]);
    out.get(a).push(b);
  }
  const ready=[...indeg].filter(([,v])=>!v).map(([id])=>id);
  for (let i=0;i<ready.length;i++) for (const b of out.get(ready[i])||[]) {
    indeg.set(b,indeg.get(b)-1);
    if (!indeg.get(b)) ready.push(b);
  }
  return {depths,edges,capped,cyclic:ready.length!==depths.size};
}
const SVG="http://www.w3.org/2000/svg";
let diagramId=0;
function svg(parent,tag,attrs={},value) {
  const el=parent.ownerDocument.createElementNS(SVG,tag);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
  if (value!==undefined) el.textContent=value;
  parent.appendChild(el);
  return el;
}
function button(parent,label,fn) {
  const b=parent.createEl("button",{text:label});
  b.type="button";
  b.addEventListener("click",fn);
  return b;
}
const NODE_TYPES=[
  ["theorem","定理"],["lemma","引理"],["proposition","命题"],["corollary","推论"],
  ["definition","定义"],["example","例子"],["remark","附注"]
];
function nodeKind(n){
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
const REL_TYPES={related:"关联",note:"笔记／对照",method:"方法复用",example:"算例"};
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
  return {depths,edges,capped,cyclic:ready.length!==depths.size,mode};
}
function nodeLegend(el,filters){
  const key=el.createDiv({cls:"mg-kind-legend"+(filters?" mg-kind-filters":"")});
  key.setAttribute("aria-label",filters?"按节点类型显示或隐藏":"节点类型颜色图例");
  const list=filters?.available.has("unknown")?[...NODE_TYPES,["unknown","其他"]]:NODE_TYPES;
  const chips=new Map();
  for(const [type,name] of list){
    if(filters&&!filters.available.has(type))continue;
    const item=filters?button(key,"",()=>{filters.toggle(type);sync();}):key.createSpan();
    item.addClass("mg-kind-label","mg-kind-"+type);
    item.createSpan({cls:"mg-kind-swatch"});
    item.createSpan({text:name});
    if(filters){item.setAttribute("aria-label",name);chips.set(type,item);}
  }
  const showAll=filters?button(key,"显示全部类型",()=>{filters.clear();sync();}):null;
  function sync(){
    if(!filters)return;
    let hidden=0;
    for(const [kind,chip] of chips){
      const visible=filters.visible(kind);
      chip.setAttribute("aria-pressed",String(visible));
      chip.classList.toggle("is-hidden-type",!visible);
      if(!visible)hidden++;
    }
    showAll.disabled=hidden===0;
  }
  sync();
}
function renderDiagram(container,index,graph,selected,onSelect,onFocus) {
  const groups=new Map(), positions=new Map();
  for (const [id,d] of graph.depths) {
    if (!groups.has(d)) groups.set(d,[]);
    groups.get(d).push(id);
  }
  const w=166,h=48,dx=220,dy=70;
  const width=Math.max(214,(groups.size-1)*dx+w+52);
  const height=Math.max(88,...[...groups.values()].map(g=>g.length*dy+12));
  const holder=container.createDiv({cls:"mg-graph"});
  const pic=svg(holder,"svg",{width,height,"aria-label":"定理关系图；实线为证明依赖，虚线为关联","role":"group"});
  const markerId="mg-arrow-"+(++diagramId);
  const defs=svg(pic,"defs");
  const marker=svg(defs,"marker",{id:markerId,markerWidth:9,markerHeight:9,refX:8,refY:4,orient:"auto",markerUnits:"userSpaceOnUse"});
  svg(marker,"path",{d:"M 0 0 L 8 4 L 0 8 z",class:"mg-arrow"});
  for (const [d,ids] of groups) ids.forEach((id,i)=>positions.set(id,{x:16+d*dx,y:(height-(ids.length*dy-dy+h))/2+i*dy}));
  for (const [a,b,kind] of graph.edges) {
    const p=positions.get(a), q=positions.get(b), y=p.y+h/2, yy=q.y+h/2;
    let path;
    if(q.x>p.x) {
      const x=p.x+w, target=q.x-3, c=(x+target)/2;
      path=`M ${x} ${y} C ${c} ${y}, ${c} ${yy}, ${target} ${yy}`;
    } else if(a===b) {
      path=`M ${p.x+w} ${y+6} C ${p.x+w+34} ${y+36}, ${p.x+w+34} ${y-36}, ${p.x+w+3} ${y-6}`;
    } else if(q.x===p.x) {
      path=`M ${p.x+w} ${y} C ${p.x+w+28} ${y}, ${q.x+w+28} ${yy}, ${q.x+w+3} ${yy}`;
    } else {
      const c=(p.x+q.x+w)/2;
      path=`M ${p.x} ${y} C ${c} ${y}, ${c} ${yy}, ${q.x+w+3} ${yy}`;
    }
    const edge=svg(pic,"path",{d:path,class:kind?"mg-edge mg-edge-aux":"mg-edge",
      "marker-end":kind==="related"||kind==="note"?"none":`url(#${markerId})`});
    if(kind)svg(edge,"title",{},REL_TYPES[kind]||"关联");
  }
  for (const [id,p] of positions) {
    const node=index.nodes.get(id), title=node?.title||id, missing=!node;
    const label=[...title]; const short=label.length>13 ? label.slice(0,12).join("")+"…" : title;
    const g=svg(pic,"g",{class:"mg-node mg-kind-"+nodeKind(node)+(id===selected?" is-selected":"")+(missing?" is-missing":""),role:"button",tabindex:"0","data-node-id":id,"aria-label":title,"aria-pressed":id===selected});
    svg(g,"title",{},title);
    svg(g,"rect",{x:p.x,y:p.y,width:w,height:h,rx:8});
    svg(g,"circle",{cx:p.x+14,cy:p.y+15,r:4.8,class:"mg-kind-dot"});
    svg(g,"text",{x:p.x+25,y:p.y+19},short);
    svg(g,"text",{x:p.x+12,y:p.y+37,class:"mg-id"},missing?id+"（未解析）":id);
    let pointerType="";
    g.addEventListener("pointerdown",e=>{pointerType=e.pointerType;});
    g.addEventListener("click",e=>onSelect(id,e));
    g.addEventListener("dblclick",e=>{
      if(pointerType==="touch"||e.button!==0)return;
      e.preventDefault();onFocus(id,true);
    });
    g.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();if(e.shiftKey)onFocus(id,false);else onSelect(id);}
    });
  }
  return holder;
}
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
class SourceReader{
  constructor(app,parent){
    this.app=app;this.rev=0;this.child=null;
    this.panel=parent.createEl("section",{cls:"mg-source-reader"});
    this.panel.setAttribute("role","region");
    this.panel.setAttribute("aria-label","节点正文阅读区");
    this.header=this.panel.createDiv({cls:"mg-reader-head"});
    this.body=this.panel.createDiv({cls:"mg-reader-body"});
    this.clear();
  }
  cancel(){this.rev++;if(this.child){this.child.unload();this.child=null;}}
  dispose(){this.cancel();}
  clear(){
    this.cancel();this.header.empty();this.body.empty();
    this.header.createEl("strong",{text:"正文阅读区"});
    this.body.createEl("p",{text:"单击节点看正文，双击切换中心，也可以用「以它为中心」按钮。"});
  }
  async show(n){
    this.cancel();const gen=this.rev;
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    this.header.createEl("strong",{text:n?.title||n?.label||n?.heading||"正文阅读区"});
    if(!n?.path||!n.heading){this.body.createEl("p",{text:"找不到唯一的正文标题。"});return;}
    const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
    if(n.source)actions.createSpan({text:n.source});
    button(actions,"在笔记标签页打开",async()=>{
      try{await this.app.workspace.openLinkText(n.path+"#"+n.heading,n.path,true);}
      catch(e){new Notice("无法打开正文："+e.message);}
    });
    const pending=this.body.createEl("p",{text:"正在载入正文…"});
    try{
      const file=this.app.vault.getAbstractFileByPath(n.path);
      if(!file||!file.path?.endsWith(".md"))throw Error("原笔记已移动或找不到。");
      const text=await this.app.vault.cachedRead(file);
      if(gen!==this.rev)return;
      const body=proofSection(text,n.heading);
      if(body===null)throw Error("未找到唯一标题："+n.heading);
      pending.remove();
      if(!body){this.body.createEl("p",{text:"这个标题下没有可预览的正文。"});return;}
      const renderEl=this.body.createDiv({cls:"markdown-preview-view mg-rendered-excerpt"});
      if(!MarkdownRenderer){renderEl.createEl("pre",{text:body});return;}
      const comp=new MarkdownRenderChild(renderEl);
      this.child=comp;comp.load();
      await MarkdownRenderer.render(this.app,body,renderEl,n.path,comp);
    }catch(e){if(gen===this.rev){this.body.empty();this.body.createEl("p",{text:"无法预览："+e.message,cls:"mg-warning"});}}
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
}
function readerSplit(parent){
  const shell=parent.createDiv({cls:"mg-reader-shell"});
  const split=shell.createDiv({cls:"mg-reader-split"});
  const graph=split.createDiv({cls:"mg-reader-graph"});
  return {shell,graph,split};
}

const MAX_FOCUS_HISTORY=50;
class NodeGraphSurface {
  constructor(app,index,root,contentEl,onExit=null,exitLabel="返回总览") {
    this.app=app;this.index=index;this.root=root;this.contentEl=contentEl;
    this.selected=root;this.limit=Infinity;this.mode="before";this.previous=[];
    this.onExit=onExit;this.exitLabel=exitLabel;this.reader=null;this.holder=null;
  }
  draw(restore=null) {
    this.clickOrigin=null;this.holder=null;
    const content=this.contentEl;
    this.reader?.dispose();
    content.empty();
    const root=this.index.nodes.get(this.root);
    content.createEl("h2",{text:`节点关系：${root?.title || this.root}`});
    const controls=content.createDiv({cls:"mg-controls"});
    for(const [mode,label] of [["before","前置"],["after","后续"],["related","相关"],["all","综合"]]){
      const b=button(controls,label,()=>{this.mode=mode;this.draw();});
      b.setAttribute("aria-pressed",String(this.mode===mode));
    }
    if(this.mode!=="related")for(const [caption,max] of [["1 层",1],["2 层",2],["最近 30 个",Infinity]]) {
      const b=button(controls,caption,()=>{ this.limit=max; this.selected=this.root; this.draw(); });
      b.setAttribute("aria-pressed",String(this.limit===max));
    }
    nodeLegend(content);
    if(this.previous.length||this.onExit)
      button(controls,this.previous.length?"返回上一个中心":this.exitLabel,()=>this.back());
    const g=connections(this.index,this.root,this.mode,this.limit,31);
    content.createEl("p",{text:`${g.depths.size} 个节点，${g.edges.length} 条边。实线箭头由结论指向前提；虚线是关联，不是证明依赖。`});
    if(this.mode==="related"&&g.edges.length===0)content.createEl("p",{text:"尚未显式标注相关笔记。可在任一笔记的定理块用 related_to 关联此节点。"});
    if(g.capped) content.createEl("p",{text:"每次最多显示焦点以外 30 个节点；可切换关系类型缩小范围。"});
    if(g.cyclic) content.createEl("p",{text:"注意：当前子图含循环，请检查依赖标注。",cls:"mg-warning"});
    const {graph:graphCol,split}=readerSplit(content);
    const readerSpace=split.createDiv({cls:"mg-reader-side"});
    this.reader=new SourceReader(this.app,readerSpace);
    const detail=readerSpace.createDiv({cls:"mg-detail"});
    const readingButton=button(controls,"看正文",()=>this.reader.scrollTo());
    readingButton.addClass("mg-scroll-to-reader");
    const show=(readTop=0)=>{
      detail.empty();
      const n=this.index.nodes.get(this.selected);
      detail.createEl("strong",{text:n?.title||this.selected});
      if(!n) {
        detail.createEl("p",{text:this.index.duplicates.has(this.selected)?"重复 ID，无法定位。":"找不到该依赖；请核对 ID 或补录相应节点。",cls:"mg-warning"});
        this.reader.clear();return;
      }
      if(n.source) detail.createEl("p",{text:"原文位置："+n.source});
      if(n.tags.length) detail.createEl("p",{text:"标签："+n.tags.join(" · ")});
      const back=this.index.usedBy.get(n.id);
      if(back?.size) detail.createEl("p",{text:"被直接使用："+[...back].join("、")});
      const evidence=n.deps.filter(id=>n.evidence[id]);
      if(evidence.length) {
        const ul=detail.createEl("ul");
        for(const id of evidence) ul.createEl("li",{text:id+"："+n.evidence[id]});
      }
      const actions=detail.createDiv({cls:"mg-controls"});
      if(n.id!==this.root) button(actions,"以它为中心",()=>this.focusNode(n.id));
      const reader=this.reader;
      void reader.show(n).then(()=>{if(this.reader===reader&&this.selected===n.id&&readTop)reader.body.scrollTop=readTop;});
    };
    const canvas=graphCol.createDiv();
    const select=(id,event)=>{
      if(event?.type==="click"&&event.detail===1){
        this.clickOrigin={id,selected:this.selected,readTop:this.reader.body.scrollTop};
      }else if(!event||event.detail===0)this.clickOrigin=null;
      this.selected=id; show();
      for(const el of canvas.querySelectorAll('[role="button"]')){
        const active=el.getAttribute("data-node-id")===id;
        el.classList.toggle("is-selected",active);
        el.setAttribute("aria-pressed",String(active));
      }
    };
    if(g.depths.size<=150 && g.edges.length<=400) {
      this.holder=renderDiagram(canvas,this.index,g,this.selected,select,(id,fromDouble)=>this.focusNode(id,fromDouble));
    } else {
      canvas.createEl("p",{text:"子图超出绘图预算，改用分页节点列表。可选节点后继续追溯，也可切换到更浅层。"});
      const ids=[...g.depths.keys()], list=canvas.createDiv(), nav=canvas.createDiv({cls:"mg-controls"});
      let page=0;
      const paginate=()=>{
        list.empty(); nav.empty();
        const size=40,pages=Math.ceil(ids.length/size);
        for(const id of ids.slice(page*size,(page+1)*size)){
          const n=this.index.nodes.get(id), row=list.createDiv({cls:"mg-controls"});
          button(row,(n?.title||id)+` · 第 ${g.depths.get(id)} 层`,()=>select(id));
        }
        if(page>0) button(nav,"上一页",()=>{page--;paginate();});
        nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,"下一页",()=>{page++;paginate();});
      };
      paginate();
    }
    show(restore?.readTop);
    if((this.mode==="before"||this.mode==="all")&&root?.deps.length>30){
      const details=graphCol.createEl("details");
      details.createEl("summary",{text:`直接依赖清单（${root.deps.length}）`});
      const group=details.createDiv(), nav=details.createDiv({cls:"mg-controls"});
      let page=0;
      const build=()=>{
        group.empty();nav.empty();
        const pages=Math.ceil(root.deps.length/20);
        for(const id of root.deps.slice(page*20,(page+1)*20)){
          const node=this.index.nodes.get(id);
          button(group.createDiv({cls:"mg-controls"}),node?.title||id,()=>select(id));
        }
        if(page>0) button(nav,"上一批依赖",()=>{page--;build();});
        nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,"下一批依赖",()=>{page++;build();});
      };
      build();
    }
    if(this.index.errors.length) {
      const details=content.createEl("details");
      details.createEl("summary",{text:`索引提示（${this.index.errors.length}）`});
      const ul=details.createEl("ul");
      for(const err of this.index.errors) ul.createEl("li",{text:err});
    }
    if(restore){
      if(this.holder){this.holder.scrollLeft=restore.left;this.holder.scrollTop=restore.top;}
      this.contentEl.scrollTop=restore.hostTop;
    }
  }
  focusNode(id,fromDouble=false){
    if(id===this.root||!this.index.nodes.has(id))return;
    const prior=fromDouble&&this.clickOrigin?.id===id?this.clickOrigin:null;
    const prev={root:this.root,limit:this.limit,mode:this.mode,selected:prior?.selected??this.selected,
      left:this.holder?.scrollLeft??0,top:this.holder?.scrollTop??0,hostTop:this.contentEl.scrollTop,
      readTop:prior?.readTop??this.reader?.body.scrollTop??0};
    this.previous.push(prev);
    if(this.previous.length>MAX_FOCUS_HISTORY)this.previous.shift();
    this.root=id;this.selected=id;this.contentEl.scrollTop=0;this.draw();
  }
  back(){
    const p=this.previous.pop();
    if(!p){this.onExit?.();return;}
    this.root=p.root;this.limit=p.limit;this.mode=p.mode;this.selected=p.selected;this.draw(p);
  }
  dispose(){this.reader?.dispose();this.reader=null;this.contentEl.empty();this.previous.length=0;}
}
class GraphModal extends Modal {
  constructor(app,index,root){super(app);this.index=index;this.root=root;}
  onOpen(){
    this.modalEl.addClass("mg-modal");
    this.surface=new NodeGraphSurface(this.app,this.index,this.root,this.contentEl);this.surface.draw();
  }
  onClose(){this.surface?.dispose();this.surface=null;}
}
const GRAPH_WIDTH=960,GRAPH_HEIGHT=650;
function asOverviewNode(n){
  const kind={Lemma:"引理",Theorem:"定理",Corollary:"推论",Definition:"定义",Remark:"注",Example:"例",Proposition:"命题"};
  const h=/^(Lemma|Theorem|Corollary|Definition|Remark|Example|Proposition)\s+(([IVX]+|\d+)\.(\d+))$/.exec(n.heading);
  return {id:n.id,paper:n.paper,kind:nodeKind(n),section:h?.[3]||"other",code:h?.[2]||n.id,label:h?kind[h[1]]+" "+h[2]:n.title,
    title:n.title,path:n.path,heading:n.heading,source:n.source,
    target:n.path+(n.heading?"#"+n.heading:"")};
}
function overviewAcrossPapers(index,paper,max=38,relations="all"){
  const candidates=(index.crossByPaper.get(paper)||[]).filter(e=>relations==="all"||!e.aux).sort((a,b)=>Number(a.aux)-Number(b.aux)||a.source.localeCompare(b.source)||a.target.localeCompare(b.target));
  if(!candidates.length)throw Error("这篇论文尚未记录已核实的跨论文关系；不会从相同标签自动补边。");
  const visible=new Set(), ends=new Set();let dropped=0;
  for(const e of candidates){
    const extra=Number(!visible.has(e.source))+Number(!visible.has(e.target));
    if(visible.size+extra>max){dropped++;continue;}
    visible.add(e.source);visible.add(e.target);ends.add(e.source);ends.add(e.target);
  }
  let contextClipped=false;
  for(const id of ends)for(const dep of [...index.nodes.get(id).deps,...(index.usedBy.get(id)||[])]){
    if(visible.has(dep)||!index.nodes.has(dep))continue;
    if(visible.size>=max){contextClipped=true;continue;}
    visible.add(dep);
  }
  const papers=[paper,...new Set([...visible].map(id=>index.nodes.get(id).paper).filter(p=>p&&p!==paper))];
  const nodes=[...visible].map(id=>{
    const node=asOverviewNode(index.nodes.get(id));
    const i=Math.max(0,papers.indexOf(node.paper));
    return {...node,group:i};
  });
  const links=[];
  for(const id of visible){
    const n=index.nodes.get(id);
    for(const e of [...n.deps.map(id=>({id,aux:false})),...n.related.map(r=>({id:r.id,aux:true,kind:r.kind}))]){
      if(!visible.has(e.id)||(relations==="proof"&&e.aux))continue;
      const bridge=index.nodes.get(e.id).paper!==n.paper;
      links.push({source:id,target:e.id,aux:e.aux,kind:e.kind,bridge,evidence:n.evidence[e.id]||""});
    }
  }
  return {nodes,links,outside:[],papers,dropped,contextClipped};
}
function overviewFromIndex(index,paper){
  const ids=index.papers.get(paper);
  if(!ids?.size) throw Error("找不到此论文的定理标注："+paper);
  if(ids.size>150) throw Error("全篇视图的原型上限为 150 节点；可继续通过分节或单定理查看。");
  const nodes=[...ids].map(id=>asOverviewNode(index.nodes.get(id)));
  const links=[],outside=new Set();
  for(const n of nodes){
    const item=index.nodes.get(n.id);
    for(const b of item.deps){
      if(ids.has(b))links.push({source:n.id,target:b,aux:false});
      else outside.add(b);
    }
    for(const b of item.related){
      if(ids.has(b.id))links.push({source:n.id,target:b.id,aux:true,kind:b.kind});
      else outside.add(b.id);
    }
  }
  return {nodes,links,outside:[...outside]};
}
function directCounts(nodes,links){
  const counts=new Map(nodes.map(n=>[n.id,0]));
  for(const e of links)if(!e.aux)counts.set(e.target,(counts.get(e.target)||0)+1);
  return counts;
}
function graphRadius(n){return Math.min(24,8+4.6*Math.sqrt(n));}
function graphLayout(nodes,links){
  const centers={II:[181,320],III:[386,263],IV:[660,345],V:[810,189]};
  const pos=new Map(), counts=directCounts(nodes,links);
  const groups=[...new Set(nodes.filter(n=>n.group!==undefined).map(n=>n.group))];
  for(const [i,n] of nodes.entries()){
    const [cx,cy]=groups.length>1?[208+(520*n.group)/(groups.length-1),320]:centers[n.section]||[480,325];
    const angle=i*2.39996, radius=35+(i%7)*9;
    pos.set(n.id,{x:cx+radius*Math.cos(angle),y:cy+radius*Math.sin(angle),cx,cy,r:graphRadius(counts.get(n.id))});
  }
  for(let k=0;k<145;k++){
    for(const n of nodes){const p=pos.get(n.id);p.fx=(p.cx-p.x)*.017;p.fy=(p.cy-p.y)*.014;}
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
      const p=pos.get(nodes[i].id),q=pos.get(nodes[j].id);
      let dx=q.x-p.x,dy=q.y-p.y;
      if(Math.abs(dx)+Math.abs(dy)<.001){dx=1;dy=.3;}
      const d=Math.max(8,Math.hypot(dx,dy)), min=43+p.r+q.r,push=4900/(d*d)+(d<min?(min-d)*.59:0);
      p.fx-=push*dx/d;p.fy-=push*dy/d;q.fx+=push*dx/d;q.fy+=push*dy/d;
    }
    for(const e of links){
      const p=pos.get(e.source),q=pos.get(e.target),dx=q.x-p.x,dy=q.y-p.y,d=Math.max(1,Math.hypot(dx,dy));
      const force=(d-(p.cx===q.cx?79:139))*(e.aux ? .012 : .024);
      p.fx+=force*dx/d;p.fy+=force*dy/d;q.fx-=force*dx/d;q.fy-=force*dy/d;
    }
    const cool=.72*(1-k/180);
    for(const p of pos.values()){p.x=Math.max(46,Math.min(906,p.x+Math.max(-17,Math.min(p.fx,17))*cool));p.y=Math.max(45,Math.min(597,p.y+Math.max(-17,Math.min(p.fy,17))*cool));}
  }
  return pos;
}
let paperSvgSerial=0;
async function showPaperGraph(app,el,ctx,src,getIndex){
  const request=src.trim().match(/^paper:\s*([A-Za-z][A-Za-z0-9._-]*)(?:\r?\nscope:\s*(cross))?$/);
  const paper=request?.[1], cross=request?.[2]==="cross";
  if(!paper)throw Error("请填 paper:，值为原笔记的 paper_id。");
  const path=ctx.sourcePath||"";
  const data=await getIndex();
  if(ctx.isCurrent&&!ctx.isCurrent())return;
  const {nodes,links,outside,papers,dropped}=cross?overviewAcrossPapers(data,paper):overviewFromIndex(data,paper);
  const counts=directCounts(nodes,links);
  const rawLayout=graphLayout(nodes,links);
  const initial=new Map(), positions=new Map(), vertices=new Map(), lines=[];
  const midX=GRAPH_WIDTH/2,midY=GRAPH_HEIGHT/2;
  let fit=1.18;
  for(const p of rawLayout.values()){
    fit=Math.min(fit,(midX-37)/Math.max(1,Math.abs(p.x-midX)),(midY-46)/Math.max(1,Math.abs(p.y-midY)));
  }
  const defaultSpacing=Math.max(100,Math.round(100*fit));
  let spacing=defaultSpacing;
  for(const [id,p] of rawLayout){
    const v={...p,x:midX+(p.x-midX)*spacing/100,y:midY+(p.y-midY)*spacing/100};
    initial.set(id,v);positions.set(id,{...v});
  }
  const pane=el.createDiv({cls:"mg-overview"});
  const controls=pane.createDiv({cls:"mg-controls"});
  const focusPane=el.createDiv({cls:"mg-focus-pane"});
  focusPane.hidden=true;
  let focused=null,focusButton=null,mouseClicks=[];
  const kindsById=new Map(nodes.map(n=>[n.id,n.kind])),hiddenKinds=new Set();
  const {shell,graph:graphCol,split}=readerSplit(pane);
  const display=graphCol.createDiv({cls:"mg-overview-display"});
  const status=graphCol.createEl("p",{text:"单击看正文，双击切换中心。",cls:"mg-overview-status"});
  const reader=new SourceReader(app,split);
  const bridgeDetail=cross?graphCol.createDiv({cls:"mg-bridge-detail"}):null;
  const pic=svg(display,"svg",{viewBox:`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`,role:"group","aria-label":"节点关系总图"});
  const defs=svg(pic,"defs"), serial=++paperSvgSerial;
  const addMarker=which=>{
    const id=`mg-overview-${serial}-${which}`;
    const mark=svg(defs,"marker",{id,markerWidth:7,markerHeight:7,refX:6.5,refY:3.5,orient:"auto",markerUnits:"userSpaceOnUse"});
    svg(mark,"path",{d:"M 0 0 L 7 3.5 L 0 7 z",class:"mg-overview-arrow "+which});return `url(#${id})`;
  };
  const solidMarker=addMarker("main"),auxMarker=addMarker("aux"),bridgeMarker=addMarker("bridge"),activeMarker=addMarker("active"),layer=svg(pic,"g");
  let x=0,y=0,z=1,drag=null,pinch=null,showAux=true,selected=null,pinned=null,allLabels=false,sizeObserver=null;
  const fingers=new Map();
  const transform=()=>{
    layer.setAttribute("transform",`translate(${x} ${y}) scale(${z})`);
    const rect=pic.getBoundingClientRect();
    const pixelScale=Math.min(rect.width/GRAPH_WIDTH,rect.height/GRAPH_HEIGHT)||1;
    display.classList.toggle("mg-overview-compact",!allLabels&&11*pixelScale*z<12);
  };
  function renderPositions(){
    for(const [id,g] of vertices){const p=positions.get(id);g.setAttribute("transform",`translate(${p.x} ${p.y})`);}
    for(const {e,l} of lines){
      const a=positions.get(e.source),b=positions.get(e.target),dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d;
      l.setAttribute("x1",a.x+nx*(a.r+1));l.setAttribute("y1",a.y+ny*(a.r+1));
      l.setAttribute("x2",b.x-nx*(b.r+4));l.setAttribute("y2",b.y-ny*(b.r+4));
    }
  }
  const nodeVisible=id=>!hiddenKinds.has(kindsById.get(id));
  const edgeVisible=e=>(showAux||!e.aux)&&nodeVisible(e.source)&&nodeVisible(e.target);
  function highlight(id){
    if(id&&!nodeVisible(id))id=null;
    selected=id;
    const near=new Set(id?[id]:[]);
    let out=0, visible=0, visibleNodes=0;
    for(const {e,l} of lines){
      const enabled=edgeVisible(e), related=id&&(e.source===id||e.target===id);
      if(enabled)visible++;
      l.style.display=enabled?"":"none";
      l.classList.toggle("mg-muted",!!id&&!related);
      l.classList.toggle("mg-emphasis",!!related);
      l.setAttribute("marker-end",related?activeMarker:e.bridge?bridgeMarker:e.aux?auxMarker:solidMarker);
      if(enabled&&related){near.add(e.source);near.add(e.target);if(e.source===id)out++;}
    }
    for(const [k,g] of vertices){
      const visible=nodeVisible(k);
      g.style.display=visible?"":"none";
      if(visible)visibleNodes++;
      g.classList.toggle("mg-muted",!!id&&!near.has(k));
      g.classList.toggle("mg-near",!!id&&near.has(k));
      g.setAttribute("aria-pressed",String(k===pinned));
    }
    if(focusButton)focusButton.disabled=!pinned||!nodeVisible(pinned);
    if(bridgeDetail){
      bridgeDetail.empty();
      const visibleLinks=id?links.filter(e=>e.bridge&&edgeVisible(e)&&(e.source===id||e.target===id)):[];
      if(visibleLinks.length){
        const list=bridgeDetail.createEl("ul");
        const labels={related:"关联",method:"复用步骤",note:"说明／对照",example:"应用例子"};
        for(const e of visibleLinks){
          const from=nodes.find(n=>n.id===e.source),to=nodes.find(n=>n.id===e.target);
          list.createEl("li",{text:`${from?.paper} ${from?.label} → ${to?.paper} ${to?.label} · ${e.aux?labels[e.kind]||"辅助关系":"直接依赖"}${e.evidence?" · "+e.evidence:""}`});
        }
      }
    }
    const selectedNode=nodes.find(n=>n.id===id);
    status.textContent=id?`${selectedNode?.label}${cross?" · "+selectedNode?.paper:""} · 指向 ${out} 个前置 · 被 ${counts.get(id)} 个结果作为直接证明前提`:`${visibleNodes}/${nodes.length} 个节点 · ${visible} 条连线。${visibleNodes?"单击看正文，双击切换中心；拖空白平移，滚轮、双指或 ＋／− 缩放。":"点上方的「显示全部类型」恢复。"}`;
  }
  function pointer(ev){
    const box=pic.getBoundingClientRect(), scale=Math.min(box.width/GRAPH_WIDTH,box.height/GRAPH_HEIGHT)||1;
    return [(ev.clientX-box.left-(box.width-GRAPH_WIDTH*scale)/2)/scale,(ev.clientY-box.top-(box.height-GRAPH_HEIGHT*scale)/2)/scale];
  }
  const zoom=(factor,px=GRAPH_WIDTH/2,py=GRAPH_HEIGHT/2)=>{
    const next=Math.min(4,Math.max(.4,z*factor));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;transform();
  };
  const pair=()=>{
    const [a,b]=[...fingers.values()];
    return a&&b?{px:(a[0]+b[0])/2,py:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1]))}:null;
  };
  const activate=(id,readTop=0)=>{
    pinned=id;highlight(id);
    const rev=reader.rev+1;
    void reader.show(nodes.find(item=>item.id===id)).then(()=>{
      if(readTop&&pinned===id&&reader.rev===rev)reader.body.scrollTop=readTop;
    });
  };
  const startPointer=(ev,node)=>{
    if(ev.pointerType!=="touch"&&ev.button!==0)return;
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    // Capture on the node (not the entire SVG) so native mouse double-clicks keep their target.
    (vertices.get(node)||pic).setPointerCapture?.(ev.pointerId);
    if(fingers.size>=2){mouseClicks=[];pinch={...pair(),x,y,z};drag=null;return;}
    drag={node,p,base:node?{...positions.get(node)}:{x,y},moved:false,id:ev.pointerId};
  };
  const resetSelection=()=>{pinned=null;highlight(null);reader.clear();};
  const focusNode=(id,prior=null)=>{
    if(focused||!id||!data.nodes.has(id))return;
    const oldSelection=prior?prior.selected:pinned;
    const exit=()=>{
      const surface=focused;focused=null;surface?.dispose();
      focusPane.hidden=true;pane.hidden=false;
      if(oldSelection!==pinned){
        if(oldSelection&&nodeVisible(oldSelection))activate(oldSelection,prior?.readTop);
        else resetSelection();
      }else highlight(pinned);
      transform();
    };
    mouseClicks=[];pane.hidden=true;focusPane.hidden=false;
    focused=new NodeGraphSurface(app,data,id,focusPane,exit,cross?"返回跨论文图":"返回全篇图");
    focused.draw();
  };
  focusButton=button(controls,"以它为中心",()=>focusNode(pinned));
  focusButton.disabled=true;
  button(controls,"＋",()=>zoom(1.22));button(controls,"−",()=>zoom(1/1.22));
  const spacingWrap=controls.createEl("label",{cls:"mg-spacing-control"});
  const spacingLabel=spacingWrap.createSpan({text:"节点间距 "+spacing+"%"});
  const spacingInput=spacingWrap.createEl("input");
  spacingInput.type="range";spacingInput.min="80";spacingInput.max="155";spacingInput.step="1";spacingInput.value=String(spacing);
  spacingInput.setAttribute("aria-label","节点间距");
  spacingInput.addEventListener("input",()=>{
    const value=Math.min(155,Math.max(80,Number(spacingInput.value)||defaultSpacing));
    const ratio=value/spacing;
    for(const p of positions.values()){p.x=midX+(p.x-midX)*ratio;p.y=midY+(p.y-midY)*ratio;}
    spacing=value;spacingLabel.textContent="节点间距 "+spacing+"%";renderPositions();
  });
  button(controls,"看正文",()=>reader.scrollTo()).addClass("mg-scroll-to-reader");
  button(controls,"重置视图",()=>{
    x=0;y=0;z=1;spacing=defaultSpacing;spacingInput.value=String(spacing);spacingLabel.textContent="节点间距 "+spacing+"%";
    for(const [id,p] of initial)positions.set(id,{...p});transform();renderPositions();resetSelection();
  });
  const auxButton=button(controls,"隐藏辅助线",()=>{
    showAux=!showAux; auxButton.textContent=showAux?"隐藏辅助线":"显示辅助线";highlight(selected);
  });
  button(controls,"重新读取标注",async()=>{
    sizeObserver?.disconnect();reader.dispose();
    el.empty();
    try { await showPaperGraph(app,el,ctx,src,getIndex); }
    catch(e){el.createEl("p",{text:"无法显示全篇关系图："+e.message,cls:"mg-warning"});}
  });
  const labelButton=button(controls,"显示全部标签",()=>{
    allLabels=!allLabels; labelButton.textContent=allLabels?"按缩放显示标签":"显示全部标签";transform();
  });
  controls.createSpan({text:cross?"按论文分组；强调色连线跨论文":"圆点越大，本图中直接使用它的结果越多"});
  const filters=pane.createDiv({cls:"mg-overview-filters"});
  pane.insertBefore(filters,shell);
  nodeLegend(filters,{
    available:new Set(kindsById.values()),
    visible:kind=>!hiddenKinds.has(kind),
    toggle:kind=>{
      if(hiddenKinds.has(kind))hiddenKinds.delete(kind);else hiddenKinds.add(kind);
      if(pinned&&!nodeVisible(pinned))resetSelection();
      else highlight(selected||pinned);
    },
    clear:()=>{hiddenKinds.clear();highlight(selected||pinned);}
  });
  filters.createEl("p",{text:"点节点类型开关。实线是证明依赖，虚线是辅助关系。",cls:"mg-overview-status"});
  if(cross){
    pane.createEl("p",{text:"论文分组（从左到右）："+papers.join(" · ")+"。只显示已核实的跨论文关系及附近的前置和使用者，最多 38 个节点。"+(dropped?" 另有 "+dropped+" 条跨论文边超出当前预算。":""),cls:"mg-overview-status"});
  }
  if(outside.length)pane.createEl("p",{text:`另有 ${outside.length} 个本篇之外或未定位的目标，未画入此图。`,cls:"mg-overview-status"});
  for(const e of links){
    const l=svg(layer,"line",{class:"mg-overview-edge"+(e.aux?" aux":"")+(e.bridge?" bridge":""),"marker-end":e.bridge?bridgeMarker:e.aux?auxMarker:solidMarker});
    if(e.bridge&&e.evidence)svg(l,"title",{},e.evidence);
    lines.push({e,l});
  }
  for(const n of nodes){
    const g=svg(layer,"g",{class:"mg-overview-node mg-kind-"+n.kind+(counts.get(n.id)>=3||n.label.startsWith("定理 ")?" mg-hub":""),tabindex:0,role:"button","aria-label":n.label,"aria-pressed":false,"data-node-id":n.code,"data-stable-id":n.id});
    const r=positions.get(n.id).r;
    svg(g,"title",{},n.label+(cross?" · "+n.paper:"")+" · 被 "+counts.get(n.id)+" 个结果直接使用");
    svg(g,"circle",{r:Math.max(r+4,17),class:"mg-hit",fill:"transparent","aria-hidden":"true"});
    svg(g,"circle",{r,"data-incoming":counts.get(n.id),class:"mg-dot"});
    const label=svg(g,"text",{"text-anchor":"middle",y:r+15},n.label);
    label.style.fontSize=(11+(r-8)*.24)+"px";
    vertices.set(n.id,g);
    g.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(n.id);});
    g.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(pinned);});
    g.addEventListener("focus",()=>highlight(n.id));
    g.addEventListener("blur",()=>{if(!drag&&!pinch)highlight(pinned);});
    g.addEventListener("keydown",ev=>{
      if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();if(ev.shiftKey)focusNode(n.id);else activate(n.id);}
    });
    g.addEventListener("pointerdown",ev=>{ev.stopPropagation();startPointer(ev,n.id);});
  }
  pic.addEventListener("pointerdown",ev=>startPointer(ev,null));
  pic.addEventListener("pointermove",ev=>{
    if(!fingers.has(ev.pointerId))return;
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    if(pinch){
      const now=pair();
      if(now){
        z=Math.min(4,Math.max(.4,pinch.z*now.d/pinch.d));
        x=now.px-(pinch.px-pinch.x)*z/pinch.z;y=now.py-(pinch.py-pinch.y)*z/pinch.z;transform();
      }
      return;
    }
    if(!drag||drag.id!==ev.pointerId)return;
    const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;drag.moved=true;
    if(drag.node){const v=positions.get(drag.node);v.x=drag.base.x+dx/z;v.y=drag.base.y+dy/z;renderPositions();}
    else{x=drag.base.x+dx;y=drag.base.y+dy;transform();}
  });
  const finish=(ev,commit)=>{
    if(!fingers.has(ev.pointerId))return;
    fingers.delete(ev.pointerId);
    if(pinch){pinch=fingers.size>=2?{...pair(),x,y,z}:null;drag=null;return;}
    if(!drag||drag.id!==ev.pointerId)return;
    const old=drag;drag=null;
    if(commit&&old.node&&!old.moved){
      if(ev.pointerType==="mouse"){
        mouseClicks.push({id:old.node,selected:pinned,readTop:reader.body.scrollTop});
        if(mouseClicks.length>2)mouseClicks.shift();
      }else mouseClicks=[];
      activate(old.node);
    }else mouseClicks=[];
  };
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
  pic.addEventListener("wheel",ev=>{ev.preventDefault();const [px,py]=pointer(ev);zoom(Math.exp(Math.max(-.3,Math.min(.3,-ev.deltaY*.002))),px,py);},{passive:false});
  renderPositions();transform();highlight(null);
  if(MarkdownRenderChild&&ctx.addChild){
    const child=new MarkdownRenderChild(pane);
    if(typeof ResizeObserver!=="undefined"){
      sizeObserver=new ResizeObserver(transform);
      sizeObserver.observe(display);
    }
    child.register(()=>{sizeObserver?.disconnect();reader.dispose();focused?.dispose();focused=null;});
    ctx.addChild(child);
  }
}

const QUERY_API=1;
function queryError(code,message){return {apiVersion:QUERY_API,ok:false,code,message};}
function serializeNode(index,id,depth){
  const n=index.nodes.get(id);
  if(!n)return {id,missing:true,...(depth===undefined?{}:{depth})};
  return {id,title:n.title,type:nodeKind(n),paper:n.paper,path:n.path,heading:n.heading,
    source:n.source,tags:[...n.tags],...(depth===undefined?{}:{depth})};
}
function serializeEdge(index,source,target){
  const a=index.nodes.get(source),b=index.nodes.get(target);
  const r=a?.related.find(x=>x.id===target);
  return {source,target,type:r?.kind||"proof",crossPaper:!!(a?.paper&&b?.paper&&a.paper!==b.paper),evidence:a?.evidence[target]||""};
}
function queryGraph(index,request){
  if(!request||typeof request!=="object"||Array.isArray(request))return queryError("INVALID_REQUEST","Pass a query object.");
  const {scope,id,paper,relations="proof"}=request;
  if(!["node","paper","cross"].includes(scope)||!["proof","all"].includes(relations))return queryError("INVALID_REQUEST","Use scope node/paper/cross and relations proof/all.");
  const meta={apiVersion:QUERY_API,ok:true,scope,relations,direction:"result-to-premise"};
  if(scope==="node"){
    if(typeof id!=="string"||!ID.test(id))return queryError("INVALID_ID","Pass an explicit theorem ID.");
    if(!index.nodes.has(id))return queryError("NODE_NOT_FOUND","Unknown or duplicate theorem ID: "+id);
    const depth=request.depth??2, maxNodes=request.maxNodes??31;
    if(!(depth==="all"||(Number.isInteger(depth)&&depth>=0&&depth<=30))||!Number.isInteger(maxNodes)||maxNodes<1||maxNodes>150)
      return queryError("INVALID_LIMIT","depth must be 0–30 or all; maxNodes must be 1–150.");
    const g=subgraph(index,id,depth==="all"?Infinity:depth,maxNodes,relations);
    return {...meta,root:id,depth,nodes:[...g.depths].map(([key,d])=>serializeNode(index,key,d)),
      edges:g.edges.map(([a,b])=>serializeEdge(index,a,b)),capped:g.capped,cyclic:g.cyclic};
  }
  if(typeof paper!=="string"||!ID.test(paper))return queryError("INVALID_PAPER","Pass an explicit paper_id.");
  if(!index.papers.has(paper))return queryError("PAPER_NOT_FOUND","Unknown paper: "+paper);
  if(scope==="cross"){
    const max=request.maxNodes??38;
    if(!Number.isInteger(max)||max<2||max>38)return queryError("INVALID_LIMIT","Cross-paper maxNodes must be 2–38.");
    if(!(index.crossByPaper.get(paper)||[]).some(e=>relations==="all"||!e.aux))
      return {...meta,paper,papers:[paper],nodes:[],edges:[],crossEdges:[],capped:false};
    const g=overviewAcrossPapers(index,paper,max,relations);
    const edges=g.links.map(e=>serializeEdge(index,e.source,e.target));
    return {...meta,paper,papers:[...g.papers],nodes:g.nodes.map(n=>serializeNode(index,n.id)),edges,
      crossEdges:edges.filter(e=>e.crossPaper),capped:g.dropped>0||g.contextClipped};
  }
  if(index.papers.get(paper).size>150)return queryError("PAPER_TOO_LARGE","Use a node or cross-paper query for papers over 150 results.");
  const g=overviewFromIndex(index,paper), selected=g.links.filter(e=>relations==="all"||!e.aux);
  return {...meta,paper,nodes:g.nodes.map(n=>serializeNode(index,n.id)),edges:selected.map(e=>serializeEdge(index,e.source,e.target)),capped:false};
}
function registerQueryApi(plugin,host){
  const status=()=>{
    const idx=plugin.snapshot, ready=!!idx&&plugin.snapshotGeneration===plugin.generation;
    return {apiVersion:QUERY_API,ready,building:!!plugin.inflight,stale:!!idx&&!ready,
      papers:ready?idx.papers.size:0,nodes:ready?idx.nodes.size:0,
      indexIssues:idx?.errors.length||0,...(plugin.queryIssue?{error:plugin.queryIssue}:{})};
  };
  const prepare=()=>{
    if(!status().ready&&!plugin.inflight){
      plugin.queryIssue="";
      void plugin.getIndex().catch(e=>{plugin.queryIssue=e.message;});
    }
    return status();
  };
  const api=Object.freeze({apiVersion:QUERY_API,status,prepare,query(request){
    if(!status().ready){
      const st=prepare();
      return {...queryError("INDEX_NOT_READY","Index preparation started; retry after status().ready is true."),indexStatus:st};
    }
    return queryGraph(plugin.snapshot,request);
  }});
  if(host.MathDependencyGraph!==undefined)throw Error("MathDependencyGraph is already registered in this window.");
  Object.defineProperty(host,"MathDependencyGraph",{value:api,configurable:true,writable:false});
  plugin.register(()=>{if(host.MathDependencyGraph===api)delete host.MathDependencyGraph;});
}
class PaperGraphView extends ItemView{
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.paper="";this.scope="paper";this.sourcePath="";this.revision=0;this.renderChild=null;}
  getViewType(){return PAPER_VIEW;}
  getDisplayText(){return this.paper?"论文关系图谱 · "+this.paper:"论文关系图谱";}
  getIcon(){return "network";}
  getState(){return {...super.getState(),paper:this.paper,scope:this.scope,sourcePath:this.sourcePath};}
  async setState(state,result){
    await super.setState(state,result);
    this.paper=typeof state?.paper==="string"&&ID.test(state.paper)?state.paper:"";
    this.scope=state?.scope==="cross"?"cross":"paper";
    this.sourcePath=typeof state?.sourcePath==="string"?state.sourcePath:"";
    await this.render();
  }
  async onOpen(){await this.render();}
  async onClose(){this.revision++;this.clearGraphChild();this.contentEl.empty();}
  clearGraphChild(){
    if(this.renderChild){this.removeChild(this.renderChild);this.renderChild=null;}
  }
  async render(){
    const rev=++this.revision;this.clearGraphChild();this.contentEl.empty();
    if(!this.paper)return;
    this.contentEl.createEl("h2",{text:"论文关系图谱 · "+this.paper});
    const scopeToggle=this.contentEl.createDiv({cls:"mg-controls"});
    button(scopeToggle,this.scope==="cross"?"查看单篇":"查看跨论文关联",()=>{
      this.scope=this.scope==="cross"?"paper":"cross";void this.render();
    });
    const body=this.contentEl.createDiv();
    const ctx={
      sourcePath:this.sourcePath,
      isCurrent:()=>rev===this.revision,
      addChild:child=>{
        if(rev!==this.revision)return;
        this.clearGraphChild();this.renderChild=this.addChild(child);
      }
    };
    try{await showPaperGraph(this.app,body,ctx,"paper: "+this.paper+(this.scope==="cross"?"\nscope: cross":""),()=>this.plugin.getIndex());}
    catch(e){if(rev===this.revision)body.createEl("p",{text:"无法显示论文关系图："+e.message,cls:"mg-warning"});}
  }
}
class QuickGraphModal extends Modal{
  constructor(plugin){
    super(plugin.app);this.plugin=plugin;this.opened=false;this.rev=0;this.graphChild=null;this.scope="paper";
  }
  async onOpen(){
    this.opened=true;this.modalEl.addClass("mg-modal");this.contentEl.empty();
    this.contentEl.createEl("h2",{text:"查看论文关系图"});
    const loading=this.contentEl.createEl("p",{text:"正在读取定理标注…"});
    try{
      const [current,choices]=await Promise.all([this.plugin.activePaperContext(),this.plugin.paperChoices()]);
      if(!this.opened)return;
      this.choices=choices;
      if(!choices.length){loading.textContent="这个库里还没有带 paper_id 的定理标注。";return;}
      loading.remove();
      this.choice=choices.find(v=>v.id===current?.paper)||choices[0];
      new Setting(this.contentEl).setName("论文").addDropdown(drop=>{
        for(const v of choices)drop.addOption(v.id,v.id+" · "+v.count+" 个结果");
        drop.setValue(this.choice.id).onChange(id=>{
          this.choice=choices.find(v=>v.id===id)||this.choice;
          this.scope="paper";void this.drawGraph();
        });
      });
      const controls=this.contentEl.createDiv({cls:"mg-controls"});
      this.scopeButton=button(controls,"查看跨论文关系",()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.drawGraph();
      });
      button(controls,"在标签页打开",async()=>{
        try{
          await this.plugin.openPaperView(this.choice.id,this.choice.sourcePath,this.scope);
          this.close();
        } catch(e){new Notice("无法打开论文图谱："+e.message);}
      });
      this.graphWrap=this.contentEl.createDiv();
      await this.drawGraph();
    }catch(e){if(this.opened)loading.textContent="无法读取图谱："+e.message;}
  }
  clearGraphChild(){if(this.graphChild){this.graphChild.unload();this.graphChild=null;}}
  async drawGraph(){
    const rev=++this.rev;
    this.clearGraphChild();this.graphWrap.empty();
    this.scopeButton.textContent=this.scope==="cross"?"返回单篇论文":"查看跨论文关系";
    const body=this.graphWrap.createDiv(), choice=this.choice, scope=this.scope;
    const ctx={
      sourcePath:choice.sourcePath,
      isCurrent:()=>this.opened&&rev===this.rev,
      addChild:child=>{
        if(!this.opened||rev!==this.rev)return;
        this.clearGraphChild();this.graphChild=child;child.load();
      }
    };
    try{await showPaperGraph(this.app,body,ctx,"paper: "+choice.id+(scope==="cross"?"\nscope: cross":""),()=>this.plugin.getIndex());}
    catch(e){if(ctx.isCurrent())body.createEl("p",{text:"无法显示图谱："+e.message,cls:"mg-warning"});}
  }
  onClose(){
    this.opened=false;this.rev++;this.clearGraphChild();this.contentEl.empty();
    if(this.plugin.quickGraph===this)this.plugin.quickGraph=null;
  }
}
class MathGraphSettingsTab extends PluginSettingTab{
  constructor(plugin){super(plugin.app,plugin);this.plugin=plugin;}
  display(){
    const el=this.containerEl;el.empty();
    new Setting(el).setName("论文关系图谱").setDesc("在这里直接查看当前论文，也可以切换到同库的其他论文。")
      .addButton(b=>b.setButtonText("查看关系图").onClick(()=>this.plugin.openQuickGraph()));
  }
}
class PaperPicker extends FuzzySuggestModal{
  constructor(plugin,items,scope){super(plugin.app);this.plugin=plugin;this.items=items;this.scope=scope;this.setPlaceholder("选择一篇已有定理标注的论文");}
  getItems(){return this.items;}
  getItemText(item){return item.id+" · "+item.count+" 个结果";}
  onChooseItem(item){void this.plugin.openPaperView(item.id,item.sourcePath,this.scope).catch(e=>new Notice("无法打开论文图谱："+e.message));}
}
class MathGraphPrototype extends Plugin {
  onload() {
    this.cache=new Map();
    this.dirty=new Set();
    this.generation=0;
    this.snapshotGeneration=-1;
    try{registerQueryApi(this,globalThis);}
    catch(e){new Notice("无法开放图谱查询接口："+e.message);}
    const invalidate=(file,oldPath)=>{
      this.generation++;
      if(file?.path) this.dirty.add(file.path);
      if(oldPath) this.dirty.add(oldPath);
    };
    for(const event of ["create","modify","delete","rename"]){
      this.registerEvent(this.app.vault.on(event,invalidate));
    }
    this.registerView(PAPER_VIEW,leaf=>new PaperGraphView(leaf,this));
    this.addSettingTab(new MathGraphSettingsTab(this));
    this.register(()=>this.quickGraph?.close());
    const launch=()=>{void this.openFromActiveNote().catch(e=>new Notice("无法打开论文图谱："+e.message));};
    this.addCommand({id:"open-paper-graph",name:"打开当前论文关系图谱",callback:launch});
    this.addCommand({id:"open-paper-bridge",name:"打开跨论文关系图谱",callback:()=>{
      void this.openFromActiveNote("cross").catch(e=>new Notice("无法打开跨论文关系图谱："+e.message));
    }});
    this.addRibbonIcon("network","打开论文关系图谱",launch);
    this.registerMarkdownCodeBlockProcessor("math-overview",async(src,el,ctx)=>{
      try { await showPaperGraph(this.app,el,ctx,src,()=>this.getIndex()); }
      catch(e){el.createEl("p",{text:"无法显示全篇关系图："+e.message,cls:"mg-warning"});}
    });
    this.registerMarkdownCodeBlockProcessor(TAG,(src,el)=>{
      let node;
      try { node=parseFields(src); }
      catch(e){ el.createEl("p",{text:e.message,cls:"mg-warning"});return; }
      const b=button(el,"查看定理关系 · "+node.id,async()=>{
        b.disabled=true;
        try {
          const index=await this.getIndex();
          new GraphModal(this.app,index,node.id).open();
        } catch(e) { el.createEl("p",{text:"无法打开依赖图："+e.message,cls:"mg-warning"}); }
        finally { b.disabled=false; }
      });
      b.addClass("mg-entry");
    });
  }
  openQuickGraph(){
    if(this.quickGraph?.opened)return;
    this.quickGraph=new QuickGraphModal(this);this.quickGraph.open();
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
    const current=await this.activePaperContext();
    if(current){await this.openPaperView(current.paper,current.sourcePath,scope);return;}
    const choices=await this.paperChoices();
    if(!choices.length){new Notice("这个库还没有带 paper_id 的定理标注。");return;}
    new PaperPicker(this,choices,scope).open();
  }
  async openPaperView(paper,sourcePath,scope="paper"){
    const ws=this.app.workspace;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>l.getViewState()?.state?.paper===paper);
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{paper,sourcePath,scope}});
    await ws.revealLeaf(leaf);
  }
  async getIndex(){
    if(this.snapshot && this.snapshotGeneration===this.generation) return this.snapshot;
    if(this.inflight) return this.inflight;
    this.inflight=this.refresh();
    try { return await this.inflight; }
    finally { this.inflight=null; }
  }
  async refresh(){
    const generation=this.generation, dirty=this.dirty;
    this.dirty=new Set();
    const files=this.app.vault.getMarkdownFiles(), active=new Set(files.map(f=>f.path)), errors=[];
    for(const path of this.cache.keys()) if(!active.has(path)) this.cache.delete(path);
    const changed=files.filter(f=>{
      const old=this.cache.get(f.path);
      return !old||dirty.has(f.path)||old.mtime!==f.stat?.mtime||old.size!==f.stat?.size;
    });
    let offset=0;
    const worker=async()=>{
      while(offset<changed.length){
        const f=changed[offset++], path=f.path, mtime=f.stat?.mtime, size=f.stat?.size;
        try {
          const text=await this.app.vault.cachedRead(f);
          this.cache.set(path,{mtime,size,parsed:scan(text,path)});
        } catch(e) {
          this.cache.delete(path);
          errors.push(`无法读取：${path}`);
        }
      }
    };
    await Promise.all(Array.from({length:Math.min(8,changed.length)},()=>worker()));
    const index=makeIndex([...this.cache].map(([path,r])=>({path,text:r.parsed})));
    index.errors.push(...errors);
    this.snapshot=index;
    this.snapshotGeneration=errors.length ? -1 : generation;
    return index;
  }
}
module.exports=MathGraphPrototype;
module.exports.logic={parseFields,scan,makeIndex,subgraph,readPaperId,overviewFromIndex,overviewAcrossPapers,connections,proofSection,queryGraph,registerQueryApi,nodeKind,directCounts,graphRadius,graphLayout};

