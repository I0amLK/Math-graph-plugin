"use strict";
// No live files, no external browser or native app. This exercises the actual
// assembled reader and its shared invalidation function in a simulated host.
const {test}=require("node:test"),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync(__dirname+"/../main.js","utf8");
class El {
  constructor(){this.children=[];}
  createEl(tag,props){const c=new El();c.props=props;this.children.push(c);return c;}
  createDiv(props){return this.createEl('div',props)}
  setAttribute(){} addEventListener(){} remove(){} empty(){this.children=[];}
}
const obs=new Proxy({MarkdownRenderer:null},{get:(o,k)=>Object.hasOwn(o,k)?o[k]:class{}});
const {SourceReader,invalidate,usage}=new Function("module","require",js+
    '\nreturn {SourceReader,invalidate:mgInvalidateVisits,usage:()=>[mgReaderBytes,mgReaderVisits.size]};')({exports:{}},()=>obs);
const md="## Section\n\n<!-- math-range:start Alpha -->\n\n测试 🤝 ^spot\n\n"+
    '<!-- math-range:end Alpha {"v":1,"kind":"lemma","anchor":"spot"} -->\n\n';
const item=path=>({path,heading:"Section",anchor:"spot",id:"Alpha"});
const makeFile=path=>({path,stat:{size:md.length,mtime:1},extension:"md"});
const displayed=r=>r.body.children.at(-1)?.children.at(-1)?.props?.text;
test("20 concurrent readers share a 4 MiB admission ceiling, not each other's text",async()=>{
  const files=new Map(),app={vault:{getAbstractFileByPath:path=>files.get(path),
    cachedRead:async f=>(md+f.path).padEnd(1048100,"量")}};
  const readers=[];
  for(let i=0;i<20;i++){
    const path="QA"+i+".md",r=new SourceReader(app,new El(),{language:"en"});
    readers.push(r);files.set(path,makeFile(path));
    await r.show(item(path));assert.equal(displayed(r),"测试 🤝");
  }
  assert.equal(readers.filter(r=>r.locationMemo).length,2);
  assert(usage()[0]<=4*1024*1024);assert.equal(usage()[1],20);
  readers[0].clear();assert(!readers[0].locationMemo);
  await readers[19].show(item("QA19.md"));assert(readers[19].locationMemo);
  assert(usage()[0]<=4*1024*1024);
  invalidate(app.vault,new Set(["QA19.md"]));assert(!readers[19].locationMemo);
  assert(readers[1].locationMemo);
  for(const r of readers)r.dispose();
  assert.deepEqual(usage(),[0,0]);
});
test("24 same-file same-stat saves reject old in-flight snapshots and recover on reselection",async()=>{
  const path="A.md",file=makeFile(path),n=item(path);
  let next,now=md;
  const app={vault:{getAbstractFileByPath:()=>file,cachedRead:async()=>now}};
  const r=new SourceReader(app,new El(),{language:"en"});
  for(let k=0;k<24;k++){
    const before=now;
    app.vault.cachedRead=()=>new Promise(res=>next=res);
    const wait=r.show(n);
    now=k%2?md:md.replace("测试","替换");
    assert.equal(now.length,before.length);
    invalidate(app.vault,new Set([path]));
    next(before);await wait;
    assert(!r.locationMemo);assert(!displayed(r));
    app.vault.cachedRead=async()=>now;await r.show(n);
    assert.equal(displayed(r),k%2?"测试 🤝":"替换 🤝");
    assert(r.locationMemo);
  }
  invalidate(app.vault);assert(!r.locationMemo);
  r.dispose();assert.deepEqual(usage(),[0,0]);
});
test("same-path replacement during read, same time and size but a different TFile",async()=>{
  const path="A.md";let file=makeFile(path),send;
  const app={vault:{getAbstractFileByPath:()=>file,cachedRead:()=>new Promise(resolve=>send=resolve)}};
  const r=new SourceReader(app,new El(),{language:"en"});
  const req=r.show(item(path));file=makeFile(path);
  send(md);await req;
  assert(!r.locationMemo&&!displayed(r));assert.deepEqual(usage(),[0,0]);
  r.dispose();
});

