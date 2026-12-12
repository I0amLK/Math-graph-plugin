"use strict";
// The rendered Reader button and Bases endpoints use the same range opener.
// Simulated host only; no file writes, browser, or network.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {host,api}=require("./support.cjs");
const source=fs.readFileSync(require.resolve("../main.js"),"utf8");
class El {
  constructor(doc){this.ownerDocument=doc;this.children=[];}
  createEl(tag,props){const c=new El(this.ownerDocument);c.tag=tag;c.props=props;this.children.push(c);return c;}
  createDiv(props){return this.createEl("div",props);}
  createSpan(props){return this.createEl("span",props);}
  setAttribute(){} addEventListener(key,fn){this[key]=fn;}
  remove(){} empty(){this.children=[];}
  action(){return this.tag==="button"?this:this.children.map(x=>x.action()).find(Boolean);}
}
const rows=["## Same","","<!-- math-range:start D -->","","![[Photo.png]]","","<!-- math-range:end D {\"v\":1,\"kind\":\"lemma\"} -->",
  "","<!-- math-range:start L -->","","X | Y","--- | ---","1 | 2","","<!-- math-range:end L {\"v\":1,\"kind\":\"lemma\",\"depends_on\":[\"D\"]} -->"];
const path="A/Same.md",other="B/Same.md";
function setup(t,lang="en"){
  const docs={[path]:rows.join("\n"),[other]:"Wrong file."};
  const h=host(docs),{app,files}=h,ws=app.workspace,file=files.get(path);
  const notices=[],opened=[],scroll=[],rendered=[],cleanup=[],doc={focused:true,hasFocus(){return this.focused;}};
  const obs=new Proxy({...api,Notice:class{constructor(s){notices.push(s);}},MarkdownRenderer:null},
    {get:(o,k)=>Object.hasOwn(o,k)?o[k]:class{}});
  const mod={exports:{}};
  const {SourceReader,BasesProofReader,mgInstallReaderHost,mgInvalidateVisits}=new Function("module","require",source+
    "\nreturn {SourceReader,BasesProofReader,mgInstallReaderHost,mgInvalidateVisits};")(mod,()=>obs);
  const settings={language:lang},nodes=mod.exports.logic.makeIndex([{path,text:docs[path]}],settings).nodes;
  const root=new El(doc),panel=new SourceReader(app,root,settings);
  const plugin={app,generation:0,register:f=>cleanup.push(f)};
  mgInstallReaderHost(plugin);
  const editor={getValue:()=>docs[path],scrollIntoView:(range,center)=>scroll.push([range.from.line,center])};
  const leaf={view:{file,editor,getMode:()=>"source",containerEl:{}},openFile:async(f,o)=>{opened.push([f.path,o.active]);ws.activeLeaf=leaf;}};
  const origin=ws.activeLeaf={view:{getViewType:()=>"graph"}};
  ws.getLeaf=mode=>{assert.equal(mode,"tab");return leaf;};
  ws.getLeavesOfType=()=>[];
  ws.revealLeaf=async l=>{assert.equal(l,leaf);ws.activeLeaf=l;};
  const resolve=async id=>({node:nodes.get(id)});
  const show=async(id="L",fn=resolve)=>{await panel.show(nodes.get(id),fn);const b=panel.header.action();assert(b&&!b.disabled);return b;};
  const stop=()=>{for(const f of cleanup.splice(0))f();};
  t.after(()=>{panel.dispose();stop();assert.deepEqual(h.calls,[]);});
  return {...h,show,leaf,ws,plugin,origin,file,doc,panel,notices,scroll,opened,stop,editor,docs,
    invalidate:()=>mgInvalidateVisits(app.vault,new Set([path])),
    bases:()=>new BasesProofReader(app,root,settings,new Map(),new Map(),()=>{},()=>true,resolve)};
}
test("open the indexed table then the image in the same file, not a same-named sibling",async t=>{
  const h=setup(t);
  await (await h.show()).click();
  assert.deepEqual(h.opened,[[path,true]]);
  await (await h.show("D")).click();
  assert.deepEqual(h.opened,[[path,true]]);assert.deepEqual(h.scroll,[[10,true],[4,true]]);
  assert.equal(h.docs[path],rows.join("\n"));
});
test("Bases reuses the exact existing tab and skips an unrelated tab",async t=>{
  const h=setup(t),r=h.bases();t.after(()=>r.dispose());
  h.ws.getLeavesOfType=()=>[{view:{file:h.files.get(other)}},h.leaf];
  r.sourceButton(r.panel,"L",r.rev);await r.panel.action().click();
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.scroll,[[10,true]]);
});
for(const lang of ["en","zh-CN"])test(lang+" Reading stays in its mode; no fallback on a verified mounted fragment",async t=>{
  const h=setup(t,lang);h.leaf.view.getMode=()=>"preview";
  const b=await h.show("D");await b.click();
  assert.match(h.notices[0],lang==="en"?/Opened the note, but could not locate this block/:/已打开笔记，未定位到该块/);
  const trace=[];
  h.plugin.rangeFrames={reveal(...args){trace.push(args);return true;}};
  await b.click();
  assert.deepEqual(trace,[[h.leaf.view.containerEl,path,"D",h.docs[path],4]]);
  assert.equal(h.notices.length,1);assert.deepEqual(h.scroll,[]);
});
for(const reason of ["file","stat","tab","focus","selection","dispose","disable","invalidation","generation","content","dirty"])test("pending click rejects "+reason,async t=>{
  const h=setup(t),b=await h.show(),{vault}=h.app;
  let release;
  vault.read=()=>new Promise(res=>release=res);
  const waiting=b.click();
  await new Promise(r=>setImmediate(r));assert(release);
  switch(reason){
    case "file":h.files.set(path,{...h.file});break;
    case "stat":h.file.stat.mtime++;break;
    case "tab":h.ws.activeLeaf={};break;
    case "focus":h.doc.focused=false;break;
    case "selection":await h.show("D");break;
    case "dispose":h.panel.dispose();break;
    case "disable":h.stop();break;
    case "invalidation":h.invalidate();break;
    case "generation":h.plugin.generation++;break;
    case "content":h.docs[path]=h.docs[path].replace("X | Y","Q | Y");break;
    case "dirty":h.editor.getValue=()=>"changed";h.ws.getLeavesOfType=()=>[h.leaf];break;
  }
  release(h.docs[path]);await waiting;
  assert.deepEqual(h.opened,[]);assert.deepEqual(h.scroll,[]);
});
test("replacing the file while the host opens it never scrolls the new file",async t=>{
  const h=setup(t),b=await h.show();
  h.leaf.openFile=async()=>{h.files.set(path,{...h.file});h.ws.activeLeaf=h.leaf;};
  await b.click();assert.deepEqual(h.scroll,[]);
});
test("a late first click does not open another tab after the latest request",async t=>{
  const h=setup(t),b=await h.show();
  let release;
  const {vault}=h.app;vault.read=()=>new Promise(res=>release=res);
  const first=b.click();await new Promise(r=>setImmediate(r));assert(release);
  vault.read=vault.cachedRead;await b.click();release(h.docs[path]);await first;
  assert.equal(h.opened.length,1);assert.deepEqual(h.scroll,[[10,true]]);
});

test("CRLF on disk and LF in the active editor have identical line positions",async t=>{
  const h=setup(t),lf=h.docs[path];h.docs[path]=lf.replaceAll("\n","\r\n");
  h.editor.getValue=()=>lf;h.ws.getLeavesOfType=()=>[h.leaf];
  await (await h.show()).click();
  assert.deepEqual(h.scroll,[[10,true]]);assert.deepEqual(h.notices,[]);
});
