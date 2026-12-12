// Copy indexed slices so V8 cannot keep the full Markdown string alive.
function copyIndexText(text){return text.split("").join("");}
function readPaperId(text){
  const front=/^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]||"";
  return copyIndexText(/^paper_id:\s*["']?([A-Za-z][A-Za-z0-9._-]*)["']?\s*$/m.exec(front)?.[1]||"");
}
// Declarations are virtual one-line blocks on closing boundaries. They reuse
// native anchor validation, per-note scope, core deltas and the normal reader.
function mgDerivedTitle(row){
  const raw=row.replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"").trim();
  // A body wiki, including one inserted by the relationship command, must not
  // silently rename the result to its target. Keep links only as a last resort.
  const head=raw.slice(0,512),plain=head.replace(/\[\[[^\]\n]+\]\]/g," ").trim();
  const text=plain||head.replace(/\[\[([^\]\n]+)\]\]/g,(_,v)=>v.split("|").at(-1));
  return [...graphHeadingDisplay(text.replace(/[\t ]+/g," "))].slice(0,96).join("").trim();
}
function scan(text,path,settings,blockRanges=null,preparedOutline=null,byFence=null,context=null) {
  if(!text.includes("math-range"))return {nodes:[],errors:[]};
  const tr=graphTranslator(settings),outline=preparedOutline??graphAuthorOutline(text);
  const {rows,headings,fences,rangeScan}=outline;
  if(context){context.rows=rows;context.fences=fences;context.rangeScan=rangeScan;context.titleLines=new Map();}
  const nodes=[],errors=[],paper=readPaperId(text);
  if(rangeScan.limited||rangeScan.broken)errors.push(tr(rangeScan.limited?"markLimit":"markBroken"));
  let heading="",h=0;
  for(const fence of fences){
    if(fence.tag!==TAG)continue;
    const {range}=fence,{id,data,startLine,endLine}=range;
    while(h<headings.length&&headings[h].line<fence.start){
      const current=headings[h++];heading=current.setext?"":current.name;
    }
    let first=startLine;
    while(first<=endLine&&!rows[first].trim())first++;
    const title=data.title||first<=endLine&&mgDerivedTitle(rows[first]);
    if(!title||graphHasControls(title,true)||headings[h-1]?.endHeading>=startLine){
      errors.push(tr("scanError",{path,line:fence.start+1,message:tr("markBroken")}));continue;
    }
    if(context&&!data.title)context.titleLines.set(first,nodes.length);
    const native=data.anchor??graphExistingParagraphAnchor(outline,first,endLine);
    const node={id:copyIndexText(id),title:copyIndexText(title),anchor:native?copyIndexText(native):undefined,kind:copyIndexText(data.kind),
      deps:(data.depends_on||[]).map(copyIndexText),related:(data.related_to||[]).map(term=>{
        const [target,kind]=term.split("@");return {id:copyIndexText(target),kind:copyIndexText(kind)};
      }),path,paper,heading:copyIndexText(heading),tags:(data.tags||[]).map(copyIndexText),remark:copyIndexText(data.remark||"")};
    nodes.push(node);byFence?.set(fence.start,node);
  }
  if(rangeScan.ranges.length!==nodes.length&&!errors.length)errors.push(tr("markBroken"));
  // A v1 declaration belongs to its paired range, not to a native block.
  // Only consumers that need native links pay for checking physical markers.
  if(nodes.length&&(blockRanges||context)){
    const spans=blockRanges??new Map();
    mgGraphAnchorSpans(outline,nodes,spans);
    if(context){
      // -1 means explicitly unverified. Undefined is used by projections that
      // receive no parser evidence and must not be substituted here.
      context.anchorLines=new Map();
      for(const n of nodes)context.anchorLines.set(n.id,spans.get(n.id)?.start??-1);
    }
  }
  return {nodes,errors};
}

// A user may already have written a native block ID after creating a frame.
// Only the end of a complete first paragraph is eligible. A declaration, if
// present, always wins: editing or moving a declared marker cannot rebind it.
function graphExistingParagraphAnchor(outline,first,last){
  const {rows,opaque}=outline;
  let end=first;
  while(end<=last&&rows[end].trim()&&!/^ {0,3}(?:\$\$|\\\[)/.test(rows[end])){
    if(opaque.has(end)||graphUnsafeParagraphRow(rows[end]))return;
    end++;
  }
  if(end===first)return;
  const row=rows[end-1],match=NATIVE_PARAGRAPH_ANCHOR.exec(row);
  if(!match||graphAuthorUnsafeMath(outline,end-1,row.lastIndexOf("^")))return;
  // With no explicit binding, several existing paragraph IDs must not make
  // the first one the implicit destination of the entire statement.
  for(let i=first;i<=last;i++){
    if(i===end-1||opaque.has(i)||!NATIVE_ANY_BLOCK_MARK.test(rows[i]))continue;
    if(!graphAuthorUnsafeMath(outline,i,rows[i].lastIndexOf("^"))&&!graphAuthorInFence(outline,i))return;
  }
  return match[1];
}
function graphUnsafeParagraphRow(row){
  // Markdown thematic breaks may contain spaces. Table separators do not
  // require outer pipes. Neither can be turned into an anchored paragraph.
  if(/^\s*[-_*][\s*_-]*$/.test(row)||row.includes("|")&&/^[\t :|=-]+$/.test(row))return true;
  return /^(?: {4}| {0,3}\t| {0,3}(?:[>#|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|(?:---+|\*\*\*+|___+)\s*$|\[[^\]]+\]:))/.test(row);
}

// Masked examples are not native locators. A duplicate claim, duplicate marker,
// mismatch or placement outside this exact range invalidates only the locator.
function mgGraphAnchorSpans(outline,nodes,spans){
  const claims=new Map(),nodesById=new Map();
  for(const n of nodes){
    if(!n.anchor)continue;
    nodesById.set(n.id,n.anchor);
    const key=n.anchor.toLowerCase();
    claims.set(key,claims.has(key)?null:{node:n,line:-1});
  }
  if(!claims.size)return;
  let i=0;
  for(let line=outline.body;line<outline.rows.length;line++){
    const fence=outline.fences[i];
    if(fence?.start===line){
      if(fence.end===null)break;
      line=fence.end;i++;continue;
    }
    if(outline.opaque.has(line))continue;
    const row=outline.rows[line],m=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(!m)continue;
    const key=m[1].toLowerCase(),record=claims.get(key);
    if(!record)continue;
    const marker=row.lastIndexOf("^"+m[1]);
    if(outline.math.get(line)?.some(([from,to])=>marker>=from&&marker<to))continue;
    if(record.line!==-1||m[1]!==record.node.anchor||!NATIVE_PARAGRAPH_ANCHOR.test(row))claims.set(key,null);
    else record.line=line;
  }
  for(const {id,data,startLine,endLine} of outline.rangeScan.ranges){
    const key=data.anchor??nodesById.get(id);
    if(!key)continue;
    const claim=claims.get(key.toLowerCase());
    if(claim?.node.id===id&&startLine<=claim.line&&claim.line<=endLine)
      spans.set(id,{start:claim.line,end:endLine+1});
  }
}

function blockProofSection(text,n){return graphLocationBody(text,n);}
