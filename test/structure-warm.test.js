"use strict";
// Black-box comparisons through the assembled view, host events and editor extension.
// Neither cache fixture is a claim about how a particular Obsidian version interprets
// Setext headings. Exercise both the presence and absence of a host-supplied heading.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {host,meta,api}=require("./support.cjs");
const mod={exports:{}},editorAPI={editorInfoField:{},ViewPlugin:{fromClass:C=>C}};
const ob=new Proxy({...api,editorInfoField:editorAPI.editorInfoField},{get:(o,k)=>o[k]||class{}});
const source=fs.readFileSync(require.resolve("../main.js"),"utf8");
const {mgChapterInput,mgChapterOpen,mgChapterWatch}=new Function("module","require",source+
  "\nreturn {mgChapterInput,mgChapterOpen,mgChapterWatch}")(mod,id=>id==="obsidian"?ob:editorAPI);
const lib=mod.exports.logic;
const path="set/Source.md",other="set/Proof.md",req={scope:"book",bookScope:{kind:"folder",value:"set"}};
const premise=["<!-- math-range:start A -->","**Lemma** ^a","ordinary","more",lib.packRangeEnd("A",{v:1,kind:"lemma",anchor:"a",title:"Foundation"})];
const proof=["---","paper_id: RESULT","---","## Uses","<!-- math-range:start B -->","**Result** ^b",
  "Apply [[Source#^a|the premise]].",lib.packRangeEnd("B",{v:1,kind:"theorem",anchor:"b",title:"Result",depends_on:["A"]})].join("\n");
