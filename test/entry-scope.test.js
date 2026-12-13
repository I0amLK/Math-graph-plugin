"use strict";
// Exercise the assembled plugin against a synthetic host; no vault or network.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api,host}=require("./support.cjs");
const js=fs.readFileSync(require.resolve("../main.js"),"utf8");
const note="Here.md",other="Other.md";
const box=(id,extra={})=>[
  "<!-- math-range:start "+id+" -->","","Statement "+id+". ^key-"+id,"","$$","x+y","$$","",
  "<!-- math-range:end "+id+" "+JSON.stringify({v:1,kind:"lemma",anchor:"key-"+id,...extra})+" -->",""
].join("\n");
const pair=box("L")+"\nOutside the frames.\n\n"+box("T");
function mock(t,here=pair,language="en",away=box("Other")){
  const h=host({[note]:here,[other]:away}),{files,app}=h,file=files.get(note);
  const notices=[],opened=[],pickers=[],modes=[],counts={getValue:0,reads:0,inventory:0};
  const obs=new Proxy({...api,getAllTags:()=>[],Notice:class{constructor(s){notices.push(s);}},
    FuzzySuggestModal:class{setPlaceholder(){}open(){pickers.push(this);}}},{get:(o,k)=>o[k]||class{}});
  const mod={exports:{}};
  const {graphText}=new Function("module","require",js+"\nreturn {graphText};")(mod,()=>obs);
  const logic=mod.exports.logic,p=new mod.exports(),ws=app.workspace;
  let pos={line:2,ch:3},live=here,active=file,mode="source",selection=null;
  const editor={getValue(){counts.getValue++;return live;},getLine(i){return live.split("\n")[i];},
    listSelections:()=>selection||[{anchor:pos,head:pos}],getCursor:()=>pos};
  const owner={editor,file,getMode:()=>mode};
  Object.assign(ws,{activeLeaf:{view:owner},activeEditor:owner,getActiveFile:()=>active});
  const read=app.vault.cachedRead;
  Object.assign(app.vault,{on(){},getMarkdownFiles(){counts.inventory++;return [...files.values()];},
    cachedRead(f){counts.reads++;return read(f);}});
  Object.assign(p,{app,settings:logic.normalizeGraphSettings({language}),authorEpoch:0,
    graphWindows:{node(id,mode="all"){opened.push(id);modes.push(mode);},quick(scope){opened.push("paper:"+scope.paper);}},
    graphLauncherLive:true,register(){},registerEvent(){}});
  p.graphRefresh=logic.installGraphRefresh(p,{...logic,graphText});
  t.after(()=>p.graphRefresh.dispose());
  const route=(source="ribbon",f=file)=>{
    const ctx=logic.graphLauncherContext(p,source==="file"?{source,file:f}:{source});
    const action=logic.graphLauncherActions(ctx).find(a=>a.kind==="node");
    return {ctx,action,run:()=>p.runGraphLauncherAction(ctx,action)};
  };
  const dependencies=(source="ribbon",f=file)=>{
    const {ctx}=route(source,f),action=logic.graphLauncherActions(ctx).find(a=>a.kind==="dependencies");
    return action&&(()=>p.runGraphLauncherAction(ctx,action));
  };
  return {p,ws,h,counts,opened,notices,pickers,modes,dependencies,route,file,owner,editor,
    active:f=>active=f,change:text=>live=text,mode:v=>mode=v,select:s=>selection=s,
    caret:(line,ch=3)=>pos={line,ch}};
}
const paper="---\npaper_id: HERE\n---\n";
const bare=id=>box(id,{anchor:undefined}).replace(" ^key-"+id,"");
test("dependency menu is lazy, note-local and independent of native anchors, even with paper_id",async t=>{
  const m=mock(t,paper+bare("L")+"\n"+bare("T"),"en",paper+bare("S"));
  m.mode("preview");
  for(let i=0;i<100;i++)assert(m.dependencies());
  assert.equal(m.dependencies("file",m.h.files.get(other)),undefined);
  assert.deepEqual(m.counts,{getValue:0,reads:0,inventory:0});
  await m.dependencies()();
  const picker=m.pickers[0];assert.deepEqual(picker.getItems().map(n=>n.id),["L","T"]);
  picker.onChooseItem(picker.getItems()[1]);
  assert.deepEqual(m.opened,["T"]);assert.deepEqual(m.modes,["before"]);
  await m.p.openSettingsPreview();assert.deepEqual(m.opened,["T","paper:HERE"]);
  const one=mock(t,paper+bare("L"));
  await one.dependencies()();assert.deepEqual(one.opened,["L"]);assert.equal(one.pickers.length,0);
  assert.deepEqual(one.modes,["before"]);
  one.mode("preview");await one.route().run();assert.deepEqual(one.modes,["before","all"]);
});
test("dependency menu never adopts a different pane, stale picker or unsaved declaration",async t=>{
  const m=mock(t),action=m.dependencies();
  m.ws.activeLeaf={view:m.owner};await action();
  assert.equal(m.counts.inventory,0);
  m.change(bare("Other"));await m.dependencies()();assert.equal(m.pickers.length,0);
  m.change(pair);await m.dependencies()();
  const picker=m.pickers[0];m.p.authorEpoch++;picker.onChooseItem(picker.getItems()[0]);
  assert.deepEqual(m.opened,[]);
});
test("Reading action opens one indexed node without a picker, never substitutes a missing or duplicate ID",async t=>{
  const m=mock(t,paper+bare("L")+"\n"+bare("T"),"en",paper+bare("L")+"\n"+bare("S"));
  m.mode("preview");
  for(const id of ["L","Q","S","T"])await m.p.openReadingNodeDependencies(id,note,()=>true);
  assert.deepEqual(m.opened,["T"]);assert.deepEqual(m.modes,["before"]);
  assert.equal(m.pickers.length,0);assert.equal(m.counts.getValue,0);
  assert(m.notices.some(s=>s.includes("Duplicate ID")));
});
for(const event of ["pane","mode","source","revision","file","unload"])test("Reading dependency rejects delayed "+event,async t=>{
  const m=mock(t,bare("T"));m.mode("preview");
  let live=true;
  const pending=m.p.openReadingNodeDependencies("T",note,()=>live);
  if(event==="pane")m.ws.activeLeaf={view:m.owner};
  if(event==="mode")m.mode("source");
  if(event==="source")live=false;
  if(event==="revision")m.p.generation++;
  if(event==="file")m.h.files.set(note,{...m.file});
  if(event==="unload")m.p.graphWindows=null;
  await pending;assert.deepEqual(m.opened,[]);
});
for(const language of ["en","zh-CN"]){
 for(const [label,here] of [["empty",""],["old","~~~math-dependency\nid: Legacy\n~~~"],
   ["paper without node","---\npaper_id: P\n---\nNo nodes."],["orphan","<!-- math-range:start X -->\nOrphan."]]){
  test(language+" preview never selects another file: "+label,async t=>{
    const m=mock(t,here,language,"---\npaper_id: P\n---\n"+box("X"));
    await m.p.openSettingsPreview();
    assert.deepEqual(m.opened,[]);assert.equal(m.pickers.length,0);
    assert.match(m.notices[0],language==="en"?/No valid nodes/:/当前笔记没有有效节点/);
  });
 }
 test(language+" no active document",async t=>{
   const m=mock(t,pair,language);m.active(null);await m.p.openSettingsPreview();
   assert.equal(m.counts.inventory,0);assert.equal(m.opened.length,0);assert.equal(m.notices.length,1);
 });
}
test("reading, one node, one scoped paper, many nodes",async t=>{
  const a=mock(t,box("A"));a.mode("preview");await a.p.openSettingsPreview();
  assert.deepEqual(a.opened,["A"]);assert.equal(a.counts.getValue,0);
  const b=mock(t,"---\npaper_id: HERE\n---\n"+pair,"en","---\npaper_id: AAA\n---\n"+box("Z"));
  await b.p.openSettingsPreview();assert.deepEqual(b.opened,["paper:HERE"]);
  const c=mock(t);await c.p.openSettingsPreview();const picker=c.pickers[0];
  assert.deepEqual(picker.getItems().map(n=>n.id),["L","T"]);picker.onChooseItem(picker.getItems()[1]);
  assert.deepEqual(c.opened,["T"]);
});
for(const kind of ["file","pane","editor","mtime","modified","inactive"]){
 test("preview ignores old selection: "+kind,async t=>{
   const m=mock(t);await m.p.openSettingsPreview();const picker=m.pickers[0];
   if(kind==="file")m.active(m.h.files.get(other));
   if(kind==="pane")m.ws.activeLeaf={view:m.owner};
   if(kind==="editor")m.owner.editor={...m.editor};
   if(kind==="mtime")m.file.stat.mtime++;
   if(kind==="modified")m.p.authorEpoch++;
   if(kind==="inactive")m.p.graphWindows=null;
   picker.onChooseItem(picker.getItems()[0]);assert.deepEqual(m.opened,[]);
 });
}
for(const prefix of ["","## One\n\n","## One\n\n## One\n\n"]){
 test("same frame, cold and warm, heading prefix length "+prefix.length,async t=>{
    const m=mock(t,prefix+pair);m.caret(prefix.split("\n").length-1+17,1);
    for(let i=0;i<100;i++)assert.equal(m.route().action.label,"graphLauncherCursor");
    assert.deepEqual(m.counts,{getValue:0,reads:0,inventory:0});
    await m.route().run();assert.deepEqual(m.opened,["T"]);assert.equal(m.counts.getValue,1);
    assert.equal(m.route().action.id,"T");await m.route().run();assert.deepEqual(m.opened,["T","T"]);
    assert.equal(m.counts.getValue,2);
 });
}
for(const kind of ["column","selection","leaf","editor","file","delete","unload","epoch","generation"]){
 test("stale cold action rejected: "+kind,async t=>{
  const m=mock(t),r=m.route();
  let release;const pending=new Promise(f=>release=f),get=m.p.getIndex.bind(m.p);
  m.p.getIndex=async()=>{await pending;return get();};
  const result=r.run();
  if(kind==="column")m.caret(2,4);
  if(kind==="selection")m.select([{anchor:{line:2,ch:1},head:{line:2,ch:3}}]);
  if(kind==="leaf")m.ws.activeLeaf={view:m.owner};
  if(kind==="editor")m.owner.editor={...m.editor};
  if(kind==="file")m.active(m.h.files.get(other));
  if(kind==="delete")m.h.files.delete(note);
  if(kind==="unload")m.p.graphLauncherLive=false;
  if(kind==="epoch")m.p.authorEpoch++;
  if(kind==="generation")m.p.generation++;
  release();await result;assert.deepEqual(m.opened,[]);
 });
}
test("a nearby heading or a stale native block never chooses a sibling",async t=>{
  const m=mock(t);m.caret(11);await m.route().run();assert.deepEqual(m.opened,[]);
  m.h.cache.get(note).blocks["key-L"].position=m.h.cache.get(note).blocks["key-T"].position;
  m.caret(2);await m.route().run();assert.deepEqual(m.opened,["L"]);
});
test("stale unsaved reverse use, replacement, incomplete snapshot",async t=>{
  for(const replacement of [pair.replace('"key-T"}','"key-T","depends_on":["L"]}'),"Plain.",box("Other")]){
    const m=mock(t);await m.p.getIndex();m.change(replacement);
    await m.p.openSettingsPreview();assert.equal(m.pickers.length,0);
    await m.route().run();assert.deepEqual(m.opened,[]);
  }
  const m=mock(t);await m.p.getIndex();
  const get=m.p.getLatestIndex.bind(m.p);
  m.p.getLatestIndex=async fn=>{const i=await get(fn);m.p.snapshotGeneration=-1;return i;};
  await m.route().run();assert.deepEqual(m.opened,[]);
});
test("reading ribbon and explicit file contexts are distinct",async t=>{
  const m=mock(t,box("A"));m.mode("preview");await m.p.getIndex();
  const current=m.route(),explicit=m.route("file",m.h.files.get(other));
  m.active(null);await current.run();assert.deepEqual(m.opened,[]);
  await explicit.run();assert.deepEqual(m.opened,["Other"]);
});


