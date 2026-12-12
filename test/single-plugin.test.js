"use strict";
// Real built entrypoint, synthetic callbacks. No installed vault, browser, or network.
const assert=require("node:assert/strict"),{test}=require("node:test"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.resolve(__dirname,"../main.js"),"utf8");
const text="<!-- math-range:start L.1 -->\nClaim. ^l-1\n\n$$\nx^2\n$$\n"+'<!-- math-range:end L.1 {"v":1,"kind":"lemma","anchor":"l-1"} -->'+"\n\nProof.";
const tick=()=>new Promise(r=>setImmediate(r));
const lazy=()=>{let resolve;let promise=new Promise(fn=>{resolve=fn;});return {promise,resolve};};
function runtime(){
  const windows=[];
  class Modal{
    constructor(app){
      this.app=app;this.calls=0;windows.push(this);
      this.modalEl={addClass(){}};
      this.contentEl={inserts:0,empty(){},createEl(){this.inserts++;return {};}};
    }
    open(){this.onOpen();}
    close(){this.calls++; /* emulate a host that defers onClose */}
  }
  class MarkdownRenderChild{constructor(el){this.containerEl=el;}}
  const obs=new Proxy({MarkdownRenderChild,Modal},{get:(o,k)=>o[k]||class{}});
  const mod={exports:{}};
  const handlers=new Function("module","require",src+"\nreturn {installRangeFrames,installGraphWindows};")(mod,()=>obs);
  return {...handlers,g:mod.exports.logic,windows};
}
function reader(){
  const {g,installRangeFrames}=runtime(),posts=[],clean=[],children=[],raf=new Set(),observed=new Set();
  const win={requestAnimationFrame(cb){raf.add(cb);return cb;},cancelAnimationFrame(cb){raf.delete(cb);},
    ResizeObserver:class{observe(){observed.add(this);}disconnect(){observed.delete(this);}unobserve(){}}};
  const root={isConnected:true,ownerDocument:{defaultView:win},closest:q=>q===".markdown-preview-view"?{}:null};
  const section={isConnected:true,children:[],closest:q=>q===".markdown-preview-sizer"?root:null};
  const ctx={sourcePath:"A.md",docId:"A",getSectionInfo(){return {text,lineStart:1,lineEnd:1};},addChild(child){children.push(child);}};
  let reads=0;
  const vault={file:{path:ctx.sourcePath,extension:"md"},getAbstractFileByPath(){return this.file;},
    cachedRead:async()=>{reads++;return text;}};
  const plugin={app:{vault},settings:g.normalizeGraphSettings({}),
    registerMarkdownPostProcessor(fn,n){assert.equal(n,1000);posts.push(fn);},register:fn=>clean.push(fn)};
  const controls=plugin.rangeFrames=installRangeFrames(plugin,g.rangeGrammar);
  assert.equal(posts.length,1);
  return {controls,ctx,section,vault,children,raf,observed,emit:(c=ctx)=>posts[0](section,c),
    dispose:()=>clean.forEach(fn=>fn()),reads:()=>reads};
}
test("one plugin, one grammar, original graph ID; only complete v1 declarations are active",()=>{
  const {g}=runtime();
  assert.equal(require("../manifest.json").id,"math-dependency-prototype");
  assert.equal((src.match(/class \w+ extends Plugin \{/g)||[]).length,1);
  assert.equal((src.match(/function scanMathRanges\(/g)||[]).length,1);
  assert.equal(g.rangeGrammar.scanMathRanges,g.scanMathRanges);
  const raw=s=>g.scanMathRanges({lines:s.split("\n").length,length:s.length,iterLines:()=>s.split("\n")}).ranges;
  assert.equal(raw(text)[0].id,"L.1");assert.equal(g.graphFileContext(text,"A.md",g.scan(text,"A.md",{})).ranges.size,1);
  for(const [a,b] of [["%%","%%"],["<!--","-->"],["$$","$$"],["~~~md","~~~"],["<pre\nclass='x'>","</pre>"]]){
    const hidden=a+"\n"+text+"\n"+b;
    assert.deepEqual(raw(hidden),[]);
    assert.equal(raw(hidden+"\n"+text).length,1);
  }
  const bad=text.replace("end L.1","end Bad");
  assert.equal(raw(bad).length,0);assert.equal(g.scan(bad,"A.md",{}).nodes.length,0);
  assert.equal(g.scan(bad,"A.md",{}).errors.length,1);
  const old=text.replace(/end L\.1 \{[^}]*\}/,"end L.1")+"\n~~~math-dependency\nid: L.1\n~~~";
  assert.equal(raw(old).length,0);assert.deepEqual(g.scan(old,"A.md",{}),{nodes:[],errors:[]});
  assert.equal(g.scan(text,"A.md",{}).nodes[0].id,"L.1");
});
test("same live renderer+section reuses one hook over 40 toggle pairs; an old owner never controls new ink",async()=>{
  const s=reader();
  for(let n=0;n<40;n++){
    s.emit();await tick();
    assert.equal(s.children.length,1);assert.equal(s.observed.size,1);assert.equal(s.raf.size,1);
    s.controls.reading(false);assert.equal(s.observed.size+s.raf.size,0);assert.equal(s.children[0].releaseRange,null);
    s.controls.reading(true);
  }
  const other={...s.ctx};s.emit(other);await tick();assert.equal(s.children.length,2);
  s.children[0].onunload();assert.equal(s.observed.size,1);
  s.dispose();s.dispose();s.controls.reading(true);assert.equal(s.controls.enabled,false);
  assert.equal(s.children[1].releaseRange,null);assert.equal(s.observed.size+s.raf.size,0);
});
test("closing during cold verification or replacing the file object invalidates pending callbacks",async()=>{
  for(const event of ["toggle","dispose","delete-recreate"]){
    const s=reader(),pending=lazy();
    s.vault.cachedRead=()=>pending.promise;
    s.emit();await tick();
    // One cold-read lifetime hook, not yet an authorized frame or observer.
    assert.equal(s.children.length,1);
    assert.equal(typeof s.children[0].releaseRange,"function");
    assert.equal(s.observed.size+s.raf.size,0);
    if(event==="toggle"){s.controls.reading(false);s.controls.reading(true);}
    if(event==="dispose")s.dispose();
    if(event==="delete-recreate")s.vault.file={...s.vault.file};
    pending.resolve(text);await tick();
    assert.equal(s.children.length,1,"late bytes created no new child");
    assert.equal(s.children[0].releaseRange,null,"no remaining hold");
    assert.equal(s.observed.size+s.raf.size,0);
    s.dispose();
  }
});
test("excerpt, embedded note, hover or absent marker never reads the vault",async()=>{
  const s=reader();
  for(const cls of [".popover",".hover-popover",".mg-reader-shell",".mg-rendered-excerpt",".mg-reader-modal-hover",".markdown-embed"]){
    s.section.closest=q=>q.split(", ").includes(cls)?{}:null;s.emit();
  }
  s.section.closest=q=>q===".markdown-preview-sizer"?{ownerDocument:{defaultView:{requestAnimationFrame(){},ResizeObserver:class{}}},closest:()=>({})}:null;
  s.emit({...s.ctx,getSectionInfo:()=>({text:"plain",lineStart:0,lineEnd:0})});
  await tick();assert.equal(s.reads(),0);assert.equal(s.children.length,0);s.dispose();
});
test("only plugin-owned graph dialogs retire, once, including unresolved node and quick graph promises",async()=>{
  const {installGraphWindows,windows}=runtime(),cleanup=[],wait=lazy();
  const plugin={app:{},settings:{},register(fn){cleanup.push(fn);},getLatestIndex:()=>wait.promise,
    activePaperContext:()=>wait.promise,paperChoices:()=>wait.promise};
  const scope=plugin.graphWindows=installGraphWindows(plugin);
  for(let i=0;i<32;i++){scope.node("L");windows.at(-1).onClose();}
  assert.equal(cleanup.length,1);
  scope.node("L.1");const current=windows.at(-1),surface=current.surface;
  scope.quick();const quick=windows.at(-1);scope.quick();
  const count=windows.length;
  cleanup[0]();cleanup[0]();scope.node("L");scope.quick();wait.resolve(null);await tick();
  assert.equal(windows.length,count);assert.equal(count,34);
  assert(windows.slice(0,-2).every(w=>!w.calls));assert.equal(current.calls,1);assert.equal(quick.calls,1);
  assert.equal(surface.closed,true);assert.equal(current.surface,null);assert.equal(quick.opened,false);
  assert.equal(current.contentEl.inserts,1);assert.equal(quick.contentEl.inserts,2);
  current.onClose();quick.onClose();assert.equal(plugin.graphWindows,null);
});
