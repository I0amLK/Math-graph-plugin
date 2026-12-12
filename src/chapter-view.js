// A chapter is a projection, never a synthetic dependency or a selectable note.
// Inspect one file only on explicit navigation. Do not fall back to a sibling
// block, the first heading of a note, or an ambiguous title.
function mgChapterLocator(text, node, cache) {
  if (typeof text !== "string" || !node || !cache) return null;
  if (node.expectedId) {
    // A proof target is not a generic block link: resolve the declaration in
    // the masked outline. An old example can contain the same literal ^anchor.
    const anchor=node.subpath?.startsWith("#^")?node.subpath.slice(2):"";
    if (!anchor || typeof graphNodeLocation!=="function") return null;
    const loc=graphNodeLocation(text,{id:node.expectedId,path:node.path,anchor});
    return graphBlockValid(cache,loc)?node.subpath:null;
  }
  if(node.id){
    const loc=graphNodeLocation(text,node);
    if(!loc)return null;
    if(node.anchor)return (!node.subpath||node.subpath==="#^"+node.anchor)&&graphBlockValid(cache,loc)?"#^"+node.anchor:null;
    return null; // Never substitute a heading for an unanchored v1 range.
  }
  const rows = text.split(/\r?\n/), sub = node.subpath || "";
  let anchor = node.anchor || node.blockId || (sub.startsWith("#^") ? sub.slice(2) : "");
  if (anchor && sub && sub !== "#^"+anchor) return null;
  let start = -1, end = -1, marks = [], names = [];
  const heading = sub ? sub.slice(1) : node.heading;
  const a = "<!-- math-range:start "+node.id+" -->";
  for (let i = 0; i < rows.length; i++) {
    if (MGIndex.graphIndentedCode(rows[i])) continue;
    const line = rows[i].trim();
    if (node.id && line === a) { if (start >= 0 || end >= 0) return null; start = i; }
    if (node.id && MGIndex.readRangeEnd(line)?.id === node.id) { if (start < 0 || end >= 0) return null; end = i; }
    const mark = /(?:^|\s)\^([a-zA-Z0-9-]+)$/.exec(line);
    if (mark) marks.push([mark[1], i]);
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (h && h[1] === heading) names.push(i);
  }
  if (start >= 0 && end < 0) return null;
  if (!anchor && start >= 0) {
    const inside = marks.filter(([, i]) => start < i && i < end);
    if (inside.length > 1) return null;
    if (inside.length === 1) anchor = inside[0][0];
  }
  if (anchor) {
    if (!/^[a-zA-Z0-9-]+$/.test(anchor) || !Object.hasOwn(cache.blocks || {}, anchor)) return null;
    const matches = marks.filter(([s]) => s.toLowerCase() === anchor.toLowerCase());
    if (matches.length !== 1 || matches[0][0] !== anchor) return null;
    const line = matches[0][1];
    if (!MGChapters.chapterBlockValid(cache.blocks[anchor],anchor,null,line)) return null;
    if (typeof graphLocations==="function" && text.includes("math-range")) {
      const info=graphLocations(text,node.path);
      const key=anchor.toLowerCase();
      const declared=info.parsed.nodes.filter(n=>n.anchor?.toLowerCase()===key);
      if (declared.length && (declared.length!==1 || declared[0].anchor!==anchor ||
          !graphBlockValid(cache,info.locations.get(declared[0].id)))) return null;
    }
    if (start >= 0 && (line <= start || line >= end)) return null;
    if (node.anchor && node.id && typeof blockProofSection === "function" && blockProofSection(text, node) === null) return null;
    return "#^"+anchor;
  }
  if (!heading && !sub && !node.id) return "";
  if (!heading || names.length !== 1 || (sub && sub !== "#"+heading)) return null;
  const heads = (cache.headings || []).filter(h => h.heading === heading);
  if (heads.length !== 1 || heads[0].position?.start?.line !== names[0]) return null;
  if (node.id && typeof scan === "function") {
    const same = scan(text, node.path).nodes.filter(n => n.heading === heading);
    if (same.length !== 1 || same[0].id !== node.id) return null;
  }
  return "#"+heading;
}
async function mgChapterOpen(app,node,isCurrent = () => true) {
  if (!node?.path || !isCurrent()) return false;
  if(node.id&&!node.expectedId&&!node.subpath&&!Number.isInteger(node.sourceLine)){
    try{return await openOverviewSource(app,node,graphTranslator(mgReaderHosts.get(app)?.settings),isCurrent);}
    catch{return false;}
  }
  const file = app.vault.getAbstractFileByPath(node.path);
  if (!file || file.path !== node.path || !/\.md$/i.test(file.path)) return false;
  const mtime = file.stat?.mtime, size = file.stat?.size;
  const text = await (app.vault.read?.(file) ?? app.vault.cachedRead(file));
  if (!isCurrent() || app.vault.getAbstractFileByPath(node.path) !== file ||
      file.path !== node.path || file.stat?.mtime !== mtime || file.stat?.size !== size) return false;
  const meta = app.metadataCache.getFileCache(file);
  if (Number.isInteger(node.sourceLine)) {
    // An evidence row must still contain the same source reference, not merely
    // a reference on the old line. Never open the file at an outdated offset.
    const matches = meta?.links?.filter(l => {
      if (l.position?.start?.line !== node.sourceLine || !l.original?.startsWith("[[") ||
          !Number.isSafeInteger(l.position.start.offset) || !Number.isSafeInteger(l.position.end?.offset)) return false;
      const position = l.position.start;
      if (node.witness && node.witness !== JSON.stringify([node.path,position.line,position.col??position.offset])) return false;
      const target = parseLinktext(l.link);
      const dest = target.path ? app.metadataCache.getFirstLinkpathDest(target.path, node.path) : file;
      return dest?.path === node.targetPath && (target.subpath || "") === (node.subpath || "") &&
        text.slice(l.position.start.offset, l.position.end.offset) === l.original;
    });
    if (matches?.length !== 1 || !isCurrent()) return false;
    if (node.expectedSource && typeof graphLocations==="function") {
      const info=graphLocations(text,node.path),place=info.locations.get(node.expectedSource);
      if (info.parsed.errors.length || !place?.range || !place.node.deps.includes(node.expectedTarget)) return false;
      const first=place.range.startLine,last=place.range.endLine;
      if (!(first<=node.sourceLine && node.sourceLine<=last)) return false;
    }
    await app.workspace.getLeaf("tab").openFile(file,{eState:{line:node.sourceLine}});
    return true;
  }
  const sub = mgChapterLocator(text,node,meta);
  if (sub === null || !isCurrent()) return false;
  await app.workspace.openLinkText(node.path + sub, node.path, true);
  return true;
}

