// The same outline owns declarations and protects editor writes.
function graphAuthorMathRow(row,mode){
  if(!mode&&!row.includes("$"))return {mode,ranges:[]};
  const ranges=[],tokens=/`+|\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\)|\$+/g;
  let from=-1,code=0;
  for(const {0:token,index} of row.matchAll(tokens)){
    if(token[0]==="`"){
      if(!mode&&(!code||code===token.length))code=code?0:token.length;
      continue;
    }
    if(code||token[0]!=="$")continue;
    let at=index,size=token.length,slashes=0;
    while(at>slashes&&row[at-slashes-1]==="\\")slashes++;
    if(slashes%2){
      // Do not insert between an escape and the escaped dollar.
      ranges.push([at-1,at+1]);
      at++;size--;
      if(!size)continue;
    }
    const delimiter=size===1?1:2;
    if(!mode){mode=delimiter;from=at;continue;}
    if(mode===1&&delimiter===2){mode=2;continue;}
    if(mode!==delimiter)continue;
    ranges.push([from,at+size]);
    mode=size>2?1:0;from=at+size-1;
  }
  if(mode)ranges.push([from,Infinity]);
  return {mode,ranges};
}
function graphAuthorUnsafeMath(outline,line,ch){
  return outline.math.get(line)?.some(([from,to])=>ch>from&&ch<to)??false;
}
// Authoring uses its own range scanner and the same validation as the read-only index.
function graphAuthorOutline(text,preparedMarks=null){
  const rows=text.split(/\r?\n/),headings=[],fences=[],opaque=new Set(),math=new Map(),stack=[];
  const rangeScan=preparedMarks??(text.includes("math-range")?mgMarkRanges(rows,text.length):{ranges:[]});
  let endIndex=0;
  const rawBlock=MGIndex.graphRawBlock(),comments=MGIndex.graphComments();
  let front=false,frontEnd=-1,fence=null,bracket=false,mathMode=0,lastPlain=-2,plainStart=0;
  let body=0;
  if(/^\uFEFF?---[ \t]*$/.test(rows[0])){
    front=true;frontEnd=rows.findIndex((line,i)=>i>0&&/^(?:---|\.\.\.)[ \t]*$/.test(line));
    body=frontEnd<0?rows.length:frontEnd+1;
  }
  const readMath=(row,i)=>{
    const {mode,ranges}=graphAuthorMathRow(row,mathMode);
    mathMode=mode;
    if(ranges.length)math.set(i,ranges);
  };
  for(let i=body;i<rows.length;i++){
    const row=rows[i], match=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(row);
    if(mathMode===2){readMath(row,i);continue;}
    if(fence){
      if(match&&match[1][0]===fence.char&&match[1].length>=fence.len&&!match[2].trim()){
        fence.end=i;fence=null;
      }
      continue;
    }
    if(comments.active){comments.read(row);opaque.add(i);continue;}
    if(bracket){
      bracket=!row.includes("\\]");
      math.set(i,[[-1,bracket?Infinity:row.length]]);continue;
    }
    if(rawBlock(row)){opaque.add(i);mathMode=0;continue;}
    if(MGIndex.graphIndentedCode(row)||/^ {0,3}>/.test(row)){opaque.add(i);mathMode=0;continue;}
    if(match&&(match[1][0]!=="\x60"||!match[2].includes("\x60"))){
      mathMode=0;
      const owner=stack.at(-1);
      fence={start:i,end:null,char:match[1][0],len:match[1].length,tag:match[2].trim()};
      fences.push(fence);
      // Code examples never declare nodes.
      continue;
    }
    if(row.trimStart().startsWith("\\[")){
      bracket=!row.includes("\\]");mathMode=0;
      math.set(i,[[-1,bracket?Infinity:row.length]]);continue;
    }
    if(row.trimStart().startsWith("$$")){mathMode=0;readMath(row,i);continue;}
    while(rangeScan.ranges[endIndex]?.endLine+1<i)endIndex++;
    const range=rangeScan.ranges[endIndex];
    if(range&&range.endLine+1===i){
      const block={tag:TAG,start:i,end:i,range};
      fences.push(block);stack.at(-1)?.blocks.push(block);opaque.add(i);mathMode=0;endIndex++;continue;
    }
    const commentAt=comments.read(row);
    if(commentAt>=0){
      // A trailing author comment does not erase an ATX section boundary.
      opaque.add(i);mathMode=0;
      if(!/^ {0,3}#{1,6}[ \t]+/.test(row))continue;
    }
    const h=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(row);
    const underline=/^ {0,3}(=+|-+)[ \t]*$/.exec(row),setext=Boolean(underline&&lastPlain===i-1);
    if(h||underline||!row.trim())mathMode=0;
    if(commentAt<0)readMath(row,i);
    if(!h&&!setext){
      if(!underline&&row.trim()&&!/^ {0,3}(?:[-+*][ \t]|[0-9]+[.)][ \t])/.test(row)){
        if(lastPlain!==i-1)plainStart=i;
        lastPlain=i;
      }
      continue;
    }
    // A Setext heading is a boundary, not an authorable graph node.
    const level=h?h[1].length:underline[1][0]==="="?1:2,line=h?i:plainStart;
    while(stack.length&&stack.at(-1).level>=level)stack.pop().stop=line;
    const name=h?h[2].trim():rows.slice(line,i).map(r=>r.trim()).join(" ");
    const section={name,line,endHeading:i,setext,stop:rows.length,level,parent:stack.at(-1)||null,blocks:[]};
    headings.push(section);stack.push(section);
  }
  return {rows,headings,fences,opaque,math,body,rangeScan,brokenFront:front&&frontEnd<0};
}
// Keep raw headings and IDs unchanged; only pair emphasis for display and link matching.
function graphHeadingDisplay(heading){
  if(!/[*_]/.test(heading))return heading;
  const {ranges}=graphAuthorMathRow(heading,0);
  const escaped=at=>{
    let i=at;while(i>0&&heading[i-1]==="\\")i--;
    return (at-i)%2===1;
  };
  const ticks=[...heading.matchAll(/\x60+/g)];
  for(let i=0;i<ticks.length;i++){
    const {index:from,0:tick}=ticks[i];
    if(escaped(from)||ranges.some(([a,b])=>from>=a&&from<b))continue;
    const end=ticks.findIndex((m,j)=>j>i&&m[0]===tick);
    if(end<0)continue;
    ranges.push([from,ticks[end].index+tick.length]);i=end;
  }
  const opaque=at=>ranges.some(([from,to])=>at>=from&&at<to);
  // Do not infer emphasis across links/images or HTML.
  if([...heading.matchAll(/[\x60[\]<>]/g)].some(m=>!opaque(m.index)))return heading;
  const punct=c=>/^[\p{P}!-/:-@[-\x60{-~]$/u.test(c);
  const before=i=>i?(String.fromCodePoint(heading.codePointAt(/[\uDC00-\uDFFF]/.test(heading[i-1])?Math.max(0,i-2):i-1))):"";
  const after=i=>i<heading.length?String.fromCodePoint(heading.codePointAt(i)):"";
  const space=c=>!c||/\s/u.test(c);
  const marks=[...heading.matchAll(/\*+|_+/g)].filter(m=>!escaped(m.index)&&!opaque(m.index));
  if(marks.length>128)return heading;
  const stack=[],runs=[];
  for(const {index:at,0:mark} of marks){
    const end=at+mark.length,prev=before(at),next=after(end),star=mark[0]==="*";
    const left=!space(next)&&(!punct(next)||space(prev)||punct(prev));
    const right=!space(prev)&&(!punct(prev)||space(next)||punct(next));
    const canOpen=left&&(star||!right||punct(prev));
    const canClose=right&&(star||!left||punct(next));
    const close={at,end,star,canOpen,canClose,size:mark.length,openUsed:0,closeUsed:0};
    const leftOver=r=>r.size-r.openUsed-r.closeUsed;
    runs.push(close);
    while(canClose&&leftOver(close)>0){
      let i=stack.length-1;
      for(;i>=0;i--){
        const open=stack[i];
        const ruleOfThree=(open.canClose||canOpen)&&(open.size+close.size)%3===0&&(open.size%3||close.size%3);
        if(open.star===star&&!ruleOfThree)break;
      }
      if(i<0)break;
      const open=stack[i],used=Math.min(leftOver(open),leftOver(close))>=2?2:1;
      open.openUsed+=used;close.closeUsed+=used;
      stack.length=i+(leftOver(open)>0?1:0);
    }
    if(canOpen&&leftOver(close)>0)stack.push(close);
  }
  let out="",at=0;
  for(const r of runs){
    if(!r.openUsed&&!r.closeUsed)continue;
    out+=heading.slice(at,r.at)+heading.slice(r.at+r.closeUsed,r.end-r.openUsed);
    at=r.end;
  }
  return at?out+heading.slice(at):heading;
}
function graphAuthorHeadingKey(s){return s.trim().replace(/\s+/g," ").normalize("NFC").toLowerCase();}
function graphAuthorHeadingMatches(outline,name){
  const key=graphAuthorHeadingKey(graphHeadingDisplay(name));
  return outline.headings.filter(h=>graphAuthorHeadingKey(graphHeadingDisplay(h.name))===key);
}
function graphAuthorInFence(outline,line){
  return outline.fences.some(f=>line>=f.start&&line<=(f.end??outline.rows.length));
}
function graphAuthorUnsafeInline(line,ch){
  const marker=String.fromCharCode(96),work=/\[[^\]\n]*\]\([^)\n]*\)|\[\[|\]\]/g;
  let open=-1;
  for(const item of line.matchAll(work)){
    const start=item.index,end=start+item[0].length;
    if(item[0]==="[["){open=start;continue;}
    if(item[0]==="]]"){if(open>=0&&ch>open&&ch<end)return true;open=-1;continue;}
    if(ch>start&&ch<end)return true;
  }
  if(open>=0&&ch>open)return true;
  let run=0,from=0;
  for(let i=0;i<line.length;i++){
    if(line[i]!==marker)continue;
    const start=i;
    while(line[i+1]===marker)i++;
    const size=i-start+1;
    if(!run){run=size;from=start;}
    else if(size===run){if(ch>from&&ch<=i)return true;run=0;}
  }
  return run>0&&ch>from;
}
function graphAuthorSource(text,path,cursor,settings,op){
  const outline=graphAuthorOutline(text),{rows,headings}=outline;
  const {line,ch}=cursor,row=rows[line];
  if(outline.brokenFront||!Number.isInteger(line)||line<outline.body||!Number.isInteger(ch)||
    typeof row!=="string"||ch<0||ch>row.length||/^\s*<!--\s*math-range\s*:/.test(row))
    return {error:"authorUnsafeCursor"};
  const protectedRow=outline.opaque.has(line)||graphAuthorInFence(outline,line)||
    graphAuthorUnsafeInline(row,ch)||graphAuthorUnsafeMath(outline,line,ch);
  // A link under the caret must be real. Add Relationship, by contrast,
  // can record a graph-only edge inside a confirmed statement's bounds.
  if(protectedRow&&!op?.relationship)return {error:"authorUnsafeCursor"};
  const source=graphSourceAt(text,path,settings,outline,line,op);
  if(protectedRow&&!source.range)return {error:"authorUnsafeCursor"};
  return source;
}

