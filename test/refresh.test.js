"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const source=fs.readFileSync(require.resolve("../main.js"),"utf8"),host={exports:{}};
const editorInfoField={},editorAPI={editorInfoField,ViewPlugin:{fromClass:C=>C}};
const obsidian=new Proxy({editorInfoField},{get:(o,k)=>o[k]||class{}});
new Function("require","module",source)(p=>p==="obsidian"?obsidian:editorAPI,host);
const lib=host.exports.logic;
const doc=(rows,deny=false)=>{
 const s=rows.join("\n");
 return {length:s.length,iter(){assert.equal(deny,false,"Unexpected full editor traversal");return [s];},lineAt(pos){
  let from=s.lastIndexOf("\n",pos-1)+1,to=s.indexOf("\n",pos);if(to<0)to=s.length;
  return {number:s.slice(0,from).split("\n").length,text:s.slice(from,to),length:to-from,from,to};
 }};
};
function update(view,rows,line,to){
 const startState=view.state,prev=rows[line];
 const from=rows.slice(0,line).reduce((n,r)=>n+r.length+1,0);
 rows[line]=to;const state={doc:doc(rows),field:startState.field};
 const c={length:startState.doc.length,newLength:state.doc.length,
  iterChangedRanges:cb=>cb(from,from+prev.length,from,from+to.length),
  iterChanges:cb=>cb(from,from+prev.length,from,from+to.length,{iter:()=>[to]})};
 view.state=state;
 return {startState,state,docChanged:true,changes:c};
}
function fake(){
 const map=new Map(),known=new Map(),events={},cleanup=[];
 const vault={
  on(ev,fn){events[ev]=fn;return {ev,fn};},
  getAbstractFileByPath:path=>map.get(path),
  getMarkdownFiles:()=>Array.from(map.values()),
  async cachedRead(f){if(f.fail)throw Error("File read failed");return known.get(f.path);}
 };
 function put(path,text){
  const f=map.get(path)||{path,extension:"md",stat:{mtime:1,size:1}};
  map.set(path,f);known.set(path,text);return f;
 }
 const plugin={app:{vault},settings:{},register:fn=>cleanup.push(fn),registerEvent(){},registerEditorExtension(C){this.Editor=C;}};
 const refresh=lib.installGraphRefresh(plugin,{...lib,graphText:(_,key)=>key,editorAPI});
 return {map,known,events,put,plugin,refresh,vault,close:()=>cleanup.forEach(f=>f())};
}
const A=["---","paper_id: P","---","## Tests","<!-- math-range:start A -->","**Lemma A** ^a","$$x$$","body",
  lib.packRangeEnd("A",{v:1,kind:"lemma",anchor:"a",title:"Lemma A"})];
const B=["---","paper_id: Q","---","## Next","<!-- math-range:start B -->","Result. ^b","",
  lib.packRangeEnd("B",{v:1,kind:"theorem",anchor:"b",depends_on:["A"]})].join("\n");
