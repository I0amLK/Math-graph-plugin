"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api}=require("./support.cjs");
const source=fs.readFileSync(require.resolve("../main.js"),"utf8"),mod={exports:{}};
const {localGeometry,organicLocalGeometry}=new Function("module","require",source+"\nreturn {localGeometry,organicLocalGeometry}")(mod,()=>new Proxy(api,{get:(o,k)=>o[k]||class{}}));
const graph={
  // The focal node need not be the first entry of an incoming projection.
  depths:new Map([["uses",1],["root",0],["requires",1],["aux",1]]),
  lanes:new Map([["uses","after"],["root","root"],["requires","before"],["aux","related"]]),
  edges:[["root","requires","proof"],["uses","root","proof"],["root","aux","related"]],
  mode:"before"
};
test("organic focus preserves card widths and centers the selected result",()=>{
  for(const [available,cardWidth] of [[320,173],[459,240],[460,166],[994,166]]){
    const result=organicLocalGeometry(graph,available,{});
    assert.equal(result.root,"root");
    assert.equal(result.w,cardWidth);
    assert.equal(result.h,48);
    assert.equal(result.narrow,false);
    assert.deepEqual(result.captions,[]);
    assert.equal(result.positions.size,4);
    assert.deepEqual(result.positions.get("root"),{x:(result.width-result.w)/2,y:(result.height-result.h)/2});
    assert.ok(result.width>=available);
  }
});
test("proof tiers and empty focus fallback keep their layout contracts",()=>{
  const tiers=localGeometry(graph,600,{});
  assert.equal(tiers.positions.get("uses").x<tiers.positions.get("root").x,true);
  assert.equal(tiers.positions.get("root").x<tiers.positions.get("requires").x,true);
  assert.equal(tiers.captions.length,4);
  const empty={depths:new Map(),edges:[],mode:"before"};
  for(const available of [320,460]){
    assert.deepEqual(organicLocalGeometry(empty,available,{}),localGeometry(empty,available,{}));
  }
});
