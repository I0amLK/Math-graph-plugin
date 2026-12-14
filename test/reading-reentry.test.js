"use strict";
// A reused native Reading sizer can survive any number of editor lifetimes.
// This in-memory host intentionally has no editor mirror or graph index.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const src=fs.readFileSync(require.resolve("../main.js"),"utf8");
const obs=new Proxy({MarkdownRenderChild:class{},setIcon(el,key){el.icon=key;}},{get:(obj,key)=>obj[key]||class{}});
const {install,updateGraphSettings}=new Function("module","require",src+
  "\nreturn {install:p=>installRangeFrames(p,MGIndex.rangeGrammar),updateGraphSettings:module.exports.prototype.updateGraphSettings};")({exports:{}},()=>obs);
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
  const p={app:{vault},settings:{language:"en"},graphWindows:{},updateGraphSettings,saveData:async()=>{},
    register(f){stop=f;},registerMarkdownPostProcessor(f){processor=f;}};
  const ctl=p.rangeFrames=install(p);
  const emit=(value,id="doc",el=frag,line=2)=>processor(el,{sourcePath:P,docId:id,addChild:c=>children.push(c),
    getSectionInfo:()=>({text:typeof value==="function"?value():value,lineStart:line,lineEnd:line})});
  const save=value=>{source=value;ctl.vaultChanged(new Set([P]));};
  const wait=async()=>{await new Promise(r=>setImmediate(r));for(const [key,fn] of jobs){jobs.delete(key);fn();}};
  const confirm=(id,value)=>{
    assert.equal(ctl.reveal(pane,P,id,value,2),true,id+" verified current owner");
    assert.equal(pane.children[0]?.children[0]?.children[0]?.className,
      "mg-reading-range-frame mg-reading-range-top mg-reading-range-bottom");
  };
  t.after(()=>{stop();assert(!jobs.size);assert(children.every(child=>!child.releaseRange));});
  return {p,vault,emit,save,wait,confirm,children,ctl,pane,stop,root,frag,doc,file,get reads(){return reads;},get pending(){return jobs.size;}};
}
test("Reading uses the verified kind even when only the closing marker changed in a reused section",async t=>{
  const h=fixture(t);let current=A;
  h.emit(()=>current);await h.wait();h.confirm("A",A);
  const box=h.pane.children[0].children[0].children[0];
  for(const kind of ["claim","theorem","lemma"]){
    current=A.replace("lemma",kind);h.save(current);await h.wait();
    h.confirm("A",current);
    assert.equal(h.pane.children[0].children[0].children[0],box);
    assert.equal(box.dataset.mgKind,kind);
    assert(box.style.cssText.includes("var(--mg-reading-kind-"+kind+",var(--mg-reading-kind-unknown))"));
  }
  assert.equal(h.reads,4);
});
test("Saving and resetting type colors updates mounted Reading overlays without a read, reflow job or child swap",async t=>{
  const h=fixture(t);h.emit(A);await h.wait();h.confirm("A",A);
  const anchor=h.pane.children[0],overlay=anchor.children[0],box=overlay.children[0];
  const defaults=anchor.style.cssText,change=nodeKinds=>h.p.updateGraphSettings(s=>({...s,nodeKinds}));
  assert.match(defaults,/--mg-reading-kind-lemma:#8b5cf6;/);
  await change({lemma:{label:"Lemma",color:"#FF0088"},claim:{label:"Claim",color:"#1200ff"},
    bad:{label:"Not CSS",color:"#ffffff;display:none"}});
  assert.match(anchor.style.cssText,/--mg-reading-kind-lemma:#ff0088;/);
  assert.match(anchor.style.cssText,/--mg-reading-kind-claim:#1200ff;/);
  assert.doesNotMatch(anchor.style.cssText,/display|kind-bad/);
  h.p.saveData=async()=>{throw Error("disk full");};
  await assert.rejects(change({}),/disk full/);
  assert.match(anchor.style.cssText,/--mg-reading-kind-lemma:#ff0088;/);
  h.p.saveData=async()=>{};
  await change({});assert.equal(anchor.style.cssText,defaults);
  assert.equal(h.reads,1);assert.equal(h.pending,0);assert.equal(h.children.length,1);
  assert.equal(overlay.children[0],box);h.confirm("A",A);
});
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

async function actionFixture(t,wide=true){
  const h=fixture(t),{doc,pane,root,frag,file,p}=h,events=new Map(),calls=[];
  let holder=null,current=A,measured=0;doc.getSelection=()=>null;
  const fire=(name,target=frag,more={})=>events.get(name)?.({type:name,target,...more});
  for(const node of [root,pane]){
    node.addEventListener=(name,fn)=>{assert(!events.has(name));events.set(name,fn);};
    node.removeEventListener=(name,fn)=>{assert.equal(fn,events.get(name));events.delete(name);};
  }
  if(wide)pane.clientWidth=715;
  const view={getMode:()=>"preview",file,containerEl:pane};
  p.app.workspace={activeLeaf:{view}};
  p.openReadingNodeDependencies=(...args)=>calls.push(args);
  const toggle=on=>p.updateGraphSettings(s=>({...s,readingDependencyButton:on}));
  h.emit(()=>current);await h.wait();
  const anchor=pane.children[0];
  anchor.after=el=>{
    assert(!holder);holder=el;holder.isConnected=true;
    holder.remove=()=>{
      // Simulate synchronous native focusout while detaching a clicked button.
      assert(holder);holder.isConnected=false;holder=null;fire("focusout",el,{relatedTarget:null});
    };
  };
  const create=doc.createElement;doc.createElement=()=>Object.assign(create(),{isConnected:false});
  for(const el of [pane,root,frag,anchor]){
    const measure=el.getBoundingClientRect.bind(el);
    el.getBoundingClientRect=()=>{measured++;return measure();};
  }
  return {...h,events,calls,toggle,fire,view,change:s=>current=s,
    get control(){return holder?.children[0];},get measured(){return measured;}};
}
test("Reading dependency button is opt-in, reuses the painted gutter, and leaves no action after disable",async t=>{
  const h=await actionFixture(t);
  assert.equal(h.events.size,0);await h.toggle(true);
  h.fire("pointerover");const button=h.control;assert.equal(button.title,"View prerequisites");
  h.fire("pointerover",h.root);assert.equal(button,h.control,"gutter crossing");
  h.fire("pointerleave");assert(!h.control);
  h.fire("focusin");assert.equal(button,h.control);
  button.onclick({button:2});assert.equal(h.calls.length,0);
  button.onclick({button:0});assert(!h.control);
  const [[id,path,valid,unverified]]=h.calls;
  assert.equal(id,"A");assert.equal(path,P);assert(valid());assert.equal(unverified,null);
  h.fire("pointerover");assert.equal(button,h.control);
  await h.toggle(false);assert(!valid());assert(!h.control);assert(!button.onclick);
  assert.equal(h.events.size+h.measured+h.pending,0);assert.equal(h.reads,1);
});
test("Reading dependency button rejects selections, other panes, stale owners and unavailable gutters",async t=>{
  const h=await actionFixture(t);
  await h.toggle(true);h.fire("pointerover",h.frag,{buttons:1});assert(!h.control);
  h.doc.getSelection=()=>({isCollapsed:false});h.fire("pointerover");assert(!h.control);
  h.doc.getSelection=()=>null;h.view.getMode=()=>"source";h.fire("pointerover");assert(!h.control);
  h.view.getMode=()=>"preview";h.view.containerEl={contains:()=>false};h.fire("pointerover");assert(!h.control);
  h.view.containerEl=h.pane;h.fire("pointerover");h.change(B);h.control.onclick({button:0});
  assert.equal(h.calls.length,0);
  h.ctl.reading(false);assert.equal(h.events.size,0);assert(!h.control);
  const narrow=await actionFixture(t,false);await narrow.toggle(true);
  narrow.fire("pointerover");assert(!narrow.control);narrow.stop();assert.equal(narrow.events.size,0);
});

test("A hidden sibling cannot disable the dependency button on a visible fragment",async t=>{
  const h=await actionFixture(t),both=A+"\n\n"+B,hidden=h.doc.createElement("div");
  hidden.isConnected=true;hidden.getClientRects=()=>[];
  h.root.contains=el=>el===h.root||el===h.frag||el===hidden;
  h.change(both);h.save(both);h.emit(both);h.emit(both,"doc",hidden,8);await h.wait();
  const measured=h.measured;
  await h.toggle(true);h.fire("pointerover",hidden);assert(!h.control);
  h.fire("pointerover");assert(h.control);h.control.onclick({button:0});
  assert.equal(h.calls[0][0],"A");assert.equal(h.measured,measured);
});

test("Reading range fill defaults on; its saved toggle preserves geometry and reading buttons",async t=>{
  const h=await actionFixture(t),anchor=h.pane.children[0],box=anchor.children[0].children[0];
  const change=enabled=>h.p.updateGraphSettings(s=>({...s,readingRangeFill:enabled}));
  assert.equal(anchor.dataset.mgFill,"on");
  await h.toggle(true);h.fire("pointerover");const button=h.control;assert(button);
  await change(false);assert.equal(h.p.settings.readingRangeFill,false);
  assert.equal(anchor.dataset.mgFill,"off");assert.equal(h.control,button);
  const saved=h.p.saveData;h.p.saveData=async()=>{throw Error("disk full");};
  await assert.rejects(change(true),/disk full/);
  assert.equal(anchor.dataset.mgFill,"off");assert.equal(h.p.settings.readingRangeFill,false);
  h.p.saveData=saved;await change(true);assert.equal(anchor.dataset.mgFill,"on");
  assert.equal(h.control,button);assert.equal(h.pane.children[0].children[0].children[0],box);
  assert.equal(h.measured,0);assert.equal(h.reads,1);assert.equal(h.pending,0);
});
test("Disabling Reading frames removes the fill and remembers its independent setting",async t=>{
  const h=fixture(t),set=patch=>h.p.updateGraphSettings(s=>({...s,...patch}));
  h.emit(A);await h.wait();const anchor=h.pane.children[0];assert.equal(anchor.dataset.mgFill,"on");
  await set({readingRangeFill:false});await set({readingFrames:false});
  assert.equal(anchor.isConnected,false);assert.equal(h.p.settings.readingRangeFill,false);
  await set({readingFrames:true});h.emit(A,"second");await h.wait();
  assert.equal(h.pane.children[0].dataset.mgFill,"off");h.confirm("A",A);
});

// Exercise the registered postprocessor and native-child cleanup path. Deliver
// childList records explicitly, before any queued animation frame is run.
function fillFixture(t){
  const h=fixture(t),{doc}=h,observers=[];
  doc.defaultView.MutationObserver=class {
    targets=new Set();
    constructor(notify){this.notify=notify;observers.push(this);}
    observe(target,opts){assert.deepEqual(opts,{childList:true});this.targets.add(target);}
    disconnect(){this.targets.clear();}
  };
  const host=()=>{
    const el=doc.createElement(),classes=new Set(["markdown-preview-view"]);
    el.classList={contains:name=>classes.has(name),add:name=>classes.add(name),remove:name=>classes.delete(name)};
    return el;
  };
  const active=el=>el.classList.contains("mg-reading-fill-active");
  const deliver=(target,removedNodes=[],addedNodes=[])=>{
    for(const o of observers)if(o.targets.has(target))o.notify([{target,removedNodes,addedNodes}]);
  };
  const mount=async(pane,id)=>{
    const root=doc.createElement(),frag=doc.createElement();
    const move=dest=>{root.parentElement=root.parentNode=dest;};
    move(pane);
    frag.parentNode=root;
    root.contains=x=>x===frag||x===root;
    frag.closest=root.closest=name=>name===".markdown-preview-sizer"?root:
      name===".markdown-preview-view"?root.parentElement:null;
    let anchor,lookups=0;
    root.after=x=>{
      anchor=x;x.parentNode=x.parentElement=root.parentElement;
      x.remove=()=>{x.parentNode=x.parentElement=null;x.isConnected=false;};
    };
    const emit=()=>h.emit(()=>{lookups++;return A;},id,frag);
    emit();await h.wait();
    const child=h.children.at(-1);
    return {root,frag,move,emit,close:()=>child.onunload(),get anchor(){return anchor;},get lookups(){return lookups;}};
  };
  t.after(()=>assert(observers.every(o=>!o.targets.size)));
  return {h,host,mount,active,deliver,observers};
}

test("A lost Reading anchor releases isolation before paint; unrelated siblings do no work",async t=>{
  const {h,host,mount,active,deliver,observers}=fillFixture(t),pane=host(),p=await mount(pane,"one");
  assert.equal(observers.length,1);
  assert.deepEqual([...observers[0].targets],[p.root,pane]);
  assert(active(pane));
  const {anchor,lookups}=p,noise=h.doc.createElement();
  noise.className="mg-reading-range-anchor";noise.dataset.mgFill="on";
  for(let i=0;i<40;i++)deliver(pane,[noise],[noise]);
  assert(active(pane));
  anchor.remove();deliver(pane,[anchor]);
  assert(!active(pane));assert.equal(h.pending,0);
  assert.equal(h.reads,1);assert.equal(p.lookups,lookups);
  anchor.parentElement=anchor.parentNode=pane;anchor.isConnected=true;
  deliver(pane,[],[anchor]);assert(active(pane));assert.equal(h.pending,0);
  anchor.remove();deliver(pane,[anchor]);p.emit();await h.wait();
  assert(active(pane));assert.notEqual(p.anchor,anchor);
  const delayed=observers[0];p.close();assert(!active(pane));
  delayed.notify([{target:pane,addedNodes:[anchor],removedNodes:[]}]);assert(!active(pane));
});

test("Split Reading panes and overlapping sizers release only their own fill",async t=>{
  const {h,host,mount,active,deliver}=fillFixture(t),left=host(),right=host();
  const old=await mount(left,"old"),next=await mount(left,"next"),other=await mount(right,"other");
  old.close();assert(active(left)&&active(right));
  const toggle=on=>h.p.updateGraphSettings(s=>({...s,readingRangeFill:on}));
  await toggle(false);assert(!active(left)&&!active(right));
  await toggle(true);assert(active(left)&&active(right));
  next.anchor.remove();deliver(left,[next.anchor]);assert(!active(left)&&active(right));
  next.close();other.close();assert(!active(left)&&!active(right));
});

test("Moving the sizer migrates its direct preview observation without duplicating it",async t=>{
  const {h,host,mount,active,deliver,observers}=fillFixture(t),left=host(),right=host();
  const p=await mount(left,"move"),{root,anchor}=p;
  p.move(right);anchor.parentElement=anchor.parentNode=right;
  deliver(left,[root,anchor]);
  assert(!active(left)&&active(right));assert.equal(h.pending,0);
  assert.equal(observers.length,1);assert.deepEqual([...observers[0].targets],[root,right]);
  const wrapper=host();wrapper.classList.remove("markdown-preview-view");
  p.move(wrapper);anchor.parentElement=anchor.parentNode=wrapper;
  deliver(right,[root,anchor]);
  assert(!active(right)&&!active(wrapper));assert.deepEqual([...observers[0].targets],[root]);
  p.move(right);anchor.parentElement=anchor.parentNode=right;p.emit();await h.wait();
  assert(active(right));assert.deepEqual([...observers[0].targets],[root,right]);
  right.classList.remove("mg-reading-fill-active");p.emit();await h.wait();
  assert(active(right));
  root.isConnected=false;p.move(null);deliver(right,[root]);
  assert(!active(right));assert.equal(observers[0].targets.size,2);
  root.isConnected=true;p.move(right);deliver(right,[],[root]);
  assert(active(right));assert.equal(p.anchor,anchor);assert.equal(h.pending,0);
  root.isConnected=false;p.move(null);deliver(right,[root]);
  p.close();assert(!active(right));assert(!observers[0].targets.size);
});