// Integration: all graph entry routes are ID/range based, but none of these
// grants permission to follow a missing, ambiguous or displaced native locator.
for (const [why,edit] of [
  ["missing",s=>s.replace(" ^key-T","")],
  ["renamed",s=>s.replace(" ^key-T"," ^key-Y")],
  ["displaced",s=>s.replace(" ^key-T","")+"\nElsewhere. ^key-T"],
  ["duplicate",s=>s+"\nElsewhere. ^key-T"],
  ["both missing",s=>s.replace(" ^key-T","").replace(" ^key-L","")]
])test("entry + native locator: "+why+", same section, cold/warm/preview",async t=>{
  const text=edit("## One\n\n"+box("L")+"\nOutside.\n\n"+box("T",{depends_on:["L"]}));
  const m=mock(t,text),line=text.split("\n").findIndex(l=>l.startsWith("Statement T"));
  m.caret(line,2);
  for(let i=0;i<100;i++)assert.equal(m.route().action.label,"graphLauncherCursor");
  assert.deepEqual(m.counts,{getValue:0,reads:0,inventory:0});
  await m.route().run();assert.deepEqual(m.opened,["T"]);
  const index=await m.p.getIndex(),n=index.nodes.get("T");
  assert.deepEqual([...index.usedBy.get("L")],["T"]);
  assert.equal(index.nodes.size,3); // L, T and the unrelated note
  const cold={...m.counts};
  for(let i=0;i<100;i++)assert.equal(m.route().action.id,"T");
  assert.deepEqual(m.counts,cold);
  await m.route().run();assert.deepEqual(m.opened,["T","T"]);
  await m.p.openSettingsPreview();assert.equal(m.pickers.length,1);
  const picker=m.pickers[0];assert.deepEqual(picker.getItems().map(x=>x.id),["L","T"]);
  picker.onChooseItem(picker.getItems()[1]);assert.deepEqual(m.opened,["T","T","T"]);
  const obs=new Proxy(api,{get:(o,k)=>o[k]||class{}});
  const {openOverviewSource,graphLocationBody}=new Function("module","require",js+
    "\nreturn {openOverviewSource,graphLocationBody};")({exports:{}},()=>obs);
  assert.match(graphLocationBody(text,n),/^Statement T/);
  const jumps=[];
  m.editor.scrollIntoView=s=>jumps.push(s.from.line);
  assert(await openOverviewSource(m.p.app,n,k=>k,()=>true));
  assert.deepEqual(jumps,[line]);
  assert.deepEqual(m.h.calls,[]);
  assert.equal(m.counts.inventory,1);assert.equal(m.counts.reads,2);
});


