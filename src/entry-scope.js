// Capture scalar identities only. A menu or picker must not keep an editor,
// leaf or full index alive; a same-path replacement is a different document.
const graphEntryTokens=new WeakMap();
function graphEntryToken(object){
  if(!object)return null;
  if(!graphEntryTokens.has(object))graphEntryTokens.set(object,Symbol());
  return graphEntryTokens.get(object);
}
function graphEntryScope(plugin,file){
  const ws=plugin.app.workspace;
  return {path:file.path,fileKey:graphEntryToken(file),leafKey:graphEntryToken(ws.activeLeaf),
    viewKey:graphEntryToken(ws.activeLeaf?.view),activeKey:graphEntryToken(ws.activeEditor?.editor),
    leafEditorKey:graphEntryToken(ws.activeLeaf?.view?.editor),
    windowKey:graphEntryToken(plugin.graphWindows),epoch:plugin.authorEpoch,generation:plugin.generation,
    mtime:file.stat?.mtime,size:file.stat?.size};
}
function graphEntryCurrent(plugin,scope){
  const ws=plugin.app.workspace,file=ws.getActiveFile();
  return !!file&&file.path===scope.path&&file===plugin.app.vault.getAbstractFileByPath(scope.path)&&
    graphEntryToken(file)===scope.fileKey&&graphEntryToken(ws.activeLeaf)===scope.leafKey&&
    graphEntryToken(ws.activeLeaf?.view)===scope.viewKey&&graphEntryToken(ws.activeEditor?.editor)===scope.activeKey&&
    graphEntryToken(ws.activeLeaf?.view?.editor)===scope.leafEditorKey&&
    graphEntryToken(plugin.graphWindows)===scope.windowKey&&scope.epoch===plugin.authorEpoch&&
    scope.generation===plugin.generation&&scope.mtime===file.stat?.mtime&&scope.size===file.stat?.size;
}
function graphEntryCaret(editor){
  if(!editor)return null;
  const list=editor.listSelections?.();
  if(list&&(list.length!==1||list[0].anchor.line!==list[0].head.line||
      list[0].anchor.ch!==list[0].head.ch))return null;
  if(!list&&editor.somethingSelected?.())return null;
  const pos=editor.getCursor?.()??list?.[0]?.head;
  if(!Number.isSafeInteger(pos?.line)||pos.line<0||!Number.isSafeInteger(pos.ch)||pos.ch<0)return null;
  if(list&&(list[0].head.line!==pos.line||list[0].head.ch!==pos.ch))return null;
  return {line:pos.line,ch:pos.ch,editorKey:graphEntryToken(editor)};
}
function graphLaunchSpot(local,ranges,line){
  if(!local||!ranges?.size||!Number.isSafeInteger(line))return null;
  let found=null;
  for(const node of local){
    const r=ranges.get(node.id);
    if(!r||line<r.startLine||line>r.endLine)continue;
    if(found)return null;
    found=node;
  }
  return found;
}
function graphEntryEditor(plugin,scope){
  if(!graphEntryCurrent(plugin,scope))return null;
  const ws=plugin.app.workspace,view=ws.activeLeaf?.view,owner=ws.activeEditor||view;
  if(owner?.file!==ws.getActiveFile()||view?.getMode?.()==="preview"||
     view?.editor&&view.editor!==owner.editor)return null;
  const caret=graphEntryCaret(owner.editor);
  return caret&&caret.editorKey===scope.editorKey&&caret.line===scope.line&&caret.ch===scope.ch?owner.editor:null;
}
// Compare the local declarations, not only the selected result. A change in B
// can alter A's incoming/outgoing graph even if A's own record is identical.
function graphEntryMatches(plugin,path,parsed){
  const saved=plugin.cache.get(path)?.parsed;
  return !!saved&&parsed.nodes.length===saved.nodes.length&&
    parsed.nodes.every((node,i)=>plugin.graphCore.sameNode(saved.nodes[i],node));
}
function graphLaunchVerify(plugin,file,index,action){
  const editor=graphEntryEditor(plugin,action);
  if(!editor?.getValue||action.path!==file.path)return null;
  // The only full-text read is on explicit invocation. Require a unique live
  // v1 range and a matching canonical node. A heading is never a fallback.
  const info=graphLocations(editor.getValue(),file.path,plugin.settings);
  if(!graphEntryMatches(plugin,file.path,info.parsed))return null;
  const here=graphLaunchSpot(info.parsed.nodes,info.ranges,action.line);
  if(!here||action.id&&action.id!==here.id)return null;
  const node=index.nodes.get(here.id);
  if(!node||node.path!==file.path||index.duplicates.has(here.id)||!plugin.graphCore.sameNode(node,here))return null;
  const place=graphLocationFor(info,node);
  return place?.range?node:null;
}
function graphPreviewFresh(plugin,scope){
  if(!graphEntryCurrent(plugin,scope)||plugin.snapshotGeneration!==plugin.generation)return false;
  const entry=plugin.cache.get(scope.path);
  return entry?.mtime===scope.mtime&&entry?.size===scope.size;
}
// Only a deliberate click can consult the index. A hot Reading mirror can
// already contain new edges while the saved node still has the same ID.
async function graphDependencyIndex(plugin,scope,current,hotSource=null){
  const index=current()?await plugin.getLatestIndex(current):null;
  if(!index||index!==plugin.snapshot||!current()||!graphPreviewFresh(plugin,scope))return null;
  const {path}=scope,witnesses=plugin.graphRefresh.witnesses;
  if(witnesses.sourceConfirmed(path,plugin.cache.get(path),hotSource))return index;
  const saved=await plugin.app.vault.cachedRead(plugin.app.workspace.getActiveFile());
  if(!current()||index!==plugin.snapshot||!graphPreviewFresh(plugin,scope))return null;
  if(typeof saved!=="string"||hotSource!==null&&saved!==hotSource||!witnesses.matchesSaved(path,saved))
    throw Error(graphText(plugin.settings,"dependencySaveFirst"));
  return index;
}
function graphPreviewPick(plugin,scope,n){
  if(!plugin.graphWindows)return;
  const current=plugin.snapshot?.nodes.get(n.id);
  if(!graphPreviewFresh(plugin,scope)||!current||current.path!==scope.path||plugin.snapshot.duplicates.has(n.id)||
     current.anchor!==n.anchor||current.title!==n.title){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  plugin.graphWindows.node(n.id,scope.dependencies?"before":"all");
}
async function graphPreviewHere(plugin,dependencyScope=null){
  const {workspace}=plugin.app,file=workspace.getActiveFile();
  if(file?.extension!=="md"){new Notice(graphText(plugin.settings,"openNoteFirst"));return;}
  const scope=dependencyScope?{...dependencyScope,dependencies:true}:graphEntryScope(plugin,file);
  const valid=()=>graphEntryCurrent(plugin,scope);
  const index=dependencyScope?await graphDependencyIndex(plugin,scope,valid):await plugin.getLatestIndex(valid);
  if(!plugin.graphWindows||graphEntryToken(plugin.graphWindows)!==scope.windowKey)return;
  if(!index||index!==plugin.snapshot||!valid()||plugin.snapshotGeneration!==plugin.generation){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  const view=workspace.activeLeaf?.view,owner=workspace.activeEditor||view;
  // Preview is explicit. Inspect only the current editor once; a pending edit
  // or an unsaved whole-note replacement must not preview a stale graph.
  if(owner?.file===file&&view?.getMode?.()!=="preview"&&owner.editor?.getValue&&
     !graphEntryMatches(plugin,scope.path,scan(owner.editor.getValue(),scope.path,plugin.settings))){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  const here=[];
  for(const n of plugin.cache.get(scope.path)?.parsed?.nodes||[]){
    const current=index.nodes.get(n.id);
    if(current?.path===scope.path&&!index.duplicates.has(n.id))here.push(current);
  }
  if(!here.length){new Notice(graphText(plugin.settings,"graphPreviewEmpty"));return;}
  if(!graphPreviewFresh(plugin,scope)){new Notice(graphText(plugin.settings,"graphEntryChanged"));return;}
  if(!scope.dependencies&&here[0].paper){plugin.openQuickGraph({...scope,paper:here[0].paper});return;}
  if(here.length===1){graphPreviewPick(plugin,scope,here[0]);return;}
  new GraphNodePreviewPicker(plugin,here,scope).open();
}

function graphLaunchStable(plugin,editor,path,entry,hint){
  // While unconfirmed structural edits are in flight a stale line can still
  // belong to a valid sibling in the saved note. Do not label it as that ID.
  if(plugin.graphRefresh?.witnesses?.stable?.(path,entry))return true;
  const r=entry?.parsed?.ranges?.get(hint.id);
  if(!r||!editor?.getLine)return false;
  try{
    return editor.getLine(r.startLine-1)?.trim()==="<!-- math-range:start "+hint.id+" -->"&&
           MGIndex.readRangeEnd(editor.getLine(r.endLine+1))?.id===hint.id;
  }catch{return false;}
}

