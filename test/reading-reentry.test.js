"use strict";
// A reused native Reading sizer can survive any number of editor lifetimes.
// This in-memory host intentionally has no editor mirror or graph index.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const src=fs.readFileSync(require.resolve("../main.js"),"utf8");
const obs=new Proxy({MarkdownRenderChild:class{}},{get:(obj,key)=>obj[key]||class{}});
const install=new Function("module","require",src+"\nreturn p=>installRangeFrames(p,MGIndex.rangeGrammar);")({exports:{}},()=>obs);
const text=(id,body)=>'<!-- math-range:start '+id+' -->\n\n'+body+'\n\n<!-- math-range:end '+id+' {"v":1,"kind":"lemma"} -->';
const A=text("A","Plain claim."),B=text("B","Other claim."),C=text("C","Third claim."),P="Case.md";

function fixture(t){
  let source=A,file={path:P,extension:"md",stat:{mtime:1,size:A.length}},processor,stop,reads=0;
  const jobs=new Map(),children=[],win={ResizeObserver:class{observe(){}unobserve(){}disconnect(){}},
    requestAnimationFrame(fn){jobs.set(fn,fn);return fn;},cancelAnimationFrame(fn){jobs.delete(fn);}};
  const doc={defaultView:win,createElement(){return new Box();}};
  class Box{
    ownerDocument=doc;isConnected=true;children=[];style={};dataset={};clientWidth=650;offsetWidth=650;offsetHeight=100;
    getBoundingClientRect(){return {left:10,right:660,top:5,bottom:105,width:650,height:100};}
    getClientRects(){return [this.getBoundingClientRect()];}
    closest(name){return name===".markdown-preview-sizer"?root:name===".markdown-preview-view"?pane:null;}
    contains(el){return el===frag||el===root;}
    setAttribute(){} scrollIntoView(){} remove(){this.isConnected=false;}
    appendChild(x){this.children.push(x);}
    after(x){x.parentNode=pane;pane.children=[x];}
    replaceChildren(){this.children=[];}
    get childElementCount(){return this.children.length;}
  }
  const pane=new Box(),root=new Box(),frag=new Box();root.parentNode=pane;
  const vault={getAbstractFileByPath:path=>path===P?file:null,cachedRead:async()=>{reads++;return source;}};
  const p={app:{vault},settings:{},register(f){stop=f;},registerMarkdownPostProcessor(f){processor=f;}};
  const ctl=p.rangeFrames=install(p);
  const emit=(value,id="doc")=>processor(frag,{sourcePath:P,docId:id,addChild:c=>children.push(c),
    getSectionInfo:()=>({text:typeof value==="function"?value():value,lineStart:2,lineEnd:2})});
  const save=value=>{source=value;ctl.vaultChanged(new Set([P]));};
  const wait=async()=>{await new Promise(r=>setImmediate(r));for(const [key,fn] of jobs){jobs.delete(key);fn();}};
  const confirm=(id,value)=>{
    assert.equal(ctl.reveal(pane,P,id,value,2),true,id+" verified current owner");
    assert.equal(pane.children[0]?.children[0]?.children[0]?.className,
      "mg-reading-range-frame mg-reading-range-top mg-reading-range-bottom");
  };
  t.after(()=>{stop();assert(!jobs.size);assert(children.every(child=>!child.releaseRange));});
  return {vault,emit,save,wait,confirm,children,ctl,pane,stop,get reads(){return reads;}};
}
test("Reading re-enters on the same sizer after unmark/edit/mark, even with equal-length text",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.confirm("A",A);
  for(const [id,v] of [["B",B],["A",A],["A",A.replace("Plain","Other")]]){
    h.save("Plain claim.");h.emit("Plain claim.");await h.wait();
    h.save(v);h.emit(v,id);await h.wait();h.confirm(id,v);
  }
  assert.equal(h.reads,7);
});
test("Undo/Redo before save rechecks only this page, not each fragment",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.confirm("A",A);
  h.save(B);h.emit(B);await h.wait();h.confirm("B",B);
  for(let i=0;i<100;i++)h.emit(A);await h.wait();
  assert.equal(h.ctl.reveal(h.pane,P,"A",A,2),false);assert.equal(h.reads,3);
  h.save(A);await h.wait();h.confirm("A",A);assert.equal(h.reads,4);
});
for(const id of ["doc","replacement"])test("old child cannot cancel a new renderer "+id,async t=>{
  const h=fixture(t);h.emit(A);await h.wait();const old=h.children[0];
  h.save(B);h.emit(B,id);old.onunload();await h.wait();h.confirm("B",B);
  h.save(C);const later=h.children.at(-1);h.emit(C,id);await h.wait();later.onunload();h.confirm("C",C);
});
test("out-of-order postprocessors must use confirmed bytes, not docId",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();
  h.save(C);h.emit(C);h.emit(B);await h.wait();h.confirm("C",C);
  assert.equal(h.ctl.reveal(h.pane,P,"B",B,2),false);
});
test("late save after unloading cannot remount the old section",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.emit(B);await h.wait();h.stop();
  h.save(B);await h.wait();assert.equal(h.ctl.reveal(h.pane,P,"B",B,2),false);assert.equal(h.reads,2);
});