function mgChapterCanvas(model) {
  const nodes = model.chapters.map(c => ({id:c.key, code:c.key, kind:"unknown",
    label:c.label, title:c.label, memberCount:c.size, innerCount:c.innerCount}));
  const labels = new Map(nodes.map(n => [n.id,n.label])), lanes = new Map();
  function edge(b) {
    // The existing Canvas reverses proof edges and only proof edges.
    const aux = b.kind !== "proof";
    return {source:aux?b.from:b.to, target:aux?b.to:b.from, aux, kind:b.kind, count:b.count,
      from:labels.get(b.from), to:labels.get(b.to), bundle:b};
  }
  const links = model.bundles.map(edge), inner = new Map();
  for (const e of links) {
    const key = JSON.stringify([e.source,e.target].sort());
    if (!lanes.has(key)) lanes.set(key,[]);
    lanes.get(key).push(e);
  }
  for (const arr of lanes.values()) arr.forEach((e,i) => {
    e.lane = (i-(arr.length-1)/2) * Math.min(17,36/arr.length) * (e.bundle.from < e.bundle.to ? 1 : -1);
  });
  for (const b of model.innerBundles) {
    if (!inner.has(b.from)) inner.set(b.from,[]);
    inner.get(b.from).push(edge(b));
  }
  return {nodes,links,inner,outside:[]};
}
function mgChapterToggle(view, book, settings) {
  const en = settings.language === "en", bar = view.contentEl.createDiv({cls:"mg-controls mg-chapter-controls"});
  const toggle = button(bar, en ? "Chapter links" : "章节关系", () => {
    view.mgChapterMode = view.mgChapterMode ? "" : book ? "book" : "section";
    void view.render();
  });
  toggle.addClass("mg-chapter-toggle");
  toggle.setAttribute("aria-pressed", String(!!view.mgChapterMode));
  if (!view.mgChapterMode) return;
  if (!book) view.mgChapterMode = "section";
  if (book) {
    const select = bar.createEl("select",{cls:"mg-chapter-tier"});
    select.setAttribute("aria-label",en?"Group by":"分组依据");
    select.createEl("option",{value:"book",text:en?"Chapters (paper_id)":"按章（paper_id）"});
    select.createEl("option",{value:"section",text:en?"Sections (H1–H2)":"按小节（一级、二级标题）"});
    select.value = view.mgChapterMode;
    select.addEventListener("change",() => {view.mgChapterMode = select.value; void view.render();});
  }
  button(bar, en?"Back to blocks":"返回原图", () => {view.mgChapterMode="";void view.render();});
}