const front=["---","paper_id: PREV","---"];
const defaultRows=[...front,"## Intro","",...premise];
function controlled(md,treatSetext){
 const data=meta(md),rows=md.split("\n");
 const value=/^paper_id:[ \t]*(?:>-[ \t]*)?(?:\n[ \t]+)?(PREV|NEXT|RESULT)[ \t]*$/m.exec(md);
 data.frontmatter.paper_id=value?.[1];
 if(treatSetext){
  const line=rows.findIndex(s=>s.startsWith("First "));
  if(line>=0) data.headings.push({level:2,heading:rows.slice(line,line+3).join(" "),
    position:{start:{line,col:0},end:{line:line+3,col:2}}});
 }
 return data;
}
function doc(text){
 return {length:text.length,iter:()=>[text],lineAt(pos){
   const from=pos===0?0:text.lastIndexOf("\n",pos-1)+1;
   let to=text.indexOf("\n",pos);if(to<0)to=text.length;
   return {from,to,length:to-from,number:text.slice(0,from).split("\n").length,text:text.slice(from,to)};
 }};
}
async function start(rows,treat){
 const docs={[path]:rows.join("\n"),[other]:proof};
 const {app,files,calls,cache}=host(docs),events={},cleanup=[],watch=new Map();
 const file=files.get(path);
 for(const p of Object.keys(docs))cache.set(p,controlled(docs[p],treat));
 app.vault.on=(key,fn)=>{events[key]=fn;return {key,fn}};
 app.vault.getMarkdownFiles=()=>[...files.values()];
 app.metadataCache.on=(key,fn)=>{watch.set(key,fn);return key;};
 app.metadataCache.offref=key=>watch.delete(key);
 const plugin={app,settings:{},register:fn=>cleanup.push(fn),registerEvent(){},registerEditorExtension(C){this.C=C;}};
 const ref=lib.installGraphRefresh(plugin,{...lib,editorAPI,graphText:(_,key)=>key});
 const view={state:{doc:doc(docs[path]),field:()=>({file})}},editor=new plugin.C(view);
 await ref.getIndex();
 async function change(next,line){
   const prev=docs[path],startState=view.state;
   // Replace the changed suffix of one row, or a contiguous multi-row insertion/removal.
   const from=prev.split("\n").slice(0,line).reduce((n,row)=>n+row.length+1,0);
   let a=prev.length,b=next.length;
   while(a>from&&b>from&&prev[a-1]===next[b-1]){a--;b--;}
   const state={doc:doc(next),field:startState.field};view.state=state;
   editor.update({startState,state,docChanged:true,changes:{
      length:prev.length,newLength:next.length,iterChangedRanges:cb=>cb(from,a,from,b),
      iterChanges:cb=>cb(from,a,from,b,{iter:()=>[next.slice(from,b)]})
   }});
   docs[path]=next;cache.set(path,controlled(next,treat));
   events.modify(file);return ref.getIndex();
 }
 function chapter(tier){return mgChapterInput({app,plugin,mgChapterMode:tier},req,plugin.graphCore.index,()=>true);}
 async function snapshot(){
   const i=await ref.getIndex(),book=lib.bookProjection(i,req.bookScope);
   const ranks=lib.bookRankRows(book.nodes,book.metrics.direct).map(row=>[row.node.id,row.score,row.rank]);
   const opened=[];
   for(const id of ["A","B"]){
     const n=i.nodes.get(id);let target=null;
     if(n){assert(await mgChapterOpen(app,{path:n.path,expectedId:n.id,subpath:"#^"+n.anchor}));target=calls.at(-1)[0];}
     opened.push([id,target]);
   }
   const byTier=tier=>{
    const data=chapter(tier),model=data.model;
    const result={owners:[...data.owners].sort(),groups:[...model.chapters].map(g=>[g.key,g.label,g.size]).sort(),
     details:[...model.bundles,...model.innerBundles].map(b=>[b.key,b.count,b.sites,model.details(b)]).sort()};
    model.dispose();return result;
   };
   const span=p=>[...plugin.cache.get(p).parsed.ranges].sort();
   return {ids:[...i.nodes.keys()].sort(),nodes:[...i.nodes].sort(),errors:i.errors,
      edges:[...plugin.graphCore.edges()].map(e=>e.key).sort(),incoming:[...(i.usedBy.get("A")||[])],
      papers:[...i.papers].map(([p,set])=>[p,[...set].sort()]).sort(),ranks,opened,
      source:span(path),proof:span(other),book:byTier("book"),section:byTier("section")};
 }
 function close(){editor.destroy();for(const fn of cleanup)fn();}
 return {ref,docs,plugin,file,cache,watch,chapter,app,change,snapshot,close};
}
const cases=[
 ["YAML continuation",["---","paper_id:","  PREV","---",...defaultRows.slice(3)],2,"  NEXT"],
 ["YAML folded scalar (host metadata)",["---","paper_id: >-","  PREV","---",...defaultRows.slice(3)],2,"  NEXT"],
 ["inline YAML",defaultRows,1,"paper_id: NEXT"],
 ["Setext 3-line title", [...front,"First Title","second","third","--","",...premise],3,"First Replacement"],
 ["new short Setext dash",defaultRows,8,"-"],
 ["new short Setext pair",defaultRows,8,"--"],
 ["blank before underline", [...defaultRows.slice(0,8),"","--",...defaultRows.slice(9)],8,"prose"],
 ["de-indent before underline",[...defaultRows.slice(0,8),"    code","--",...defaultRows.slice(9)],8,"code"],
 ["list to prose before underline",[...defaultRows.slice(0,8),"- item","--",...defaultRows.slice(9)],8,"item"],
 ["open opaque fence",defaultRows,7,"~~~other"],
 ["multiline pre closer",[...front,"<pre",'class="x">',"sample","</pre>","",...defaultRows.slice(3)],4,'class="x"'],
 ["multiline div closer",[...front,"<div",'class="x">',"sample","</div>","",...defaultRows.slice(3)],4,'class="x"'],
 ["multiline self-closing tag",[...front,"<pre",'class="x"/>',"",...defaultRows.slice(3)],4,'class="x">'],
 ["unchanged comparison operator",[...defaultRows.slice(0,7),"when a > b",...defaultRows.slice(8)],7,"when c > b",true],
 ["move both anchors by inserting a paragraph above the range",defaultRows,4,"new paragraph\n"],
 ["ordinary edit",defaultRows,7,"new words",true],
 ["whole-line display formula",[...defaultRows.slice(0,7),"$$x+y$$",...defaultRows.slice(8)],7,"$$x+z$$",true]
];
for(const [label,[from,to],fast] of [
 ["inline formula",["Equation $x$ here.","Equation $y$ here."],true],
 ["inline prose",["Equation $x$ here.","Equation $x$ over here."],true],
 ["inline exponent",["Use $z^2$ today","Use $z^3$ today"],true],
 ["display exponent",["$$a=x^2$$","$$a=y^2$$"],true],
 ["formula and native id",["Claim $x$ here ^real","Claim $y$ here ^real"],true],
 ["wiki unchanged",["See [[#^a|text]] now x.","See [[#^a|text]] now y."],true],
 ["wiki column shifted",["由 [[#^a|A]] 推出。","由此处的 [[#^a|A]] 推出。"],true],
 ["wiki target changes",["See [[#^a|text]] now.","See [[#^b|text]] now."],false],
 ["wiki alias changes",["See [[#^a|text]] now.","See [[#^a|Test]] now."],false],
 ["native block changes",["x $z^2$ ^real","x $z^2$ ^Real"],false],
 ["inline becomes display",["$x$","$$x$$"],false],
 ["delimiter change",["x $a$","x $a"],false],
 ["escaped delimiter",["x \\$a$","x \\$b$"],false],
 ["caret added",["$xy$","$x^y$"],false],
 ["caret removed",["$$a=x^2$$","$$a=x2$$"],false],
 ["unclosed wiki",["See [[#^a|text]]","See [[#^a|text]"],false],
 ["ambiguous math",["$x$ and $y$","$x$ and $z$"],false],
 ["formula split",["Equation $x$ here.","Equation $x$\r\nhere."],false]
]){
 const rows=defaultRows.slice();rows[7]=from;
 cases.push([label,rows,7,to,fast]);
}
for(const [name,initial,line,replacement,fast] of cases)test("warm == fresh: "+name,async()=>{
 for(const treat of [false,true]){
  const live=await start(initial,treat);
  try{
   const before=await live.snapshot();
   assert.deepEqual(before.ids,["A","B"]);assert.equal(before.edges.length,1);
   assert.deepEqual(before.opened,[["A","set/Source.md#^a"],["B","set/Proof.md#^b"]]);
   const next=[...initial];next[line]=replacement;
   for(const [step,rows] of [next,initial].entries()){
    const {stats}=live.ref,scans=stats.scans,reads=stats.reads;
    await live.change(rows.join("\n"),line);
    assert.equal(stats.inventory,1);assert.equal(stats.reads-reads,1);
    assert.equal(stats.scans-scans,fast?0:1,"only affected file may be rescanned");
    const fresh=await start(rows,treat);
    try{
     const actual=await live.snapshot();
     assert.deepEqual(actual,await fresh.snapshot());
     assert.deepEqual(actual.incoming,["B"]);
     if(step)assert.deepEqual(actual,before);
     else if(name.includes("YAML"))assert.equal(new Map(actual.book.owners).get("A"),"NEXT");
     else if(name.startsWith("move")){
      assert.equal(actual.source[0][1].startLine,before.source[0][1].startLine+1);
      for(const key of ["edges","opened","ranks","papers"])assert.deepEqual(actual[key],before[key]);
     }
    }finally{fresh.close();}
   }
  }finally{live.close();}
 }
});
test("metadata delivered after undo may not replace the current line or membership",async()=>{
 const live=await start(defaultRows,false);
 try{
   const before=await live.snapshot(),src=live.docs[path];
   await live.change(src.replace("## Intro","\n## Intro"),3);
   const moved=live.cache.get(path);
   await live.change(src,3);
   const data=live.chapter("section"),events=[];
   data.position=(path,meta)=>events.push(meta.blocks.a.position.start.line);
   const release=mgChapterWatch({app:live.app,plugin:live.plugin},data,()=>true,()=>assert.fail("stale metadata caused a remount"));
   try{
     live.watch.get("changed")(live.file,src,moved);
     live.watch.get("changed")(live.file,src,controlled(src.replace("PREV","NEXT"),false));
     assert.deepEqual(events,[6,6]);assert.deepEqual(await live.snapshot(),before);
   }finally{release();data.model.dispose();}
 }finally{live.close();}
});