test("identical PP replays reuse the same live section and decoration",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.confirm("A",A);
  for(let i=0;i<100;i++)h.emit(A);
  await h.wait();h.confirm("A",A);assert.equal(h.children.length,1);assert.equal(h.reads,1);
});
test("a late callback cannot cancel the first valid cold proposal",async t=>{
  const h=fixture(t);h.emit(A);h.emit(B,"other");await h.wait();h.confirm("A",A);
});
test("foreign markerless preview cannot cancel unrelated in-flight sections",async t=>{
  const h=fixture(t);h.emit(A);h.emit("Plain claim.","old");await h.wait();h.confirm("A",A);
});
test("an intermediate save may precede final bytes; unrelated old proposals expire",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.emit(B);await h.wait();
  h.save(C);await h.wait();h.save(B);await h.wait();h.confirm("B",B);
  h.emit(A);await h.wait();
  for(let i=0;i<10;i++){h.save(C);await h.wait();}
  assert.equal(h.reads,7);
});

for(const renderer of ['doc','previous'])test("late marked and unmarked callbacks cannot steal current owner: "+renderer,async t=>{
  const h=fixture(t);h.emit(A);await h.wait();
  h.save(B);h.emit(B);await h.wait();h.confirm("B",B);
  h.emit(A,renderer);await h.wait();h.confirm("B",B);
  h.emit("Plain claim.",renderer);await h.wait();h.confirm("B",B);
  h.save("Plain claim.");await h.wait();assert.equal(h.ctl.reveal(h.pane,P,"B",B,2),false);
});
test("previous source cannot reactivate while the replacement is being verified",async t=>{
  const h=fixture(t);let text=A,resolve;
  h.emit(()=>text);await h.wait();h.confirm("A",A);
  h.save(B);text=B;h.vault.cachedRead=()=>new Promise(r=>resolve=r);
  h.emit(B);await h.wait();h.emit(A);await h.wait();
  assert.equal(h.ctl.reveal(h.pane,P,"A",A,2),false);
  resolve(B);await h.wait();h.confirm("B",B);
});

test("Undo with a reused paragraph: no host callback is required to withdraw the old frame",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.confirm("A",A);
  h.save("Plain claim.");
  assert.equal(h.ctl.reveal(h.pane,P,"A",A,2),false,"checking stale coordinates");
  await h.wait();
  assert.equal(h.pane.children[0].children[0].children.length,0);
  h.emit(A);await h.wait();
  assert.equal(h.ctl.reveal(h.pane,P,"A",A,2),false,"late callback");
  h.save(A);await h.wait();h.confirm("A",A);assert.equal(h.reads,3);
});
test("With no new callback an adjacent verified result stays mounted",async t=>{
  const h=fixture(t),both=A+"\n\n"+B;
  h.save(both);h.emit(both);await h.wait();h.confirm("A",both);
  h.save(A);await h.wait();h.confirm("A",both);
  h.emit(A);await h.wait();h.confirm("A",A);
});
test("A slow older Read cannot erase a confirmed Redo",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();
  const cached=h.vault.cachedRead;let done;
  h.vault.cachedRead=()=>new Promise(resolve=>done=resolve);
  h.save("Plain claim.");await h.wait();
  h.vault.cachedRead=cached;h.save(A);await h.wait();h.confirm("A",A);
  done("Plain claim.");await h.wait();h.confirm("A",A);
});
test("Closing the old renderer revokes any pending disk audit",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();
  let done;h.vault.cachedRead=()=>new Promise(resolve=>done=resolve);
  h.save("Plain claim.");await h.wait();
  h.stop();done("Plain claim.");await h.wait();
  assert.equal(h.ctl.reveal(h.pane,P,"A",A,2),false);
});