function mgChapterReader(app,parent,settings,data,connections,onBundle,isCurrent,resolve) {
  const en = settings.language === "en", model = data.model, canvas = data.canvas;
  const reader = new BasesProofReader(app,parent,settings,data.labels,connections,onBundle,isCurrent,resolve);
  reader.panel.addClass("mg-chapter-reader");
  reader.caption = en?"Chapter links":"章节关系";
  reader.help = en?"Select a chapter or a line to see its sources.":"点章节看章内关系，点连线看具体引用。";
  reader.legend = en?"Solid: premise → result · Dotted: ordinary link · Dashed: other":"实线：前提 → 结果 · 点线：普通双链 · 虚线：其他";
  reader.panel.setAttribute("aria-label",reader.caption);
  reader.summary = n => n ? n.label+(en?" · "+n.memberCount+" blocks · "+n.innerCount+" within":" · "+n.memberCount+" 个块 · "+n.innerCount+" 条章内关系") :
    (en?canvas.nodes.length+" chapters · "+canvas.links.length+" bundles":canvas.nodes.length+" 章 · "+canvas.links.length+" 组跨章关系")+
    (data.unknown?(en?" · unresolved: ":" · 未定位：")+data.unknown:"");
  const names = en?{proof:"direct dependencies",wiki:"ordinary links",related:"related",method:"methods",example:"examples",note:"notes"}:
    {proof:"直接依赖",wiki:"普通双链",related:"相关",method:"方法",example:"示例",note:"注记"};
  function count(b) {
    const label = en && b.count === 1 ? ({proof:"direct dependency",wiki:"ordinary link",method:"method",example:"example",note:"note"})[b.kind] : null;
    return b.count+(en?" ":" 条")+(label||names[b.kind]||b.kind);
  }
  const arrow = b => b.directed?" → ":" — ";
  reader.description = e => (e.bundle.from===e.bundle.to?e.from+(en?" · Within chapter":" · 章内关系"):
    e.from+arrow(e.bundle)+e.to)+" · "+count(e.bundle);
  const pageSize = 20;
  const visibleSites = new Map(), titles = new Map(), reset = reader.reset.bind(reader);
  reader.reset = title => {visibleSites.clear();titles.clear();reset(title);};
  data.refreshLabels = () => {
    for (const [b,id] of titles) {
      const text = data.labels.get(id)||id;
      if (b.textContent !== text) b.textContent = text;
    }
  };
  // Only the displayed evidence page owns line and column positions. When a
  // blank line shifts comments and references together, update these labels
  // without reprojecting edges or reloading their source files.
  const refs = meta => (meta?.links||[]).filter(l=>l.original?.startsWith("[[") && l.link);
  const witness = (path,p) => JSON.stringify([path,p.line,p.col??p.offset]);
  function relocate(entry,ref) {
    const {target,button:b} = entry, p = ref?.position?.start;
    if (!p || ref.link!==entry.link) {b.disabled=true;return;}
    target.witness = witness(target.path,p);
    target.sourceLine = p.line;
    const text = target.path+":"+(p.line+1)+(Number.isInteger(p.col)?":"+(p.col+1):"");
    if (b.textContent!==text) b.textContent=text;
  }
  data.position = (path,meta) => {
    if (!visibleSites.size) return;
    let list;
    for (const page of visibleSites.values()) for (const row of page) if (row.target.path===path) {
      list ??= refs(meta);
      relocate(row,list[row.index]);
    }
  };
  function pager(parent,total,page,show) {
    if (total <= pageSize) return;
    const bar = parent.createDiv({cls:"mg-controls mg-bases-pages"});
    button(bar,reader.tr("basesPrevious"),()=>show(page-1)).disabled = page === 0;
    bar.createSpan({text:(page*pageSize+1)+"–"+Math.min((page+1)*pageSize,total)+" / "+total});
    button(bar,reader.tr("basesNext"),()=>show(page+1)).disabled = (page+1)*pageSize >= total;
  }
  function bundles(title,edges,page,show) {
    if (!edges.length) return;
    reader.body.createEl("strong",{text:title});
    const ul = reader.body.createEl("ul",{cls:"mg-bases-bundles"});
    for (const e of edges.slice(page*pageSize,(page+1)*pageSize))
      button(ul.createEl("li"),reader.description(e),()=>onBundle(e)).addClass("mg-chapter-list-item");
    pager(reader.body,edges.length,page,show);
  }
  reader.clear = (page=0) => {
    reader.reset(reader.caption);
    reader.refresh = () => reader.clear(page);
    reader.body.createEl("p",{text:reader.help,cls:"mg-chapter-caption"});
    bundles(en?"Between chapters":"跨章关系",canvas.links,page,next=>reader.clear(next));
    if (!canvas.links.length) reader.body.createEl("p",{text:en?"No links between these chapters.":"这些章节间暂无连线。"});
  };
  reader.show = async (node,page=0) => {
    if (!node) return reader.clear();
    reader.reset(reader.summary(node));
    reader.refresh = () => reader.show(node,page);
    button(reader.body,reader.caption,()=>reader.clear());
    bundles(en?"Within chapter":"章内关系",canvas.inner.get(node.id)||[],0,()=>{});
    bundles(en?"Between chapters":"跨章关系",connections.get(node.id)||[],page,next=>reader.show(node,next));
    if (!(canvas.inner.has(node.id)||connections.has(node.id))) reader.body.createEl("p",{text:en?"No links in this selection.":"当前范围内暂无关联。"});
  };
  function jump(parent,label,id,target,rev,pageCurrent=()=>true) {
    const b = button(parent,label,async () => {
      const site = target?.witness;
      const visible = () => !reader.disposed && reader.rev===rev && pageCurrent();
      const current = () => visible() && isCurrent() && model.valid() && site===target?.witness;
      if (!current()) return;
      b.disabled = true;
      try {
        if (id) return await mgReaderJump(reader,id,resolve,current);
        if (await mgChapterOpen(app,target,current)) return;
        if (current()) new Notice(en?"Cannot locate a unique target. Nothing opened.":"找不到唯一锚点，未跳转。");
      } catch (e) {
        if (current()) new Notice(reader.tr("readerOpenFail")+(e?.message??String(e)));
      } finally { if(visible()) b.disabled = false; }
    });
    b.addClass("mg-chapter-jump");
    b.setAttribute("title",en?"Open source text":"查看原文");
    if (id) {b.setAttribute("data-proof-source-id",id); titles.set(b,id);}
    return b;
  }
  reader.showBundle = (edge,showGroup,page=0) => {
    if (reader.disposed || !isCurrent()) return;
    const b = edge.bundle, details = model.details(b,page,pageSize,{limit:pageSize});
    if (!details) {
      reader.clear();
      reader.body.createEl("p",{cls:"mg-warning",text:en?"Links changed. Refresh this graph.":"连线已改变，请刷新图谱。"});
      return;
    }
    reader.reset(reader.description(edge));
    reader.refresh = changes => {
      // Same-count replacements matter. Do not reset the current detail or
      // invalidate its pending jumps for an unrelated title or another bundle.
      if (changes && (b.origin !== "block" || !changes.some(e => {
        const from = data.owners.get(e.kind==="proof"?e.target:e.source);
        const to = data.owners.get(e.kind==="proof"?e.source:e.target);
        return e.kind===b.kind && from===b.from && to===b.to;
      }))) return;
      reader.showBundle(edge,showGroup,Math.min(page, Math.max(0,Math.ceil(b.count/pageSize)-1)));
    };
    const rev = reader.rev, controls = reader.body.createDiv({cls:"mg-controls"});
    button(controls,edge.from,()=>showGroup(b.from));
    if (b.from !== b.to) button(controls,edge.to,()=>showGroup(b.to));
    button(controls,reader.caption,()=>reader.clear());
    if (b.kind==="proof") reader.body.createEl("p",{cls:"mg-chapter-counts",text:
      en?details.fromCount+(details.fromCount===1?" premise · ":" premises · ")+details.toCount+(details.toCount===1?" result":" results"):details.fromCount+" 个前提 · "+details.toCount+" 个结果"});
    if (b.sites) reader.body.createEl("p",{cls:"mg-chapter-caption",text:en?b.sites+(b.sites===1?" citation site":" citation sites"):b.sites+" 处引用"});
    const ol = reader.body.createEl("ol",{cls:"mg-chapter-detail"});
    ol.setAttribute("start",String(page*pageSize+1));
    // Native metadata order is captured by the same adapter pass as the
    // witness. Materialize at most one filtered list per file during this
    // synchronous render. Never retain a source list between clicks.
    const initialRefs = new Map();
    for (const item of details.items) {
      const li = ol.createEl("li");
      if (b.origin === "block") {
        const pair = li.createDiv({cls:"mg-chapter-pair"});
        jump(pair,data.labels.get(item.from)||item.from,item.from,null,rev);
        pair.createSpan({text:arrow(b)});
        jump(pair,data.labels.get(item.to)||item.to,item.to,null,rev);
      }
      if (b.kind==="proof" && !item.evidence?.length)
        li.createSpan({cls:"mg-chapter-caption",text:en?"Declared · citation not located":"已声明 · 未定位引用"});
      if (item.evidence?.length) {
        const evidence = li.createDiv({cls:"mg-chapter-evidence"});
        let siteRevision=0;
        const showSites = (sitePage,lookup) => {
          if (reader.disposed || reader.rev!==rev || !isCurrent()) return;
          // A note may have shifted since the first page. Re-resolve by
          // stable pair before using any unseen line/column witness.
          const {from,to} = item;
          const rowData = lookup ? item : model.details(edge.bundle,page,pageSize,
            {from,to,start:sitePage*pageSize,limit:pageSize})?.items.find(v=>v.from===from && v.to===to);
          if (!rowData || rowData.sites!==item.sites || !rowData.evidence.length) {reader.clear();return;}
          lookup ??= new Map();
          evidence.empty();
          const pageRevision=++siteRevision, pageCurrent=()=>siteRevision===pageRevision;
          const displayed = [];
          visibleSites.set(evidence,displayed);
          for (const site of rowData.evidence) {
            if (!site.sourcePath || !Number.isInteger(site.line)) continue;
            const row = evidence.createDiv({cls:"mg-chapter-pair"});
            const target = {...site,path:site.sourcePath,sourceLine:site.line};
            if (b.kind==="proof") {target.expectedSource=item.to;target.expectedTarget=item.from;}
            const sourceButton = jump(row,site.sourcePath+":"+(site.line+1),null,target,rev,pageCurrent);
            if (!lookup.has(target.path)) lookup.set(target.path,refs(data.at(target.path)));
            const index = site.ordinal, ref = lookup.get(target.path)[index];
            if (ref?.position?.start && witness(target.path,ref.position.start)===site.witness) {
              const entry = {button:sourceButton,target,index,link:ref.link};
              displayed.push(entry);relocate(entry,ref);
            } else sourceButton.disabled = true;
            if (site.targetPath) {
              row.createSpan({text:" → "});
              jump(row,site.targetPath+(site.subpath||""),null,{path:site.targetPath,subpath:site.subpath,
                expectedId:b.kind==="proof"?item.from:undefined},rev,pageCurrent);
            }
          }
          pager(evidence,rowData.sites,sitePage,showSites);
        };
        showSites(0,initialRefs);
      }
    }
    initialRefs.clear();
    pager(reader.body,details.total,page,next=>reader.showBundle(edge,showGroup,next));
  };
  const release = reader.dispose.bind(reader);
  reader.dispose = () => {if (!reader.disposed) {release(); data.dispose();}};
  reader.clear();
  return reader;
}

