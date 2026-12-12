"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict"),{test}=require("node:test");
const js=fs.readFileSync(__dirname+"/../main.js","utf8");
function setup(){
  const m={exports:{}},obs=new Proxy({},{get:()=>class {}});
  const api=new Function("module","require",js+
    '\nconst old=graphLocations;let builds=0;graphLocations=(...args)=>{builds++;return old(...args)};return {SourceReader,graphLocationBody,graphLocations,mgRecordEdit:typeof mgRecordEdit==="function"?mgRecordEdit:null,mgReaderBody:typeof mgReaderBody==="function"?mgReaderBody:null,builds:()=>builds,...module.exports.logic};')(m,()=>obs);
  return api;
}
const sample=(id,heading="Section")=>({
  id,heading,path:"QA.md",anchor:"spot-"+id,text:["<!-- math-range:start "+id+" -->","",id+" 表述 🤝 ^spot-"+id,"","$$","x=y","$$","",'<!-- math-range:end '+id+' {"v":1,"kind":"lemma","anchor":"spot-'+id+'"} -->',""].join("\n")
});
const a=sample("Alpha"),b=sample("Beta");
const raw="## Section\n\n"+a.text+"\n"+b.text;
test("two readers, 40 visits = 2 exact lookups; no shared text table, no stale heading",()=>{
  const {mgReaderBody,builds}=setup(),readers=[{panel:{}},{panel:{}}],opt={language:'en'};
  for(const r of readers)for(let i=0;i<20;i++)assert.equal(mgReaderBody(r,raw,i%2?b:a,opt),
    (i%2?"Beta":"Alpha")+" 表述 🤝\n\n$$\nx=y\n$$");
  assert.equal(builds(),2);assert.notEqual(readers[0].locationMemo,readers[1].locationMemo);
  assert.equal(mgReaderBody(readers[0],raw,{...a,heading:"gone"},opt),null);
  assert.equal(readers[0].locationMemo,null);
  opt.language="zh-CN";mgReaderBody(readers[1],raw,a,opt);assert.equal(builds(),3);
  mgReaderBody(readers[1],raw,a,{...opt});assert.equal(builds(),4);
});
test("parity: CRLF / stale same-size replacement / invalid and missing IDs / bypass oversized notes",()=>{
  const {mgReaderBody,graphLocationBody}=setup(),reader={panel:{}};
  for(const data of [raw,raw.replace(/\n/g,"\r\n"),raw.replace("Alpha 表述","Alpha 改述"),
      raw.replace(" ^spot-Beta"," ^spot-beta"),raw.replace("spot-Alpha","bad-alpha"),raw+"x".repeat(1048576)]){
    for(const n of [a,b,{...b,anchor:"gone"},{...a,id:"E"}]){
      assert.equal(mgReaderBody(reader,data,n),graphLocationBody(data,n));
      if(data.length>1048576)assert.equal(reader.locationMemo,null);
    }
  }
});
test("diff respects complete UTF16 scalar boundaries including a common high or low surrogate",()=>{
  const {mgRecordEdit}=setup();
  for(const [old,next] of [["😀 ABC","😁 ABC"],["X😀","Y🨀"],["甲😀乙","甲😀丙乙"],["A😃😄","A😄"],["😀A","😀A😀"]]){
    const d=mgRecordEdit(9,old,next);
    assert.equal(old.slice(0,d.from.ch)+d.text+old.slice(d.to.ch),next);
    for(const v of [old.slice(0,d.from.ch),d.text,old.slice(d.to.ch)])assert(v.isWellFormed());
  }
});
test("indented examples cannot claim a live ID, anchor or shadow a later selection",()=>{
  const g=setup();
  for(const pad of ["    ","\t"," \t","   \t","          "]){
    const body=a.text.split("\n").map(r=>pad+r).join("\n");
    for(const doc of [body+"\n"+raw,raw+"\n"+body]){
      const n=g.scan(doc,a.path,{});assert.deepEqual(n.errors,[]);
      assert.deepEqual(n.nodes.map(x=>x.id),["Alpha","Beta"]);
      assert.equal(g.graphLocationBody(doc,a),g.graphLocationBody(raw,a));
      const text=doc+"\n\nOther statement.";
      const line=text.split("\n").length-1;
      const r=g.mgMarkSelection(text,{anchor:{line,ch:0},head:{line,ch:16}},{path:a.path,settings:g.normalizeGraphSettings({}),index:g.makeIndex([{text,path:a.path}],{}),kind:"lemma"});
      assert(r.ok,r.reason);
    }
    const index=g.makeIndex([{path:a.path,text:raw},{path:"Other.md",text:body}],{});
    assert.equal(index.nodes.get(a.id).path,a.path);assert.equal(index.duplicates.size,0);
    assert.deepEqual(g.scan(body,"Other.md",{}).errors,[]);
  }
  for(const literal of ["~~~md\n"+a.text+"~~~\n","%%\n"+a.text+"%%\n"]){
    assert.deepEqual(g.scan(literal+"\n"+raw,a.path,{}).errors,[]);
  }
  assert(g.scan(raw+"\n"+a.text,a.path,{}).errors.length);
  assert(g.scan(raw+"\n "+a.text,a.path,{}).errors.length);
  assert(g.makeIndex([{path:a.path,text:raw},{path:"Other.md",text:a.text}],{}).duplicates.has(a.id));
});
