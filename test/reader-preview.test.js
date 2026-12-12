"use strict";
const fs=require("node:fs"),p=require("node:path"),{test}=require("node:test"),assert=require("node:assert/strict");
const js=fs.readFileSync(p.join(__dirname,"../main.js"),"utf8");
const {bindGraphReaderHover,closeGraphReaderHover,SourceReader}=new Function("module","require",js+
  "\nreturn {bindGraphReaderHover,closeGraphReaderHover,SourceReader};")({exports:{}},()=>new Proxy({}, {get:()=>class{}}));
test("delegated hover preserves relative path, heading and block anchors; no duplicates on nested elements or external links",()=>{
  const active=new Set(),out=[],owner={hoverPopover:null};let current=true;
  const app={workspace:{trigger:(...a)=>out.push(a)}},component={registerDomEvent:(el,kind,fn)=>{assert.equal(kind,"mouseover");active.add(fn);}};
  const make=dest=>({getAttribute:k=>k==="data-href"?dest:null,contains:t=>t==="nested"});
  const local=make("#^lemma-a"),remote=make("../tools/A#Heading"),outsider=make("Elsewhere");
  const render={contains:n=>n!==outsider};
  bindGraphReaderHover(app,owner,render,"notes/source.md",component,()=>current);
  assert.equal(active.size,1);
  const f=[...active][0];
  for(const [link,related] of [[local,null],[remote,null],[local,"nested"],[null,null],[outsider,null]]){
    f({target:{closest:()=>link},relatedTarget:related});
  }
  assert.deepEqual(out.map(([name,ev])=>[name,ev.linktext,ev.sourcePath]),[
    ["hover-link","#^lemma-a","notes/source.md"],["hover-link","../tools/A#Heading","notes/source.md"]
  ]);
  assert.notEqual(out[0][1].hoverParent,owner);
  assert.notEqual(out[0][1].hoverParent,out[1][1].hoverParent);
  current=false;f({target:{closest:()=>local},relatedTarget:null});
  assert.equal(out.length,2);
});
test("native close on reader cancellation closes popover before unloading Markdown child",()=>{
  const order=[],popover={hide(){order.push("hide");}},reader=Object.create(SourceReader.prototype);
  Object.assign(reader,{tr:k=>k,rev:0,hoverPopover:popover,child:{unload(){order.push("unload");}}});
  reader.dispose();reader.dispose();
  assert.deepEqual(order,["hide","unload"]);assert.equal(reader.hoverPopover,null);assert.equal(reader.child,null);
});
test("rendered SourceReader excerpt emits hover for a same-note block, then releasing reader removes it",async()=>{
  class Element {
    constructor(){this.children=[];this.handlers=new Map();}
    createEl(){const e=new Element();this.children.push(e);return e;}
    createDiv(){return this.createEl();}
    setAttribute(){}
    empty(){this.children.length=0;}
    remove(){}
    contains(child){return this.children.includes(child);}
    addEventListener(k,fn){this.handlers.set(k,fn);}
    removeEventListener(k,fn){if(this.handlers.get(k)===fn)this.handlers.delete(k);}
  }
  class Child {
    constructor(){this.cleanup=[];}
    load(){}
    registerDomEvent(e,k,f){e.addEventListener(k,f);this.cleanup.push(()=>e.removeEventListener(k,f));}
    unload(){for(const f of this.cleanup.splice(0))f();}
  }
  let excerpt,link,pathSeen;
  const exports={MarkdownRenderChild:Child,MarkdownRenderer:{async render(app,body,target,path){
    assert.match(body,/\[\[#\^somewhere/);pathSeen=path;excerpt=target;
    link=target.createEl("a");
    link.closest=()=>link;
    link.getAttribute=k=>k==="data-href"?"#^somewhere":null;
  }}};
  const mock=new Proxy(exports,{get:(o,k)=>o[k]??class{}});
  const Reader=new Function("module","require",js+"\nreturn SourceReader;")({exports:{}},()=>mock);
  const path="A/chapter.md", note="## A\n\n<!-- math-range:start A -->\n\nSee [[#^somewhere|the lemma]]. ^here\n\n<!-- math-range:end A {\"v\":1,\"kind\":\"lemma\",\"anchor\":\"here\"} -->\n",events=[];
  const app={workspace:{trigger:(...a)=>events.push(a)},vault:{getAbstractFileByPath:()=>({path}),cachedRead:async()=>note}};
  const reader=new Reader(app,new Element(),{});
  await reader.show({id:"A",path,heading:"A",anchor:"here"});
  assert.equal(pathSeen,path);
  excerpt.handlers.get("mouseover")({target:link,relatedTarget:null});
  assert.deepEqual(events.map(([k,e])=>[k,e.linktext,e.sourcePath]),[["hover-link","#^somewhere",path]]);
  reader.clear();assert.equal(excerpt.handlers.size,0);
  reader.dispose();
});
