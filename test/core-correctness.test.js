"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {host,api}=require("./support.cjs");
const raw=require("node:fs").readFileSync(require.resolve("../main.js"),"utf8");
const mod={exports:{}};
const ui=new Function("module","require",raw+
  "\nreturn {mgChapterOpen,mgChapterInput,mgChapterWatch,graphLocations,graphAuthorWikiNode}")(mod,()=>new Proxy(api,{get:(o,k)=>o[k]||class{}}));
const g=mod.exports.logic;
const make=(id,anchor="",body="Result",use="")=>[
  "<!-- math-range:start "+id+" -->",body+" ^"+(anchor||"auto"),"","Detail.",
  "<!-- math-range:end "+id+" "+JSON.stringify({v:1,kind:"lemma",anchor:anchor||"auto",...(use?{depends_on:[use]}:{})})+" -->",""
].join("\n");
const path="Demo.md",real="## H\n"+make("L","l");
test("a trailing comment cannot attach a result to the previous heading",()=>{
  for(const note of ["<!-- supplementary -->","%% note %%","%% note\nline %%","<!-- note\nline -->"]){
    const text="## A\n\nAlpha\n\n## B "+note+"\n\nBeta\n\n"+make("B");
    const info=ui.graphLocations(text,path,{});
    assert.match(info.locations.get("B").section.name,/^B /);
    assert.match(info.parsed.nodes[0].heading,/^B /);
  }
});
for(const [label,open,close] of [
  ["percent","%%","%%"],["HTML","<!--","-->"],["display","$$","$$"],
  ["display brackets","\\[","\\]"],["raw","<PRE class=sample>","</PRE>"],
  ["raw nested","<pre>\n<pre>","</pre>\n</pre>"],["fence","~~~~markdown","~~~~"],
  ["raw multiline","<pre\n class=sample>","</pre>"],
  ["backticks","\x60\x60\x60js","\x60\x60\x60"]
])test("independent truth: "+label+" masks ghosts and preserves live suffix on restore and undo",()=>{
  for(const anchor of ["","ghost"]){
    const phantom=make("Ghost",anchor,"Sample","L");
    const hidden=[open,phantom,close,"",real].join("\n");
    const core=g.createGraphCore({scan:g.scan});
    for(const [text,visible] of [[hidden,false],[phantom+"\n"+real,true],[hidden,false]]){
      const result=core.apply({base:core.generation,files:[{path,text}]});
      assert.equal(result.ok,true);
      const index=core.index;
      assert.deepEqual(index.errors,[]);
      assert.deepEqual([...index.nodes.keys()].sort(),visible?["Ghost","L"]:["L"]);
      assert.deepEqual([...(index.usedBy.get("L")||[])],visible?["Ghost"]:[]);
      assert.deepEqual([...core.edges()].map(e=>[e.source,e.target,e.kind]),visible?[["Ghost","L","proof"]]:[]);
      const info=ui.graphLocations(text,path,{});
      assert.equal(info.locations.has("L"),true);
      assert.equal(info.locations.has("Ghost"),visible);
    }
    core.dispose();
  }
});
test("inline examples and incomplete fenced samples inside comments do not hide the next declaration",()=>{
  for(const example of ["Syntax: \x60%%\x60", "Quoted \x60<!--\x60", "%%\n~~~math-dependency\nid: Ghost\n%%", "<!-- --> %% hidden\n~~~math-dependency\nid: Ghost\n~~~\n%%"]){
    const info=ui.graphLocations(example+"\n\n"+real,path,{});
    assert.deepEqual(info.parsed.nodes.map(n=>n.id),["L"]);
    assert.equal(info.locations.get("L").range,info.ranges.get("L"));assert.ok(info.ranges.has("L"));
  }
});
test("an unclosed visible annotation still emits exactly one diagnostic",()=>{
  const result=g.scan(real+"\n<!-- math-range:start Ghost -->",path,{});
  assert.equal(result.errors.length,1);
  assert.deepEqual(result.nodes.map(n=>n.id),["L"]);
});
test("a dotted result ID is not a dotted native anchor",()=>{
  const info=ui.graphLocations("## Results\n"+make("L.1","l-one"),path,{});
  assert.equal(info.locations.get("L.1").node.anchor,"l-one");
  assert.deepEqual(info.ranges.get("L.1"),{path,startLine:2,endLine:4});
  const bad=ui.graphLocations("## Results\n"+make("L.1","l.1"),path,{});
  assert.equal(bad.locations.size,0);
  assert.equal(bad.parsed.errors.length,1);
});
test("proof targets ignore masked copies of the same literal anchor",async()=>{
  for(const [open,close] of [["%%","%%"],["~~~~md","~~~~"],["$$","$$"],["<!--","-->"]]){
    const text=[open,real,close,"",real].join("\n");
    const {app,calls}=host({[path]:text});
    assert.equal(await ui.mgChapterOpen(app,{path,subpath:"#^l",expectedId:"L"}),true);
    assert.equal(await ui.mgChapterOpen(app,{path,subpath:"#^l",expectedId:"T"}),false);
    assert.deepEqual(calls,[[path+"#^l",path,true]]);
  }
});
test("unconfirmed native position suppresses citation, not the precise ID declaration",async()=>{
  const docs={"Lab/L.md":"## Premise\n"+make("L.1","lemma-one"),
    "Lab/T.md":"## Result\n"+make("T","thm","Uses [[L#^lemma-one]] and [[L#^lemma-one|again]]","L.1")};
  const {app,cache,calls}=host(docs);
  const files=new Map(),core=g.createGraphCore({scan:g.scan});
  for(const [path,text] of Object.entries(docs)){
    const context={};
    const parsed=g.scan(text,path,{},null,null,null,context);
    const {ranges}=g.graphFileContext(text,path,parsed,context);
    files.set(path,{parsed:{...parsed,ranges,anchorLines:context.anchorLines}});
    assert.equal(context.anchorLines.get(parsed.nodes[0].id),2);
    core.apply({base:core.generation,files:[{path,parsed}]});
  }
  const plugin={graphCore:core,cache:files};
  const check=expected=>{
    for(const tier of ["section","book"]){
      const view={app,plugin,mgChapterMode:tier};
      const d=ui.mgChapterInput(view,{scope:"book",bookScope:{kind:"folder",value:"Lab"}},core.index,()=>true);
      const lines=d.model.bundles.filter(b=>b.kind==="proof");
      assert.deepEqual(lines.map(n=>[n.count,n.sites]),[[1,expected]]);
      assert.deepEqual([...core.index.usedBy.get("L.1")],["T"]);
      d.model.dispose();
    }
  };
  check(2);
  for(const [path,id] of [["Lab/L.md","lemma-one"],["Lab/T.md","thm"]]){
    const blocks=cache.get(path).blocks,initial=blocks[id];
    for(const value of [null,{}, {id},{id,position:{start:{line:2}}},
          {id,position:{start:{line:1},end:{line:2}}},{id,position:{start:{line:2},end:{line:3}}}]){
      if(value)blocks[id]=value;else delete blocks[id];
      check(path==="Lab/L.md"?0:2);
      const node=files.get(path).parsed.nodes[0];
      assert.equal(await ui.mgChapterOpen(app,{path,expectedId:node.id,subpath:"#^"+id}),false);
      assert.equal(await ui.mgChapterOpen(app,{path,subpath:"#^"+id}),false);
      assert.equal(ui.graphAuthorWikiNode(app,{path},docs[path],"#^"+id,{}),null);
      assert.equal(calls.length,0);
      blocks[id]=initial;check(2);
    }
  }
  // A stale proof-site button may not degrade into a plain block jump.
  docs["Lab/L.md"]=docs["Lab/L.md"].replace(/^<!-- math-range:.*$/gm,"");
  assert.equal(await ui.mgChapterOpen(app,{path:"Lab/L.md",subpath:"#^lemma-one",expectedId:"L.1"}),false);
  assert.equal(await ui.mgChapterOpen(app,{path:"Lab/L.md",subpath:"#^lemma-one"}),true);
  core.dispose();
});
