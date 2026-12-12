"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const raw=fs.readFileSync(path.resolve(__dirname,"../main.js"),"utf8");
const stub=new Proxy({},{get(){return class{};}});
const mod={exports:{}};
new Function("module","require","globalThis",raw)(mod,()=>stub,{crypto:{randomUUID:()=>"test"}});
const g=mod.exports.logic;
const settings=g.normalizeGraphSettings({nodeKinds:{claim:{label:"Claim",color:"#334455"},proof:{label:"Proof",color:"#443322"}}});
function plan(text,start,stop,kind="lemma",index=g.makeIndex([{path:"A.md",text}],settings)){
  const rows=text.split(/\r?\n/);
  return g.mgMarkSelection(text,{anchor:{line:start,ch:0},head:{line:stop,ch:rows[stop].length}},{path:"A.md",settings,index,kind});
}
function apply(text,result){
  assert(result.ok,result.reason);
  const {change:c}=result;if(!c)return text;
  const eol=text.includes("\r\n")?"\r\n":"\n",rows=text.split(/\r?\n/);
  assert.equal(c.from.ch,0);assert.equal(c.to.ch,rows[c.to.line].length);
  return [...rows.slice(0,c.from.line),c.text,...rows.slice(c.to.line+1)].join(eol);
}
const parse=text=>g.scan(text,"A.md",settings);
test("new: first paragraph stays untouched; complete equations and CRLF survive; explicit proof remains outside",()=>{
  const text=["## Same","","**Lemma.** Line one","Line two","","$$","A=\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}","$$","","**Proof.** Later."].join("\r\n");
  const a=plan(text,2,7),out=apply(text,a),parsed=parse(out);
  assert.deepEqual(parsed.errors,[]);assert.equal(parsed.nodes[0].anchor,a.anchor);
  const r=g.graphFileContext(out,"A.md",parsed).ranges.get(a.id);
  const body=out.split("\r\n").slice(r.startLine,r.endLine+1).join("\r\n");
  assert.equal(a.anchor,undefined);assert.doesNotMatch(out,/\^|"anchor":/);
  assert(!body.includes("Proof"));assert(!/(^|[^\r])\n/.test(out));
  assert.equal(body.trim(),text.split("\r\n").slice(2,8).join("\r\n"));
  assert.equal(plan(out,r.startLine,r.endLine).change,null);
  assert(!out.includes("> [!"));
});
test("two nodes share a heading but not an ID or existing unresolved proof dependency",()=>{
  const text="## Same\n\nFirst\n\nSecond",index=g.makeIndex([{path:"B.md",text:"<!-- math-range:start P -->\n\nOther. ^p\n\n<!-- math-range:end P {\"v\":1,\"kind\":\"lemma\",\"anchor\":\"p\",\"depends_on\":[\"mg-test\"]} -->"}],settings);
  const a=plan(text,2,2,"lemma",index),one=apply(text,a);
  assert.equal(a.id,"mg-test-2");
  const last=one.split("\n").length-1;
  const b=plan(one,last,last,"claim",index),both=apply(one,b);
  assert.equal(b.id,"mg-test-3");assert.notEqual(a.id,b.id);assert(!a.anchor&&!b.anchor);
  assert.deepEqual(parse(both).nodes.map(n=>[n.kind,n.heading]),[["lemma","Same"],["claim","Same"]]);
  assert.equal(plan(both,0,both.split("\n").length-1).ok,false);
});
test("resize keeps native ID, exact old metadata including tags, dependencies, and references",()=>{
  const fence=g.packRangeEnd("L",{v:1,kind:"lemma",anchor:"alpha",tags:["math"],depends_on:["D"],related_to:["E@example"],remark:"keep"});
  const text="## Shared\n\n<!-- math-range:start L -->\n\nResult ^alpha\n\n"+fence+"\n\nNext\n\n**Proof.** Later.";
  const end=text.split("\n").indexOf("Next"),expanded=apply(text,plan(text,4,end));
  assert(expanded.includes(fence));assert.deepEqual(parse(expanded),parse(text));
  const moved=apply(expanded,plan(expanded,6,6)),r=parse(moved);
  assert(moved.includes(fence));assert.equal(r.nodes[0].id,"L");
  assert(moved.indexOf("Result ^alpha")<moved.indexOf("<!-- math-range:start L"));
  const spans=new Map();g.scan(moved,"A.md",settings,spans);assert(!spans.has("L"));
  const shrunk=apply(expanded,plan(expanded,4,4));
  assert.equal(shrunk,text);
});
test("fail closed on partial formulas, metadata, frontmatter, code, heading and malformed ranges",()=>{
  for(const [s,start,end] of [
    ["Text\n\n$$\nx\n$$",0,3],["Text\n\n\\[\nx\n\\]",0,3],
    ["---\nkey: value\n---\n\nText",1,1],["~~~js\n\nText\n\n~~~",2,2],
    ["## Same\n\nText",0,2],
    ["<!-- math-range:start X -->\n\nText",2,2],
    ["<!-- math-range:start X -->\n<!-- math-range:start Y -->\n\nText\n\n<!-- math-range:end Y -->\n<!-- math-range:end X -->",3,3]
  ])assert.equal(plan(s,start,end).ok,false,s);
});
test("proof header safety is not a blanket prohibition on custom proof nodes or prose",()=>{
  assert.equal(plan("Result\n\n*Proof.* Here",0,2,"claim").reason,"markProof");
  assert.equal(plan("Result\n\n证明：由引理可得。",0,2).reason,"markProof");
  assert(plan("**Proof.** Here",0,0,"proof").ok);
  assert(plan("The proof is short.\n\n证明这一性质需要引理。",0,2,"lemma").ok);
});


