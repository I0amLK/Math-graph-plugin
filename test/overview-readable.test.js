"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api}=require("./support.cjs");
const sizer=new Function("module","require",fs.readFileSync(require.resolve("../main.js"),"utf8")+
  "\nreturn overviewLabelSizer;")({exports:{}},()=>new Proxy(api,{get:(o,k)=>o[k]||class{}}));

function harness(){
  const values=new Map(),writes=[],featured=new Set(["A","B","C","D","E","F"]);
  // No iterator, DOM search or measurement available on this host.
  const labels={get:id=>({style:{setProperty(key,value){
    assert.equal(key,"--mg-readable-label");writes.push([id,value]);
    if(value)values.set(id,value);else values.delete(id);
  }}})};
  return {values,writes,featured,sync:sizer(labels,featured)};
}

test("compact zoom updates only featured, inspected, pinned, keyboard focus and drag labels",()=>{
  const {values,writes,sync}=harness();
  sync("78.251797px","H","P","K","X");
  assert.deepEqual([...values.keys()],["A","B","C","D","E","F","H","P","K","X"]);
  assert.equal(writes.length,10);
  sync("78.251797px","H","P","K","X");
  assert.equal(writes.length,10);
  sync("64.1407px","H","P","K","X");
  assert.equal(writes.length,20);
  assert.deepEqual([...new Set(values.values())],["64.1407px"]);
  sync("64.1407px","P","P","K");
  assert.deepEqual(writes.slice(20),[["H",""],["X",""]]);
  assert.equal(values.get("K"),"64.1407px");
  assert.equal(values.get("P"),"64.1407px");
});

test("changes of layout and rank at the same zoom clear only obsolete roles",()=>{
  const {values,writes,sync,featured}=harness();
  sync("24px","A","B","C","D");
  assert.equal(writes.length,6);
  featured.clear();featured.add("Z");
  sync("24px","A",null,"C","D");
  assert.deepEqual([...values.keys()],["A","C","D","Z"]);
  sync("",null,"Z","C");
  assert.equal(values.size,0);
  const n=writes.length;
  sync("","A","B","C","D");
  assert.equal(writes.length,n);
  sync("720px",null,null,"C");
  assert.deepEqual([...values],[["Z","720px"],["C","720px"]]);
  sync("");
  assert.equal(values.size,0);
});
