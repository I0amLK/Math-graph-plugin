"use strict";
const fs=require("node:fs"),{test}=require("node:test"),assert=require("node:assert/strict");
const js=fs.readFileSync(__dirname+"/../main.js","utf8");
const registry=fs.readFileSync(__dirname+"/../src/graph-windows.js","utf8");
function mock(){
  assert(js.includes(registry));
  const open=[],callbacks=[];
  const plugin={app:{},settings:{},register:fn=>callbacks.push(fn)};
  class GraphModal{
    constructor(app,read,id){this.id=id;this.app=app;}
    open(){open.push(this);this.opened=true;if(this.id==="throw")throw new Error("broken modal");}
    close(){this.closeCount=(this.closeCount||0)+1;if(this.id!=="deferred")this.onClose();}
    onClose(){
      if(!this.opened)return;
      this.opened=false;this.closed=(this.closed||0)+1;
      this.graphWindows?.delete(this);this.graphWindows=null;
    }
  }
  class QuickGraphModal extends GraphModal{
    constructor(owner){super(owner.app);this.plugin=owner;}
    onClose(){super.onClose();if(this.plugin.quickGraph===this)this.plugin.quickGraph=null;}
  }
  const install=new Function("GraphModal","QuickGraphModal",registry+"\nreturn installGraphWindows;")(GraphModal,QuickGraphModal);
  plugin.graphWindows=install(plugin);
  return {plugin,open,callbacks,registry:plugin.graphWindows};
}
test("one owner, no historical cleanup list, singleton Quick, deferred close and zero reopen",()=>{
  const {open,plugin,callbacks,registry:w}=mock();
  for(let i=0;i<100;i++){w.node(i);open.at(-1).close();}
  for(let i=0;i<20;i++)w.node(i===0?"deferred":i);
  w.quick();w.quick();
  const set=open.at(-1).graphWindows;
  assert.equal(set.size,21);assert.equal(callbacks.length,1);
  callbacks[0]();callbacks[0]();
  assert.equal(set.size,0);assert.equal(plugin.quickGraph,null);assert.equal(plugin.graphWindows,null);
  assert.equal(open.length,121);
  for(const modal of open){modal.onClose();assert.equal(modal.closed,1);assert.equal(modal.closeCount,1);}
  w.node("stale");w.quick();assert.equal(open.length,121);
});
test("failing and unrelated windows are not kept or closed by another plugin owner",()=>{
  const a=mock(),b=mock();b.registry.node("other");
  a.registry.node("real");
  assert.throws(()=>a.registry.node("throw"),/broken modal/);
  assert.equal(a.open[0].graphWindows.size,1);
  assert.equal(a.open.at(-1).closed,1);
  a.callbacks[0]();assert.equal(b.open[0].opened,true);
  b.callbacks[0]();assert.equal(b.open[0].closed,1);
});
