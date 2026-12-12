"use strict";
const assert=require('node:assert/strict'), {test}=require('node:test'), fs=require('node:fs'), path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');
const {bindGraphReaderHover,closeGraphReaderHover}=new Function("module","require",source+
  "\nreturn {bindGraphReaderHover,closeGraphReaderHover};")({exports:{}},()=>new Proxy({}, {get:()=>class{}}));
const cls='mg-reader-modal-hover';
function fixture(doc={body:{}}) {
  const owner={hoverPopover:null}, modal={parentElement:doc.body,nextElementSibling:null,compareDocumentPosition:n=>n.follows?4:2};
  let current=true, hidden=false, shown=true, fire;
  const render={closest:()=>({closest:()=>modal}),contains:link=>link.ownerDocument===doc};
  const events=[];
  bindGraphReaderHover({workspace:{trigger:(event,data)=>events.push(data)}},owner,render,'src.md',
      {registerDomEvent:(el,name,fn)=>{fire=fn;}},()=>current);
  const hover=()=>{
    const target={ownerDocument:doc,isConnected:true,contains:()=>false,checkVisibility:()=>shown,
      closest:s=>s==='a.internal-link'?target:hidden?{}:null,getAttribute:()=>'#^anchor'};
    fire({target});return events.at(-1).hoverParent;
  };
  const show=(parent,inDoc=doc,follows=true)=>{
    const classes=new Set();
    const pop={hoverEl:{ownerDocument:inDoc,parentElement:inDoc.body,follows,classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}},
      calls:0,raised:()=>classes.has(cls),hide(){this.calls++;if(parent.hoverPopover===this)parent.hoverPopover=null;}};
    // Host onShow happens only after appending the new popup to its own body.
    parent.hoverPopover?.hide();parent.hoverPopover=pop;return pop;
  };
  return {doc,owner,modal,show,hover,hidePane:()=>{hidden=true;},hideCSS:()=>{shown=false;},invalidate:()=>{current=false;}};
}
test('modal owns one body-sibling preview; native hide, switch and close release only it',()=>{
  const f=fixture(), first=f.show(f.hover());assert(first.raised());assert.equal(f.owner.hoverPopover,first);
  const second=f.show(f.hover());assert(!first.raised());assert.equal(first.calls,1);assert(second.raised());
  closeGraphReaderHover(f.owner);closeGraphReaderHover(f.owner);assert.equal(second.calls,1);assert(!second.raised());
  assert.equal(f.owner.hoverPopover,null);
});
test('stale deferred hover cannot replace the new target, including a focus entry and rapid return',async()=>{
  const f=fixture(), a=f.hover(), b=f.show(f.hover()), prior=f.show(a);
  await Promise.resolve();
  assert(!prior.raised());assert.equal(prior.calls,1);assert.equal(b.calls,0);assert(b.raised());
  const beforeFocus=f.hover();closeGraphReaderHover(f.owner);const late=f.show(beforeFocus);
  await Promise.resolve();assert.equal(late.calls,1);assert.equal(f.owner.hoverPopover,null);
  assert.match(source,/closeGraphReaderHover\(reader\);\s+mouseClicks=\[\];pane.hidden=true/);
});
test('not raised on hidden pane, invisible target or stale render',async()=>{
  for(const act of ['hidePane','hideCSS','invalidate']){
    const f=fixture(), p=f.hover();f[act]();const late=f.show(p);
    assert(!late.raised());await Promise.resolve();assert.equal(late.calls,1);assert.equal(f.owner.hoverPopover,null);
  }
});
test('separate document bodies are isolated; never decorate or dismiss another window’s popup',()=>{
  const f=fixture(),g=fixture(),local=f.show(f.hover()),other=g.show(g.hover());
  assert(local.raised()&&other.raised());closeGraphReaderHover(f.owner);assert(other.raised());
  const wrong=f.show(f.hover(),g.doc);assert(!wrong.raised());closeGraphReaderHover(f.owner);
  assert.equal(wrong.calls,0);assert.equal(other.calls,0);assert(other.raised());
});
test('earlier sibling, obscuring dialog, nested root and native fullscreen are left at native level',()=>{
  const f=fixture();assert(!f.show(f.hover(),f.doc,false).raised());
  f.modal.nextElementSibling={classList:{contains:s=>s==='modal-container'}};
  assert(!f.show(f.hover()).raised());f.modal.nextElementSibling=null;
  f.doc.fullscreenElement={};assert(!f.show(f.hover()).raised());
  f.doc.fullscreenElement=null;f.modal.parentElement={};assert(!f.show(f.hover()).raised());
});
