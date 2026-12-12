"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {host,api}=require("./support.cjs");
const obs=new Proxy({...api},{get:(o,k)=>o[k]??class{}});
const mod={exports:{}},rt=new Function("module","require",fs.readFileSync(require.resolve("../main.js"),"utf8")+
  "\nreturn {overviewFromNote,openOverviewSource,graphAuthorWikiNode,graphLocations,mgChapterLocator,"+
  "mgReaderBody,mgDropVisit,mgInstallReaderHost,mgReaderAnchorGuard};")(mod,()=>obs);
const g=mod.exports.logic,settings=g.normalizeGraphSettings({language:"en"}),P="Example.md";
const D="D.1",L="L.1";
const canonical=["","## Shared","","<!-- math-range:start D.1 -->","","**Definition**","First statement. ^mg-d","",
  g.packRangeEnd(D,{v:1,kind:"definition",anchor:"mg-d"}),"","","","<!-- math-range:start L.1 -->","",
  "*Lemma*","Some $x$.","See [[Example#^mg-d|the definition]]. ^mg-l","",
  g.packRangeEnd(L,{v:1,kind:"lemma",anchor:"mg-l",depends_on:[D]}),"","Proof outside.","",""].join("\n");
function fixture(text){
  const h=host({[P]:text}),path=P,clean=[],context={};
  const parsed=g.scan(text,path,settings,null,null,null,context);
  parsed.ranges=g.graphFileContext(text,path,parsed,context).ranges;
  parsed.anchorLines=context.anchorLines;
  const snapshot=g.makeIndex([{text,path}],settings);
  const plugin={app:h.app,dirty:new Set(),cache:new Map([[P,{parsed}]]),snapshot,register:f=>clean.push(f)};
  rt.mgInstallReaderHost(plugin);
  return {...h,plugin,parsed,snapshot,file:h.files.get(P),meta:h.cache.get(P),close:()=>clean.forEach(f=>f())};
}
const scenarios=[
  ["valid",canonical,true,true],
  ["end of statement marker removed",canonical.replace(" ^mg-l",""),true,false],
  ["prerequisite marker removed",canonical.replace(" ^mg-d",""),false,true],
  ["both missing",canonical.replaceAll(/ \^mg-[ld]/g,""),false,false],
  ["duplicate native paragraph",canonical+"\nOther. ^mg-l",true,false],
  ["native marker moved outside the frame",canonical.replace(" ^mg-l","")+"\nOther. ^mg-l",true,false],
  ["wrong marker same length",canonical.replace(" ^mg-l"," ^mg-y"),true,false],
  ["case-only marker edit",canonical.replace(" ^mg-l"," ^MG-L"),true,false],
  ["two declarations claiming one native locator",canonical.replace('"anchor":"mg-l"','"anchor":"mg-d"'),false,false]
];
for(const [scenario,text,okD,okL] of scenarios)test("v1 identity: "+scenario,async t=>{
  const h=fixture(text),{snapshot,parsed,app,meta,file}=h;t.after(h.close);
  assert.deepEqual(parsed.errors,[]);
  const view=rt.overviewFromNote(snapshot,P);
  assert.deepEqual(view.nodes.map(n=>n.id).sort(),[D,L]);
  assert.deepEqual(view.links.map(e=>[e.source,e.target]),[[L,D]]);
  assert.deepEqual([...snapshot.usedBy.get(D)],[L]);
  assert.equal(g.mgNeighbors(snapshot,L).incoming.count,1);
  assert.equal(g.mgNeighbors(snapshot,D).outgoing.count,1);
  const reader={panel:{}};
  t.after(()=>rt.mgDropVisit(reader.locationTicket));
  for(const [id,ok] of [[D,okD],[L,okL]]){
    const n=snapshot.nodes.get(id),key="#^"+n.anchor;
    const review=rt.graphLocations(text,P,settings);
    assert(review.locations.get(id)?.range);
    assert.equal(!!review.locations.get(id)?.span,ok);
    const body=rt.mgReaderBody(reader,text,n,settings);
    assert.match(body,id===D?/First statement/:/Some \$x\$/);
    assert.doesNotMatch(body,/Proof outside|math-range|depends_on/);
    assert.equal(rt.mgReaderBody(reader,text,n,settings),body);
    assert.equal(rt.graphAuthorWikiNode(app,file,text,key,settings)?.id,ok?id:undefined);
    assert.equal(rt.mgChapterLocator(text,{path:P,subpath:key,expectedId:id},meta),ok?key:null);
    const event=rt.mgReaderAnchorGuard(app,reader,P,key,()=>true);
    assert.equal(!!event,ok);
    const before=h.calls.length;
    const tab=[];
    app.workspace.getLeaf=mode=>({async openFile(f){tab.push([mode,f]);}});
    assert(await rt.openOverviewSource(app,n,k=>k,()=>true));
    assert.deepEqual(tab,[["tab",file]]);assert.equal(h.calls.length,before);
  }
  assert.equal(rt.graphAuthorWikiNode(app,file,text,"#Shared",settings),null);
  const ownership=g.chapterMetadata(app,api,{nodes:snapshot.nodes,links:[{source:L,target:D,kind:"proof"}]},
    {tier:"section",level:2,indexNodes:snapshot.nodes,ranges:parsed.ranges,anchorLines:parsed.anchorLines});
  assert.equal(ownership.options.owners.size,2);
  assert.equal(ownership.options.witnessed.length,okD?1:0);
});
test("a native-cache ghost cannot override a missing physical anchor; a delayed popover is revoked",t=>{
  const h=fixture(canonical),missing=fixture(canonical.replace(" ^mg-d",""));
  t.after(h.close);t.after(missing.close);
  missing.cache.set(P,h.meta);
  const check=(x,key="#^mg-d")=>rt.mgReaderAnchorGuard(x.app,{},P,key,()=>true);
  assert.equal(check(missing),null);
  const current=check(h,"Example#^mg-d");assert(current());
  h.app.metadataCache.getFirstLinkpathDest=()=>({path:"Other/Example.md"});
  assert(!current());assert.equal(check(h,"#^MG-D"),null);
  h.plugin.dirty.add(P);assert.equal(check(h),null);
});
test("invalid declaration or duplicate logical identity is not made valid by a block marker",()=>{
  const partly=canonical.replace('"kind":"lemma"','"kind":"bad value"');
  const unclosed=canonical.replace("math-range:end L.1","math-range:end L.2");
  for(const text of [partly,unclosed,canonical+"\n"+canonical]){
    const index=g.makeIndex([{path:P,text}],settings);
    assert.equal(index.nodes.has(L),false);
  }
  const dup=g.makeIndex([{path:P,text:canonical},{path:"Copy.md",text:canonical}],settings);
  assert(dup.duplicates.has(L));assert(!dup.nodes.has(L));
});
test("a bare heading or file never guesses among multiple results",()=>{
  const old=canonical.replace(" ^mg-d","").split("<!-- math-range:start L.1")[0];
  const h=fixture(old);
  for(const sub of ["","#Shared"]){
    assert.equal(rt.graphAuthorWikiNode(h.app,h.file,old,sub,settings)?.id,D);
    assert.equal(rt.graphAuthorWikiNode(h.app,h.file,canonical,sub,settings),null);
    const nested=canonical.replace("<!-- math-range:start L.1","### Nested\n\n<!-- math-range:start L.1");
    assert.equal(rt.graphAuthorWikiNode(h.app,h.file,nested,sub,settings),null);
  }
  h.close();
});