test("unsaved split: changing dependencies but keeping the ID rejects both graph routes",async t=>{
  const text=bare("T"),m=mock(t,text);m.mode("preview");await m.p.getIndex();
  const witnesses=m.p.graphRefresh.witnesses,editor=witnesses.editor(note),reads=m.counts.reads;
  let source=text.replace('"kind":"lemma"','"kind":"lemma","depends_on":["Other"]');
  editor.bind(()=>({length:source.length,*iter(){yield source;}}));
  const open=()=>m.p.openReadingNodeDependencies("T",note,()=>true,source);
  await open();await m.dependencies()();
  assert.deepEqual(m.opened,[]);assert.equal(m.counts.reads,reads+2);
  assert(m.notices.every(s=>s.includes("Save the note")));
  source=text;
  await m.dependencies()();assert.deepEqual(m.opened,["T"]);assert.equal(m.counts.reads,reads+3);
  witnesses.commit(note,m.p.cache.get(note),text);
  await open();await m.dependencies()();
  assert.deepEqual(m.opened,["T","T","T"]);assert.equal(m.counts.reads,reads+3);
  // A stale hot mirror is not valid just because the editor already agrees.
  await m.p.openReadingNodeDependencies("T",note,()=>true,text+"!");
  assert.equal(m.opened.length,3);assert.equal(m.counts.reads,reads+4);
});
test("dependency source proof rechecks scope after the one uncertain read",async t=>{
  const text=bare("T"),m=mock(t,text);m.mode("preview");await m.p.getIndex();
  let live=true,confirm=0;
  m.p.app.vault.cachedRead=async f=>{assert.equal(f,m.file);confirm++;live=false;return text;};
  await m.p.openReadingNodeDependencies("T",note,()=>live,text);
  assert.equal(confirm,1);assert.deepEqual(m.opened,[]);
});