// A native block identifier at the end of a multi-line paragraph is usable
// only while *every* earlier row still belongs to that paragraph. The proof
// node and its edge, in contrast, survive loss of the native locator.
for(const [label,replacement,eligible] of [
 ["asterisks","***",false],["underscores","___",false],
 ["GFM separator"," :--|:-- ",false],["link definition","[id]: citation",false],
 ["spaced thematic"," _ _ _ ",false],["same-width prose","Another claim.",true],
 ["shorter prose","Short.",true]
])test("implicit paragraph anchor: "+label+" and undo",async()=>{
 const initial=[...front,"## Intro","","<!-- math-range:start A -->","",
   "Lead paragraph.","Definition. ^a","",lib.packRangeEnd("A",{v:1,kind:"definition",title:"First"})];
 // Check equal-width edits as well as replacements with a different length.
 if(!eligible)initial[7]="P".repeat(replacement.length);
 const live=await start(initial,false);
 const {ref,plugin}=live,stats=ref.stats;
 try{
   const stale=plugin.graphCore.index.nodes.get("A");
   assert.equal(stale.anchor,"a");
   for(const [row,canJump] of [[replacement,eligible],[initial[7],true]]){
     const rows=initial.slice();rows[7]=row;
     const before={...stats};
     await live.change(rows.join("\n"),7);
     assert.equal(stats.inventory,1);assert.equal(stats.reads-before.reads,1);
     assert.equal(stats.scans-before.scans,eligible?0:1);
     const fresh=await start(rows,false);
     try{
       const index=plugin.graphCore.index,node=index.nodes.get("A");
       assert.deepEqual([...index.nodes].sort(),[...fresh.plugin.graphCore.index.nodes].sort());
       assert.deepEqual([...index.usedBy.get("A")],["B"]);
       assert.deepEqual([...plugin.graphCore.edges()],[...fresh.plugin.graphCore.edges()]);
       const parsed=plugin.cache.get(path).parsed;
       assert.deepEqual(parsed,fresh.plugin.cache.get(path).parsed);
       assert.equal(node.anchor,canJump?"a":undefined);
       assert.equal(parsed.anchorLines.get("A"),canJump?8:-1);
       assert.equal(await mgChapterOpen(live.app,{path:stale.path,expectedId:stale.id,subpath:"#^a"}),canJump);
       assert.equal(await mgChapterOpen(live.app,{path:node.path,expectedId:node.id,subpath:"#^a"}),canJump);
     }finally{fresh.close();}
   }
 }finally{live.close();}
});