async function test(){
 const {map,known,events,put,plugin,refresh:r,vault,close}=fake();
 const rows=[...A,...Array(12000).fill("paragraph")],f=put("a.md",rows.join("\n"));
 const note=put("b.md",B);put("plain.md","# Heading\nOnly a chapter");
 const view={state:{doc:doc(rows),field:()=>({file:f})}},editor=new plugin.Editor(view);
 let idx=await r.getIndex();
 assert.equal(idx.nodes.size,2);
 assert.equal(plugin.cache.size,3);
 assert.deepEqual(plugin.cache.get(f.path).parsed.ranges.get("A"),{path:"a.md",startLine:5,endLine:7});
 assert.equal(idx.nodes.get("A").anchor,"a");assert.equal(r.stats.scans,3);
 let count=0;const off=plugin.graphCore.subscribe(d=>{
  if(d.paths.includes("a.md")&&plugin.cache.has("a.md"))count++;
 });
 const initialRevision=idx.nodeRevision;
 for(let i=0;i<100;i++){
  const line=i%2?6:11999,prev=r.stats.reads;
  editor.update(update(view,rows,line,i%2?"$$x+"+i+"$$":"body "+i));
  assert.equal(r.stats.reads,prev); // editor itself performs no I/O
  known.set(f.path,rows.join("\n"));events.modify(f);
  idx=await r.getIndex();assert.equal(idx.nodeRevision,initialRevision);
 }
 assert.equal(r.stats.inventory,1);assert.equal(r.stats.reused,100);assert.equal(r.stats.scans,3);
 assert.equal(r.stats.editor.inspectedLines,200);assert.equal(count,100);
 // External modification matching the previous byte length and file stat must still win.
 editor.update(update(view,rows,7,"body 2"));
 const external=rows.join("\n").replace('"title":"Lemma A"','"title":"Lemma Z"');
 known.set(f.path,external);events.modify(f);idx=await r.getIndex();
 assert.equal(idx.nodes.get("A").title,"Lemma Z");assert.equal(r.stats.scans,4);
 // Reattach an identical source, then edit the v1 closing boundary.
 known.set(f.path,rows.join("\n"));events.modify(f);await r.getIndex();
 editor.update(update(view,rows,8,rows[8].replace("Lemma A","Fresh")));known.set(f.path,rows.join("\n"));events.modify(f);
 assert.equal((await r.getIndex()).nodes.get("A").title,"Fresh");
 assert.equal(r.stats.scans,6);
 // Move an end marker while keeping the graph's node metadata identical.
 const revision=idx.nodeRevision;
 [rows[7],rows[8]]=[rows[8],rows[7]];known.set(f.path,rows.join("\n"));events.modify(f);
 idx=await r.getIndex();assert.equal(idx.nodeRevision,revision);
 assert.equal(plugin.cache.get(f.path).parsed.ranges.get("A").endLine,6);
 // An in-flight read completes after a second edit. It must not commit.
 const original=vault.cachedRead;let done;
 vault.cachedRead=async file=>{vault.cachedRead=original;return new Promise(resolve=>{done=resolve;});};
 events.modify(note);const p=r.getIndex();
 known.set(note.path,B.replace('["A"]','["C"]'));events.modify(note);done(B);
 idx=await p;assert.deepEqual(idx.nodes.get("B").deps,["C"]);assert.equal(r.stats.discarded,1);
 const d=put("sub/f.md",B.replaceAll(" B "," C "));events.create(d);await r.getIndex();
 assert(idx.nodes.has("C"));map.delete("sub/f.md");events.delete({path:"sub",children:[]});
 await r.getIndex();assert(!idx.nodes.has("C"));assert(idx.usedBy.get("C").has("B"));
 const before=plugin.generation;events.modify({path:"asset.pdf",extension:"pdf"});
 assert.equal(plugin.generation,before);assert.equal(r.stats.inventory,1);
 note.fail=true;events.modify(note);idx=await r.getIndex();assert.equal(idx.errors.length,1);
 assert.equal(plugin.snapshotGeneration,-1);assert(!idx.nodes.has("B"));
 note.fail=false;idx=await r.getIndex();assert.equal(idx.errors.length,0);assert(idx.nodes.has("B"));
 const oldPath=note.path;note.path="changed.md";map.delete(oldPath);put(note.path,B);events.rename(map.get(note.path),oldPath);
 idx=await r.getIndex();assert.equal(idx.nodes.get("B").path,note.path);assert(!plugin.cache.has(oldPath));
 off();editor.destroy();close();assert.equal(idx.nodes.size,0);assert.equal(plugin.cache.size,0);
 assert.equal(r.witnesses.size,0);assert.equal(plugin.graphCore.subscriberCount,0);
 await assert.rejects(r.getIndex(),/unloaded/);
 console.log("PASS: 12,016-line editor, 100 single-line edits incl 50 display formulas, stale race, failure recovery, rename, folder delete, anchors, generation and lifecycle",r.stats);
}
test().catch(e=>{console.error(e);process.exitCode=1});
