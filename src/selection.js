// Authoring is explicit: a menu opening reads only a cursor snapshot. No second
// document mirror, scanner on changes, or dependency on another plugin.
function mgMarkProblem(reason){return {ok:false,reason};}
// Labels are part of what the user picked, never a source of special privileges.
// Compare only the chosen key and its frozen label; a colour change is harmless.
function mgMarkSameType(settings,key,label){
  return typeof label==="string"&&graphTemplateKinds(settings).get(key)?.label===label;
}
function mgMarkSpan(rows,selection){
  let from=selection?.anchor,to=selection?.head;
  if(![from,to].every(p=>Number.isInteger(p?.line)&&Number.isInteger(p?.ch)&&
      typeof rows[p.line]==="string"&&p.ch>=0&&p.ch<=rows[p.line].length))return null;
  if(from.line>to.line||from.line===to.line&&from.ch>to.ch)[from,to]=[to,from];
  if(from.line===to.line&&from.ch===to.ch)return null;
  if(rows[from.line].slice(0,from.ch).trim()||to.ch&&rows[to.line].slice(to.ch).trim())return null;
  let first=from.line,last=to.line-(to.ch===0?1:0);
  while(first<=last&&!rows[first].trim())first++;
  while(first<=last&&!rows[last].trim())last--;
  return first<=last?{first,last}:null;
}
function mgMarkRanges(rows,length){
  return MGIndex.scanMathRanges({length,lines:rows.length,iterLines:()=>rows.values()});
}
function mgMarkPrepare(text,selection,{path,settings}){
  if(typeof text!=="string"||text.length>4000000)return mgMarkProblem("markLimit");
  const rows=text.split(/\r?\n/),eol=text.includes("\r\n")?"\r\n":"\n";
  if(rows.length>100000)return mgMarkProblem("markLimit");
  if(/\r(?!\n)/.test(text)||eol.length>1&&/(?:^|[^\r])\n/.test(text))return mgMarkProblem("markFormat");
  const span=mgMarkSpan(rows,selection);
  if(!span)return mgMarkProblem("markSelect");
  const {first,last}=span;
  const before=mgMarkRanges(rows,text.length);
  if(before.limited)return mgMarkProblem("markLimit");
  if(before.broken)return mgMarkProblem("markBroken");
  if(before.unsupported)return mgMarkProblem("markUnsupported");
  const old=before.ranges.filter(r=>r.startLine-1<=last&&r.endLine+1>=first);
  if(old.length>1)return mgMarkProblem("markOverlap");
  const range=old[0],outline=graphAuthorOutline(text,before);
  if(first<outline.body||outline.headings.some(h=>h.line<=last&&h.endHeading>=first))
    return mgMarkProblem("markFormat");
  const marked=new Set(),seenAnchors=new Set();
  for(const r of before.ranges){marked.add(r.startLine-1);marked.add(r.endLine+1);}
  const fences=outline.fences;
  for(let i=outline.body,j=0;i<rows.length;i++){
    if(fences[j]?.start===i){i=fences[j++].end??rows.length;continue;}
    const row=rows[i];
    // Never guess the owner of an incomplete, nested or duplicated range.
    if(/^\s*<!--\s*math-range\s*:/.test(row)&&!MGIndex.graphIndentedCode(row)&&!marked.has(i))return mgMarkProblem("markBroken");
    if(outline.opaque.has(i))continue;
    const m=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(m&&!graphAuthorUnsafeMath(outline,i,row.lastIndexOf('^')))seenAnchors.add(m[1].toLowerCase());
  }
  const parsed=scan(text,path,settings,null,outline);
  if(parsed.errors.length)return mgMarkProblem("authorMalformed");
  const claims=new Set();
  for(const n of parsed.nodes){
    if(claims.has(n.id))return mgMarkProblem("markConflict");
    claims.add(n.id);
  }
  // Only a range can own this selection. A paragraph marker outside the
  // selection (or several of them inside it) is not an overlapping node.
  const node=range&&parsed.nodes.find(n=>n.id===range.id);
  if(range&&!node)return mgMarkProblem("markBroken");
  const meta=node&&fences.find(f=>f.tag===TAG&&f.range===range);
  if(node&&!meta)return mgMarkProblem("authorMalformed");
  const stripped=new Set();
  let lo=first,hi=last;
  if(range){
    const left=range.startLine-1,right=range.endLine+1;
    if(meta.start!==right)return mgMarkProblem("markBroken");
    lo=Math.min(lo,left);hi=Math.max(hi,right);
    stripped.add(left);stripped.add(right);
    if(!rows[left+1].trim())stripped.add(left+1);
    if(!rows[right-1].trim())stripped.add(right-1);
  }
  if(fences.some(f=>f!==meta&&f.start<=last&&(f.end??rows.length)>=first))return mgMarkProblem("markFormat");
  const remain=[];
  for(let i=lo;i<=hi;i++)if(!stripped.has(i))remain.push(i);
  let a=remain.findIndex(i=>i>=first&&i<=last&&rows[i].trim()),b=remain.length-1;
  while(b>=0&&(remain[b]>last||!rows[remain[b]].trim()))b--;
  if(a<0||b<a)return mgMarkProblem("markSelect");
  const start=remain[a],end=remain[b],selected=remain.slice(a,b+1);
  const boundary=i=>i==null||i<0||i>=rows.length||!rows[i].trim()||
    /^ {0,3}#{1,6}(?:[ \t]|$)/.test(rows[i])||i===outline.body-1||
    fences.some(f=>f.start===i||f.end===i)||marked.has(i);
  const display=row=>/^ {0,3}(?:\$\$|\\\[)/.test(row);
  if(!boundary(a?remain[a-1]:lo-1)||
    !boundary(b+1<remain.length?remain[b+1]:hi+1)&&!display(rows[b+1<remain.length?remain[b+1]:hi+1]))
    return mgMarkProblem("markSelect");
  if(display(rows[start]))return mgMarkProblem("markFirst");
  let bracket=false,hasProof=false;
  for(const i of selected){
    const row=rows[i];
    if(/^\s*\\\[/.test(row))bracket=true;
    if(bracket){if(row.includes("\\]"))bracket=false;continue;}
    const math=outline.math.get(i);
    if(math?.some(([x,y])=>x<0||x===row.search(/\S/)&&row.startsWith("$$",x)))continue;
    if(outline.opaque.has(i)||/^ {0,3}(?:[>#|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|(?:---+|\*\*\*+|___+)\s*$|\[[^\]]+\]:)/.test(row)||
      graphAuthorUnsafeInline(row,row.length))return mgMarkProblem("markFormat");
    if(math?.some(([,y])=>y===Infinity))return mgMarkProblem("markMath");
    if(i!==start&&/^\s*(?:(\*{1,2}|_{1,2})(?:Proof|证明)[.。:：]?\1[.。:：]?|(?:Proof|证明)[.。:：])(?=\s|$|[\u3400-\u9fff])/i.test(row))hasProof=true;
  }
  if(bracket||graphAuthorUnsafeMath(outline,end,rows[end].length))return mgMarkProblem("markMath");
  const unchanged=range&&rows.slice(range.startLine,start).every(r=>!r.trim())&&
    rows.slice(end+1,range.endLine+1).every(r=>!r.trim())&&start>=range.startLine&&end<=range.endLine;
  // A proof selected on its own starts at 'start'. A second explicit proof
  // heading inside a statement must never be swallowed, regardless of type.
  if(hasProof&&!unchanged)return mgMarkProblem("markProof");
  const changeFrom={line:lo,ch:0},changeTo={line:hi,ch:rows[hi].length};
  const contents=selected.map(i=>rows[i]);
  const title=mgDerivedTitle(contents[0]);
  if(!node&&(!title||graphHasControls(title,true)))return mgMarkProblem("markFormat");
  return {ok:true,existing:!!node,finish(index,kind){
    if(!index?.nodes||!index?.duplicates)return mgMarkProblem("templateIndex");
    let id=node?.id;
    if(node){
      const indexed=index.nodes.get(id);
      if(index.duplicates.has(id)||indexed&&indexed.path!==path)
        return mgMarkProblem("markConflict");
      if(unchanged)return {ok:true,id,anchor:node.anchor,change:null};
      kind=node.kind;
    }else{
      if(!graphTemplateKinds(settings).has(kind))return mgMarkProblem("markKind");
      const nonce=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
      const stem="mg-"+nonce;
      id=stem;
      let n=2;
      while(claims.has(id)||seenAnchors.has(id.toLowerCase())||index.nodes.has(id)||index.duplicates.has(id)||
        index.usedBy?.has(id)||index.relatedBy?.has(id))id=stem+"-"+n++;
    }
    const body=contents;
    const closing=range?rows[meta.start]:MGIndex.packRangeEnd(id,{v:1,kind});
    if(!closing)return mgMarkProblem("markBroken");
    const chunk=[...remain.slice(0,a).map(i=>rows[i]),"<!-- math-range:start "+id+" -->","",
      ...body,"",closing,...remain.slice(b+1).map(i=>rows[i])];
    const candidate=[...rows.slice(0,lo),...chunk,...rows.slice(hi+1)];
    // Verify both parsers *before* any edit. This catches multiline formula,
    // raw HTML and paragraph ambiguities, including those outside the selection.
    const encoded=candidate.join(eol),out=mgMarkRanges(candidate,encoded.length);
    if(out.limited)return mgMarkProblem("markLimit");
    const correct=out.ranges.find(r=>r.id===id);
    if(!correct||out.ranges.length!==before.ranges.length+(range?0:1))return mgMarkProblem("markMath");
    const check=scan(encoded,path,settings,null,graphAuthorOutline(encoded,out));
    const result=check.nodes.find(n=>n.id===id);
    if(check.errors.length||check.nodes.length!==parsed.nodes.length+(node?0:1)||!result||
       result.kind!==kind)return mgMarkProblem("markConflict");
    const formerly=new Map(parsed.nodes.map(n=>[n.id,n]));
    if(check.nodes.some(n=>n.id!==id&&(!formerly.has(n.id)||formerly.get(n.id).anchor!==n.anchor||formerly.get(n.id).heading!==n.heading)))
      return mgMarkProblem("markConflict");
    const caret={line:lo+a+1+body.length,ch:rows[end].replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"").length};
    return {ok:true,id,anchor:result.anchor,caret,change:{from:changeFrom,to:changeTo,text:chunk.join(eol)}};
  }};
}
function mgMarkSelection(text,selection,options){
  const plan=mgMarkPrepare(text,selection,options);
  return plan.ok?plan.finish(options.index,options.kind):plan;
}

function installLocalTheoremWrapper(plugin){
  const ws=plugin.app.workspace, command="wrap-theorem-selection";
  const notify=(key)=>{if(live)graphAuthorNotice(plugin,key);};
  let live=true,picker=null,writing=null;
  // The Obsidian command API exposes a single transaction but not history
  // annotations. On CM6, isolate this synchronous edit on both sides.
  if(plugin.registerEditorExtension){
    try{
      const {EditorState}=require("@codemirror/state"),{isolateHistory}=require("@codemirror/commands"),
        {editorInfoField}=require("obsidian");
      if(EditorState?.transactionExtender?.of&&isolateHistory?.of&&editorInfoField)
        plugin.registerEditorExtension(EditorState.transactionExtender.of(tr=>
          writing&&tr.docChanged&&tr.startState.field(editorInfoField,false)?.editor===writing?
            {annotations:isolateHistory.of("full")}:null));
    }catch{/* Older hosts fall back to a single public Editor.transaction. */}
  }
  plugin.mgGraphTransaction=(editor,spec,origin)=>{
    if(!live||writing)throw Error("Graph editor is no longer current.");
    try{writing=editor;editor.transaction(spec,origin);}finally{writing=null;}
  };
  function capture(editor,info,allowCaret=false){
    if(!live||info?.file?.extension!=="md"||typeof editor?.transaction!=="function"||
       typeof editor?.listSelections!=="function")return null;
    const ss=editor.listSelections(),s=ss[0];
    if(ss.length!==1||!s?.anchor||!s.head||(!allowCaret&&same(s.anchor,s.head)))return null;
    return {editor,info,file:info.file,leaf:graphAuthorLeaf(ws),path:info.file.path,epoch:plugin.authorEpoch,
      selection:{anchor:{...s.anchor},head:{...s.head}}};
  }
  const same=(a,b)=>a.line===b.line&&a.ch===b.ch;
  function current(c){
    if(!live||c.epoch!==plugin.authorEpoch||c.request&&plugin.authorRequest!==c.request||
      !c.leaf||graphAuthorLeaf(ws)!==c.leaf||c.leaf.view?.editor!==c.editor||
      c.leaf.view?.getMode&&c.leaf.view.getMode()!=="source"||c.info.getMode&&c.info.getMode()!=="source"||
      ws.getActiveFile()?.path!==c.path||c.info.file!==c.file||c.file.path!==c.path||
      ws.activeEditor&&ws.activeEditor.editor!==c.editor)return false;
    const s=c.editor.listSelections();
    return s.length===1&&same(c.selection.anchor,s[0].anchor)&&same(c.selection.head,s[0].head);
  }
  async function commit(c,text,plan,kind,label){
    if(!current(c))return notify("authorChanged");
    const index=await plugin.getIndex();
    if(!current(c)||c.editor.getValue()!==text)return notify("authorChanged");
    if(plugin.snapshotGeneration!==plugin.generation)return notify("templateIndex");
    if(!plan.existing&&!mgMarkSameType(plugin.settings,kind,label))return notify("markKind");
    const result=plan.finish(index,kind);
    if(!result.ok)return notify(result.reason);
    if(!result.change)return notify("markSame");
    if(!current(c))return notify("authorChanged");
    plugin.mgGraphTransaction(c.editor,{changes:[result.change],selection:{from:result.caret}},"math-graph-mark-selection");
    notify(plan.existing?"markAdjusted":"markDone");
  }
  function run(c){
    if(!c)return notify("markSelect");
    if(!current(c))return notify("authorChanged");
    // No implicit insertion: a single caret only opens the template picker.
    // Invalid/nonempty and multi-selections must not take the caret path.
    if(same(c.selection.anchor,c.selection.head))
      return openGraphNodeTemplate(plugin,c.editor,c.info).catch(()=>notify("markFailed"));
    c.request=plugin.authorRequest={};
    const text=c.editor.getValue(),plan=mgMarkPrepare(text,c.selection,{path:c.path,settings:plugin.settings});
    if(!plan.ok)return notify(plan.reason);
    const apply=(kind,label)=>commit(c,text,plan,kind,label).catch(()=>notify("markFailed"));
    if(plan.existing)return apply();
    const types=graphTemplateKinds(plugin.settings);
    picker?.close?.();
    const modal=picker=new GraphAuthorPicker(plugin,"markChoose",[...types.keys()],
      key=>types.get(key).label+" · "+key,key=>{void apply(key,types.get(key)?.label);});
    const close=modal.onClose?.bind(modal);
    modal.onClose=()=>{if(picker===modal)picker=null;close?.();};
    modal.open();
  }
  function activate(c){try{return run(c);}catch{return notify("markFailed");}}
  const label=()=>graphText(plugin.settings,"markCommand");
  plugin.registerMarkCommand=()=>plugin.addCommand({id:command,name:label(),
    editorCallback:(editor,info)=>activate(capture(editor,info,true))});
  plugin.registerMarkCommand();
  if(ws.on)plugin.registerEvent(ws.on("editor-menu",(menu,editor,info)=>{
    const c=capture(editor,info);
    if(c)menu.addItem(item=>item.setTitle(label()).setIcon("brackets").onClick(()=>activate(c)));
  }));
  plugin.register(()=>{live=false;picker?.close?.();picker=null;delete plugin.registerMarkCommand;delete plugin.mgGraphTransaction;});
}