for(const [paragraphs,implicit] of [
 ["First.\n\nSecond. ^b",undefined],
 ["First. ^a\n\nSecond. ^b",undefined],
 ["First. ^a\nSecond. ^b",undefined],
 ["First. ^a\n\nSecond. ^A",undefined],
 ["First. ^a\n\nSecond.", "a"],
 ["First. ^a\n\n$$\nx ^b\n$$", "a"],
 ["First.\n\n$$\nx ^2\n$$",undefined],
 ["First. ^broken.id\n\nSecond.",undefined]
])test("wrapping never moves or adopts an ambiguous native marker: "+paragraphs,()=>{
  const change=plan(paragraphs,0,paragraphs.split("\n").length-1),marked=apply(paragraphs,change);
  assert.equal(parse(marked).nodes.length,1);
  assert.equal(parse(marked).nodes[0].anchor,implicit);
  assert.equal(marked.split("\n").slice(2,-2).join("\n"),paragraphs);
  assert(!marked.includes('"anchor":'));
});
for(const marker of [""," ^wrong"," ^A"," ^a"])test("resizing a statement never repairs its native marker: "+marker,()=>{
  const tail=g.packRangeEnd("L",{v:1,kind:"lemma",anchor:"a",depends_on:["D"]});
  const text=["## Same","","<!-- math-range:start L -->","","First."+marker,"","Second.","",tail,"","Existing [[#^a]]."].join("\n");
  const shrunk=apply(text,plan(text,6,6));
  const spans=new Map(),parsed=g.scan(shrunk,"A.md",settings,spans);
  assert.deepEqual(parsed.errors,[]);assert.equal(parsed.nodes[0].id,"L");
  assert.deepEqual(parsed.nodes[0].deps,["D"]);assert(!spans.has("L"));
  assert(shrunk.includes(tail));assert(shrunk.endsWith("Existing [[#^a]]."));
  assert(shrunk.indexOf("First."+marker)<shrunk.indexOf("<!-- math-range:start L"));
});
test("preserve conflicting ordinary block IDs but reject actual intersections",()=>{
  const text="One ^aa\n\nTwo ^AA",a=plan(text,0,0),first=apply(text,a);
  const spans=new Map();g.scan(first,"A.md",settings,spans);assert(!spans.has(a.id));
  const i=first.split("\n").length-1,b=plan(first,i,i),both=apply(first,b);
  assert.equal(parse(both).nodes.length,2);
  assert.equal(plan(both,2,both.split("\n").length-3).reason,"markOverlap");
});
