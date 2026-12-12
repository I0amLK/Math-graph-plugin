"use strict";
// Runs the assembled plugin. The editor/DOM are simulated; this is not a
// claim about cursor/focus/keyboard behavior in a native Obsidian session.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs");
const api=new Proxy({},{get(){return class{};}});
const source=fs.readFileSync(require.resolve("../main.js"),"utf8"),mod={exports:{}};
const runtime=new Function("module","require",source+"\nreturn {graphNamedTemplates,graphTemplateSource,graphTemplateCompile,"+
  "graphTemplateEdit,graphText};")(mod,()=>api);
const g=mod.exports.logic,p="Demo.md";
const presets=[{name:"Linear",kind:"lemma",body:"**Lemma.** The kernel of ${1:the map} is zero.",after:"**Proof.**"},
   {name:"Another",kind:"lemma",body:"One {{cursor}} space.",after:""}];
const settings=g.normalizeGraphSettings({language:"en",nodeTemplates:presets});
function insert(text,item,config=settings){
  const rows=text.split(/\r?\n/),caret={line:rows.length-1,ch:rows.at(-1).length};
  const source=runtime.graphTemplateSource(text,caret,p,config);
  assert.ok(!source.error,source.error);
  const idx=g.makeIndex([{path:p,text}],config);
  const edit=runtime.graphTemplateEdit({text,path:p,caret,source},item,idx,config);
  assert.ok(!edit.error,edit.error);
  assert.equal(edit.changes.length,1);const c=edit.changes[0];
  assert.deepEqual(c.from,caret);assert.deepEqual(c.to,caret);
  const out=text+c.text,{from,to}=edit.selection,row=out.split(/\r?\n/)[from.line];
  return {out,row,chunk:c.text,selected:row.slice(from.ch,to.ch),from};
}
const find=(name,s=settings)=>runtime.graphNamedTemplates(s).find(t=>t.name===name);
test("same type has reusable names and separate definitions; saved records survive localization",()=>{
  const en=runtime.graphNamedTemplates(settings);
  assert.deepEqual(en.filter(t=>t.kind==="lemma").map(t=>t.name),["Lemma","Lemma + proof","Linear","Another"]);
  const copy=g.normalizeGraphSettings({...JSON.parse(JSON.stringify(settings)),language:"zh-CN"});
  assert.deepEqual(copy.nodeTemplates,presets);
  assert(find("引理＋证明",copy));assert.equal(find("Linear",copy).body,presets[0].body);
  assert.equal(g.normalizeGraphSettings({}).nodeTemplates,undefined);
});
test("two insertions create two independent unanchored results with one field each",()=>{
  const a=insert("## H\r\n\r\n",find("Linear"));assert.equal(a.selected,"the map");
  assert(a.chunk.indexOf("**Proof.**")>a.chunk.indexOf("math-range:end"));
  const b=insert(a.out,find("Another"));assert.equal(b.selected,"");assert.equal(b.row.slice(0,b.from.ch),"One ");
  assert(!/(^|[^\r])\n/.test(b.out));const parsed=g.scan(b.out,p,settings);
  assert.equal(new Set(parsed.nodes.map(n=>n.id)).size,2);
  assert.doesNotMatch(b.out,/\^|"anchor":/);
  assert(parsed.nodes.every(n=>n.heading==="H"&&n.deps.length===0));
});
test("all built-in type choices and display names are literal, not source code",()=>{
  for(const label of ["{{cursor}}","Proof","证明","**Name**","%%","${1:inject}"]){
    const s=g.normalizeGraphSettings({language:"en",nodeKinds:{claim:{label,color:"#010203"}}});
    const choice=find(label,s);assert.equal(choice.kind,"claim");
    const a=insert("",choice,s);assert.equal(a.selected,"Write the statement here.");
    assert(!a.out.includes("{{cursor}}")&&!a.out.includes("${1:"));
  }
});
test("selection may land after the frame; default caret never follows a math delimiter",()=>{
  const a=insert("",{name:"Sum",kind:"definition",body:"One.\n\n$$\nx+y\n$$",after:"Proof. ${1:sum}"});
  assert.equal(a.selected,"sum");assert.equal(a.row,"Proof. sum");
  const b=insert("",{name:"Sum",kind:"definition",body:"One.\n\n$$\nx+y\n$$",after:""});
  assert.equal(b.row.slice(0,b.from.ch),"One.");
});
test("never create a second declaration from a template or infer proof semantics",()=>{
  for(const body of ["## A","Claim ^abc","Claim\n\n**Proof.** X","Claim\n\n~~~math-dependency\nid: X\n~~~",
      "X.\n\n$$\nY","X.\n\n<!-- math-range:start X -->","X {{cursor}}{{cursor}}","X $y{{cursor}}$"]){
    const error=runtime.graphTemplateCompile({body},settings).error;
    assert(error,body);assert.doesNotMatch(runtime.graphText(settings,error),/[\u3400-\u9fff]/);
  }
  const {out}=insert("",{name:"Mention",kind:"lemma",body:"See [[#^x|other]].",after:"Proof. See [[Other]]."});
  assert.deepEqual(g.scan(out,p,settings).nodes[0].deps,[]);
});
test("display math and partial structures reject safely",()=>{
  for(const text of ["$$\nx=1\n","<!-- math-range:start Demo -->\n\n","---\ntitle: X\n","~~~\n"]){
    const source=runtime.graphTemplateSource(text,{line:text.split("\n").length-1,ch:0},p,settings);
    assert(source.error,text);
  }
});