const MG_CHAPTER_BOUNDS = Object.freeze({maxPaths:2000,maxLinks:12000,maxGroups:128,maxBundles:2048});
// Relative order (including ties), not absolute lines. Moving a paragraph
// above every heading or block does not invalidate a chapter scene. Moving a
// boundary past a link, changing a heading level or retargeting a link does.
function mgChapterStamp(meta,parsed,cache,path,sources,resolve,anchors) {
  if (!meta || !parsed) return "";
  resolve ??= MGChapters.chapterLinkResolver({parseLinktext},cache,path);
  const events = [], add = (line,order,...record)=>events.push([line,order,...record]);
  for (const h of meta.headings||[]) add(h.position?.start?.line,0,h.level,h.heading);
  for (const [id,r] of parsed.ranges||[]) {
    add(r.startLine,1,id);add(r.endLine,5,id);
  }
  for (const [id,b] of Object.entries(meta.blocks||{})) {
    add(b?.position?.start?.line,2,id,b?.id);add(b?.position?.end?.line,4,id);
  }
  for (const l of meta.links||[]) if (l.original?.startsWith("[[") && l.link) {
    const ref = resolve(l.link), dest = ref.dest;
    if (anchors && ref.subpath?.startsWith("#^")) anchors.add(ref.subpath);
    if (sources && ref.path) {
      const base = mgChapterBase(ref.path);
      if (!sources.has(base)) sources.set(base,new Set());
      sources.get(base).add(path);
    }
    add(l.position?.start?.line,3,l.link,dest);
  }
  events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  for (const item of events) item.shift();
  // A one-line stale block can still be between exactly the same neighbors.
  // Include validity, not absolute positions: a synchronized offset is cheap.
  return JSON.stringify([meta.frontmatter?.paper_id,parsed.nodes.map(n=>[n.id,n.anchor,n.paper,n.heading,
    n.anchor && MGChapters.chapterBlockValid(meta.blocks?.[n.anchor],n.anchor,
      parsed.ranges?.get(n.id),parsed.anchorLines?.get(n.id))]),events]);
}
function mgChapterBase(path) {return path.split("/").pop().replace(/\.md$/i,"").toLowerCase();}
function mgChapterInput(view,request,index,valid) {
  const {app,plugin} = view, book = request.scope === "book", scope = request.bookScope;
  const paths = new Set(), ids = new Set(), claims = new Set(), stamps = new Map(), sources = new Map(), labels = new Map();
  const limit = () => {throw new RangeError("chapter selection");};
  if (book && !bookScopeValid(scope)) limit();
  function matches(path, meta) {
    if (!path || !/\.md$/i.test(path)) return false;
    if (book) return scope.kind==="folder"?path.startsWith(scope.value+"/"):
      bookTagSet(app,path).has(scope.value.toLowerCase());
    return !!(meta?.frontmatter?.paper_id===request.paper ||
      plugin.cache.get(path)?.parsed.nodes.some(n=>n.paper===request.paper));
  }
  const at = path => {
    const file = app.vault.getAbstractFileByPath(path);
    return file && app.metadataCache.getFileCache(file);
  };
  const records = [];
  for (const [path,file] of plugin.cache) {
    if (!matches(path,book?null:at(path))) continue;
    paths.add(path);
    if (paths.size > MG_CHAPTER_BOUNDS.maxPaths) limit();
    for (const n of file.parsed.nodes) {
      claims.add(n.id);
      if (index.nodes.get(n.id)?.path !== path || index.duplicates.has(n.id)) continue;
      ids.add(n.id);
      if (ids.size>BOOK_LIMITS.nodes) limit();
      labels.set(n.id,n.title||n.id);
      records.push({id:n.id,path,paper:n.paper});
    }
  }
  const indexNodes = index.nodes;
  const ranges = {get(id){return plugin.cache.get(indexNodes.get(id)?.path)?.parsed.ranges?.get(id);}};
  const anchorLines = {get(id){return plugin.cache.get(indexNodes.get(id)?.path)?.parsed.anchorLines?.get(id);}};
  // Re-iterate the live scoped adjacency lists for the occasional detail page.
  // No copy of every edge or retention of the entire old index.
  function* links() {
    let seen = 0;
    for (const source of ids) {
      const node = indexNodes.get(source);
      if (!node) continue;
      for (const target of node.deps) if (ids.has(target)) {
        if (++seen>BOOK_LIMITS.edges) limit();
        yield {source,target,kind:"proof"};
      }
      for (const rel of node.related) if (ids.has(rel.id)) {
        if (++seen>BOOK_LIMITS.edges) limit();
        yield {source,target:rel.id,kind:rel.kind,aux:true};
      }
    }
  }
  let initial = true, stale = false;
  const sizes = new Map();
  let linkTotal = 0;
  function stamp(path,meta,resolve,anchors) {
    // The adapter has already checked all raw lengths. In the watcher account
    // for each changed file, including non-wiki links. Detail reads never
    // overwrite the active view's budget ledger or semantic signatures.
    if (initial || !resolve) {
      const length = meta?.links?.length || 0;
      linkTotal += length-(sizes.get(path)||0);
      sizes.set(path,length);
      if (linkTotal > MG_CHAPTER_BOUNDS.maxLinks) return null;
    }
    return mgChapterStamp(meta,plugin.cache.get(path)?.parsed,app.metadataCache,path,initial?sources:null,resolve,anchors);
  }
  function fresh(path,meta,resolve) {
    const value = stamp(path,meta,resolve);
    if (initial) {stamps.set(path,value);return !!value;}
    if (stamps.get(path)!==value) stale=true;
    return !stale;
  }
  const config = {...MG_CHAPTER_BOUNDS,paths,indexNodes,ranges,anchorLines,level:2,tier:view.mgChapterMode,isCurrent:valid,fresh};
  const adapter = MGChapters.chapterMetadata(app,{parseLinktext,resolveSubpath},{nodes:records,links},config);
  initial=false;
  if (!adapter || !valid()) return;
  const unknown = adapter.unknown, owners = adapter.options.owners, load = adapter.options.reload;
  function reload() {
    stale = false;
    let loaded;
    try {loaded = load();}
    catch(e) {if (e instanceof RangeError) return null; throw e;}
    return !stale && loaded && loaded.unknown===unknown && valid() ? loaded : null;
  }
  const model = MGChapters.projectChapters(adapter.snapshot,{...MG_CHAPTER_BOUNDS,...adapter.options,isCurrent:valid,reload,generation:plugin.graphCore?.generation||0});
  if (!model) return;
  return {model,labels,unknown:adapter.unknown,paths,stamps,matches,ids,claims,sources,stamp,at,owners,reload,indexNodes};
}
function mgChapterWatch(view,data,valid,dirty) {
  const {plugin,app} = view;
  function changed(path,meta=data.at(path),anchors) {
    const inside = data.paths.has(path);
    const member = plugin.cache.has(path) && data.matches(path,meta);
    return inside!==member || inside && data.stamp(path,meta,null,anchors)!==(data.stamps.get(path)||"");
  }
  // MetadataCache and Vault can publish the same change in either order.
  // Freeze stale jumps immediately, then compare only the touched file again
  // at the end of the coalescing window before replacing an unchanged view.
  function tentative(path) {
    dirty(path,()=>{
      if (changed(path)) return true;
      data.position?.(path,data.at(path));
      return false;
    });
  }
  let last = plugin.graphCore?.generation;
  const off = plugin.graphCore?.subscribe(delta=>{
    if (!valid()) return;
    const through = last;
    if (Number.isSafeInteger(through) && delta.generation!==through+1) return dirty();
    last = delta.generation;
    // Collect exact targets while validating each touched path, not once
    // per modified proof edge. This transient set does not survive the event.
    const anchors = (delta.addedEdges?.length || delta.removedEdges?.length) ? new Map() : null;
    for (const path of delta.paths) {
      if (anchors && data.paths.has(path)) anchors.set(path,new Set());
      if (changed(path,undefined,anchors?.get(path))) {
        if (delta.paths.length!==1 || delta.changedIds.length || delta.addedEdges?.length || delta.removedEdges?.length) return dirty();
        return tentative(path);
      }
      if (data.paths.has(path)) data.position?.(path,data.at(path));
      // A newly resolved/renamed target can change existing same-name links.
      if (!data.paths.has(path) || !plugin.cache.has(path))
        for (const source of data.sources.get(mgChapterBase(path))||[]) if (changed(source)) return dirty();
    }
    let labelsChanged = false;
    for (const id of delta.changedIds) {
      if (!data.claims.has(id)) continue;
      const n = data.indexNodes.get(id);
      if (!n || !data.paths.has(n.path) || !data.ids.has(id)) return dirty();
      if (data.labels.get(id) !== n.title) {data.labels.set(id,n.title);labelsChanged=true;}
    }
    if (labelsChanged && !data.model.valid()) return dirty();
    if (labelsChanged) data.refreshLabels?.();
    const inside = e => data.ids.has(e.source)&&data.ids.has(e.target);
    const addedEdges = (delta.addedEdges||[]).filter(inside), removedEdges = (delta.removedEdges||[]).filter(inside);
    if (!addedEdges.length && !removedEdges.length) return;
    // Changing a declared proof can convert a previously ordinary link to a
    // proof occurrence or back. Those cases need the ownership adapter again.
    const changes = [...addedEdges,...removedEdges];
    for (const e of changes) {
      if (e.kind!=="proof") continue;
      const target = data.indexNodes.get(e.target);
      if (!target?.anchor) continue;
      const refs = anchors?.get(data.indexNodes.get(e.source)?.path);
      if (!refs || refs.has("#^"+target.anchor)) return dirty();
    }
    if (data.model.applyDelta?.({generation:delta.generation,addedEdges,removedEdges},data.owners,{reload:data.reload,allowTopology:true,confirmThrough:through})) {
      data.sync?.(changes);
    } else dirty();
  });
  const onMeta = file => {
    if (!valid() || plugin.dirty?.has(file.path)) return;
    // An old notification can arrive after an undo. Event payloads carry no
    // shared revision with the Vault; use the current cache for this file only.
    const meta = data.at(file.path);
    if (changed(file.path,meta)) tentative(file.path);
    else if (data.paths.has(file.path)) data.position?.(file.path,meta);
  };
  const event = app.metadataCache.on?.("changed",onMeta);
  const resolve = app.metadataCache.on?.("resolve",file=>onMeta(file));
  return () => {off?.();if(event) app.metadataCache.offref(event);if(resolve) app.metadataCache.offref(resolve);};
}
async function mgShowChapters(view,body,ctx,request,settings) {
  const index = await view.plugin.getLatestIndex(ctx.isCurrent);
  if (!index || !ctx.isCurrent()) return;
  let closed = false, pending = null, unwatch, data, remounting = false;
  const valid = () => !closed && pending===null && ctx.isCurrent();
  function dispose() {
    if (closed || remounting) return;
    closed = true;
    if (pending!==null) clearTimeout(pending);
    unwatch?.();
    data?.model.dispose();
  }
  let forced = false;
  const recheck = new Map();
  function dirty(path,check) {
    if (closed || !ctx.isCurrent()) return;
    if (check) recheck.set(path,check); else forced = true;
    if (pending!==null) return;
    pending = setTimeout(()=>{
      if (closed || !ctx.isCurrent()) return;
      let refresh = forced;
      if (!refresh) for (const check of recheck.values()) if (check()) {refresh=true;break;}
      recheck.clear();
      pending = null;
      if (refresh) void view.render();
    },120);
  }
  const layoutState = view.layoutView(JSON.stringify(["chapters",request.scope,request.paper,request.bookScope,view.mgChapterMode]));
  function mount() {
    data.canvas = mgChapterCanvas(data.model);
    data.innerBundleCount = data.model.innerBundles.length;
    mountGraphOverview(view.app,body,ctx,{scope:"bases",chapter:data,layoutState,onRefresh:()=>view.render()},
      current=>view.plugin.getLatestIndex(current),settings,data.canvas);
  }
  try {
    data = mgChapterInput(view,request,index,valid);
    if (!data) return;
    if (!data.model.chapters.length) {
      const message = body.createEl("p",{text:settings.language==="en"?"No resolved chapters.":"没有可定位的章节。"});
      const child = new MarkdownRenderChild(message);
      child.register(dispose);ctx.addChild(child);
    } else {
      data.dispose = dispose;
      ctx.proofIsCurrent = valid;
      mount();
    }
    if (!view.renderChild) {dispose();return;}
    data.sync = changes => {
      if (data.refreshCounts?.(changes)) return;
      // The appearance/disappearance of a line changes the layout, not the
      // underlying chapter selection. Reuse the model, release only Canvas.
      remounting = true;
      try {view.clearGraphChild();body.empty();} finally {remounting = false;}
      try {mount();} catch {dirty();}
    };
    unwatch = mgChapterWatch(view,data,()=>!closed && ctx.isCurrent(),dirty);
  } catch (error) {
    dispose();
    if (!(error instanceof RangeError)) throw error;
    body.createEl("p",{cls:"mg-warning",text:settings.language==="en"?
      "Too many chapters or links. Narrow this selection.":"章节或连线过多，请缩小范围。"});
  }
}


function readerSplit(parent){
  const shell=parent.createDiv({cls:"mg-reader-shell"});
  const split=shell.createDiv({cls:"mg-reader-split"});
  const graph=split.createDiv({cls:"mg-reader-graph"});
  return {shell,graph,split};
}

