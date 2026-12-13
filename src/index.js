const MGIndex={
...(()=>{const module={exports:{}};
"use strict";

/**
 * Single, synchronous, versioned commit point for the block index.
 * The public Map/Set collections are live, not historic snapshots. A caller awaiting
 * I/O must recheck generation; consumers must not mutate index values themselves.
 * Files are losslessly reconciled from scan(), or patched by exact old/new records.
 * No chapter ownership, raw note text, DOM, or derived chapter edges are retained here.
 */
function createGraphCore({scan,settings,duplicateMessage=id=>"Duplicate node ID: "+id,onError=()=>{}}={}) {
  const nodes=new Map(),duplicates=new Set(),tags=new Map(),usedBy=new Map();
  const papers=new Map(),crossByPaper=new Map(),relatedBy=new Map();
  const records=new Map(),claims=new Map(),issues=new Map(),listeners=new Set();
  const crossSlots=new Map(),relatedSlots=new Map();
  let generation=0,locked=false,closed=false;
  const index={nodes,duplicates,errors:[],tags,usedBy,papers,crossByPaper,relatedBy,settings,generation,nodeRevision:0};
  const sameList=(a,b,eq=(x,y)=>x===y)=>a.length===b.length&&a.every((x,i)=>eq(x,b[i]));
  const sameRel=(x,y)=>x.id===y.id&&x.kind===y.kind;
  function same(a,b){
    return a===b||!!a&&!!b&&a.id===b.id&&a.path===b.path&&a.paper===b.paper&&a.heading===b.heading&&
      a.title===b.title&&a.kind===b.kind&&a.anchor===b.anchor&&a.remark===b.remark&&
      sameList(a.deps,b.deps)&&sameList(a.tags,b.tags)&&sameList(a.related,b.related,sameRel);
  }
  function requireState(condition,code){if(!condition)throw Error(code);}
  const validId=id=>typeof id==="string"&&/^[A-Za-z][A-Za-z0-9._-]*$/.test(id);
  function verified(n,path){
    requireState(n&&validId(n.id)&&n.path===path&&typeof n.title==="string"&&typeof n.paper==="string"&&
      typeof n.heading==="string"&&Array.isArray(n.deps)&&n.deps.every(validId)&&
      Array.isArray(n.tags)&&n.tags.every(tag=>typeof tag==="string")&&
      Array.isArray(n.related)&&n.related.every(r=>r&&validId(r.id)&&
        ["method","example","related","note"].includes(r.kind))&&
      (n.kind===undefined||typeof n.kind==="string"&&/^[a-z][a-z0-9-]{0,31}$/.test(n.kind))&&
      (n.anchor===undefined||typeof n.anchor==="string"&&/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/.test(n.anchor))&&
      (n.remark===undefined||typeof n.remark==="string"),"INVALID_NODE");
    requireState(new Set([...n.deps,...n.related.map(r=>r.id)]).size===n.deps.length+n.related.length,"CONFLICTING_EDGE");
    return Object.freeze({...n,deps:Object.freeze([...n.deps]),tags:Object.freeze([...n.tags]),
      related:Object.freeze(n.related.map(r=>Object.freeze({...r})))});
  }
  function stage(file,seen,touched){
    const {path}=file;
    requireState(typeof path==="string"&&path&&!seen.has(path),"DUPLICATE_OR_INVALID_PATH");seen.add(path);
    const fields=["text","parsed","deleted","edits"].filter(k=>Object.hasOwn(file,k));
    requireState(fields.length===1,"INVALID_OPERATION");
    const prev=records.get(path),patch=new Map();
    let errors;
    if(fields[0]==="edits"){
      requireState(prev&&!prev.errors.length&&Array.isArray(file.edits),"NEED_RECONCILIATION");
      errors=prev.errors;
      for(const edit of file.edits){
        const {id,before,after}=edit,existing=prev.byId.get(id)||[];
        requireState(validId(id)&&!patch.has(id)&&existing.length<=1&&
          Object.hasOwn(edit,"before")&&Object.hasOwn(edit,"after")&&
          (before===null?!existing.length:before&&before.id===id&&same(existing[0],before)),"STALE_RECORD");
        requireState(after===null||after&&after.id===id,"INVALID_EDIT");
        patch.set(id,after===null?[]:[verified(after,path)]);
      }
    }else{
      if(fields[0]==="deleted")requireState(file.deleted===true,"INVALID_DELETE");
      if(fields[0]==="text")requireState(typeof file.text==="string"&&typeof scan==="function","INVALID_TEXT");
      const parsed=file.deleted?{nodes:[],errors:[]}:fields[0]==="parsed"?file.parsed:scan(file.text,path,index.settings);
      requireState(parsed&&Array.isArray(parsed.nodes)&&Array.isArray(parsed.errors)&&
        parsed.errors.every(msg=>typeof msg==="string"),"INVALID_PARSE");
      errors=parsed.errors.slice();
      if(prev)for(const id of prev.byId.keys())patch.set(id,[]);
      for(const raw of parsed.nodes){
        const n=verified(raw,path);
        if(!patch.has(n.id))patch.set(n.id,[]);
        patch.get(n.id).push(n);
      }
    }
    for(const [id,list] of patch){
      if(sameList(prev?.byId.get(id)||[],list,same))patch.delete(id);else touched.add(id);
    }
    return {path,patch,errors,prev,drop:file.deleted===true};
  }
  function addTo(map,key,id){let set=map.get(key);if(!set)map.set(key,set=new Set());set.add(id);}
  function removeFrom(map,key,id){const set=map.get(key);if(set?.delete(id)&&!set.size)map.delete(key);}
  // Keep the legacy arrays for graph/API readers and a slot per entry for O(1) detach.
  function editList(map,slots,group,key,value){
    let list=map.get(group),pos=slots.get(group);
    if(value){
      if(!list){map.set(group,list=[]);slots.set(group,pos=new Map());}
      if(!pos.has(key)){pos.set(key,list.length);list.push(value);}
      return;
    }
    if(!pos?.has(key))return;
    const i=pos.get(key),last=list.pop();pos.delete(key);
    if(i<list.length){
      list[i]=last;
      pos.set(map===relatedBy?last.source:edgeKey(last.source,last.target,last.kind||"proof"),i);
    }
    if(!list.length){map.delete(group);slots.delete(group);}
  }
  function reverse(n,add){
    const act=add?addTo:removeFrom;
    if(n.paper)act(papers,n.paper,n.id);
    for(const tag of n.tags)act(tags,tag,n.id);
    // Keep references even when a target is missing/duplicated. Restoring its ID
    // must repair all incoming links without parsing any other note.
    for(const id of n.deps)act(usedBy,id,n.id);
    for(const r of n.related)editList(relatedBy,relatedSlots,r.id,n.id,
      add?{source:n.id,target:r.id,kind:r.kind}:null);
  }
  const edgeKey=(source,target,kind)=>JSON.stringify([kind,source,target]);
  function edge(source,target,kind){return {key:edgeKey(source,target,kind),source,target,kind,aux:kind!=="proof"};}
  function* outgoing(n){
    if(!n)return;
    for(const id of n.deps)if(nodes.has(id))yield edge(n.id,id,"proof");
    for(const r of n.related)if(nodes.has(r.id))yield edge(n.id,r.id,r.kind);
  }
  function* edges(){for(const n of nodes.values())yield* outgoing(n);}
  function* incident(id){
    if(!nodes.has(id))return;
    yield* outgoing(nodes.get(id));
    for(const source of usedBy.get(id)||[])if(source!==id)yield edge(source,id,"proof");
    for(const r of relatedBy.get(id)||[])if(r.source!==id)yield edge(r.source,id,r.kind);
  }
  function affected(ids){
    const out=new Map();
    for(const id of ids)for(const e of incident(id)){
      if(e.source!==id&&ids.has(e.source))continue;
      out.set(e.key,e);
    }
    return out;
  }
  function bridge(e,add){
    const from=nodes.get(e.source)?.paper,to=nodes.get(e.target)?.paper;
    if(!from||!to||from===to)return;
    const item=add?{source:e.source,target:e.target,aux:e.aux,kind:e.aux?e.kind:undefined,bridge:true}:null;
    editList(crossByPaper,crossSlots,from,e.key,item);
    editList(crossByPaper,crossSlots,to,e.key,item);
  }
  function fail(code){return {ok:false,code,generation};}
  function apply(tx){
    if(closed)return fail("DISPOSED");
    if(locked)return fail("REENTRANT");
    if(!tx||tx.base!==generation)return fail("STALE_GENERATION");
    if(!Array.isArray(tx.files))return fail("INVALID_TRANSACTION");
    const paths=new Set(),touched=new Set(),plans=[];
    locked=true;
    try{
      // Read, validate and normalize ALL inputs before modifying any live map.
      try{for(const file of tx.files)plans.push(stage(file,paths,touched));}
      catch(error){return fail(error?.message||"INVALID_TRANSACTION");}
      const prior=new Map();
      for(const id of touched)prior.set(id,nodes.get(id));
      const refreshErrors=plans.some(p=>p.prev?.errors.length||p.errors.length)||
        [...touched].some(id=>duplicates.has(id));
      for(const p of plans){
        const record=p.prev||{byId:new Map()};
        record.errors=p.errors;
        if(p.errors.length)issues.set(p.path,p.errors);else issues.delete(p.path);
        for(const [id,values] of p.patch){
          let owners=claims.get(id);
          if(values.length){
            if(!owners)claims.set(id,owners=new Map());
            owners.set(p.path,values);record.byId.set(id,values);
          }else{
            record.byId.delete(id);
            if(owners?.delete(p.path)&&!owners.size)claims.delete(id);
          }
        }
        if(p.drop)records.delete(p.path);else records.set(p.path,record);
      }
      const changedIds=[],structural=new Map();
      let duplicateChanged=false;
      for(const id of touched){
        const owners=claims.get(id),only=owners?.size===1?owners.values().next().value:null;
        const old=prior.get(id),next=only?.length===1?only[0]:undefined;
        const isDuplicate=!!owners&&!next;
        if(duplicates.has(id)!==isDuplicate){
          duplicateChanged=true;
          if(isDuplicate)duplicates.add(id);else duplicates.delete(id);
        }
        if(!same(old,next)||!next)changedIds.push(id);
        if(!old||!next||old.paper!==next.paper||!sameList(old.tags,next.tags)||
             !sameList(old.deps,next.deps)||!sameList(old.related,next.related,sameRel))structural.set(id,next);
      }
      const structuralIds=new Set(structural.keys()),oldEdges=affected(structuralIds);
      for(const e of oldEdges.values())bridge(e,false);
      for(const id of changedIds){
        const old=prior.get(id),next=structural.has(id)?structural.get(id):claims.get(id).values().next().value[0];
        if(old&&structural.has(id))reverse(old,false);
        if(next)nodes.set(id,next);else nodes.delete(id);
        if(next&&structural.has(id))reverse(next,true);
      }
      const newEdges=affected(structuralIds);
      for(const e of newEdges.values())bridge(e,true);
      if(refreshErrors||duplicateChanged||tx.refreshErrors===true){
        const messages=[];
        for(const errs of issues.values())for(const msg of errs)messages.push(msg);
        for(const id of duplicates){
          try{messages.push(duplicateMessage(id,index.settings));}
          catch{messages.push("Duplicate node ID: "+id);}
        }
        index.errors=messages;
      }
      const diff=(a,b)=>Array.from(a.values()).filter(e=>!b.has(e.key));
      // A committed file generation may have changed only native headings / reference sites.
      if(changedIds.length)index.nodeRevision++;
      if(paths.size||tx.refreshErrors)index.generation=++generation;
      const result={ok:true,generation,index,paths:[...paths],changedIds,
        addedEdges:diff(newEdges,oldEdges),removedEdges:diff(oldEdges,newEdges)};
      if(paths.size)for(const listener of [...listeners]){
        try{listener(result);}catch(error){try{onError(error);}catch{}}
      }
      return result;
    }finally{locked=false;}
  }
  function subscribe(listener){
    if(closed||typeof listener!=="function")throw Error("Invalid graph subscription");
    listeners.add(listener);return ()=>listeners.delete(listener);
  }
  function dispose(){
    if(locked)throw Error("REENTRANT");
    closed=true;
    for(const map of [records,claims,issues,crossSlots,relatedSlots,nodes,duplicates,tags,usedBy,
      papers,crossByPaper,relatedBy,listeners])map.clear();
    index.errors=[];index.generation=++generation;
  }
  return {apply,subscribe,dispose,edges,incident,index,sameNode:same,get generation(){return generation;},
    get subscriberCount(){return listeners.size;},get disposed(){return closed;}};
}
module.exports={createGraphCore};

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

// Pure model: host injects the official @codemirror/state classes. No Obsidian,
// editor UI, node-index reads, or dependencies on on-disk Markdown rewrites.
const {readRangeEnd,packRangeEnd,mgIdentity}=(()=>{const module={exports:{}};
"use strict";
// One canonical declaration, only on the closing boundary of the bounded range.
// Kept as a host-independent codec so Graph and the renderer can use the same tests.
const MG_END_LIMIT=16384, MG_REL_LIMIT=256;
const mgIdentity=s=>typeof s==="string"&&/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(s)&&!s.includes("--");
const mgScalar=(s,n)=>typeof s==="string"&&s.length>0&&s.length<=n&&!/[\u0000-\u001f\u007f\u2028\u2029]/.test(s);
// The wire form is intentionally strict. Exact re-encoding also catches duplicated
// JSON keys, non-canonical escaping, unsupported keys and attempts to smuggle markup.
function packRangeEnd(id,data){
  if(!mgIdentity(id)||!data||data.v!==1||
     typeof data.kind!=="string"||!/^[a-z][a-z0-9-]{0,31}$/.test(data.kind)||
     data.anchor!==undefined&&(typeof data.anchor!=="string"||!/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/.test(data.anchor)))
    return null;
  const out={v:1,kind:data.kind},seen=new Set([id]);
  if(data.anchor!==undefined)out.anchor=data.anchor;
  if(data.title!==undefined){if(!mgScalar(data.title,256))return null;out.title=data.title;}
  for(const key of ["depends_on","related_to"]){
    if(data[key]===undefined)continue;
    const values=data[key];
    if(!Array.isArray(values)||!values.length||values.length+seen.size-1>MG_REL_LIMIT)return null;
    for(const entry of values){
      if(!mgScalar(entry,140))return null;
      const target=key==="depends_on"?entry:/^([^@]+)@(?:note|related|method|example)$/.exec(entry)?.[1];
      if(!mgIdentity(target)||seen.has(target))return null;
      seen.add(target);
    }
    out[key]=values;
  }
  if(data.tags!==undefined){
    if(!Array.isArray(data.tags)||!data.tags.length||data.tags.length>32||
       !data.tags.every(t=>mgScalar(t,64))||new Set(data.tags).size!==data.tags.length)return null;
    out.tags=data.tags;
  }
  if(data.remark!==undefined){if(!mgScalar(data.remark,512))return null;out.remark=data.remark;}
  const json=JSON.stringify(out).replace(/[<>%]|-(?=-)|\[(?=\[)|\](?=\])/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  const row="<!-- math-range:end "+id+" "+json+" -->";
  return row.length<=MG_END_LIMIT?row:null;
}
function readRangeEnd(row){
  if(typeof row!=="string"||row.length>MG_END_LIMIT||!row.startsWith("<!-- math-range:end ")||/[\n\r\u2028\u2029]/.test(row))return null;
  const clean=row.trimEnd();
  const m=/^<!-- math-range:end ([A-Za-z][A-Za-z0-9._-]{0,127}) (\{[^\r\n<>]+\}) -->$/.exec(clean);
  if(!m)return null;
  try{
    const data=JSON.parse(m[2]);
    return packRangeEnd(m[1],data)===clean?{id:m[1],data}:null;
  }catch{return null;}
}
module.exports={readRangeEnd,packRangeEnd,mgIdentity,MG_END_LIMIT,MG_REL_LIMIT};


return module.exports;})();
const MATH_RANGE_MARKER = /^<!-- math-range:start ([A-Za-z][A-Za-z0-9_.-]{0,127}) -->[ \t]*$/;
const MAX_DOC_LINES = 100000;
const MAX_DOC_CHARS = 4000000;
const MAX_MARKERS = 8192;
const KNOWN_RAW_BLOCK_TAG = /^(?:pre|script|style|textarea|div|table|section|article|aside|figure|blockquote|details|summary|ul|ol|li|dl|h[1-6])$/i;
const HTML_TAG_LINE = /^ {0,3}<\/?([A-Za-z][A-Za-z0-9:-]*)(?:[\t />]|$)/;

// One scanner per document. Preserve comment state across rows, but a literal
// comment token in a matched same-line code span does not mask later results.
function graphComments(){
  let until="";
  const token=/\x60+|<!--|%%/g;
  function read(row){
    // Disabling a complete result with a surrounding comment must not let
    // its own paired math-range delimiters reactivate the declaration.
    if(until==="-->"&&/^\s*<!--\s*math-range\s*:/.test(row))return 0;
    if(!until&&!row.includes("%%")&&!row.includes("<!--"))return -1;
    let first=until?0:-1,offset=0,ticks;
    while(offset<row.length){
      if(until){
        const end=row.indexOf(until,offset);
        if(end<0)break;
        offset=end+until.length;until="";continue;
      }
      token.lastIndex=offset;
      const match=token.exec(row);
      if(!match)break;
      const at=match.index,word=match[0];offset=token.lastIndex;
      let slash=at;
      while(slash>0&&row[slash-1]==="\\")slash--;
      if((at-slash)%2)continue;
      if(word[0]==="\x60"){
        if(!ticks){
          ticks=new Map();const last=new Map(),runs=[...row.matchAll(/\x60+/g)];
          for(let i=runs.length-1;i>=0;i--){
            const {0:s,index}=runs[i];
            if(last.has(s.length))ticks.set(index,last.get(s.length));
            last.set(s.length,index+s.length);
          }
        }
        offset=ticks.get(at)??offset;
        continue;
      }
      if(first<0)first=at;
      until=word==="%%"?"%%":"-->";
    }
    return first;
  }
  return {read,get active(){return !!until;}};
}

// Shared by the range scanner and the editor/index outline. Ignore tokens
// inside raw HTML including a multiline preformatted example after a heading.
function graphRawBlock(){
  let raw=null;
  return text=>{
    if(!raw){
      const tag=HTML_TAG_LINE.exec(text)?.[1];
      if(!tag||!KNOWN_RAW_BLOCK_TAG.test(tag)||text.trimStart().startsWith("</"))return false;
      raw={depth:0,events:new RegExp("<(/?)"+tag+"(?=[\\t />])[^>]*>","gi")};
      // A raw opening tag can place its attributes on following lines.
      // Keep it opaque until closed, without retaining the raw tag text.
      if(!text.includes(">")){raw.depth=1;raw.pending=true;return true;}
    }else if(raw.pending){
      const close=text.indexOf(">");
      if(close<0)return true;
      raw.pending=false;
      if(text[close-1]==="/")raw.depth--;
      text=text.slice(close+1);
    }
    for(const event of text.matchAll(raw.events)){
      if(event[1])raw.depth--;
      else if(!event[0].endsWith("/>"))raw.depth++;
    }
    if(raw.depth<=0)raw=null;
    return true;
  };
}

// Four columns of indentation introduce literal code, not another annotation.
function graphIndentedCode(row){return /^(?: {4}| {0,3}\t)/.test(row);}
function scanMathRanges(doc) {
  const ranges = [], pending = [], bad = new Set(), seen = new Set();
  let examined = 0, markers = 0, pos = 0, fence = null, math = "", yaml = false;
  let broken=false,unsupported=0;
  const result = (value, limited = false) => ({ranges:value,examined,limited,unsupported:unsupported>0,broken:broken||markers-unsupported!==2*value.length});
  if (doc.lines > MAX_DOC_LINES || doc.length > MAX_DOC_CHARS) return result([], true);
  const comments=graphComments(),rawBlock=graphRawBlock();
  for (const text of doc.iterLines()) {
    const from = pos;
    pos += text.length + 1;
    examined++;
    if (examined === 1 && /^\uFEFF?---[ \t]*$/.test(text)) { yaml = true; continue; }
    if (yaml) { if (/^(?:---|\.\.\.)[ \t]*$/.test(text)) yaml = false; continue; }
    if (fence) {
      const end = /^ {0,3}([\x60~]+)[ \t]*$/.exec(text)?.[1];
      if (end && end.length >= fence.length && [...end].every(c => c === fence[0])) fence = null;
      continue;
    }
    if (comments.active) { comments.read(text); continue; }
    if (math) { if (text.includes(math)) math = ""; continue; }
    if (rawBlock(text)||graphIndentedCode(text)) continue;
    const close=readRangeEnd(text),open=MATH_RANGE_MARKER.exec(text);
    const id=close?.id??open?.[1];
    if(!id&&/^\s*<!--\s*math-range\s*:/.test(text)){
      // A complete bare pair has no v1 payload. It is unsupported, not
      // corrupt. Never make it an identity, a range, or a dependency.
      if(pending.length===1&&text.trimEnd()==="<!-- math-range:end "+pending[0].id+" -->"){
        pending.pop();unsupported++;continue;
      }
      broken=true;
      const hinted=/^\s*<!--\s*math-range\s*:\s*(?:start|end)\s+([A-Za-z0-9_.-]+)/.exec(text)?.[1];
      if(hinted){bad.add(hinted);doc.onMarker?.(hinted,examined-1);}
      for(const entry of pending)bad.add(entry.id);
    }
    if(id){
      if(++markers>MAX_MARKERS)return result([],true);
      doc.onMarker?.(id,examined-1);
      const kind=open?"start":"end",event=kind+":"+id;
      if(!mgIdentity(id))bad.add(id);
      if (seen.has(event)) bad.add(id);
      seen.add(event);
      if (kind === "start") {
        if (pending.length) {
          bad.add(pending[pending.length - 1].id);
          bad.add(id);
        }
        pending.push({ id, from: pos, first:examined });
      } else {
        const top = pending[pending.length - 1];
        if (!top || top.id !== id) {
          bad.add(id);
          for (const open of pending) bad.add(open.id);
          pending.length = 0;
        } else {
          pending.pop();
          if (pending.length === 0 && top.from < from) ranges.push({ id, data:close.data, from: top.from, to: from, startLine:top.first, endLine:examined-2 });
        }
      }
      continue;
    }
    const openedFence = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(text);
    if (openedFence && (openedFence[1][0] !== "\x60" || !openedFence[2].includes("\x60"))) {
      fence = openedFence[1];
      continue;
    }
    const dm = /^ {0,3}(\$\$|\\\[)/.exec(text);
    if (dm) {
      const close = dm[1] === "$$" ? "$$" : "\\]";
      if (!text.slice(dm[0].length).includes(close)) math = close;
      continue;
    }
    comments.read(text);
  }
  for (const open of pending) bad.add(open.id);
  return result(ranges.filter(r => !bad.has(r.id)));
}

// Range grammar with line numbers
// and lexical guards shared with declarations. No cross-plugin private objects.
function graphFileContext(text,path,parsed,review){
  const guards=[],ranges=new Map();
  if(!text.includes("math-range"))return {guards,ranges};
  const rows=review?.rows??text.split(/\r?\n/);
  // Keep one ordered interval list. Front matter, fenced blocks and possible
  // multi-line Setext titles may overlap; binary search requires non-overlap.
  // A range is emitted at its final row, so a backwards merge is amortized O(1).
  function guard(first,last){
    while(guards.length&&guards[guards.length-1][1]+1>=first){
      const [a,b]=guards.pop();first=Math.min(first,a);last=Math.max(last,b);
    }
    guards.push([first,last]);
  }
  let front=/^\uFEFF?---[ \t]*$/.test(rows[0]), paragraph=0, fence=null;
  let current=0;
  const collect=function*(){
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      // readPaperId can consume a scalar on a later line, including after blank
      // lines. Keep malformed/ambiguous front matter conservative until the
      // exact closer accepted by that parser. Never mark the scalar as prose.
      if(front&&i>0&&row==="---"){guard(0,i);front=false;}
      // The host's metadata cache owns the title and level. This is only a
      // conservative edit guard: include every possible preceding title line.
      if(/^ {0,3}(?:-+|=+)[ \t]*$/.test(row)){guard(paragraph,i);paragraph=i+1;}
      else if(!row.trim())paragraph=i+1;
      if(review?.fences){
        const span=review.fences[current];
        if(span&&(span.end??rows.length-1)===i){
          guard(span.start,i);current++;
        }
        yield row;continue;
      }
      const m=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(row);
      if(m){
        if(!fence)fence={line:i,char:m[1][0],len:m[1].length};
        else if(m[1][0]===fence.char&&m[1].length>=fence.len&&!m[2].trim()){
          guard(fence.line,i);fence=null;
        }
      }
      yield row;
    }
    if(fence)guard(fence.line,rows.length);
    if(front)guard(0,rows.length);
  };
  if(review&&text.includes("math-range:")&&(rows.length>MAX_DOC_LINES||text.length>MAX_DOC_CHARS))review.limited=true;
  if((text.includes("<!-- math-range:")||review&&text.includes("math-range:"))&&rows.length<=MAX_DOC_LINES&&text.length<=MAX_DOC_CHARS){
    // Reuse the paired records and plaintext guard walk: do not deserialize twice.
    const result=review?.rangeScan??scanMathRanges({lines:rows.length,length:text.length,iterLines:collect,onMarker:review?.onMarker});
    if(review?.rangeScan){
      if(!review.lookupOnly)for(const unused of collect()){}
      if(review.onMarker)for(const r of result.ranges){
        review.onMarker(r.id,r.startLine-1);review.onMarker(r.id,r.endLine+1);
      }
    }
    if(review&&result.limited)review.limited=true;
    if(result.limited)return {guards:[[0,rows.length]],ranges};
    const ids=new Set(),dups=new Set();
    for(const node of parsed.nodes){if(ids.has(node.id))dups.add(node.id);ids.add(node.id);}
    for(const {id,startLine,endLine} of result.ranges)if(ids.has(id)&&!dups.has(id)&&startLine<=endLine)
      ranges.set(id,{path,startLine,endLine});
  }else for(const unused of collect()){}
  return {guards,ranges};
}
module.exports={graphFileContext,scanMathRanges,rangeGrammar:Object.freeze({scanMathRanges,MATH_RANGE_MARKER,MAX_DOC_LINES,MAX_DOC_CHARS,KNOWN_RAW_BLOCK_TAG,HTML_TAG_LINE})};
Object.assign(module.exports,{graphIndentedCode,graphComments,graphRawBlock,readRangeEnd,packRangeEnd,scanMathRanges});

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

/* Only attached editors carry a short-lived, bounded proof of equivalent text edits.
 * We do not infer identity from stat, equal sizes, an event order, or a cached title.
 * A Vault event does not carry CodeMirror's transaction token. Confirm the persisted
 * bytes once on the affected file before reusing its parse; no scan on keystrokes.
 */
function createGraphEditorWitnesses(){
  const active=new Set(), MAX_SOURCE=2_000_000, MAX_EDITS=256;
  const stats={inspectedLines:0,verified:0,verifiedChars:0};
  function detach(s){s.source=null;s.changes=null;s.base=null;s.titles=null;s.count=0;}
  function editor(path){
    const s={path};active.add(s);
    return {
      update(u,nextPath=path){
        if(nextPath!==s.path){s.path=nextPath;detach(s);return;}
        if(!u.docChanged||!s.base)return;
        if(++s.count>MAX_EDITS||u.state.doc.length>MAX_SOURCE){detach(s);return;}
        let ok=true;
        try{
          u.changes.iterChangedRanges((a,b,c,d)=>{
            if(!ok)return;
            const old=u.startState.doc.lineAt(a),row=u.state.doc.lineAt(c);
            stats.inspectedLines+=2;
            if(old.number!==row.number||old.to<b||row.to<d||old.length>16384||row.length>16384||
              !graphBodyEdit(old.text,row.text)||guarded(s.base.guards,old.number-1)){ok=false;return;}
            // The first statement line can be an automatic title. Save just the
            // changed scalar against this entry; never serialize or parse a doc.
            const i=s.base.titleLines?.get(old.number-1);
            if(i!==undefined){
              const title=mgDerivedTitle(row.text);
              if(!title||graphHasControls(title,true)){ok=false;return;}
              (s.titles??=new Map()).set(i,copyIndexText(title));
            }
          });
          if(ok)s.changes=s.changes?s.changes.compose(u.changes):u.changes;
          else detach(s);
        }catch{detach(s);}
      },
      // The host view is held only by the owner extension; dispose clears its references.
      bind(getDocument){s.getDocument=getDocument;},
      destroy(){active.delete(s);detach(s);s.getDocument=null;}
    };
  }
  function guarded(spans,line){
    let lo=0,hi=spans.length;
    while(lo<hi){const mid=(hi+lo)>>>1;if(spans[mid][1]<line)lo=mid+1;else hi=mid;}
    return lo<spans.length&&spans[lo][0]<=line;
  }
  // Extend reuse only for a single unambiguous math span or an unchanged
  // wikilink. Ignore host offsets here: a changed title is recalculated above
  // and native reference/column positions come from the current file cache.
  function stableInlineEdit(a,b,display=false){
    let i=0,x=a.length,y=b.length;
    while(i<x&&i<y&&a[i]===b[i])i++;
    while(x>i&&y>i&&a[x-1]===b[y-1]){x--;y--;}
    // A range edit may replace the entire line, including its delimiters.
    // Prove equality from the actual old/new rows, not from cursor offsets.
    const special=/[^\p{L}\p{N} \t]/u;
    if(special.test(a.slice(i,x))||special.test(b.slice(i,y)))return false;
    if(display)return true;
    if(a.includes("[[")||b.includes("[[")){
      const wiki=/^[^\\$\[\]^]*(\[\[[^\\$\[\]\r\n]+\]\])[^\\$\[\]^]*$/;
      const before=wiki.exec(a),after=wiki.exec(b);
      return !!before&&!!after&&before[1]===after[1];
    }
    // No adjacent or escaped dollar, Markdown nested delimiters, or stray
    // caret outside math. Never treat a new native ID as an exponent.
    const formula=/^[^$\[\]^]*\$[^$\[\]]+\$[^$\[\]^]*$/;
    return !a.includes("\\$")&&!b.includes("\\$")&&formula.test(a)&&formula.test(b);
  }
  function graphBodyEdit(a,b){
    // Any earlier row can make the last line of a first paragraph cease
    // to be an implicit native anchor, even when the ^ line never changed.
    if(graphUnsafeParagraphRow(a)!==graphUnsafeParagraphRow(b))return false;
    // No heading, setext, front matter, fence, comment, range, or native block
    // mutation. Inline display formulae may change only inside their two delimiters.
    // A fixed native suffix need not make editing the first paragraph
    // structural. Any change to that anchor itself must go through full validation.
    if(a.includes("^")||b.includes("^")){
      const suffix=/[ \t]+\^([A-Za-z0-9][A-Za-z0-9-]{0,127})[ \t]*$/;
      const x=suffix.exec(a),y=suffix.exec(b);
      if(x||y){
        if(!x||!y||x[1]!==y[1]||!NATIVE_PARAGRAPH_ANCHOR.test(a)||!NATIVE_PARAGRAPH_ANCHOR.test(b))return false;
        a=a.slice(0,x.index);b=b.slice(0,y.index);
      }
    }
    const structural=/^(?:[ \t]*(?:[#~>|]|\x60|---|\.\.\.|=+|paper_id\s*:)|\uFEFF)|<!--|-->|%%|<\/?[A-Za-z]|\x60|\\[\[\]]/;
    if(structural.test(a)||structural.test(b)||!!a.trim()!==!!b.trim())return false;
    // An attribute on a continuation line can close a raw opening tag without
    // repeating "<pre". Keep ordinary prose and unchanged comparisons fast.
    if(a.includes(">")!==b.includes(">")||a.includes("/>")||b.includes("/>"))return false;
    // A lone "-" or "--" can create a heading even when no heading existed
    // in the prior parse. Indentation/list changes may also change ownership.
    const underline=/^ {0,3}-+[ \t]*$/, indent=/^(?: {4}| {0,3}\t)/;
    const list=/^ {0,3}(?:[-+*][ \t]|[0-9]+[.)][ \t])/;
    if(underline.test(a)||underline.test(b)||indent.test(a)!==indent.test(b)||
      list.test(a)!==list.test(b))return false;
    if(/\[\[|\]\]/.test(a)||/\[\[|\]\]/.test(b))return stableInlineEdit(a,b);
    const caret=a.includes("^")||b.includes("^");
    if(!a.includes("$")&&!b.includes("$"))return !caret;
    const formula=/^( {0,3})\$\$[^$\r\n]*[^$\\\r\n]\$\$([ \t]*)$/;
    const x=formula.exec(a),y=formula.exec(b);
    if(!x&&!y)return stableInlineEdit(a,b);
    return !!x&&!!y&&x[1]===y[1]&&x[2]===y[2]&&(!caret||stableInlineEdit(a,b,true));
  }
  function equalsDoc(doc,text){
    if(!doc||doc.length!==text.length||text.includes("\r"))return false;
    let pos=0;
    for(const piece of doc.iter()){
      if(!text.startsWith(piece,pos))return false;
      pos+=piece.length;
    }
    return pos===text.length;
  }
  function equalsChanges(s,text){
    if(!s.changes)return s.source===text;
    if(s.changes.newLength!==text.length||s.changes.length!==s.source.length)return false;
    let same=true,previous=0,target=0;
    const span=end=>{
      if(same&&!text.startsWith(s.source.slice(previous,end),target))same=false;
      target+=end-previous;
    };
    s.changes.iterChanges((from,to,at,end,inserted)=>{
      if(!same)return;
      span(from);
      if(target!==at){same=false;return;}
      for(const str of inserted.iter()){
        if(!text.startsWith(str,target)){same=false;break;}
        target+=str.length;
      }
      if(target!==end)same=false;
      previous=to;
    });
    span(s.source.length);
    return same&&target===text.length;
  }
  function confirm(path,base,text){
    if(!base||text.length>MAX_SOURCE)return null;
    for(const s of active)if(s.path===path&&s.base===base){
      try{
        if(equalsChanges(s,text)){stats.verified++;stats.verifiedChars+=text.length;return {s,changes:s.changes,base:s.base,titles:s.titles&&new Map(s.titles)};}
      }catch{/* Unexpected host state: parse exactly the saved file. */}
    }
    return null;
  }
  function commit(path,entry,text,known){
    for(const s of active)if(s.path===path){
      const proven=known&&known.s===s&&known.changes===s.changes&&known.base===s.base;
      detach(s);
      if(!entry||entry.parsed.errors.length||text.length>MAX_SOURCE)continue;
      try{
        if(proven||equalsDoc(s.getDocument?.(),text)){
          s.base=entry;s.source=text;
        }
      }catch{/* An unavailable view is not evidence of unchanged text. */}
    }
  }
  function attach(plugin,{ViewPlugin,editorInfoField}){
    if(!ViewPlugin?.fromClass||!editorInfoField||!plugin.registerEditorExtension)return;
    const pathOf=state=>state.field(editorInfoField,false)?.file?.path;
    plugin.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(view){this.owner=editor(pathOf(view.state));this.owner.bind(()=>view.state.doc);}
      update(update){this.owner.update(update,pathOf(update.state));}
      destroy(){this.owner.destroy();}
    }));
  }
  function dispose(){for(const s of active){detach(s);s.getDocument=null;}active.clear();}
  function stable(path,entry){
    let found=false;
    for(const s of active)if(s.path===path){
      if(!entry||s.base!==entry)return false;
      found=true;
    }
    return found;
  }
  // For explicit navigation only. A structural edit can detach a witness
  // before the underlying file is saved. In that case compare against one
  // fresh read rather than treating the visible and committed IDs as proof.
  function sourceConfirmed(path,entry,source=null){
    let seen=false;
    for(const s of active)if(s.path===path){
      if(!entry||s.base!==entry||s.changes||source!==null&&source!==s.source)return false;
      seen=true;
    }
    return seen||source===null;
  }
  function matchesSaved(path,text){
    for(const s of active)if(s.path===path&&!equalsDoc(s.getDocument?.(),text))return false;
    return true;
  }
  return {editor,attach,commit,confirm,dispose,stats,stable,sourceConfirmed,matchesSaved,has(path){for(const s of active)if(s.path===path)return true;return false;},get size(){return active.size;}};
}

function installGraphRefresh(plugin,{createGraphCore,scan,proofAffectedPaths,graphText,graphFileContext,editorAPI,invalidateReaders}){
  const {vault}=plugin.app;
  const witnesses=createGraphEditorWitnesses();
  const core=createGraphCore({scan,settings:plugin.settings,duplicateMessage:(id,s)=>graphText(s,"idDuplicate",{id}),
    onError:error=>console.error("Graph subscriber failed",error)});
  Object.assign(plugin,{graphCore:core,cache:new Map(),dirty:new Set(),generation:0,snapshotGeneration:-1,
    snapshotAttemptGeneration:-1,indexInventoryDirty:true});
  const stats={inventory:0,reads:0,scans:0,reused:0,discarded:0,editor:witnesses.stats};
  let disposed=false,committing=false,timer=null,cold=null;
  function schedule(){
    if(disposed||!core.subscriberCount||timer!==null)return;
    timer=setTimeout(()=>{
      timer=null;
      if(!disposed&&core.subscriberCount)void getIndex().catch(error=>{if(!disposed)console.error(error);});
    },100);
  }
  function change(file,oldPath,event){
    if(disposed)return;
    // A folder can be deleted with children=[] before even ONE cache record exists.
    const paths=proofAffectedPaths(file,oldPath,event,cold?.known||plugin.cache);
    // An empty deleted directory may still contain a dirty, not-yet-committed file.
    if(Array.isArray(file?.children)&&(event==="delete"||event==="rename"))
      for(const key of plugin.dirty)if(key.startsWith((event==="rename"?oldPath:file.path)+"/"))paths.add(key);
    if(!paths.size)return;
    invalidateReaders?.(vault,paths);
    if(event==="rename"||event==="delete")plugin.wikiBacklinks=null;
    for(const p of paths)plugin.dirty.add(p);
    // Advance the private ticket only across known, same-object file saves.
    // No other event (including language, move, delete, recreate) can be bridged.
    if(cold&&cold.generation===plugin.generation&&event==="modify"&&paths.size===1){
      const slot=cold.known.get(file.path);
      if(slot?.file===file&&paths.has(file.path)){
        cold.generation++;
        // A future slot has not begun reading and will see the latest bytes anyway.
        if(slot.i!==undefined)cold.pending.add(slot.i);
      }
    }
    // A user-approved target write may cause exactly one vault event before
    // its promise resolves. Never excuse a different save, rename or deletion.
    const author=plugin.nativeTargetWrite;
    if(author?.approved&&author.file===file&&author.generation===plugin.generation&&
       event==="modify"&&!author.seen){author.generation++;author.seen=true;}
    plugin.generation++;
    plugin.notifyBasesGraph?.();
    schedule();
  }
  for(const event of ["create","modify","delete","rename"])
    plugin.registerEvent(vault.on(event,(file,oldPath)=>change(file,oldPath,event)));
  if(editorAPI)witnesses.attach(plugin,editorAPI);
  const ensureOpen=()=>{if(disposed)throw Error("Graph unloaded");};
  async function refresh(){
    ensureOpen();
    let generation=plugin.generation;
    const base=core.generation,settings=plugin.settings;
    const plan=[],files=[],paths=new Set(plugin.dirty);
    const inventory=plugin.indexInventoryDirty||!plugin.snapshot;
    let known;
    if(inventory){
      stats.inventory++;
      known=new Map();
      for(const file of vault.getMarkdownFiles())known.set(file.path,{file});
      for(const [path,{file:f}] of known){
        const old=plugin.cache.get(path);
        if(!old||old.mtime!==f.stat?.mtime||old.size!==f.stat?.size||
          old.parsed.errors.length&&old.errorLanguage!==settings.language)paths.add(path);
      }
      for(const path of plugin.cache.keys())if(!known.has(path))paths.add(path);
    }
    const input=[...paths];
    // Nothing in this request-local journal is visible to views or subscriptions.
    // Preserve inventory order (including proof ties), even when reads finish late.
    let cursor=0,invalid=false,retry=null;
    const stage=!plugin.snapshot&&!plugin.cache.size&&base===0&&known&&vault.getAbstractFileByPath?
      {known,generation,pending:new Set(),release(){
        known.clear();paths.clear();plan.length=files.length=input.length=0;
        retry=null;this.pending.clear();
      }}:null;
    const current=()=>!disposed&&!invalid&&(stage?.generation??generation)===plugin.generation;
    async function worker(){
      while(current()&&cursor<(retry||input).length){
        const i=retry?retry[cursor++]:cursor++,path=input[i],slot=known?.get(path);
        const file=known?slot?.file:vault.getAbstractFileByPath(path);
        if(!file||file.extension?.toLowerCase()!=="md"){
          files[i]={path,deleted:true};plan[i]={path};continue;
        }
        // The pending bit belongs to this path's one outstanding read. Saves before
        // it starts coalesce; a save after it starts invalidates even a same-stat hit.
        if(stage){slot.i=i;stage.pending.delete(i);}
        const mtime=file.stat?.mtime,size=file.stat?.size,old=plugin.cache.get(path);
        try{
          stats.reads++;
          const text=await vault.cachedRead(file);
          if(!current())return;
          if(stage?.pending.has(i))continue;
          if(file.path!==path||file.stat?.mtime!==mtime||file.stat?.size!==size||
            (!stage&&vault.getAbstractFileByPath&&vault.getAbstractFileByPath(path)!==file)){invalid=true;return;}
          const proof=witnesses.confirm(path,old,text);
          let parsed,guards,titleLines;
          if(proof){
            ({parsed,guards,titleLines}=old);
            const edits=[];
            for(const [at,title] of proof.titles||[]){
              const before=parsed.nodes[at];
              if(before.title===title)continue;
              const after={...before,title};
              if(!edits.length)parsed={...parsed,nodes:parsed.nodes.slice()};
              parsed.nodes[at]=after;
              edits.push({id:before.id,before,after});
            }
            stats.reused++;files[i]={path,edits};
          }else{
            const context={};
            stats.scans++;parsed=scan(text,path,settings,null,null,null,context);
            const ctx=graphFileContext(text,path,parsed,context);
            guards=ctx.guards;parsed.ranges=ctx.ranges;
            if(context.anchorLines)parsed.anchorLines=context.anchorLines;
            if(witnesses.has(path))titleLines=context.titleLines;
            files[i]={path,parsed};
          }
          const entry={mtime,size,parsed,guards,titleLines,errorLanguage:settings.language};
          // Cold builds may cover thousands of files: hold raw text for attached editors only.
          plan[i]={path,entry,proof,text:witnesses.has(path)?text:null};
        }catch{
          if(!current())return;
          if(stage?.pending.has(i))continue;
          files[i]={path,parsed:{nodes:[],errors:[graphText(settings,"indexReadFail",{path})]}};
          plan[i]={path,failed:true};
        }
      }
    }
    if(stage)cold=stage;
    try{
      for(let round=0; ;round++){
        cursor=0;
        await Promise.all(Array.from({length:Math.min((retry||input).length,6)},()=>worker()));
        ensureOpen();
        if(!current()||base!==core.generation){stats.discarded++;return null;}
        if(!stage?.pending.size)break;
        // Bound continuous writers without restarting a 10k-file batch five times.
        if(round>=16){stats.discarded++;throw Error(graphText(settings,"quickReadFail"));}
        retry=[...stage.pending];
      }
      if(stage){
        // Check identity once, right before the synchronous commit, not just when
        // each individual read resolves. This also catches early slot replacement.
        generation=stage.generation;
        for(const {path,entry} of plan){
          const file=known.get(path)?.file,live=vault.getAbstractFileByPath(path);
          if((live?.extension?.toLowerCase()==="md"?live:undefined)!==file||file&&(
            file.path!==path||entry&&(file.stat?.mtime!==entry.mtime||file.stat?.size!==entry.size))){
            stats.discarded++;return null;
          }
        }
        if(!current()||stage.pending.size||generation!==plugin.generation){stats.discarded++;return null;}
      }
    }finally{if(stage&&cold===stage)cold=null;}
    // No await in the commit. Subscriptions observe the matching file cache.
    let failed=false;
    const restore=[];
    for(const item of plan){
      if(item.failed)failed=true;
      restore.push([item.path,plugin.cache.get(item.path)]);
      if(item.entry)plugin.cache.set(item.path,item.entry);else plugin.cache.delete(item.path);
    }
    const previousSettings=core.index.settings;
    core.index.settings=plugin.settings;
    // Subscribers run synchronously under the core commit lock. If one of them
    // unloads this plugin, release this instance's core as soon as it unlocks.
    let result;
    committing=true;
    try{result=core.apply({base,files,refreshErrors:inventory});}
    finally{committing=false;if(disposed)core.dispose();}
    ensureOpen();
    if(!result.ok){
      for(const [path,entry] of restore)if(entry)plugin.cache.set(path,entry);else plugin.cache.delete(path);
      core.index.settings=previousSettings;
      throw Error("Index commit rejected: "+result.code);
    }
    for(const item of plan){
      witnesses.commit(item.path,item.text==null?null:item.entry,item.text,item.proof);
      if(!item.failed&&plugin.generation===generation)plugin.dirty.delete(item.path);
      if(item.failed)plugin.dirty.add(item.path);
    }
    plugin.indexInventoryDirty=false;
    plugin.snapshot=result.index;plugin.snapshotAttemptGeneration=generation;
    plugin.snapshotGeneration=failed?-1:generation;
    return result.index;
  }
  async function getIndex(){
    ensureOpen();
    if(plugin.snapshot&&plugin.snapshotGeneration===plugin.generation&&!plugin.indexInventoryDirty)return plugin.snapshot;
    if(plugin.inflight)return plugin.inflight;
    const request=async()=>{
      for(let n=0;n<5;n++){
        const result=await refresh();
        ensureOpen();
        if(result&&plugin.snapshotAttemptGeneration===plugin.generation)return result;
      }
      throw Error(graphText(plugin.settings,"quickReadFail"));
    };
    // Publish the shared promise before cachedRead: hosts may re-enter getIndex
    // synchronously from the first file callback.
    let start;
    const mine=new Promise((resolve,reject)=>{start=()=>request().then(resolve,reject);});
    plugin.inflight=mine;
    start();
    try{return await mine;}finally{if(plugin.inflight===mine)plugin.inflight=null;}
  }
  function dispose(){
    if(disposed)return;
    disposed=true;if(timer!==null)clearTimeout(timer);timer=null;
    invalidateReaders?.(vault);
    cold?.release();cold=null;
    witnesses.dispose();
    if(!committing)core.dispose();
    if(plugin.graphCore===core){
      plugin.inflight=null;
      plugin.cache.clear();plugin.dirty.clear();
      plugin.snapshot=null;plugin.snapshotGeneration=plugin.snapshotAttemptGeneration=-1;
    }
  }
  plugin.register(dispose);
  return {getIndex,refresh:getIndex,change,dispose,stats,witnesses};
}
module.exports={installGraphRefresh,createGraphEditorWitnesses};

return module.exports;})()
};

