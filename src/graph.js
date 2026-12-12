function makeIndex(notes,settings,cached=false){
  const core=MGIndex.createGraphCore({scan,settings,duplicateMessage:id=>graphText(settings,'idDuplicate',{id})});
  const docs=new Map();
  for(const note of notes){
    const parsed=cached?note.parsed:note.text&&typeof note.text==='object'?note.text:scan(note.text,note.path,settings);
    const prior=docs.get(note.path);
    if(!prior)docs.set(note.path,{path:note.path,parsed:{nodes:[...parsed.nodes],errors:[...parsed.errors]}});
    else{prior.parsed.nodes.push(...parsed.nodes);prior.parsed.errors.push(...parsed.errors);}
  }
  const result=core.apply({base:0,files:[...docs.values()]});
  if(!result.ok)throw Error('Invalid graph input: '+result.code);
  return result.index;
}
function graphHostEditorAPI(){
  try{const {editorInfoField}=require('obsidian'),{ViewPlugin}=require('@codemirror/view');return {editorInfoField,ViewPlugin};}
  catch{return null;}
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
