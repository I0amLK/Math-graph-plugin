async function graphTemplateFreshIndex(plugin,capture){
  // An already-running refresh may predate an unrelated vault change.
  for(let attempt=0;attempt<2;attempt++){
    if(!graphAuthorStillCurrent(plugin,capture))return {error:"authorChanged"};
    const index=await plugin.getIndex();
    if(!graphAuthorStillCurrent(plugin,capture))return {error:"authorChanged"};
    if(plugin.snapshotGeneration===plugin.generation)return {index};
  }
  return {error:"templateIndex"};
}
function graphTemplateKinds(settings){
  const custom=Object.keys(settings.nodeKinds).filter(key=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)).sort();
  const builtIn=Object.keys(GRAPH_BUILTIN_KINDS).filter(key=>key!=="unknown");
  return new Map([...custom,...builtIn].map(key=>[key,{...nodeKindInfo(key,settings)}]));
}
// Named snippets are ordinary Markdown, not a scripting language. Keep only
// bounded, named user records on disk. Never cache a parsed document or snippet
// on the typing path. Validate content on explicit save and insertion.
function graphTemplateRecords(values){
  const out=[],seen=new Set();
  if(!Array.isArray(values))return out;
  for(const v of values){
    const name=graphLabel(v?.name),key=name.toLowerCase();
    if(!name||seen.has(key)||typeof v.kind!=="string"||!GRAPH_KIND_KEY.test(v.kind)||
        typeof v.body!=="string"||!v.body.trim()||v.body.length>4096||
        v.after!=null&&(typeof v.after!=="string"||v.after.length>2048))continue;
    out.push({name,kind:v.kind,body:v.body,after:v.after??""});seen.add(key);
    if(out.length===64)break;
  }
  return out;
}
function graphNamedTemplates(settings){
  const types=graphTemplateKinds(settings),tr=graphTranslator(settings),items=[];
  for(const [kind,{label}] of types){
    // A display name is not template source. Never interpret user-chosen
    // markup, placeholder tokens or a proof heading as snippet syntax.
    const title=/[$\[\]{}\\*<>\x60^#%|~]|^(?:proof|证明)[.。:：]?$/i.test(label)||graphHasControls(label,true)?
      tr("templateSafeLabel"):label;
    const body=tr(kind==="definition"?"templateDefinition":"templateDefault",{label:title});
    items.push({kind,name:label,label,body,after:""});
    if(kind==="lemma"||kind==="theorem")
      items.push({kind,name:tr("templateWithProof",{label}),label,body,after:tr("templateProof")});
  }
  for(const entry of settings.nodeTemplates??[]){
    const label=types.get(entry.kind)?.label;
    if(label)items.push({...entry,label,custom:true});
  }
  return items;
}

function graphTemplateCompile(entry,settings,path=""){
  const {body,after=""}=entry;
  if(!body.trim()||body.length>4096||after.length>2048)return {error:"templateSize"};
  const parts={},zero={line:0,ch:0};
  for(const [key,raw] of Object.entries({body,after})){
    if(key==="after"&&!raw.trim()){parts.after="";continue;}
    const src=raw.replace(/\r\n/g,"\n").replace(/\n[ \t\n]*$/,"");
    // Only two explicit literal tokens. Substitution is non-recursive and
    // does not interpret TeX dollar signs, slashes, replacement strings etc.
    let bad=false;
    const text=src.replace(/\{\{cursor\}\}|\$\{1:([^{}\n]+)\}/g,(m,v,at)=>{
      if(parts.slot)bad=true;
      const prefix=src.slice(0,at).split("\n");
      parts.slot={part:key,line:prefix.length-1,ch:prefix.at(-1).length,length:v?.length??0};
      return v??"";
    });
    if(bad||/\{\{cursor|\$\{\d+[:}]/.test(text))return {error:"templateSlot"};
    const rows=text.split("\n"),end={line:rows.length-1,ch:rows.at(-1).length};
    if(!rows[0].trim()||!rows.at(-1).trim()||/<!--|%%|[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/.test(text)||
       rows.some(r=>NATIVE_ANY_BLOCK_MARK.test(r)||/^ {0,3}(?:\x60{3,}|~{3,})/.test(r)))
      return {error:"templateBlocked"};
    const plan=mgMarkPrepare(text,{anchor:zero,head:end},{path,settings});
    if(!plan.ok||plan.existing||key==="body"&&/^\s*(?:(\*{1,2}|_{1,2})(?:Proof|证明)[.。:：]?\1[.。:：]?|(?:Proof|证明)[.。:：])(?=\s|$|[\u3400-\u9fff])/i.test(text))
      return {error:"templateBlocked"};
    if(parts.slot?.part===key){
      const {line,ch,length}=parts.slot,outline=graphAuthorOutline(text);
      if(graphAuthorUnsafeInline(rows[line],ch)||graphAuthorUnsafeInline(rows[line],ch+length)||
        outline.math.get(line)?.some(([a,b])=>ch<b&&ch+length>a))return {error:"templateSlot"};
    }
    parts[key]=text;
    if(key==="body"){
      parts.plan=plan;
      // A template ending in display math should never focus a delimiter.
      const firstBoundary=rows.findIndex(r=>!r.trim()||/^ {0,3}(?:\$\$|\\\[)/.test(r));
      const line=firstBoundary<0?end.line:firstBoundary-1;
      parts.defaultCaret={part:key,line,ch:rows[line].length,length:0};
    }
  }
  return parts;
}

// Validate the current note once on invocation, then again in its *resulting*
// form before committing. Neither pass is registered as an editor listener.
function graphTemplateSource(text,caret,path,settings){
  if(text.length>4000000||caret.line>=100000)return {error:"markLimit"};
  const eol=text.includes("\r\n")?"\r\n":"\n";
  if(/\r(?!\n)/.test(text)||eol.length>1&&/(?:^|[^\r])\n/.test(text))return {error:"templateUnsafe"};
  const outline=graphAuthorOutline(text),{line,ch}=caret,{rows,headings}=outline,row=rows[line];
  if(rows.length>100000)return {error:"markLimit"};
  if(outline.brokenFront||line<outline.body||typeof row!=="string"||!Number.isInteger(ch)||
    ch<0||ch>row.length||outline.opaque.has(line)||graphAuthorInFence(outline,line)||
    graphAuthorUnsafeInline(row,ch)||graphAuthorUnsafeMath(outline,line,ch)||
    /^ {0,3}(?:[>|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|\$\$|\\\[|\\\]|\[[^\]]+\]:)/.test(row)||
    NATIVE_ANY_BLOCK_MARK.test(row))return {error:"templateUnsafe"};
  const heading=headings.find(h=>line>=h.line&&line<=h.endHeading);
  const boundary=i=>!rows[i]?.trim()||i<outline.body||headings.some(h=>i===h.line||i===h.endHeading)||
    outline.fences.some(f=>i===f.start||i===f.end)||/^<!-- math-range:/.test(rows[i]);
  if(heading?heading.setext||ch!==row.length:row.trim()&&!(
      ch===0&&boundary(line-1)||ch===row.length&&boundary(line+1)))return {error:"templateUnsafe"};
  if(outline.rangeScan?.unsupported&&!outline.rangeScan.broken)return {error:"markUnsupported"};
  const report=graphLocations(text,path,settings,outline);
  if(report.parsed.errors.length)return {error:"authorMalformed"};
  if(report.markers.length!==2*report.ranges.size||report.locations.size!==report.parsed.nodes.length)
    return {error:"markBroken"};
  const known=new Set(report.markers);
  for(const i of outline.opaque)if(/^\s*<!--\s*math-range\s*:/.test(rows[i])&&!MGIndex.graphIndentedCode(rows[i])&&!known.has(i))return {error:"markBroken"};
  for(const [id,range] of report.ranges)if(report.locations.get(id)?.range!==range)return {error:"markBroken"};
  for(const loc of report.locations.values()){
    const lower=loc.range?loc.range.startLine-1:loc.span?.start;
    if(lower!=null&&line>=lower&&line<=loc.block.end)return {error:"templateInside"};
  }
  const from=rows.slice(0,line).reduce((n,r)=>n+r.length+eol.length,0)+ch;
  const before=ch&&row.trim()?"\n\n":ch||rows[line-1]?.trim()?"\n":"";
  const after=ch<row.length||line===rows.length-1||rows[line+1].trim()?"\n\n":"\n";
  return {from,before,after,eol,report};
}
function graphTemplateEdit(capture,entry,index,settings){
  const {caret,text,path,source}=capture,{from,before,after,eol,report}=source;
  const plan=graphTemplateCompile(entry,settings,path);
  if(plan.error)return plan;
  const marked=plan.plan.finish(index,entry.kind);
  if(!marked.ok)return {error:marked.reason};
  const {id,anchor}=marked;
  // Keep the heading-independent title recognizable and distinguish repetitions.
  const caption=/\{\{cursor|\$\{\d+[:}]|<!--|\x60{3}|~{3}/.test(entry.name)?graphText(settings,"templateSafeLabel"):entry.name;
  const title=caption+" · "+id.slice(-6);
  const lines=marked.change.text.split("\n"),last=lines.length-1;
  lines[last]=MGIndex.packRangeEnd(id,{v:1,kind:entry.kind,anchor,title});
  if(!lines[last])return {error:"templateBlocked"};
  const chunk=lines.join("\n");
  const body=chunk+(plan.after?"\n\n"+plan.after:"");
  const insert=(before+body+after).replace(/\n/g,eol);
  const candidate=text.slice(0,from)+insert+text.slice(from);
  if(candidate.length>4000000)return {error:"markLimit"};
  const checked=graphLocations(candidate,path,settings),node=checked.locations.get(id);
  if(!node?.range||node.node.anchor!==anchor||node.node.kind!==entry.kind||node.node.title!==title||
    node.node.deps.length||node.node.related.length||checked.parsed.errors.length||
    checked.locations.size!==report.locations.size+1||checked.ranges.size!==report.ranges.size+1)
    return {error:"markConflict"};
  for(const [key,prior] of report.locations){
    const now=checked.locations.get(key);
    if(!now||prior.node.heading!==now.node.heading||prior.node.anchor!==now.node.anchor||
      !!prior.range!==!!now.range)return {error:"markConflict"};
  }
  const slot=plan.slot??plan.defaultCaret;
  const line=caret.line+before.length+(slot.part==="body"?2:chunk.split("\n").length+1)+slot.line;
  const selection={from:{line,ch:slot.ch},to:{line,ch:slot.ch+slot.length}};
  return {changes:[{from:caret,to:caret,text:insert}],selection};
}

async function openGraphNodeTemplate(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  const notify=(key,values)=>{if(plugin.mgGraphTransaction)graphAuthorNotice(plugin,key,values);};
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||
    ctx?.getMode?.()==="preview"||typeof editor.transaction!=="function")
    return notify("authorEditNote");
  const caret=graphAuthorCaret(editor);
  if(!caret)return notify("templateSelection");
  const text=editor.getValue(),source=graphTemplateSource(text,caret,file.path,plugin.settings);
  if(source.error)return notify(source.error);
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,path:file.path,text,caret,source};
  plugin.authorRequest=capture.request;
  plugin.templatePicker?.close?.();
  const items=graphNamedTemplates(plugin.settings),tr=graphTranslator(plugin.settings);
  async function commit(entry){
    if(!items.includes(entry))return;
    const {index,error}=await graphTemplateFreshIndex(plugin,capture);
    if(error)return notify(error);
    if(plugin.snapshotGeneration!==plugin.generation)return notify("templateIndex");
    if(plugin.settingsWrite)return notify("templateChanged");
    if(!graphAuthorStillCurrent(plugin,capture)||ctx?.getMode?.()==="preview"||
        workspace.getActiveFile()!==file||ctx?.file&&ctx.file!==file||
        workspace.activeEditor&&workspace.activeEditor.editor!==editor)return notify("authorChanged");
    const current=graphNamedTemplates(plugin.settings);
    if(!current.some(t=>t.name===entry.name&&t.kind===entry.kind&&t.label===entry.label&&
      t.body===entry.body&&t.after===entry.after&&t.custom===entry.custom))return notify("templateChanged");
    const edit=graphTemplateEdit(capture,entry,index,plugin.settings);
    if(edit.error)return notify(edit.error);
    plugin.mgGraphTransaction(editor,edit,"math-dependency-template");
    notify("templateDone",{name:entry.name});
  }
  const modal=plugin.templatePicker=new GraphAuthorPicker(plugin,"templateChoose",items,
    t=>t.name+" · "+t.kind+(t.custom?" · "+tr("templateCustom"):""),t=>{void commit(t).catch(()=>notify("templateSavedErrorInsert"));});
  const close=modal.onClose?.bind(modal);
  modal.onClose=()=>{if(plugin.templatePicker===modal)plugin.templatePicker=null;close?.();};
  modal.open();
}

class GraphTemplateList extends Modal{
  constructor(plugin){super(plugin.app);this.plugin=plugin;}
  onOpen(){this.opened=true;this.draw();}
  onClose(){this.opened=false;this.contentEl.empty();}
  draw(){
    if(!this.opened)return;
    const {settings}=this.plugin,tr=graphTranslator(settings),el=this.contentEl;
    const owner=this.plugin.graphWindows;
    const open=(entry,seed)=>owner===this.plugin.graphWindows&&new GraphTemplateEditor(this.plugin,entry,()=>this.draw(),seed).open();
    const duplicate=(row,item)=>row.addButton(b=>b.setButtonText(tr("templateCopy")).onClick(()=>open(null,item)));
    el.empty();
    el.createEl("h2",{text:tr("templatePresets")});
    new Setting(el).setDesc(tr("templatePresetsHelp"))
      .addButton(b=>b.setButtonText(tr("templateAdd")).onClick(()=>open(null)));
    const types=graphTemplateKinds(settings);
    for(const item of settings.nodeTemplates??[]){
      const row=new Setting(el).setName(item.name).setDesc((types.get(item.kind)?.label??tr("templateMissingKind"))+" · "+item.kind);
      row.addButton(b=>b.setButtonText(tr("templateEdit")).onClick(()=>open(item)));
      duplicate(row,item);
    }
    el.createEl("h3",{text:tr("templateBuiltin")});
    for(const item of graphNamedTemplates(settings))if(!item.custom)
      duplicate(new Setting(el).setName(item.name).setDesc(item.kind),item);
  }
}
class GraphTemplateEditor extends Modal{
  constructor(plugin,entry,updated,seed){super(plugin.app);this.plugin=plugin;this.entry=entry;this.updated=updated;this.seed=seed;}
  onClose(){this.contentEl.empty();}
  onOpen(){
    const {plugin,entry,contentEl:el}=this,owner=plugin.graphWindows,settings=plugin.settings,tr=graphTranslator(settings);
    const types=graphTemplateKinds(settings);
    const seed=entry??this.seed;
    let kind=seed?.kind??"lemma",name=entry?.name??"",body=seed?.body??"",after=seed?.after??"";
    if(this.seed)name=tr("templateCopyName",{name:[...this.seed.name].slice(0,30).join("")});
    el.createEl("h2",{text:tr(entry?"templateEdit":"templateAdd")});
    new Setting(el).setName(tr("templateName")).addText(t=>t.setValue(name).onChange(v=>{name=v;}));
    new Setting(el).setName(tr("templateKind")).addDropdown(t=>{
      if(!types.has(kind))t.addOption(kind,tr("templateMissingKind"));
      for(const [key,type] of types)t.addOption(key,type.label+" · "+key);
      t.setValue(kind).onChange(v=>{kind=v;});
    });
    new Setting(el).setName(tr("templateBody")).setDesc(tr("templateHelp"))
      .addTextArea(t=>t.setValue(body).onChange(v=>{body=v;}));
    new Setting(el).setName(tr("templateAfter")).setDesc(tr("templateAfterHelp"))
      .addTextArea(t=>t.setValue(after).onChange(v=>{after=v;}));
    const message=el.createEl("p",{cls:"mg-warning"});message.setAttribute("aria-live","polite");
    const commit=async remove=>{
      if(this.saving)return;
      const record={name:graphLabel(name),kind,body,after};
      if(!remove){
        const p=graphTemplateCompile(record,settings);
        if(p.error){message.textContent=tr(p.error);return;}
      }
      let error="templateSavedError";this.saving=true;
      try{
        if(await plugin.updateGraphSettings(s=>{
          const list=[...(s.nodeTemplates??[])],at=entry?list.findIndex(t=>t.name===entry.name):list.length;
          if(entry&&(at<0||JSON.stringify(list[at])!==JSON.stringify(entry))){
            error="templateChanged";throw Error(error);
          }
          if(remove)list.splice(at,1);
          else{
            if(!mgMarkSameType(s,kind,types.get(kind)?.label)){error="templateMissingKind";throw Error(error);}
            if(!record.name||graphHasControls(record.name,true)||graphNamedTemplates(s).some(t=>
                !(t.custom&&t.name===entry?.name)&&t.name.toLowerCase()===record.name.toLowerCase())){
              error="templateNameInvalid";throw Error(error);
            }
            if(at>=64){error="templateSize";throw Error(error);}
            list[at]=record;
          }
          return {...s,nodeTemplates:list};
        },owner)){this.updated();this.close();}
      }catch{message.textContent=tr(error);}
      finally{this.saving=false;}
    };
    const actions=new Setting(el);
    actions.addButton(b=>b.setButtonText(tr("save")).onClick(()=>commit(false)));
    actions.addButton(b=>b.setButtonText(tr("templateCancel")).onClick(()=>this.close()));
    if(entry)actions.addButton(b=>b.setButtonText(tr("templateRemove")).onClick(()=>commit(true)));
  }
}

