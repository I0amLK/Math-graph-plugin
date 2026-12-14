"use strict";

// Editor and Reading projections share one range grammar.
// Syntax is injected once by this bundle, never by another plugin instance.
function installRangeFrames(plugin,syntax){
const {MAX_DOC_LINES,MAX_DOC_CHARS,KNOWN_RAW_BLOCK_TAG,HTML_TAG_LINE,MATH_RANGE_MARKER,scanMathRanges}=syntax;
const HOT_LINES=1024, HOT_CHARS=262144;

function isStructuralLine(text) {
  const html = HTML_TAG_LINE.exec(text);
  return /(?:<!--|-->|%%|\$\$|\\[\[\]])/.test(text) ||
    /^[ \t]*(?:\x60{3,}|~{3,}|---[ \t]*$|\.\.\.[ \t]*$)/.test(text) ||
    (html && KNOWN_RAW_BLOCK_TAG.test(html[1])) || /<\/(?:pre|script|style|textarea|div|table|section|article|aside|figure|blockquote|details|summary|ul|ol|li|dl|h[1-6])>/i.test(text);
}

// A complete display on one line has the same scanner effect before and
// after a body-only edit. Never assume this for comments, raw tags, an
// alternate math boundary, an inner dollar, or an escaped closing dollar.
function mgDisplayBodyEdit(row,from,to) {
  const s=row.text, opening=/^ {0,3}\$\$/.exec(s);
  if(!opening)return false;
  const a=opening[0].length, b=s.lastIndexOf("$$");
  if(b<=a||from<row.from+a||to>row.from+b||s[b-1]==="\\"||
     !/^[ \t]*$/.test(s.slice(b+2))||/(?:<|-->|%%|\\[\[\]])/.test(s))return false;
  return s.indexOf("$",a)===b;
}

function inspectMathRangeChanges(before, after, changes) {
  let examined = 0, chars = 0, unsafe = false;
  // Adjacent inclusive lines catch joining/splitting a directive, delimiters
  // introduced by replacement, and removal of a newline immediately before it.
  function check(doc, from, to) {
    from = Math.max(0, from);
    to = Math.min(doc.length, to);
    let row = doc.lineAt(from);
    const end = doc.lineAt(to).number;
    while (true) {
      examined++;
      chars += row.length;
      if (examined > HOT_LINES || chars > HOT_CHARS) { unsafe = true; return; }
      // The closing '>' of a multiline raw HTML opener may be on
      // a continuation line. Preserve the single-line fast path for
      // unchanged comparisons, but not changed terminators or '/>'.
      const closes=row.text.includes(">");
      if (closes && (row.text.includes("/>")||row.number!==end||from<row.from)) { unsafe=true; return; }
      if (isStructuralLine(row.text)) {
        if (row.number === end && from >= row.from && mgDisplayBodyEdit(row,from,to)) return closes?3:2;
        unsafe = true;
        return;
      }
      if (row.number >= end) return closes?1:0;
      row = doc.line(row.number + 1);
    }
  }
  changes.iterChangedRanges((a0, a1, b0, b1) => {
    if (unsafe) return;
    const display = check(before, a0, a1);
    if (!unsafe && check(after, b0, b1) !== display) unsafe = true;
  });
  return { unsafe, examined };
}

function createMathRangeExtension({ RangeSet, RangeValue, StateField, StateEffect }) {
  const rebuildEffect = StateEffect.define();
  class MathRangeValue extends RangeValue {
    constructor(id,kind) { super(); this.id = id; this.kind = kind; }
    eq(other) { return this.id === other.id && this.kind === other.kind; }
  }
  // Paragraph insertion at the first body's first position belongs to it.
  MathRangeValue.prototype.startSide = -1;
  MathRangeValue.prototype.endSide = 1;
  function built(doc) {
    const parsed = scanMathRanges(doc);
    return {
      phase: parsed.limited ? "limited" : "ready",
      set: RangeSet.of(parsed.ranges.map(r => new MathRangeValue(r.id,r.data.kind).range(r.from, r.to)), true),
      fullScannedLines: parsed.examined, inspectedLines: 0
    };
  }
  const indexField = StateField.define({
    create(state) { return built(state.doc); },
    update(value, tr) {
      if (tr.effects.some(effect => effect.is(rebuildEffect))) return built(tr.newDoc);
      if (!tr.docChanged) return value;
      if (value.phase !== "ready") return value;
      const { unsafe, examined } = inspectMathRangeChanges(tr.startState.doc, tr.newDoc, tr.changes);
      if (unsafe || tr.newDoc.lines > MAX_DOC_LINES || tr.newDoc.length > MAX_DOC_CHARS) {
        return { phase: "stale", set: RangeSet.empty, fullScannedLines: 0, inspectedLines: examined };
      }
      return { phase: "ready", set: value.set.map(tr.changes), fullScannedLines: 0, inspectedLines: examined };
    }
  });
  function rangesBetween(state, from, to) {
    const result = [];
    if (from >= to) return result;
    state.field(indexField, false)?.set.between(from, to, (start, end, value) => {
      if (start < to && end > from && start < end) result.push({id: value.id, from: start, to: end});
    });
    return result;
  }
  return {
    extension: indexField, indexField, rebuildEffect, rangesBetween,
    revision: state => state.field(indexField, false),
    status(state) {
      const current = state.field(indexField, false);
      return current && { phase: current.phase, fullScannedLines: current.fullScannedLines, inspectedLines: current.inspectedLines };
    }
  };
}


// A passive frame in the host's CodeMirror editor.
// Pure geometry input: sorted actual viewport blocks, half-open and document-relative.
// Index range IDs are not DOM selectors, and get no markup or CSS interpolations.
const MATH_RANGE_FRAME_CLASS = "mg-math-range-frame";
const MATH_RANGE_LAYER_CLASS = "mg-math-range-layer";
function mgMathRangeLowerBound(blocks,pos) {
  let l=0,r=blocks.length;
  while(l<r){const m=(l+r)>>>1;if(blocks[m].to<=pos)l=m+1;else r=m;}
  return l;
}
function mgMathRangeCuts(folds) {
  const sorted=Array.from(folds??[]).filter(f=>Number.isSafeInteger(f?.from)&&Number.isSafeInteger(f?.to)&&f.to>f.from).sort((a,b)=>a.from-b.from||a.to-b.to);
  const out=[];
  for(const {from,to} of sorted){
    const last=out[out.length-1];
    if(last&&from<=last.to)last.to=Math.max(last.to,to);else out.push({from,to});
  }
  return out;
}
function mgPlanMathRangeFrames(ranges,blocks,folds) {
  const frames=[],cuts=mgMathRangeCuts(folds);
  for(const range of ranges??[]){
    if(!Number.isSafeInteger(range?.from)||!Number.isSafeInteger(range?.to)||range.to<=range.from)continue;
    let cursor=range.from,k=mgMathRangeLowerBound(cuts,cursor);
    const walk=(start,end)=>{
      let i=mgMathRangeLowerBound(blocks,start),first=null,last=null;
      const finish=()=>{
        if(first&&last&&last.bottom>first.top)frames.push({id:range.id,top:first.top,bottom:last.bottom,
          topEdge:first.from===range.from,bottomEdge:last.to===range.to});
        first=last=null;
      };
      for(;i<blocks.length&&blocks[i].from<end;i++){
        const block=blocks[i];
        // Never wrap part of a composite line/fold placeholder that crosses a boundary.
        if(block.from<start||block.to>end||block.to<=block.from||block.bottom<=block.top){finish();continue;}
        if(last&&block.from>last.to)finish();
        if(!first)first=block;
        last=block;
      }
      finish();
    };
    while(k<cuts.length&&cuts[k].from<range.to){
      const fold=cuts[k++];
      if(fold.from>cursor)walk(cursor,Math.min(fold.from,range.to));
      cursor=Math.max(cursor,fold.to);
      if(cursor>=range.to)break;
    }
    if(cursor<range.to)walk(cursor,range.to);
  }
  return frames;
}
function mgMathRangeIsOn(view,livePreviewField,mode) {
  // Both Source and Live Preview use this same CM extension; Reading has no CM editor.
  if(mode==="both")return true;
  const live=livePreviewField?view.state.field(livePreviewField,false):undefined;
  // A missing field is not proof of either mode; fail closed for mode-specific setting.
  return mode==="live-preview"?live===true:mode==="source"?live===false:false;
}
function mgMathRangeReadBlocks(view) {
  const doc=view.state.doc,out=[];
  // Do not use visibleRanges: many fully native MathJax widgets are range replacements.
  // Each BlockInfo can be composite, but its total height includes the text+widgets.
  for(const b of view.viewportLineBlocks??[]){
    // CodeMirror text line ends exclude the line break; include it for exact half-open ties.
    const end=b.to<doc.length&&doc.sliceString(b.to,b.to+1)==="\n"?b.to+1:b.to;
    if(Number.isSafeInteger(b.from)&&Number.isSafeInteger(end)&&end>b.from&&Number.isFinite(b.top)&&Number.isFinite(b.bottom)&&b.bottom>b.top)out.push({from:b.from,to:end,top:b.top,bottom:b.bottom});
  }
  return out;
}
function mgMathRangeLayerOrigin(view,scrollRect) {
  // Mirrors the coordinate system used by CM's RectangleMarker.forRange.
  // CM scales its own layer back by the editor transform; rects/block heights are visual px.
  const sx=view.scaleX||1,sy=view.scaleY||1,scroll=view.scrollDOM;
  return {left:(view.textDirection===1?scrollRect.right-scroll.clientWidth*sx:scrollRect.left)-scroll.scrollLeft*sx,
    top:scrollRect.top-scroll.scrollTop*sy};
}
function mgCreateMathRangeBoxLayer({
  layer, RectangleMarker, rangesBetween, revision, foldedRanges, livePreviewField, editorInfoField,
  mode="both", inset=1
}={}) {
  // Pass the running Obsidian module exports; do not import/bundle a second CM runtime.
  if(typeof layer!=="function"||typeof RectangleMarker!=="function"||typeof rangesBetween!=="function")return null;
  const insets=Number.isFinite(inset)&&inset>=0?inset:1;
  return layer({
    above:true,class:MATH_RANGE_LAYER_CLASS,
    // CM separately schedules geometry changes and (by default) changes to its doc view;
    // do not install external scroll watchers, polling, or ResizeObservers.
    update(update){
      return update.docChanged||update.viewportChanged||
        (revision?revision(update.startState)!==revision(update.state):update.transactions.length>0)||
        (foldedRanges&&foldedRanges(update.startState)!==foldedRanges(update.state))||
        (livePreviewField&&update.startState.field(livePreviewField,false)!==update.state.field(livePreviewField,false));
    },
    markers(view){
      if(!mgMathRangeIsOn(view,livePreviewField,mode))return [];
      if(editorInfoField&&view.state.field(editorInfoField,false)?.file?.extension!=="md")return [];
      const docLength=view.state.doc.length,viewport=view.viewport;
      if(!docLength||!viewport||viewport.to<viewport.from)return [];
      const limit=Math.min(docLength,viewport.to+1);
      const hits=Array.from(rangesBetween(view.state,viewport.from,limit)??[]);
      if(!hits.length)return []; // no layout reads for this common case
      const blocks=mgMathRangeReadBlocks(view);
      if(!blocks.length)return [];
      // Query only viewport folds. Each returned fold retains its true original endpoints.
      const folds=[];
      foldedRanges?.(view.state)?.between(viewport.from,limit,(from,to)=>{folds.push({from,to});});
      const frames=mgPlanMathRangeFrames(hits,blocks,folds);
      if(!frames.length)return [];
      const content=view.contentDOM.getBoundingClientRect(), scroll=view.scrollDOM.getBoundingClientRect();
      const origin=mgMathRangeLayerOrigin(view,scroll);
      // Keep the frame at the actual editor column (or its horizontal visible slice);
      // a wide native formula must not send the right border outside a narrow pane.
      const scaleX=view.scaleX||1;
      const visibleLeft=scroll.left+(view.scrollDOM.clientLeft||0)*scaleX;
      const visibleRight=visibleLeft+view.scrollDOM.clientWidth*scaleX;
      const left=Math.max(content.left,visibleLeft);
      const right=Math.min(content.right??(content.left+content.width),visibleRight);
      const columnX=left-origin.left+insets,width=right-left-insets*2;
      const paddingTop=view.documentPadding?.top;
      const y=(Number.isFinite(paddingTop)?content.top+paddingTop:view.documentTop)-origin.top;
      if(!Number.isFinite(columnX)||!Number.isFinite(width)||width<=0||!Number.isFinite(y))return [];
      // Natural scroll clipping: no marker is cut to a stale physical scrollTop.
      // Only at actual body ends do we add a cap; the other edges stay open.
      return frames.map(f=>new RectangleMarker(
        MATH_RANGE_FRAME_CLASS+(f.topEdge?" mg-range-top":"")+(f.bottomEdge?" mg-range-bottom":""),
        columnX,y+f.top,width,f.bottom-f.top
      ));
    }
    // No view-specific listeners or ownership beyond the CM layer. CM's destroy removes
    // the decorative DOM, not any editor content; no custom teardown needed.
  });
}



// Reading only. The native Markdown renderer owns every content node and the formula layout.

function mgStringSpanEquals(text,offset,basis,from,to) {
  // Bounded temporary slices, never manufacture the prospective entire note.
  while(from<to){
    const end=Math.min(to,from+16384);
    if(!text.startsWith(basis.slice(from,end),offset))return false;
    offset+=end-from;from=end;
  }
  return true;
}
function mgTextEqualsString(doc,text,offset=0){
  if(offset+doc.length>text.length)return false;
  const it=doc.iter();let n=offset;
  for(let cur=it.next();!cur.done;cur=it.next()){
    if(!text.startsWith(cur.value,n))return false;
    n+=cur.value.length;
  }
  return n===offset+doc.length;
}
function mgPatchedTextEquals(basis,changes,text){
  if(changes.length!==basis.length||changes.newLength!==text.length)return false;
  let oldEnd=0,newEnd=0,match=true;
  changes.iterChanges((a,b,c,d,insert)=>{
    if(!match)return;
    match=mgStringSpanEquals(text,newEnd,basis,oldEnd,a)&&mgTextEqualsString(insert,text,c);
    oldEnd=b;newEnd=d;
  });
  return match&&mgStringSpanEquals(text,newEnd,basis,oldEnd,basis.length);
}
function mgReadingMirror(editorIndex,editorInfoField) {
  const files=new Map();
  let revision=0;
  function pool(path){
    let p=files.get(path);
    if(!p){p={path,editors:new Set(),readers:0,source:null,version:++revision};files.set(path,p);}
    return p;
  }
  function releasePool(p){
    if(!p.readers&&!p.editors.size)files.delete(p.path);
  }
  function clear(item){
    item.basis=null;item.pending=null;item.prior=null;item.changes=null;
  }
  function attach(editor){
    const item={editor,group:null};clear(item);
    function detach(){
      if(!item.group)return;
      const p=item.group;item.group=null;p.editors.delete(item);p.version=++revision;
      clear(item);releasePool(p);
    }
    function accept(state,update){
      const f=state.field(editorInfoField,false)?.file;
      const path=f?.extension==="md"?f.path:null;
      const swapped=path!==(item.group?.path??null);
      if(swapped){
        detach();
        if(path){
          const p=pool(path);p.editors.add(item);item.group=p;p.version=++revision;
          if(p.readers&&typeof p.source==="string"&&state.doc.length===p.source.length&&mgTextEqualsString(state.doc,p.source))item.basis=p.source;
        }
      }
      const g=item.group;
      if(!g || swapped || !update)return;
      if(!update.docChanged&&editorIndex.revision(update.startState)===editorIndex.revision(state))return;
      g.version=++revision;
      if(!g.readers||!update.docChanged)return;
      if(state.doc.length>MAX_DOC_CHARS||state.doc.lines>MAX_DOC_LINES){clear(item);return;}
      if(item.basis!==null)item.pending=item.pending?item.pending.compose(update.changes):update.changes;
      if(editorIndex.revision(state)?.phase==="stale")return item;
    }
    accept(editor.state,null);
    return {update:u=>accept(u.state,u),destroy:detach};
  }
  function retain(path,source,ticket){
    const g=pool(path);
    const confirmed=ticket?.group===g&&ticket.stamp===g.version&&ticket.source===source;
    if(!g.readers++){
      g.version=++revision;g.source=source;
      for(const item of g.editors){
        const doc=item.editor.state.doc;
        if(confirmed||(typeof source==="string"&&doc.length===source.length&&mgTextEqualsString(doc,source)))item.basis=source;
      }
    }
    let subscribed=true;
    return ()=>{
      if(!subscribed)return;
      subscribed=false;
      if(!--g.readers){
        for(const item of g.editors)clear(item);
        g.version=++revision;g.source=null;releasePool(g);
      }
    };
  }
  function find(path,text,previous){
    const g=files.get(path);
    if(!g?.editors.size||typeof text!=="string"||text.length>MAX_DOC_CHARS)return null;
    let primary=null, preferred=null, prior=null, updates=null;
    for(const item of g.editors){
      const current=item.editor.state.doc;
      if(current.length!==text.length||current.lines>MAX_DOC_LINES||
        (primary&&current!==primary.editor.state.doc&&!current.eq(primary.editor.state.doc)))return null;
      if(!primary)primary=item;
      if(item.basis===previous&&item.pending)preferred=item;
      else if(item.prior===previous&&item.changes&&!preferred)preferred=item;
    }
    const item=preferred||primary,state=item.editor.state;
    // This renderer API presents a string, not the editor transaction/revision
    // token. One exact check per new snapshot is indispensable when split panes
    // may disagree; compare spans without composing a second full string.
    if(item.pending){
      if(!mgPatchedTextEquals(item.basis,item.pending,text))return null;
    }else if(item.basis!==null ? item.basis!==text : !mgTextEqualsString(state.doc,text))return null;
    // An exact source can arrive before CM's structural reconciliation.
    // Do not advance the confirmed basis until its interval set is ready:
    // the accumulated ChangeSet maps unchanged fragments across the wait.
    if(state.field(editorIndex.indexField,false)?.phase==="stale")return {state,stale:true};
    if(g.readers){
      g.source=text;
      for(const slot of g.editors){
        if(slot.pending&&slot.basis!==null){slot.prior=slot.basis;slot.changes=slot.pending;}
        else if(slot.basis!==text){slot.prior=null;slot.changes=null;}
        slot.basis=text;slot.pending=null;
      }
      prior=item.prior;updates=item.changes;
    }
    return {state,field:state.field(editorIndex.indexField,false),prior,changes:updates,ticket:{group:g,stamp:g.version,source:text}};
  }
  return {attach,retain,find,editing:path=>!!files.get(path)?.editors.size,stamp:path=>files.get(path)?.version??0};
}
function mgReadingHotIndex(mirror){
  const {state,field}=mirror, doc=state.doc;
  if(field?.phase!=="ready")return null;
  const ranges=new Map();
  return {
    doc, count:doc.lines,
    line(n){return doc.line(n+1).text;},
    from(n){return doc.line(n+1).from;},
    end(n){const p=doc.line(n+1);return p.to+(p.number<doc.lines?1:0);},
    range(s,e){
      const from=this.from(s),to=this.end(e);
      let result=null;
      field.set.between(from,to,(a,b,id)=>{
        if(a>from||b<to)return;
        let known=ranges.get(id.id);
        if(!known){
          let l=doc.lineAt(a).number-1, h=doc.lineAt(b-1).number-1;
          const open=l-1,close=h+1;
          let k=0;
          for(;l<=h&&k<64&&!this.line(l).trim();l++,k++);
          for(;h>=l&&k<64&&!this.line(h).trim();h--,k++);
          if(k>=64)return;
          known={id:id.id,kind:id.kind,a:l,b:h,open,close};ranges.set(id.id,known);
        }
        if(known.a<=s&&known.b>=e)result=known;
      });
      return result;
    },
    empty(s,e){
      if(e-s>128)return false;
      for(let i=s;i<e;i++)if(this.line(i).trim())return false;
      return true;
    }
  };
}

const MGR_MAX_PARTS = 2048;
const MGR_FRAME = "mg-reading-range-frame";

function mgReadingIndex(text) {
  if(typeof text!=="string" || text.length>MAX_DOC_CHARS) return null;
  const lines=text.split(/\r\n?|\n/);
  if(lines.length>MAX_DOC_LINES) return null;
  const offsets=new Uint32Array(lines.length+1), prefix=new Uint32Array(lines.length+1);
  for(let i=0;i<lines.length;i++){
    offsets[i+1]=offsets[i]+lines[i].length+1;
    prefix[i+1]=prefix[i]+(/\S/.test(lines[i])?1:0);
  }
  const range=scanMathRanges({lines:lines.length,length:offsets[lines.length],iterLines:()=>lines});
  const ranges=[];
  for(const p of range.ranges){
    let a=p.startLine, b=p.endLine;
    while(a<=b&&!lines[a].trim())a++;
    while(b>=a&&!lines[b].trim())b--;
    // The nonblank content position excludes preceding boundary pairs.
    // It's already available from this pass; never scan prose to find matches.
    if(a<=b)ranges.push({id:p.id,kind:p.data.kind,a,b,open:p.startLine-1,close:p.endLine+1,order:prefix[a]-2*ranges.length});
  }
  return {
    ranges,count:lines.length,line:n=>lines[n],from:n=>offsets[n],end:n=>offsets[n+1],
    empty:(s,e)=>prefix[e]===prefix[s],
    range(s,e){
      let l=0,r=ranges.length;
      while(l<r){const m=(l+r)>>>1;if(ranges[m].b<s)l=m+1;else r=m;}
      const q=ranges[l];
      return q&&s>=q.a&&e<=q.b?q:null;
    }
  };
}

function mgReadingBounds(index,s,e) {
  if(!Number.isSafeInteger(s)||!Number.isSafeInteger(e)||s<0||e<s||e>=index.count)return null;
  // A native section may include either or both boundary comments. Use a
  // cheap prefix check only as a candidate: the verified interval must own
  // that exact boundary. Never parse the v1 payload a second time here.
  let i=0,open=null,close=null;
  while(s<=e&&i<64){
    const row=index.line(s);
    if(row.trim()){if(open!==null||!MATH_RANGE_MARKER.test(row))break;open=s;}
    s++;i++;
  }
  while(e>=s&&i<64){
    const row=index.line(e);
    if(row.trim()){if(close!==null||!row.startsWith("<!-- math-range:end "))break;close=e;}
    e--;i++;
  }
  if(s>e||i>=64)return null;
  const range=index.range(s,e);
  if(!range||open!==null&&open!==range.open||close!==null&&close!==range.close)return null;
  return {s,e,start:index.from(s),end:index.end(e),range};
}

// A fragment rendered by our SourceReader may have the same sourcePath
// as an open note, but it does not share that note's coordinates.
const MG_EXCERPT=".markdown-embed, .markdown-source-view, .popover, .hover-popover, .cm-editor, .mg-reader-modal-hover, .mg-rendered-excerpt, .mg-reader-shell, .mg-source-reader, .mg-modal";
function mgReadingPreviewRoot(el) {
  // These CSS scoping classes only opt into the existing Reading DOM; no private runtime objects.
  if(el.closest(MG_EXCERPT))return null;
  const root=el.closest(".markdown-preview-sizer");
  return root&&root.closest(".markdown-preview-view")?root:null;
}

function mgReadingMappedParts(el,info,ctx,index) {
  const result=[];
  function visit(node,s,e,depth){
    const match=mgReadingBounds(index,s,e);
    if(match){result.push({node,...match});return;}
    if(!depth||node.children.length>24)return;
    // Obsidian often returns an ancestor's interval for a descendant. Only a
    // strict, separately-mapped subinterval can justify splitting an unsafe section.
    const seen=new Set(), sub=[];
    for(const child of node.children){
      if(child.matches(".markdown-embed, .cm-editor"))continue;
      const c=ctx.getSectionInfo(child), a=c?.lineStart, b=c?.lineEnd;
      if(c?.text!==info.text||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||
         a<s||b>e||a>b||(a===s&&b===e))continue;
      if(seen.has(a+":"+b))return; // identical ranges on siblings: unknown association
      seen.add(a+":"+b);sub.push({child,a,b});
    }
    sub.sort((l,r)=>l.a-r.a||l.b-r.b);
    if(sub.some((p,i)=>i&&sub[i-1].b>=p.a))return;
    for(const p of sub)visit(p.child,p.a,p.b,depth-1);
  }
  visit(el,info.lineStart,info.lineEnd,2);
  return result;
}

function mgReadingRuns(parts,index) {
  const sorted=parts.sort((a,b)=>a.s-b.s||b.e-a.e);
  const runs=[];
  for(const part of sorted){
    const last=runs[runs.length-1];
    if(last&&part.range.id===last.range.id&&part.s<=last.e){
      // A contained interval is redundant. A partial overlap contributes a new tail.
      if(part.e>last.e){last.e=part.e;last.nodes.push(part.node);}
      continue;
    }
    if(last&&part.range.id===last.range.id&&index.empty(last.e+1,part.s)){
      last.e=part.e;last.nodes.push(part.node);
    }else runs.push({range:part.range,s:part.s,e:part.e,nodes:[part.node]});
  }
  return runs;
}

// Share the usual one-box layout read that distinguishes a hidden
// fragment from a zero-area native box. For a rare fragmented element,
// preserve engine-native containment (including transformed/empty boxes).
function mgReadingMeasurePart(node) {
  const rects=node.getClientRects();
  return rects.length===0?null:rects.length===1?rects[0]:node.getBoundingClientRect();
}

function newReadingSession(shared){
  // One source authority per open file, regardless of how many preview panes
  // share it. A page owns section coordinates, never a separate disk clock.
  const sources=new Map();
  // The bounded palette belongs to our overlay, never the note or editor.
  // A saved override (or reset) repaints via inheritance, even across windows.
  let palette="";
  function refreshPalette(){
    let next="";
    for(const [key,{color}] of Object.entries({...GRAPH_BUILTIN_KINDS,...plugin.settings.nodeKinds})){
      if(GRAPH_KIND_KEY.test(key)&&GRAPH_COLOR.test(color))next+="--mg-reading-kind-"+key+":"+color+";";
    }
    if(next===palette)return;
    palette=next;
    for(const channel of sources.values())for(const page of channel.pages)
      if(page.anchor)page.anchor.style.cssText=palette;
  }
  refreshPalette();
  function join(page){
    if(page.channel)return page.channel;
    const path=page.path;
    let channel=sources.get(path);
    if(!channel){
      channel={path,pages:new Set(),file:plugin.app.vault.getAbstractFileByPath(path),
        read:null,snapshot:null,structural:false};
      sources.set(path,channel);
    }
    channel.pages.add(page);
    return page.channel=channel;
  }
  function leave(page){
    const channel=page.channel;
    if(!channel||page.observer||page.proposal)return;
    channel.pages.delete(page);page.channel=null;
    // A dormant DOM root with no child is not proof of a source version.
    page.source=null;page.priorSource=null;page.index=null;page.checkedStamp=null;page.rejectedText=null;
    releaseSource(channel);
  }
  function revoke(channel){
    if(!channel.read)return;
    channel.read.release(null);
    channel.read=null;
  }
  function releaseSource(channel){
    if(!channel.pages.size){
      revoke(channel);channel.snapshot=null;
      if(sources.get(channel.path)===channel)sources.delete(channel.path);
    }
  }
  const parents=new WeakMap(), pending=new Map(), mountJobs=new Map();
  // A section may be rendered offscreen long before the host mounts it.
  // Detached elements must not be retained by the plugin or polled each frame.
  const deferred=new WeakMap();
  let live=true;
  // One optional control in the active note's gutter, not a control per
  // range. Never listen on the document, edit the Markdown or intercept text.
  let activeAction=null;
  function syncAction(page){
    const {root}=page;
    const host=plugin.settings.readingDependencyButton===true&&page.layer?.isConnected&&
      root.closest(".markdown-preview-view");
    if(page.action?.host===host)return;
    page.action?.dispose();
    if(!host)return;
    const doc=root.ownerDocument;
    let holder,button,hit=null;
    function hide(){
      if(!hit)return;
      // Removing a focused button can dispatch focusout synchronously.
      hit=null;if(activeAction===action)activeAction=null;
      holder.remove();
    }
    function ready(){
      const view=plugin.app.workspace.activeLeaf?.view,snapshot=page.channel?.snapshot;
      return live&&page.action===action&&parents.get(root)===page&&page.index&&page.channel&&page.layer?.isConnected&&
        !page.quarantine&&!page.proposal&&!page.channel?.read&&!page.channel?.structural&&
        (!snapshot||snapshot.file===page.file&&!changed(snapshot)&&snapshot.text===page.source)&&
        view?.getMode?.()==="preview"&&view.file===page.file&&view.containerEl?.contains(root);
    }
    function open(event){
      if(!hit||event.defaultPrevented||event.button!==0)return;
      const {el,part,epoch}=hit,snapshot=page.channel?.snapshot;
      const current=()=>ready()&&page.epoch===epoch&&page.channel?.snapshot===snapshot&&
        part.node.isConnected&&!part.withdrawn&&
        mgReadingPreviewRoot(part.node)===root&&page.owners.get(el)?.parts.includes(part)&&stillOwned(page,el);
      hide();
      if(current())void plugin.openReadingNodeDependencies(part.range.id,page.path,current,snapshot?null:page.source);
    }
    function enter(event){
      const target=event.target;
      if(event.buttons||event.pointerType==="touch"||doc.getSelection()?.isCollapsed===false||
         !ready()||mgReadingPreviewRoot(target)!==root||target.closest(".mg-overview-surface, .mg-reader-side"))return hide();
      // Between a narrow paragraph and its gutter the pointer can cross
      // bare sizer padding. Only an actual different passage may retarget it.
      if(target===root)return;
      let el=target;
      while(el&&el!==root&&!page.owners.has(el))el=el.parentElement;
      const owner=page.owners.get(el);
      if(!owner?.valid||owner.child?.dead)return hide();
      const part=owner.parts.find(p=>!p.withdrawn&&p.node.contains(target));
      if(!part||!part.node.isConnected)return hide();
      if(hit?.part===part&&hit.epoch===page.epoch)return;
      // Reuse the last paint's measurements in scroll-relative coordinates.
      // Only this fragment needs to have a verified, visible box.
      const g=page.lastPaint?.bounds,b=page.lastPaint?.boxes.get(part.node);
      if(!g||!b||b.width<1||b.height<1)return hide();
      const {rootBox,anchorBox,left,right,sx,sy}=g;
      const end=Math.max(rootBox.right,b.right),start=Math.min(rootBox.left,b.left);
      const x=end+33*sx<=right?end+9*sx:start-33*sx;
      if(x<left||x+24*sx>right)return hide();
      if(!holder){
        holder=doc.createElement("div");holder.className="mg-reading-action";
        button=doc.createElement("button");button.type="button";button.className="mg-reading-dependencies";
        if(typeof setIcon==="function")setIcon(button,"network");else button.textContent="⑂";
        button.onclick=open;holder.appendChild(button);
      }
      if(activeAction!==action)activeAction?.hide();
      activeAction=action;hit={el,part,epoch:page.epoch};
      button.title=graphText(plugin.settings,"readingDependencyOpen");button.setAttribute("aria-label",button.title);
      button.style.left=(x-anchorBox.left)/sx+"px";
      button.style.top=(b.top-anchorBox.top)/sy+"px";
      if(!holder.isConnected)page.anchor.after(holder);
    }
    function exit(event){
      if(event.type==="focusout"?host.contains(event.relatedTarget):button&&doc.activeElement===button)return;
      hide();
    }
    const events=[[root,"pointerover",enter],[root,"focusin",enter],[root,"pointerdown",hide],
      [host,"pointerleave",exit],[host,"focusout",exit]];
    const action=page.action={host,hide,dispose(){
      hide();if(button)button.onclick=null;
      for(const [el,name,fn] of events)el.removeEventListener(name,fn);
      page.action=null;
    }};
    for(const [el,name,fn] of events)el.addEventListener(name,fn);
  }
  // Old and new sizers can briefly share a preview. Only count the
  // anchors owned by this session, not matching elements from the theme.
  const fillClass="mg-reading-fill-active",fills=new WeakMap();
  function syncFill(page){
    const {anchor,fillHost:old,mountHost}=page;
    const fill=plugin.settings.readingRangeFill===false?"off":"on";
    if(anchor&&anchor.dataset.mgFill!==fill)anchor.dataset.mgFill=fill;
    const host=fill==="on"&&mountHost&&mountHost===page.root.parentElement&&
      anchor?.parentElement===mountHost?mountHost:null;
    if(old!==host){
      if(old){
        const count=fills.get(old)-1;
        if(count)fills.set(old,count);
        else{fills.delete(old);old.classList.remove(fillClass);}
      }
      page.fillHost=host;
      if(host)fills.set(host,(fills.get(host)||0)+1);
    }
    if(host&&!host.classList.contains(fillClass))host.classList.add(fillClass);
  }
  function removeInkLayer(page){
    page.anchor?.remove();page.anchor=null;page.layer=null;
    syncFill(page);
  }
  function refreshSettings(){
    refreshPalette();
    for(const channel of sources.values())for(const page of channel.pages){
      if(page.anchor)syncFill(page);
      syncAction(page);
    }
  }
  function resetInk(page) {
    page.action?.dispose();
    const {root,win}=page;
    if(page.raf!==null)win.cancelAnimationFrame(page.raf);
    page.raf=null;page.probes=null;page.lastPaint=null;
    page.observer?.disconnect();page.observer=null;
    page.mounts?.disconnect();page.mounts=null;page.mountHost=null;page.mountCtx=null;
    removeInkLayer(page);
    page.releaseMirror?.();page.releaseMirror=null;
    leave(page);
  }
  function resetEpoch(page) {
    clearProposal(page);resetInk(page);
    for(const owner of page.owners.values())if(owner.child)owner.child.releaseRange=null;
    page.owners.clear();page.tracked.clear();page.totalParts=0;
  }
  function retire(page){
    resetEpoch(page);
    page.negative=null;
    parents.delete(page.root);
  }
  function schedule(page,node=null){
    if(!live||!page.observer||parents.get(page.root)!==page)return;
    // Structural changes, removals and resize notifications win over local probes.
    if(!node)page.probes=null;
    else if(page.lastPaint?.canProbe){
      if(page.raf===null)page.probes=new Set();
      page.probes?.add(node);
    }
    if(page.raf!==null)return;
    page.raf=page.win.requestAnimationFrame(()=>{
      page.raf=null;
      if(!live)return;
      if(!page.root.isConnected){retire(page);return;}
      if(!page.owners.size){if(page.proposal)resetInk(page);else retire(page);return;}
      paint(page);
    });
  }
  function geometry(page){
    const {root,anchor}=page,preview=root.closest(".markdown-preview-view");
    if(!preview||!anchor?.isConnected)return null;
    const rootBox=root.getBoundingClientRect(),anchorBox=anchor.getBoundingClientRect(),viewBox=preview.getBoundingClientRect();
    const sx=anchorBox.width/anchor.offsetWidth,sy=rootBox.height/root.offsetHeight;
    if(!(sx>0&&sy>0&&Number.isFinite(sx)&&Number.isFinite(sy)&&rootBox.height>1))return null;
    const left=viewBox.left+(preview.clientLeft||0)*sx,right=left+preview.clientWidth*sx;
    const leftEdge=Math.max(rootBox.left-8*sx,left);
    const rightEdge=Math.min(rootBox.right+8*sx,right);
    if(rightEdge-leftEdge<2)return null;
    const stamp=[rootBox.left,rootBox.top,rootBox.width,rootBox.height,anchorBox.left,anchorBox.top,
      sx,sy,leftEdge,rightEdge,preview.clientWidth,viewBox.height].join(":");
    return {rootBox,anchorBox,left,right,sx,sy,leftEdge,rightEdge,stamp};
  }
  function paint(page){
    const {root,probes,lastPaint}=page;
    page.probes=null;page.lastPaint=null;
    const parts=[],measurements=new WeakMap();
    if(!page.index||page.proposal?.hot){page.action?.hide();page.layer?.replaceChildren();return;}
    // An intervening wrapper is not a preview. Reacquire only on a
    // regular paint when the sizer has become a direct child again.
    if(page.anchor&&page.mounts&&page.mountHost!==root.parentElement){
      watchHost(page);syncFill(page);
    }
    // The native host may preserve the sizer but replace its siblings.
    if(page.layer&&(!page.layer.isConnected||page.anchor?.parentNode!==root.parentNode)){
      removeInkLayer(page);
    }else if(page.fillHost&&!page.fillHost.classList.contains(fillClass))syncFill(page);
    const layout=probes&&lastPaint?.canProbe?geometry(page):null;
    if(layout&&layout.stamp===lastPaint.bounds.stamp&&root.ownerDocument.fonts?.status!=="loading"){
      let same=true;
      for(const node of page.tracked.keys())if(!root.contains(node)){same=false;break;}
      for(const node of probes){
        if(!same)break;
        const b=mgReadingMeasurePart(node),a=lastPaint.boxes.get(node);
        measurements.set(node,b);
        same=!!(a&&b&&a.left===b.left&&a.top===b.top&&a.right===b.right&&a.bottom===b.bottom);
      }
      if(same){page.lastPaint=lastPaint;return;}
    }
    page.action?.hide();
    for(const entry of page.owners.values())for(const p of entry.parts){
      if(!entry.valid||p.withdrawn||!root.contains(p.node))continue;
      let box=measurements.get(p.node);
      if(box===undefined){box=mgReadingMeasurePart(p.node);measurements.set(p.node,box);}
      if(box)parts.push(p);
    }
    if(!parts.length){page.layer?.replaceChildren();return;}
    if(!page.layer){
      // The decoration's own zero-height sibling supplies positioning. The
      // native sizer and its descendants don't gain a new containing block.
      page.anchor=root.ownerDocument.createElement("div");
      page.anchor.className="mg-reading-range-anchor";
      page.anchor.style.cssText=palette;
      page.anchor.setAttribute("aria-hidden","true");
      page.layer=root.ownerDocument.createElement("div");
      page.layer.className="mg-reading-range-layer";
      page.anchor.appendChild(page.layer);
      root.after(page.anchor);
      // Start after our own insertion; no extra delivery on first paint.
      if(page.mounts&&!page.mountHost)watchHost(page);
      syncFill(page);
    }
    if(plugin.settings.readingDependencyButton===true)syncAction(page);
    const bounds=layout||geometry(page);
    if(!bounds){page.layer.replaceChildren();return;}
    const {rootBox,anchorBox,sx,sy,leftEdge,rightEdge}=bounds;
    const base={left:leftEdge, right:rightEdge, top:rootBox.top};
    const x0=(base.left-anchorBox.left)/sx,y0=(base.top-anchorBox.top)/sy;
    const outlines=[];
    // Source runs don't bridge unmounted or unmapped non-empty source blocks.
    for(const r of mgReadingRuns(parts,page.index)){
      let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;
      for(const node of r.nodes){
        const b=measurements.get(node);
        if(b.width<1||b.height<1)continue;
        top=Math.min(top,b.top);bottom=Math.max(bottom,b.bottom);
        left=Math.min(left,b.left);right=Math.max(right,b.right);
      }
      if(right<=left||bottom<=top)continue;
      left=Math.max(base.left+1*sx,left-7*sx);right=Math.min(base.right-1*sx,right+7*sx);
      if(right<=left)continue;
      outlines.push({
        kind:r.range.kind,
        cls:MGR_FRAME+(r.s===r.range.a?" mg-reading-range-top":"")+
          (r.e===r.range.b?" mg-reading-range-bottom":""),
        x:(left-base.left)/sx,y:(top-base.top)/sy,w:(right-left)/sx,h:(bottom-top)/sy
      });
    }
    // Reuse overlay boxes; never move, clone, or set content of original math/text nodes.
    const layer=page.layer;
    const lBox=[x0,y0,(rightEdge-leftEdge)/sx,rootBox.height/sy].join(":");
    if(page.layer.dataset.mgRect!==lBox){
      page.layer.dataset.mgRect=lBox;
      page.layer.style.cssText="left:"+x0+"px;top:"+y0+"px;width:"+((rightEdge-leftEdge)/sx)+"px;height:"+(rootBox.height/sy)+"px";
    }
    for(let i=0;i<outlines.length;i++){
      const b=outlines[i];
      let el=layer.children[i];
      if(!el){el=root.ownerDocument.createElement("div");layer.appendChild(el);}
      if(el.className!==b.cls)el.className=b.cls;
      const value=b.x+":"+b.y+":"+b.w+":"+b.h;
      if(el.dataset.mgRect!==value||el.dataset.mgKind!==b.kind){
        el.dataset.mgRect=value;
        // Only the canonical, validated kind key may enter a variable name.
        const kind=el.dataset.mgKind=GRAPH_KIND_KEY.test(b.kind)?b.kind:"unknown";
        el.style.cssText="left:"+b.x+"px;top:"+b.y+"px;width:"+b.w+"px;height:"+b.h+"px;"+
          "--mg-reading-range-ink:var(--mg-reading-kind-"+kind+",var(--mg-reading-kind-unknown));";
      }
    }
    while(layer.childElementCount>outlines.length)layer.lastElementChild.remove();
    // Mixed pages still have useful fragment geometry. Only a complete,
    // one-to-one paint may qualify for a local layout probe on the next edit.
    const canProbe=parts.length===page.totalParts&&parts.length===page.owners.size&&
      parts.every(p=>{const b=measurements.get(p.node);return b.width>=1&&b.height>=1;});
    page.lastPaint={bounds,boxes:measurements,canProbe};
  }
  function syncParts(page,oldParts,newParts){
    if(oldParts.length===newParts.length&&oldParts.every((p,i)=>p.node===newParts[i].node))return;
    page.totalParts+=newParts.length-oldParts.length;
    const delta=new Map();
    for(const p of oldParts)delta.set(p.node,(delta.get(p.node)||0)-1);
    for(const p of newParts)delta.set(p.node,(delta.get(p.node)||0)+1);
    for(const [node,change] of delta){
      if(!change)continue;
      const before=page.tracked.get(node)||0,after=before+change;
      if(after>0){
        page.tracked.set(node,after);
        if(!before)page.observer?.observe(node);
      }else if(before){
        page.tracked.delete(node);page.observer?.unobserve(node);
      }
    }
  }
  function remove(page,el,owner){
    if(page.owners.get(el)!==owner)return;
    // Native reuse: an older child may unload after a replacement renderer
    // has already submitted this very same element.
    const proposal=page.proposal;
    if(proposal?.entries.get(el)?.ctx===owner.ctx&&proposal.id===owner.child?.renderer)
      dropSection(page,el);
    if(owner.child)owner.child.releaseRange=null;
    page.owners.delete(el);syncParts(page,owner.parts,[]);
    if(!page.owners.size){
      if(!page.proposal){retire(page);return;}
      const [candidate,entry]=page.proposal.entries.entries().next().value;
      entry.guard=true;hold(page,page.proposal,candidate,entry);
    }
    schedule(page); // batch replacement, no transient rebuild on native redraw
  }

  function refreshOwners(page,next,mirror,el){
    const change=mirror?.prior===page.source&&mirror?.changes;
    // An equal-length inline edit wholly inside this one verified fragment
    // can preserve geometry. Never infer that from string length alone.
    const ownerHere=page.owners.get(el),p=ownerHere?.parts[0];
    let local=false;
    if(page.lastPaint?.canProbe&&ownerHere?.valid&&ownerHere.parts.length===1&&p.node===el&&
       next?.doc&&change&&change.length===change.newLength&&change.iterChangedRanges){
      let n=0;
      change.iterChangedRanges((a,b,c,d)=>{
        local=++n===1&&a===c&&b===d&&b-a<=1024&&p.start<=a&&b<p.end&&
          !/[\r\n]/.test(page.source.slice(a,b))&&next.doc.lineAt(c).number===next.doc.lineAt(d).number;
      });
    }
    for(const owner of page.owners.values()){
      let valid=!!(change&&next?.doc&&owner.valid);
      if(valid){
        for(const part of owner.parts){
          if(change.touchesRange(part.start,part.end-1)){
            valid=false;break; // await a fresh exact host mapping for a changed fragment
          }
        }
      }
      if(valid){
        for(const part of owner.parts){
          const lo=change.mapPos(part.start,1), hi=change.mapPos(part.end,-1);
          const a=next.doc.lineAt(lo).number-1,b=next.doc.lineAt(Math.max(lo,hi-1)).number-1;
          const map=mgReadingBounds(next,a,b);
          if(!map||map.range.id!==part.range.id){valid=false;break;}
          Object.assign(part,map);part.withdrawn=false;
        }
      }
      if(!valid&&owner!==ownerHere)local=false;
      owner.valid=valid;
    }
    return local?ownerHere:null;
  }

  // Keep a bounded proposal while the CM set settles or a disk version
  // catches up. It owns no coordinates: the host must reproduce them.
  function clearProposal(page,keep=false){
    const task=page.proposal;
    if(!task)return;
    page.proposal=null;
    for(const entry of task.entries.values())if(entry.hook)entry.hook.releaseRange=null;
    task.entries.clear();task.previous=null;
    if(!keep)leave(page);
  }
  function dropSection(page,el){
    const task=page.proposal,entry=task?.entries.get(el);
    if(!entry)return;
    if(entry.hook)entry.hook.releaseRange=null;
    task.entries.delete(el);
    if(!task.entries.size||entry.guard)clearProposal(page);
  }
  function hold(page,task,el,entry){
    const owner=page.owners.get(el);
    if(entry.hook||owner&&owner.ctx===entry.ctx&&owner.child?.renderer===task.id)return;
    entry.hook=attachHook(el,entry.ctx,task.id,()=>{
      if(page.proposal===task&&task.entries.get(el)===entry)dropSection(page,el);
    });
  }
  function stage(page,el,ctx,id,info,hot,stamp){
    const channel=join(page);
    let task=page.proposal;
    const replacement=!task||task.id!==id||task.hot!==hot||(!hot&&task.text!==info.text);
    if(replacement){
      // Two proposals can arrive before a single read finishes. Retain at
      // most one alternate renderer until the source proves which is live.
      const previous=task&&!hot&&channel.read?
        {id:task.id,text:task.text,entries:[...task.entries]}:null;
      if(task)clearProposal(page,true);
      task=page.proposal={text:info.text,id,stamp,hot,entries:new Map(),previous,misses:0};
      if(hot)schedule(page);
    }
    task.text=info.text;task.stamp=stamp;
    const owner=page.owners.get(el);
    if(!hot&&owner?.valid&&!stillOwned(page,el)){
      owner.valid=false;schedule(page);
    }
    const prior=task.entries.get(el);
    if(prior?.guard){prior.ctx=ctx;return;}
    if(prior?.ctx!==ctx&&(prior||task.entries.size<MGR_MAX_PARTS)){
      if(prior?.hook)prior.hook.releaseRange=null;
      // One provisional render child covers the initial cold read.
      // Losing its host cancels the batch; no inactive paragraph hook per row.
      const guard=!hot&&!page.owners.size&&!task.entries.size;
      const entry={ctx,hook:null,guard};
      task.entries.set(el,entry);
      if(guard||hot||task.misses||owner&&owner.ctx!==ctx)hold(page,task,el,entry);
    }
    if(!hot&&!channel.read&&(changed(channel.snapshot)||replacement&&page.source!==info.text))verify(channel);
  }
  // An old host callback may target an element which is now owned by a
  // newer renderer. Only preserve it when that owner can still reproduce the
  // exact source AND every mapped part on this same mounted element.
  function stillOwned(page,el){
    const owner=page.owners.get(el);
    if(!owner?.valid||!page.index||page.quarantine||page.proposal?.hot||
       owner.child?.dead||owner.ctx.sourcePath!==page.path||
       (owner.ctx.docId??null)!==owner.child?.renderer)return false;
    try{
      const info=owner.ctx.getSectionInfo(el);
      if(!info||info.text!==page.source)return false;
      const parts=mgReadingMappedParts(el,info,owner.ctx,page.index);
      return parts.length===owner.parts.length&&parts.every((p,i)=>{
        const old=owner.parts[i];
        return p.node===old.node&&p.s===old.s&&p.e===old.e&&p.range.id===old.range.id;
      });
    }catch{return false;}
  }
  function section(page,el,ctx,id){
    if(!live||parents.get(page.root)!==page||!el.isConnected||mgReadingPreviewRoot(el)!==page.root||
       ctx?.sourcePath!==page.path||(ctx.docId??null)!==id)return null;
    try{return ctx.getSectionInfo(el);}catch{return null;}
  }
  function replay(page,proof){
    const task=page.proposal;
    const match=task?.text===proof.text?task:task?.previous?.text===proof.text?task.previous:null;
    const entries=new Map(match?.entries);
    if(task){
      task.previous=null;
      if(match||task.hot)clearProposal(page,true);
      else if(++task.misses>=3){
        clearProposal(page,true);
        if(!visible(page)){retire(page);return;}
      }else for(const [el,e] of task.entries){
        if(!el.isConnected||mgReadingPreviewRoot(el)!==page.root||e.hook?.dead)dropSection(page,el);
        else hold(page,task,el,e);
      }
    }
    // An existing section may be reused without any new callback at all.
    // Only its own live context can supply current section coordinates.
    for(const [el,owner] of page.owners){
      if(entries.has(el)||owner.child?.dead)continue;
      if(page.source!==proof.text||!page.index||!owner.valid||owner.parts.some(p=>p.withdrawn))
        entries.set(el,owner);
    }
    for(const [el,{ctx,hook,child}] of entries){
      if(hook?.dead||child?.dead)continue;
      const info=section(page,el,ctx,child?child.renderer:match?.id);
      if(info?.text===proof.text)process(el,ctx,info,proof);
    }
    leave(page);
  }
  function visible(page){
    for(const owner of page.owners.values())if(owner.valid&&owner.parts.some(p=>!p.withdrawn))return true;
    return false;
  }
  function changed(snapshot){
    const stat=snapshot?.file?.stat;
    return !snapshot||stat?.mtime!==snapshot.mtime||stat?.size!==snapshot.size;
  }
  // One file read and at most one parse across all matching panes. A new
  // save supersedes any in-flight response, including same-stat replacements.
  function verify(channel,expected=null){
    const {path,file}=channel,vault=plugin.app.vault;
    for(const page of channel.pages)if(!page.root.isConnected)retire(page);
    if(!channel.pages.size)return;
    if(!file||file.path!==path||file.extension!=="md"||typeof vault.cachedRead!=="function"||
       vault.getAbstractFileByPath(path)!==file){
      for(const page of channel.pages)retire(page);
      return;
    }
    const ticket={file,mtime:file.stat?.mtime,size:file.stat?.size};
    revoke(channel);
    // Stop waiting when the page closes or a revision supersedes it. Native
    // I/O cannot be cancelled; a settled race breaks its link to our session.
    const delivery=channel.read={};
    const detached=new Promise(resolve=>{delivery.release=resolve;});
    const accept=text=>{
      if(!live||channel.read!==delivery)return;
      revoke(channel);
      if(file.path!==path||vault.getAbstractFileByPath(path)!==file){
        for(const page of channel.pages)retire(page);
        return;
      }
      if(typeof text!=="string"||changed(ticket)||shared.mirror?.editing(path)){
        channel.snapshot=null;
        for(const page of channel.pages)if(!page.proposal?.hot)clearProposal(page);
        return;
      }
      // A closing editor can be ahead of disk. Never revive a withdrawn
      // section from the old file while the actual save is still pending.
      if(expected&&(expected.length!==text.length||!mgTextEqualsString(expected,text))){
        for(const page of channel.pages)if(page.proposal)
          for(const [el,entry] of page.proposal.entries)hold(page,page.proposal,el,entry);
        return;
      }
      const pages=[...channel.pages];
      if(!pages.length)return;
      const prior=channel.snapshot;
      const index=prior?.text===text?prior.index:text.includes("<!-- math-range:start ")?mgReadingIndex(text):null;
      channel.snapshot={...ticket,text,index};
      channel.structural=false;
      let present;
      for(const page of pages){
        if(!page.root.isConnected){retire(page);continue;}
        page.file=file;
        if(page.index&&page.source!==text){
          present??=new Map(index?.ranges.map(r=>[r.id,r]));
          // A range can be moved to a different paragraph without changing
          // its ID or its line count. Do not leave the old paragraph framed.
          const decided=new Map();
          suppress(page,r=>{
            if(decided.has(r.id))return decided.get(r.id);
            const n=present.get(r.id);
            // Keep the original paragraph when only the boundaries of a
            // preceding sibling were removed. Identical repeated sentences
            // at a different position are not a valid mapping.
            let differs=!n||r.b-r.a!==n.b-n.a||
              (r.order!==undefined?r.order!==n.order:r.a!==n.a&&page.index.count-r.b!==index.count-n.b);
            for(let i=0;!differs&&i<=r.b-r.a;i++)
              differs=page.index.line(r.a+i)!==index.line(n.a+i);
            decided.set(r.id,differs);
            return differs;
          });
        }
        replay(page,channel.snapshot);
      }
    };
    Promise.resolve().then(()=>channel.read===delivery
      ?Promise.race([vault.cachedRead(file),detached]):null
    ).then(accept,()=>accept(null));
  }
  function vaultChanged(paths){
    if(!live||!paths||!sources.size)return;
    for(const path of paths){
      const channel=sources.get(path);
      if(!channel)continue;
      if(shared.mirror?.editing(path)){channel.snapshot=null;continue;}
      if([...channel.pages].some(p=>p.proposal||p.owners.size))verify(channel);
    }
  }
  function settled(path,closing=false,field=null,doc=null){
    if(!live)return;
    const channel=sources.get(path);
    if(!channel)return;
    const affected=channel.structural||[...channel.pages].some(page=>page.proposal?.hot);
    if(!affected)return;
    if(closing&&!shared.mirror?.editing(path)){
      verify(channel,doc);
      return;
    }
    if(field?.phase!=="ready")return;
    const present=new Set();
    field.set.between(0,MAX_DOC_CHARS,(_a,_b,v)=>{present.add(v.id);});
    let proof;
    for(const page of [...channel.pages]){
      if(!page.root.isConnected){retire(page);continue;}
      if(page.index)suppress(page,r=>!present.has(r.id));
      if(!proof){
        const texts=new Set([page.proposal?.text,page.source]);
        for(const [el,owner] of page.owners){
          if(owner.child?.dead)continue;
          const info=section(page,el,owner.ctx,owner.child?.renderer);
          if(info){texts.add(info.text);break;}
        }
        for(const text of texts){
          if(typeof text!=="string")continue;
          const mirror=shared.mirror?.find(path,text,page.source);
          if(mirror?.field?.phase==="ready"){proof={text,mirror,index:mgReadingHotIndex(mirror)};break;}
        }
      }
      if(proof)replay(page,proof);
      else if(page.proposal?.hot)clearProposal(page);
    }
    // If the renderer had no current section when CM settled, retain
    // the transition through teardown so that disk can authorize it.
    channel.structural=!proof;
  }
  // Undoing a mark removes only comments. Native Reading may reuse the
  // whole rendered paragraph without sending any replacement callback.
  // Retire that ink from the editor's accumulated map, not from docId or
  // line count. Other frame IDs keep their verified geometry and owners.
  function suppress(page,missing){
    let changed=false;
    for(const owner of page.owners.values()){
      if(!owner.valid)continue;
      for(const p of owner.parts){
        if(p.withdrawn||!missing(p.range))continue;
        changed=p.withdrawn=true;
      }
    }
    if(changed)schedule(page);
  }
  function structural(item,update){
    const channel=sources.get(item.group.path);
    if(!live||!channel)return;
    channel.structural=true;revoke(channel);channel.snapshot=null;
    const {startState,state,changes}=update,before=index.revision(startState);
    const doc=startState.doc,next=state.doc;
    const missing=new Set();
    // Different reading panes can be several versions apart. Locate the
    // actual old boundary in CM, not by looking up a line in the slower
    // pane. Only IDs already validated by the editor can retire other ink.
    function cut(row,id,open,map){
      if(!map.touchesRange(row.from,row.to))return;
      const current=next.lineAt(map.mapPos(row.to,-1)).text;
      if(open?MATH_RANGE_MARKER.exec(current)?.[1]!==id:!current.startsWith("<!-- math-range:end "+id+" "))missing.add(id);
    }
    if(before?.phase==="ready"){
      changes.iterChangedRanges((a,b)=>{
        const lo=Math.max(0,doc.lineAt(a).from-1),hi=Math.min(doc.length,doc.lineAt(b).to+2);
        before.set.between(lo,hi,(start,end,value)=>{
          cut(doc.lineAt(start-1),value.id,true,changes);
          cut(doc.lineAt(end),value.id,false,changes);
        });
      });
    }else if(item.pending){
      // More than one structural edit before settle: the live RangeSet
      // may already be stale. Use only an owner with a proven change map.
      let marker=false;
      changes.iterChangedRanges((a,b)=>{
        const row=doc.lineAt(a);
        if(b>row.to||row.text.startsWith("<!-- math-range:"))marker=true;
      });
      if(!marker)return;
      const seen=new Set();
      for(const page of channel.pages){
        if(!page.index||page.source!==item.basis)continue;
        for(const owner of page.owners.values())for(const {range:r} of owner.parts){
          if(seen.has(r.id))continue;
          seen.add(r.id);
          for(const n of [r.open,r.close]){
            const from=page.index.from(n);
            cut({from,to:from+page.index.line(n).length},r.id,n===r.open,item.pending);
          }
        }
      }
    }
    if(missing.size)for(const page of channel.pages)
      if(page.index)suppress(page,r=>missing.has(r.id));
  }
  function watchHost(page){
    const {root,mounts}=page;
    const host=root.parentElement;
    // Rebind the same observer if the live sizer moves to a new preview.
    if(page.mountHost){
      mounts.disconnect();
      mounts.observe(root,{childList:true});
      // An unchanged geometry probe may skip the normal paint-time binding.
      if(page.action){
        if(page.anchor?.parentElement===host)syncAction(page);
        else page.action.dispose();
      }
    }
    page.mountHost=host?.classList.contains("markdown-preview-view")?host:null;
    if(page.mountHost)mounts.observe(page.mountHost,{childList:true});
  }
  function watchMounts(page){
    if(page.mounts||typeof page.win.MutationObserver!=="function")return;
    const {root}=page;
    const observer=new page.win.MutationObserver(records=>{
      if(!live||page.mounts!==observer||parents.get(root)!==page)return;
      // The host may temporarily park the sizer in a fragment. A sibling
      // change alone must not retire its section owners or cancel a remount.
      if(!root.isConnected&&records.some(r=>r.target===root)){retire(page);return;}
      if(page.mountHost&&root.isConnected&&page.mountHost!==root.parentElement){
        watchHost(page);
        if(page.anchor&&page.anchor.parentElement!==root.parentElement)removeInkLayer(page);
        else syncFill(page);
      }
      // A host may remove only the ink sibling, without reprocessing a
      // single section. Release isolation before paint, without repainting.
      for(const record of records){
        if(record.target!==root){
          const {anchor}=page;
          if(record.target===page.mountHost&&anchor&&
             (Array.prototype.includes.call(record.removedNodes,anchor)||Array.prototype.includes.call(record.addedNodes,anchor)||
              Array.prototype.includes.call(record.removedNodes,root)||Array.prototype.includes.call(record.addedNodes,root))){
            if(!anchor.isConnected||!root.isConnected)page.action?.hide();
            syncFill(page);
          }
          continue;
        }
        for(const node of record.addedNodes){
          if(node.nodeType!==1||node.parentNode!==root||page.owners.has(node))continue;
          const ctx=deferred.get(node)||page.mountCtx;
          if(!ctx||ctx.sourcePath!==page.path||(typeof ctx.docId==="string"?ctx.docId:null)!==page.docId)continue;
          // A recycled native element is not evidence of a valid mapping.
          // Resolve it against the same verified source before admitting it.
          let info;
          try{info=ctx.getSectionInfo(node);}catch{continue;}
          if(!info||info.text!==page.source||page.quarantine)continue;
          pending.delete(node);deferred.delete(node);
          process(node,ctx,info);
        }
      }
    });
    observer.observe(root,{childList:true});
    page.mounts=observer;
  }
  function process(el,ctx,mapped,proof=null){
    if(!live||!el||typeof ctx?.getSectionInfo!=="function"||typeof ctx.addChild!=="function")return;
    const root=mgReadingPreviewRoot(el);
    if(!root||!el.isConnected)return false;
    const win=root.ownerDocument.defaultView;
    if(!win?.requestAnimationFrame||typeof win.ResizeObserver!=="function")return;
    let page=parents.get(root);
    const abandon=()=>{
      if(!page)return;
      // A null callback from a different renderer has no authority over
      // another child's still-pending, independently verified proposal.
      const waiting=page.proposal?.entries.get(el);
      if(waiting&&waiting.ctx!==ctx)return;
      dropSection(page,el);
      const owner=page.owners.get(el);
      if(owner&&!stillOwned(page,el))remove(page,el,owner);
    };
    let info=mapped;
    if(!info)try{info=ctx.getSectionInfo(el);}catch{info=null;}
    if(!info&&page){
      if(stillOwned(page,el))return;
      const owner=page.owners.get(el);
      if(owner&&owner.ctx===ctx&&page.path===ctx.sourcePath&&!owner.child?.dead){
        // Section data can be temporarily unavailable. Withdraw its ink,
        // but let the native child supply a fresh mapping on the next proof.
        owner.valid=false;schedule(page);return;
      }
    }
    if(!info||typeof info.text!=="string"||!Number.isSafeInteger(info.lineStart)||!Number.isSafeInteger(info.lineEnd)
       ||info.lineStart<0||info.lineEnd<info.lineStart){abandon();return;}
    if(!page){
      page={root,win,path:null,docId:null,epoch:0,retired:[],source:null,priorSource:null,channel:null,proposal:null,index:null,owners:new Map(),tracked:new Map(),totalParts:0,observer:null,raf:null,anchor:null,layer:null,releaseMirror:null,checkedStamp:null,rejectedText:null,quarantine:false,negative:null};
      parents.set(root,page);
    }
    const path=ctx.sourcePath;
    if(typeof path!=="string"||!path.endsWith(".md")){abandon();return;}
    const id=typeof ctx.docId==="string"?ctx.docId:null;
    if(!proof&&page.file&&page.path===path&&
       !shared.mirror?.editing(path)&&plugin.app.vault.getAbstractFileByPath(path)!==page.file){
      retire(page);return process(el,ctx,info);
    }
    if(page.path!==path){
      resetEpoch(page);page.path=path;page.docId=id;page.file=null;page.retired.length=0;
      page.source=null;page.priorSource=null;page.index=null;page.checkedStamp=null;
      page.negative=null;page.rejectedText=null;page.quarantine=false;
    } else if(page.docId!==id){
      // An old ID alone cannot rule out a fresh, byte-verified Undo.
      if(id&&page.retired.includes(id)&&info.text===page.source&&stillOwned(page,el))return;
      if(page.source===null)page.docId=id;
      // A different docId on live content is only a proposal. It cannot retire
      // the current verified renderer until a differing raw source is proved.
    }
    const channel=page.channel??sources.get(path),proposal=page.proposal,editing=shared.mirror?.editing(path);
    // A later pane of the same active file can use this exact checked version.
    if(!proof&&!editing&&(!page.channel||page.source!==info.text)&&!channel?.read&&!channel?.structural&&channel?.snapshot?.text===info.text&&
       !changed(channel.snapshot)&&plugin.app.vault.getAbstractFileByPath(path)===channel.file)
      proof=channel.snapshot;
    if(page.negative===info.text&&!page.index&&!proposal)return;
    if(page.source===null&&!page.index&&proposal?.text!==info.text&&!proof){
      if(info.text.length>MAX_DOC_CHARS||!info.text.includes("<!-- math-range:start ")||!info.text.includes("<!-- math-range:end ")){
        page.negative=info.text;
        return; // normal Markdown: no extra I/O, parse or editor subscription
      }
    }
    let ticket=null,edited=null;
    const stamp=shared.mirror?.stamp(path)??0;
    const unchecked=!proof&&(editing?channel?.structural||page.checkedStamp!==stamp:
      channel?.read||channel?.structural||channel?.snapshot&&channel.snapshot.text!==info.text);
    if(info.text!==page.source||!page.index||page.quarantine||proposal?.hot||unchecked){
      if(!proof&&proposal?.hot&&proposal.text===info.text&&proposal.id===id&&proposal.stamp===stamp){
        stage(page,el,ctx,id,info,true,stamp);return;
      }
      if(!proof&&editing&&page.checkedStamp===stamp&&page.rejectedText===info.text)return;
      const mirror=proof?.mirror??(editing?shared.mirror.find(path,info.text,page.source):null);
      if(mirror?.stale){stage(page,el,ctx,id,info,true,stamp);return;}
      if(!mirror&&!proof&&(!editing||page.source===null)){
        if(info.text.length<=MAX_DOC_CHARS)stage(page,el,ctx,id,info,false,stamp);
        return;
      }
      if(!mirror&&editing){
        if(page.proposal?.hot||info.text===page.priorSource||info.text===page.source)return;
        if(stillOwned(page,el)&&shared.mirror.find(path,page.source,page.source)?.field?.phase==="ready")return;
      }
      if(mirror&&channel)channel.snapshot=null;
      if(mirror&&page.proposal)clearProposal(page);
      ticket=mirror?.ticket;
      page.checkedStamp=stamp;
      const cold=proof&&!editing;
      const next=proof?.index??(mirror?mgReadingHotIndex(mirror):null);
      if(!mirror&&!cold){
        if(page.source!==null){
          if(page.docId!==id){
            // An unproven foreign renderer must not invalidate a live verified
            // epoch. Its own reused fragment, if any, is the only thing we can drop.
            abandon();if(page.owners.size)schedule(page);return;
          }
          // Unknown external edits invalidate existing ink, but unknown/late
          // callbacks cannot replace the last verified source or renderer ID.
          page.rejectedText=info.text;page.quarantine=true;
          for(const owner of page.owners.values())owner.valid=false;
          if(page.owners.size)schedule(page);
        }
        return;
      }
      if(next&&info.lineEnd>=next.count){abandon();return;}
      if(info.text!==page.source){
        edited=refreshOwners(page,next,mirror,page.docId===id&&!page.quarantine?el:null);
        page.priorSource=page.source;page.epoch++;
        if(page.docId!==id){
          if(page.docId){page.retired.push(page.docId);if(page.retired.length>4)page.retired.shift();}
          page.docId=id;
        }
      }
      page.source=info.text;page.index=next;page.negative=next?null:info.text;
      page.quarantine=false;page.rejectedText=null;
      if(page.owners.size&&!edited)schedule(page);
    }
    if(!page.index)return;
    if(id!==page.docId&&proof)page.docId=id;
    if(id===page.docId)page.mountCtx=ctx;
    const parts=mgReadingMappedParts(el,info,ctx,page.index);
    const prev=page.owners.get(el);
    // A formerly marked native paragraph can remain mounted through Undo.
    // Keep only its live child/ctx (no obsolete coordinates) for Redo.
    if(!parts.length&&!prev)return;
    if(!prev&&page.owners.size>=MGR_MAX_PARTS||page.totalParts-(prev?.parts.length||0)+parts.length>MGR_MAX_PARTS){
      if(prev)remove(page,el,prev);
      return;
    }
    const owner=prev||{parts:[],valid:true};
    join(page);
    page.file=page.channel.file;
    if(!page.releaseMirror&&shared.mirror)page.releaseMirror=shared.mirror.retain(path,page.source,ticket);
    page.checkedStamp=shared.mirror?.stamp(path)??0;
    if(!page.observer){
      page.observer=new win.ResizeObserver(()=>schedule(page));
      page.observer.observe(root);
      watchMounts(page);
    }
    const a=owner.parts[0],b=parts[0];
    const probe=prev&&(prev.valid||edited===prev)&&page.docId===id&&parts.length===1&&
      owner.parts.length===1&&a.node===el&&b.node===el&&a.start===b.start&&a.end===b.end&&
      a.s===b.s&&a.e===b.e&&a.range.id===b.range.id&&a.range.kind===b.range.kind&&a.range.a===b.range.a&&a.range.b===b.range.b;
    syncParts(page,owner.parts,parts);
    owner.parts=parts;owner.valid=parts.length>0;
    page.owners.set(el,owner);
    // Repeated calls may provide a new context wrapper for the same live
    // section. Don't add an inert render child on each identical replay.
    const replaced=owner.epoch!==page.epoch&&owner.ctx!==ctx;
    owner.epoch=page.epoch;owner.ctx=ctx;
    if(replaced||owner.child?.renderer!==id){
      if(owner.child)owner.child.releaseRange=null;
      owner.child=attachHook(el,ctx,id,()=>remove(page,el,owner));
    }
    schedule(page,probe?el:null);
    return true;
  }
  function attachHook(el,ctx,id,release){
    // Reuse the otherwise empty lifecycle hook only in the same host renderer.
    let byElement=hooks.get(ctx);
    if(!byElement){byElement=new WeakMap();hooks.set(ctx,byElement);}
    let hook=byElement.get(el);
    const attach=!hook||hook.dead||hook.releaseRange||hook.renderer!==id;
    if(attach)hook=new ReadingOwner(el);
    hook.renderer=id;hook.releaseRange=release;
    if(attach){
      try{ctx.addChild(hook);byElement.set(el,hook);}
      catch{hook.releaseRange=null;release();return null;}
    }
    return hook;
  }
  function accept(el,ctx){
    if(!live||!el?.closest||el.closest(MG_EXCERPT))return;
    // A postprocessor can outlive its child and the whole native page. An
    // actually remounted element may enter again, but don't queue detached
    // work for an already unloaded section.
    if(!el.isConnected&&unloaded.has(el))return;
    if(el.isConnected){unloaded.delete(el);pending.delete(el);deferred.delete(el);}
    if(process(el,ctx)!==false||el?.isConnected||!live)return;
    deferred.set(el,ctx);
    if(pending.size>=MGR_MAX_PARTS)return;
    // One deferred batch per host window for sections inserted after processing.
    const win=el.ownerDocument.defaultView;
    if(!win?.requestAnimationFrame)return;
    pending.set(el,{win,ctx});
    if(!mountJobs.has(win)){
      mountJobs.set(win,win.requestAnimationFrame(()=>{
        mountJobs.delete(win);
        for(const [node,item] of pending){
          if(item.win!==win)continue;
          pending.delete(node);
          if(live&&node.isConnected){deferred.delete(node);process(node,item.ctx);}
        }
      }));
    }
  }
  function dispose(){
    if(!live)return;
    live=false;
    for(const [win,key] of mountJobs)win.cancelAnimationFrame(key);
    mountJobs.clear();pending.clear();
    for(const channel of sources.values())for(const page of channel.pages)retire(page);
  }
  // Reuse only an already verified and mounted first fragment of this frame
  // in this MarkdownView. Never seek by visible text or poll a virtual page.
  function reveal(container,path,id,text,line){
    if(!live||!container)return false;
    for(const page of sources.get(path)?.pages??[]){
      if(page.path!==path||!container.contains(page.root)||!page.index||
         page.proposal?.hot||page.quarantine||page.channel?.read||page.source!==text||parents.get(page.root)!==page)continue;
      for(const owner of page.owners.values())if(owner.valid){
        for(const part of owner.parts){
          const el=part.node;
          if(part.withdrawn||part.range.id!==id||part.s!==line||part.range.a!==line)continue;
          const snapshot=page.channel?.snapshot;
          if(snapshot&&snapshot.text!==text&&snapshot.index?.range(line,line)?.id!==id)continue;
          if(el.isConnected&&
             mgReadingPreviewRoot(el)===page.root&&el.getClientRects().length&&el.scrollIntoView){
            el.scrollIntoView({block:"center",inline:"nearest"});
            return true;
          }
        }
      }
    }
    return false;
  }
  return {accept,settled,structural,vaultChanged,reveal,refreshSettings,dispose};
}

const {MarkdownRenderChild,editorInfoField,editorLivePreviewField,setIcon}=require("obsidian");
const canRead=typeof MarkdownRenderChild==="function"&&typeof plugin.registerMarkdownPostProcessor==="function";
// The host owns each render child. A detached hook must not hold a prior
// session, source, owner, context or observer; never retarget it across hosts.
const hooks=new WeakMap(),unloaded=new WeakSet();
const ReadingOwner=canRead?class extends MarkdownRenderChild{
  onunload(){
    this.dead=true;
    if(this.containerEl)unloaded.add(this.containerEl);
    const release=this.releaseRange;this.releaseRange=null;release?.();
  }
}:null;
const shared={mirror:null};
const editors=new Set();
let session=null,index=null,disposed=false;
function reading(enabled){
  if(disposed||!canRead)return;
  if(!!session===enabled){session?.refreshSettings();return;}
  if(enabled){
    if(index){
      shared.mirror=mgReadingMirror(index,editorInfoField);
      for(const item of editors)item.mirror=shared.mirror.attach(item.editor);
    }
    session=newReadingSession(shared);
  }else{
    const old=session;session=null;
    old.dispose();
    for(const item of editors){item.mirror?.destroy();item.mirror=null;}
    shared.mirror=null;
  }
}
function attachEditor(){
  if(typeof plugin.registerEditorExtension!=="function"||!editorInfoField)return;
  let state,view,language;
  try{state=require("@codemirror/state");view=require("@codemirror/view");}
  catch{return;}
  try{language=require("@codemirror/language");}catch{language=null;}
  if(!state.StateField?.define||!state.StateEffect?.define||!state.RangeValue||
     !state.RangeSet?.of||!view.ViewPlugin?.fromClass||
     typeof view.layer!=="function"||typeof view.RectangleMarker!=="function")return;
  index=createMathRangeExtension(state);
  const outline=mgCreateMathRangeBoxLayer({
    layer:view.layer,RectangleMarker:view.RectangleMarker,
    rangesBetween:index.rangesBetween,revision:index.revision,
    foldedRanges:language?.foldedRanges,editorInfoField,livePreviewField:editorLivePreviewField
  });
  if(!outline){index=null;return;}
  const settle=view.ViewPlugin.fromClass(class{
    constructor(editor){
      if(disposed)return;
      this.editor=editor;this.pending=null;this.mirror=shared.mirror?.attach(editor);
      editors.add(this);this.schedule();
    }
    schedule(){
      if(this.pending!=null){clearTimeout(this.pending);this.pending=null;}
      if(disposed||!this.editor||index.status(this.editor.state)?.phase!=="stale")return;
      this.pending=setTimeout(()=>{
        this.pending=null;
        if(!disposed&&this.editor&&index.status(this.editor.state)?.phase==="stale"){
          const path=this.editor.state.field(editorInfoField,false)?.file?.path;
          this.editor.dispatch({effects:index.rebuildEffect.of(null)});
          if(path)session?.settled(path,false,index.revision(this.editor.state));
        }
      },350);
    }
    update(update){
      const changed=this.mirror?.update(update);
      if(changed)session?.structural(changed,update);
      if(update.docChanged)this.schedule();
    }
    destroy(){
      if(this.pending!=null)clearTimeout(this.pending);
      const path=this.editor?.state.field(editorInfoField,false)?.file?.path;
      const doc=this.editor?.state.doc;
      this.pending=null;this.editor=null;this.mirror?.destroy();this.mirror=null;
      if(path)session?.settled(path,true,null,doc);
      editors.delete(this);
    }
  });
  plugin.registerEditorExtension([index.extension,settle,outline]);
}
function dispose(){
  if(disposed)return;
  reading(false);disposed=true;
  for(const editor of editors)editor.destroy();
  if(plugin.rangeFrames===controller)plugin.rangeFrames=null;
}
const controller={get enabled(){return !!session;},get index(){return index;},reading,
  vaultChanged(paths){session?.vaultChanged(paths);},
  reveal(...args){return session?.reveal(...args)??false;}};
plugin.register(dispose);
try{
  attachEditor();
  // Exactly one host registration. A stopped session no longer owns a single
  // page, mirror, deferred mount, observer, or in-flight verification ticket.
  if(canRead)plugin.registerMarkdownPostProcessor((el,ctx)=>session?.accept(el,ctx),1000);
  reading(plugin.settings.readingFrames!==false);
  return controller;
}catch(error){dispose();throw error;}
}