test("A verified section can become unmarked and live again without a new renderer",async t=>{
  const h=fixture(t);let current=A;
  h.emit(()=>current);await h.wait();h.confirm("A",A);
  current="Plain claim.";h.save(current);h.emit(()=>current);await h.wait();
  assert(!h.ctl.reveal(h.pane,P,"A",A,2));
  current=A;h.save(current);await h.wait();
  h.confirm("A",A);assert.equal(h.reads,3);
});
test("Two identical sentences are not evidence for a moved boundary",async t=>{
  const h=fixture(t),before=A+"\n\nPlain claim.",after="Plain claim.\n\n"+A;
  h.save(before);h.emit(before);await h.wait();h.confirm("A",before);
  h.save(after);await h.wait();
  assert.equal(h.pane.children[0].children[0].children.length,0);
  assert(!h.ctl.reveal(h.pane,P,"A",before,2));
});
test("A later renderer's verified Redo survives a markerless stale replay",async t=>{
  const h=fixture(t);
  h.emit(A,"first");await h.wait();
  h.save("Plain claim.");await h.wait();assert(!h.ctl.reveal(h.pane,P,"A",A,2));
  h.save(A);h.emit(A,"second");await h.wait();h.confirm("A",A);
  for(const doc of ["second","first","other"]){
    h.emit("Plain claim.",doc);await h.wait();h.confirm("A",A);
  }
});
test("A bare DOM root doesn't reauthorize an unloaded owner after Undo",async t=>{
  const h=fixture(t);
  h.emit(A);await h.wait();h.confirm("A",A);
  h.save("Plain claim.");h.children[0].onunload();await h.wait();
  h.emit(A);await h.wait();
  assert(!h.ctl.reveal(h.pane,P,"A",A,2));
  h.save(A);await h.wait();h.confirm("A",A);
});
test("Failed verification is retryable on the next live mapping",async t=>{
  const h=fixture(t),read=h.vault.cachedRead;
  h.emit(A);await h.wait();h.confirm("A",A);
  h.vault.cachedRead=async()=>{throw Error("unavailable")};
  h.save(B);h.emit(B);await h.wait();assert(!h.ctl.reveal(h.pane,P,"B",B,2));
  h.vault.cachedRead=read;h.emit(B);await h.wait();h.confirm("B",B);
});


for(const failure of ["null","throw"])test("An unrelated "+failure+" callback cannot revoke a pending section",async t=>{
  const h=fixture(t);
  let finish;
  h.vault.cachedRead=()=>new Promise(resolve=>{finish=resolve;});
  h.emit(A);await h.wait();
  h.emit(()=>{if(failure==="throw")throw Error("unloaded context");return null;},"late");
  finish(A);await h.wait();h.confirm("A",A);
});

test("A new page is not blocked by the last page's unresolved cold read",async t=>{
  const h=fixture(t),read=h.vault.cachedRead;
  let finish;
  h.vault.cachedRead=()=>new Promise(resolve=>{finish=resolve;});
  for(let i=0;i<20;i++)h.emit(A);
  await h.wait();
  assert.equal(h.children.length,1);
  assert.equal(typeof h.children[0].releaseRange,"function");
  h.children[0].onunload();assert.equal(h.children[0].releaseRange,null);
  h.vault.cachedRead=read;
  h.emit(A,"next");await h.wait();h.confirm("A",A);
  assert.equal(h.reads,1);
  finish("Plain claim.");await h.wait();h.confirm("A",A);
  assert.equal(h.children.filter(c=>c.releaseRange).length,1);
});