// Positive proof for a plain-text insertion, not a general Markdown parser.
// The source is the captured editor text, not a possibly partial syntax tree.
// Reject the whole local block on an unrecognised structure, e.g. the end
// of a table with no outer pipes, a continuation or an incomplete inline.
function graphWikiSlot(source,{line,ch}){
  const {outline,range}=source,{rows,opaque,math}=outline,row=rows[line];
  if(!row?.trim()||row.length>16384||ch<row.search(/\S/)||ch>row.trimEnd().length||
     /[\uD800-\uDBFF]/.test(row[ch-1])&&/[\uDC00-\uDFFF]/.test(row[ch])||
     /[\p{M}\u200d]/u.test(row[ch])||row[ch-1]==="\u200d"||
     /^(?: {0,3})(?:[-+*>#]|\d+[.)])$/.test(row.slice(0,ch))||
     /[*_~]/.test(row[ch])||/[*_~]/.test(row[ch-1]))return false;
  const suffix=/(?:^|[ \t])\^[^\s]*[ \t]*$/.exec(row);
  if(suffix&&(ch>suffix.index||!row.slice(0,suffix.index).trim()))return false;
  // A bare email address, including mailto:, has no bracket delimiters.
  // Protect only the token containing the caret, not its whole sentence.
  if(row.includes("@")||/mailto:/i.test(row)){
    for(const word of row.matchAll(/\S+/g)){
      if(word.index<ch&&ch<word.index+word[0].length&&/@|mailto:/i.test(word[0]))return false;
    }
  }
  const local=range&&range.startLine<=line&&line<=range.endLine;
  const lo=local?range.startLine:outline.body,hi=local?range.endLine:rows.length-1;
  let from=line,to=line,budget=16384-row.length;
  while(from>lo&&rows[from-1].trim())if(line-from>=64||(budget-=rows[--from].length)<0)return false;
  while(to<hi&&rows[to+1].trim())if(to-from>=64||(budget-=rows[++to].length)<0)return false;
  if(outline.fences.some(f=>f.start<=to&&(f.end??rows.length)>=from)||
     outline.headings.some(h=>h.line<=to&&h.endHeading>=from))return false;
  const token=/!?(?:\[\[[^\[\]\\]+\]\]|\[[^\[\]\\]*\]\([^()\\]*\))|\x60[^\x60]+\x60|\$[^$]+\$|(?:(?:https?|ftp|file|obsidian):\/\/|www\.)[^\s]+/iy;
  let prose=false;
  for(let i=from;i<=to;i++){
    const text=rows[i];
    if(opaque.has(i)||graphUnsafeParagraphRow(text)||text.includes("$$")||
       /^(?: {0,3})(?:~~~|=+\s*$)/.test(text)||/[\r\0]|%%|<!--|-->/.test(text)||
       math.get(i)?.some(([a,b])=>a<0||b>text.length))return false;
    for(let at=0;at<text.length;){
      token.lastIndex=at;
      const leaf=token.exec(text);
      if(leaf){
        if(i===line&&(ch>at&&ch<token.lastIndex||leaf[0][0]==="!"&&(ch===at||ch===token.lastIndex)))return false;
        at=token.lastIndex;continue;
      }
      const c=text[at++];
      if(/[\[\]<>\\|\x60$]/.test(c))return false;
      if(i===line&&!/\s/.test(c))prose=true;
    }
  }
  return prose;
}
function graphAuthorAnchor(app,file,{place}){
  return graphVerifiedAnchor(app,file,place);
}
function graphAuthorWiki(app,sourcePath,target){
  const alias=target.anchor&&target.title&&!/[\[\]|\\\r\n]/.test(target.title)&&!graphHasControls(target.title)?"|"+target.title:"";
  const heading="#"+target.heading+alias;
  if(sourcePath===target.path)return "[["+heading+"]]";
  if(!target.path.endsWith(".md")||/[[\]#|\\<>\r\n]/.test(target.path))return "";
  const stem=target.path.slice(0,-3),from=sourcePath.split("/").slice(0,-1),to=stem.split("/");
  let common=0;
  while(common<from.length&&common<to.length&&from[common]===to[common])common++;
  const relative="../".repeat(from.length-common)+to.slice(common).join("/");
  const variants=[stem,relative.startsWith("../")?relative:"./"+relative];
  const cache=app.metadataCache;
  for(const name of variants){
    const dest=cache?.getFirstLinkpathDest?.(name,sourcePath);
    if(dest?.path===target.path&&app.vault.getAbstractFileByPath(target.path)===dest)return "[["+name+heading+"]]";
  }
  return "";
}
function graphAuthorField(source,kind,targetId){
  const {block,node}=source,line=block.start,record=block.range.data;
  const field=kind==="proof"?"depends_on":"related_to";
  const token=kind==="proof"?targetId:targetId+"@note";
  const text=MGIndex.packRangeEnd(node.id,{...record,[field]:[...(record[field]??[]),token]});
  return text?mgRecordEdit(line,source.outline.rows[line],text):null;
}
function graphAuthorChange(source,cursor,kind,targetId,wiki,app,sourceFile,targetFile){
  const proof=source.node.deps.includes(targetId),reference=source.node.related.some(r=>r.id===targetId);
  if(proof&&kind!=="proof"||reference&&kind==="proof")return {error:"authorOpposing"};
  if(proof||reference)return {error:"authorDuplicate"};
  const edit=graphAuthorField(source,kind,targetId);
  if(!edit)return {error:"markLimit"};
  const edits=[edit];
  if(wiki===null)return {edits};
  const {rows,opaque}=source.outline;
  const inner=wiki.slice(2,-2).split("|",1)[0],wanted=inner.slice(inner.indexOf("#"));
  const sameLink=raw=>{
    const key=raw.split("|",1)[0].trim();
    if(key===inner)return true;
    if(!app||!key.endsWith(wanted))return false;
    const ref=graphAuthorWikiDestination(app,sourceFile,key);
    return ref?.dest===targetFile&&ref.subpath===wanted;
  };
  let existing=false;
  // An existing link in a different result must not suppress this citation.
  const own=source.range&&source.range.startLine<=cursor.line&&cursor.line<=source.range.endLine;
  const first=own?source.range.startLine:cursor.line;
  const stop=own?source.range.endLine+1:cursor.line+1;
  for(let i=first;i<stop&&!existing;i++){
    if(opaque.has(i)||graphAuthorInFence(source.outline,i))continue;
    for(const m of rows[i].matchAll(/\[\[([^\]\n]+)\]\]/g)){
      if(sameLink(m[1])&&m.index> -1&&rows[i][m.index-1]!=="\\"&&rows[i][m.index-1]!=="!"&&
        !graphAuthorUnsafeInline(rows[i].slice(0,m.index),m.index)&&
        !graphAuthorUnsafeMath(source.outline,i,m.index)){existing=true;break;}
    }
  }
  if(!existing){
    const row=rows[cursor.line],suffix=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(suffix&&cursor.ch>suffix.index)return {error:"authorUnsafeCursor"};
    const prior=row[cursor.ch-1],next=row[cursor.ch];
    edits.push({from:cursor,text:(prior&&!/\s|[(（【「]/u.test(prior)?" ":"")+wiki+
      (next&&!/[\s.,!?;:）)\]】」。，！？；：]/u.test(next)?" ":"")});
  }
  edits.sort((a,b)=>a.from.line-b.from.line||a.from.ch-b.from.ch);
  return {edits,existing};
}
class GraphAuthorPicker extends GraphScopedPicker{
  constructor(plugin,key,items,label,choose){
    super(plugin);this.items=items;this.label=label;this.choose=choose;
    this.setPlaceholder(graphText(plugin.settings,key));
  }
  getItems(){return this.items;}
  getItemText(item){return this.label(item);}
  commitGraphChoice(item){const fn=this.choose;this.choose=null;fn?.(item);}
}
function graphAuthorCaret(editor){
  const selections=editor.listSelections();
  if(selections.length!==1)return null;
  const {anchor,head}=selections[0];
  return anchor.line===head.line&&anchor.ch===head.ch?{line:head.line,ch:head.ch}:null;
}
function graphAuthorLeaf(workspace){return workspace.activeLeaf??workspace.getMostRecentLeaf?.();}
function graphAuthorStillCurrent(plugin,capture){
  const {app}=plugin,leaf=graphAuthorLeaf(app.workspace),caret=graphAuthorCaret(capture.editor);
  if(capture.revision){
    const {file,revision,editor,path}=capture;
    const rows=capture.review.outline.rows;
    if(file.path!==path||app.vault.getAbstractFileByPath(path)!==file||leaf?.view?.file&&leaf.view.file!==file||
       file.stat?.mtime!==revision.mtime||file.stat?.size!==revision.size||file.stat?.ctime!==revision.ctime)return false;
    try{
      if(editor.getLine&&editor.getLine(capture.caret.line)!==rows[capture.caret.line]||
         editor.lineCount&&editor.lineCount()!==rows.length)return false;
    }catch{return false;}
  }
  return !plugin.graphCore?.disposed&&(capture.generation===undefined||plugin.generation===capture.generation)&&
    plugin.authorRequest===capture.request&&plugin.authorEpoch===capture.epoch&&leaf===capture.leaf&&leaf?.view?.editor===capture.editor&&
    leaf.view?.getMode?.()!=="preview"&&app.workspace.getActiveFile()?.path===capture.path&&
    caret?.line===capture.caret.line&&caret?.ch===capture.caret.ch&&capture.editor.getValue()===capture.text;
}
function graphAuthorNotice(plugin,key,values){new Notice(graphText(plugin.settings,key,values));}
function graphAuthorCachedWiki(app,file,text,caret){
  const row=text.split(/\r?\n/)[caret.line];
  const refs=app.metadataCache?.getFileCache?.(file)?.links;
  if(typeof row!=="string"||!Array.isArray(refs))return null;
  let hit=null;
  for(const ref of refs){
    const {start,end}=ref.position||{},from=start?.col,to=end?.col;
    if(start?.line!==caret.line||end?.line!==caret.line||!Number.isInteger(from)||!Number.isInteger(to)||
      from<0||to>row.length||caret.ch<from||caret.ch>=to)continue;
    const raw=ref.original;
    if(typeof raw!=="string"||raw!==row.slice(from,to)||!raw.startsWith("[[")||!raw.endsWith("]]")||
      row[from-1]==="!"||((row.slice(0,from).match(/\\+$/)?.[0].length||0)%2))continue;
    const link=raw.slice(2,-2).split("|",1)[0].trim();
    if(!link||link!==ref.link?.trim()||hit)return null;
    hit={raw,from,link};
  }
  return hit;
}
function graphAuthorWikiDestination(app,file,link){
  if(typeof parseLinktext!=="function")return null;
  const {path,subpath}=parseLinktext(link);
  const dest=path?app.metadataCache?.getFirstLinkpathDest?.(path,file.path):file;
  return dest?.extension==="md"&&dest.path?{dest,subpath:subpath||""}:null;
}
// An explicit cross-note link may require appending one native block ID. We
// never rewrite a second editor or rely on a cached disk image for that edit.
function graphTargetEditor(plugin,file,expected){
  const {workspace}=plugin.app;
  const tracked=plugin.graphRefresh?.witnesses?.has(file.path);
  if(typeof workspace.getLeavesOfType!=="function")return tracked?"busy":"unknown";
  // Leaf order is not meaningful. A deferred pane or unavailable editor can
  // prohibit an anchor write, but cannot hide a conflict in a different pane.
  let same=false,busy=false;
  try{
    for(const leaf of workspace.getLeavesOfType("markdown")){
      try{
        const view=leaf.view;
        const path=view?.file?.path??leaf.getViewState?.()?.state?.file;
        if(path!==file.path||view?.getMode?.()==="preview")continue;
        if(view?.file&&view.file!==file)return "changed";
        const value=view?.editor?.getValue?.();
        if(typeof value!=="string"){busy=true;continue;}
        if(value!==expected)return "changed";
        same=true;
      }catch{busy=true;}
    }
  }catch{return "busy";}
  return busy||tracked&&!same?"busy":same?"same":"closed";
}
function graphApplyLineEdits(text,changes){
  const rows=text.split(/\r?\n/),eol=text.includes("\r\n")?"\r\n":"\n";
  if(eol.length===2&&/(?:^|[^\r])\n/.test(text)||/\r(?!\n)/.test(text))return null;
  for(const {from,to=from,text:insert} of changes.slice().reverse()){
    if(from.line!==to.line||from.ch>to.ch||from.ch<0||to.ch>rows[from.line]?.length||/[\r\n]/.test(insert))return null;
    const row=rows[from.line];
    rows[from.line]=row.slice(0,from.ch)+insert+row.slice(to.ch);
  }
  return rows.join(eol);
}
// Use an ordinary, closed paragraph, never a display equation, block quote,
// list, heading, raw HTML, code or a range with a conflicting/damaged marker.
function graphPrepareNative(place,text,settings){
  const {range,outline,block,node}=place;
  if(!range||node.anchor||block.range.data.anchor||text.length>4000000||outline.rows.length>100000)return null;
  const {rows}=outline;
  let end=-1,closed=false;
  for(let i=range.startLine;i<=range.endLine;i++){
    const row=rows[i];
    if(/(?:^|[ \t])\^[^\s]*[ \t]*$/.test(row)&&!graphAuthorUnsafeMath(outline,i,row.lastIndexOf("^")))return null;
    if(!row.trim()){if(end!==-1)closed=true;continue;}
    if(closed)continue;
    if(graphUnsafeParagraphRow(row)||outline.opaque.has(i)||graphAuthorInFence(outline,i)||
       /^ {0,3}(?:\$\$|\\\[|\x60{3}|~{3}|[=-]+\s*$)/.test(row)||/<!--|%%/.test(row)||
       graphAuthorUnsafeInline(row,row.length)||graphAuthorUnsafeMath(outline,i,row.length))return null;
    end=i;
  }
  if(end===-1||!closed)return null;
  const ch=rows[end].trimEnd().length;
  if(!ch||rows[end][ch-1]==="\\"||graphAuthorUnsafeInline(rows[end],ch)||graphAuthorUnsafeMath(outline,end,ch))return null;
  // An independent nonce avoids making an existing, unresolved #^node-id
  // suddenly point at a different paragraph.
  const nonce=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
  let anchor="mg-"+nonce;
  if(!NATIVE_BLOCK_ID.test(anchor))return null;
  const taken=text.toLowerCase();
  if(taken.includes(anchor)){
    anchor+="-block";
    if(!NATIVE_BLOCK_ID.test(anchor)||taken.includes(anchor))return null;
  }
  const ending=MGIndex.packRangeEnd(node.id,{...block.range.data,anchor});
  if(!ending)return null;
  const edits=[{from:{line:end,ch},text:" ^"+anchor},mgRecordEdit(block.start,rows[block.start],ending)];
  if(text.length+anchor.length+2+ending.length-rows[block.start].length>4000000)return null;
  // The full note has already passed the authoring scan. Verify just the new
  // block with the same parser; no metadata-cache hit is possible before save.
  const start=range.startLine-1;
  const local=rows.slice(start,block.start+1);
  local[end-start]=rows[end].slice(0,ch)+" ^"+anchor+rows[end].slice(ch);
  local[local.length-1]=ending;
  const found=graphNodeLocation(local.join("\n"),{...node,anchor,heading:""},settings);
  if(!found?.range||found.span?.start!==end-start||found.range.startLine!==1||
     found.range.endLine!==range.endLine-start||found.node.title!==node.title)return null;
  return {anchor,edits};
}
function graphConfirmAuthoring(plugin,capture,target,file,old,graphOnly,external=null){
  const {proposal,planned,wiki}=external??{};
  const {app,settings}=plugin,{vault}=app,path=target.path,read=()=>vault.read(file);
  const notice=key=>graphAuthorNotice(plugin,key,{path});
  const valid=()=>graphAuthorStillCurrent(plugin,capture)&&plugin.settings===settings&&!plugin.settingsWrite&&
    settings.insertRelationshipWiki!==false&&file.path===path&&vault.getAbstractFileByPath(path)===file&&
    vault.getAbstractFileByPath(capture.path)===capture.file;
  const stamp=()=>({generation:plugin.generation,mtime:file.stat?.mtime,size:file.stat?.size,ctime:file.stat?.ctime});
  const steady=s=>plugin.generation===s.generation&&file.stat?.mtime===s.mtime&&
    file.stat?.size===s.size&&file.stat?.ctime===s.ctime;
  const before=stamp(),unchanged=()=>steady(before)&&valid();
  const closed=()=>graphTargetEditor(plugin,file,old)==="closed";
  const resolves=()=>graphAuthorWiki(app,capture.path,{...target,anchor:proposal.anchor,heading:"^"+proposal.anchor})===wiki;
  const only=async()=>{
    if(!unchanged())return notice("authorChanged");
    if(file!==capture.file){
      if(typeof vault.read!=="function"||await read()!==old||!unchanged())return notice("authorChanged");
      if(graphTargetEditor(plugin,file,old)==="changed")return notice("authorTargetDirty");
    }
    graphAuthorWrite(plugin,capture.editor,graphOnly.edits);
    notice("authorMetadataOnly");
  };
  async function choose(mode){
    if(!unchanged())return notice("authorChanged");
    if(mode==="relation")return only();
    if(mode!=="anchor"||!external)return;
    if(!closed()||!resolves())return only();
    const ticket={file,generation:capture.generation,approved:false};
    plugin.nativeTargetWrite=ticket;
    let written=false;
    try{
      await vault.process(file,data=>{
        // Throwing is intentional: returning even the same string could write
        // over a concurrent edit. This callback must remain synchronous.
        if(data!==old||!unchanged()||!closed()||!resolves()||plugin.nativeTargetWrite!==ticket||ticket.approved)
          throw Error("Native block precondition changed");
        ticket.approved=true;
        return proposal.next;
      });
      written=true;
      // A notification while read() is pending can concern a *later* edit,
      // not necessarily this write. Discard that read even for the same file.
      let reading=stamp(),current=await read();
      if(!steady(reading)&&plugin.generation===ticket.generation){
        reading=stamp();current=await read();
      }
      if(!ticket.approved||!steady(reading)||current!==proposal.next||!closed()||!resolves())
        return notice("authorPartial");
      // Only the exact target modify notification may advance the ticket.
      if(ticket.generation!==capture.generation)capture.generation=ticket.generation;
      if(!valid())return notice("authorPartial");
      graphAuthorWrite(plugin,capture.editor,planned.edits);
      notice("authorAcrossDone");
    }catch{
      // No blind rollback: another note may already use this target, or it
      // may have changed since process(). Never remove a user's new content.
      if(written||ticket.approved)return notice("authorPartial");
      let safe=false;
      try{safe=unchanged()&&await read()===old&&unchanged();}catch{}
      if(!safe)return notice("authorChanged");
      if(graphTargetEditor(plugin,file,old)==="changed")return notice("authorTargetDirty");
      graphAuthorWrite(plugin,capture.editor,graphOnly.edits);
      notice("authorUnlinked");
    }finally{if(plugin.nativeTargetWrite===ticket)plugin.nativeTargetWrite=null;}
  }
  const picker=new GraphAuthorPicker(plugin,external?"authorAcrossTitle":"authorProtectedSlot",
    external?["relation","anchor"]:["cancel","relation"],
    mode=>graphText(settings,external?(mode==="anchor"?"authorAcrossAdd":"authorAcrossOnly"):
      (mode==="cancel"?"templateCancel":"authorGraphOnlyChoice"),{path}),
    mode=>{if(mode!=="cancel")void choose(mode).catch(()=>notice("authorFailedSafe"));});
  if(external)picker.setPlaceholder(graphText(settings,"authorAcrossWarning",{path}));
  picker.open();
}
async function finishGraphAuthoring(plugin,capture,kind,chosen){
  const {app}=plugin,{vault}=app;
  const notice=key=>graphAuthorNotice(plugin,key);
  if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
  const index=await plugin.getIndex(),sourceNode=index.nodes.get(capture.source.node.id),target=index.nodes.get(chosen.id);
  if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
  if(index.duplicates.has(capture.source.node.id)||sourceNode&&sourceNode.path!==capture.path)return notice("authorAmbiguous");
  if(!target||target.id===capture.source.node.id||target.path!==chosen.path||
     target.heading!==chosen.heading||target.anchor!==chosen.anchor)return notice("authorTargetChanged");
  const file=vault.getAbstractFileByPath(target.path),same=target.path===capture.path;
  if(!file||file.extension!=="md")return notice("authorTargetChanged");
  const mtime=file.stat?.mtime,size=file.stat?.size,generation=plugin.generation;
  const targetText=same?capture.text:await (vault.read?.(file)??vault.cachedRead(file));
  const sourceFile=vault.getAbstractFileByPath(capture.path);
  if(!graphAuthorStillCurrent(plugin,capture)||!sourceFile||sourceFile!==capture.file||generation!==plugin.generation||
    !graphSourceEligible(plugin,sourceFile,index,capture.source)||!["proof","note"].includes(kind))return notice('authorChanged');
  const matched=vault.getAbstractFileByPath(target.path)===file&&file.path===target.path&&file.stat?.mtime===mtime&&
    file.stat?.size===size&&graphAuthorTarget(targetText,target.path,target,plugin.settings,same?capture.review:null);
  if(!matched?.place?.range)return notice("authorTargetChanged");
  const live=matched.place.node;
  if(live.related.some(r=>r.id===capture.source.node.id))return notice(kind==="proof"?"authorOpposing":"authorDuplicate");
  if(kind==="note"&&live.deps.includes(capture.source.node.id))return notice("authorOpposing");
  if(plugin.settingsWrite)return notice("authorSettingsBusy");
  const change=wiki=>graphAuthorChange(capture.source,capture.caret,kind,target.id,wiki,app,sourceFile,file);
  const graphOnly=change(null);
  if(graphOnly.error)return notice(graphOnly.error);
  const commit=(plan,key)=>{
    if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
    graphAuthorWrite(plugin,capture.editor,plan.edits);
    notice(key);
  };
  // Even a graph-only edge cannot name a result that a live editor removed.
  const state=same?"local":graphTargetEditor(plugin,file,targetText);
  if(state==="changed")return notice("authorTargetDirty");
  if(plugin.settings.insertRelationshipWiki===false)return commit(graphOnly,"authorMetadataOnly");
  // Check before even proposing an anchor. Confirmation can only record
  // the edge, never reinterpret a protected position or move the cursor.
  if(!graphWikiSlot(capture.source,capture.caret))
    return graphConfirmAuthoring(plugin,capture,target,file,targetText,graphOnly);
  if(state==="busy"||!same&&!target.anchor&&state!=="closed")return commit(graphOnly,"authorUnlinked");
  const native=graphAuthorAnchor(app,file,matched);
  const proposal=!target.anchor&&graphPrepareNative(matched.place,targetText,plugin.settings);
  const anchor=native||(proposal?"^"+proposal.anchor:"");
  if(!anchor)return commit(graphOnly,"authorUnlinked");
  const wiki=graphAuthorWiki(app,capture.path,{...live,anchor:anchor.slice(1),heading:anchor});
  if(!wiki)return commit(graphOnly,"authorUnlinked");
  const planned=change(wiki);
  if(planned.error)return notice(planned.error);
  if(!proposal)return commit(planned,planned.existing?"authorEdgeOnly":"authorDone");
  if(planned.existing)return commit(graphOnly,"authorUnlinked");
  if(same){
    planned.edits.push(...proposal.edits);
    planned.edits.sort((a,b)=>a.from.line-b.from.line||a.from.ch-b.from.ch);
    return commit(planned,"authorDone");
  }
  if(typeof vault.process!=="function"||typeof vault.read!=="function"||state!=="closed")
    return commit(graphOnly,"authorUnlinked");
  proposal.next=graphApplyLineEdits(targetText,proposal.edits);
  if(!proposal.next)return commit(graphOnly,"authorUnlinked");
  graphConfirmAuthoring(plugin,capture,target,file,targetText,graphOnly,{proposal,planned,wiki});
}
