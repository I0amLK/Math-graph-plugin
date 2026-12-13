"use strict";
// Real registered toggle handlers and real save queue, with a controllable host disk.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const code=fs.readFileSync(require.resolve("../main.js"),"utf8");
const keys=["readingFrames","readingRangeFill","readingDependencyButton"];
function panel(raw={}){
  const controls=new Map(),writes=[],notices=[];
  class Setting {
    setName(name){this.name=name;return this;}
    setDesc(){return this;} addButton(){return this;} addDropdown(){return this;}
    addToggle(fn){controls.set(this.name,this);this.updates=[];fn(this);return this;}
    // Host ToggleComponent fires onChange synchronously when a rollback flips the switch.
    setValue(value){if(this.value!==value){this.value=value;this.updates.push(value);this.change?.(value);}return this;}
    onChange(handler){this.change=handler;return this;}
    click(value){this.value=value;return this.change(value);}
  }
  const obs=new Proxy({Setting,Notice:class{constructor(s){notices.push(s);}}},{get:(o,k)=>o[k]||class {}});
  const mod={exports:{}},{MathGraphSettingsTab,graphText}=new Function("module","require",code+
    "\nreturn {MathGraphSettingsTab,graphText};")(mod,()=>obs);
  const plugin=new mod.exports(),normalize=mod.exports.logic.normalizeGraphSettings;
  let refreshes=0,persisted=normalize(raw),queued=0;
  const update=plugin.updateGraphSettings.bind(plugin);
  plugin.updateGraphSettings=(...args)=>{queued++;return update(...args);};
  Object.assign(plugin,{settings:persisted,graphWindows:{},async saveData(next){
    const gate=Promise.withResolvers();writes.push(gate);await gate.promise;persisted=structuredClone(next);
  }});
  const tab=new MathGraphSettingsTab(plugin);
  tab.containerEl={empty(){controls.clear();refreshes++;}};tab.display();
  const toggle=key=>controls.get(graphText(plugin.settings,key));
  const state=()=>keys.map(k=>toggle(k).value);
  const check=(values,count=1)=>{
    assert.deepEqual(state(),values);assert.deepEqual(keys.map(k=>persisted[k]),values);
    assert.deepEqual(keys.map(k=>plugin.settings[k]),values);
    assert.equal(refreshes,count,"unexpected panel redraw");assert(!plugin.settingsWrite);
  };
  const disk=async (i,fail=false)=>{
    await new Promise(r=>setImmediate(r));assert.equal(writes.length,i+1);
    if(fail)writes[i].reject(Error("disk full"));else writes[i].resolve();
  };
  return {get queued(){return queued;},plugin,tab,toggle,state,check,disk,writes,notices};
}
test("legacy and malformed settings use the normalizer, without eager writes",()=>{
  for(const raw of [{},{readingFrames:null,readingRangeFill:0,readingDependencyButton:"true"}]){
    const p=panel(raw);p.check([true,true,false]);assert.equal(p.writes.length,0);
  }
  panel({readingFrames:false,readingRangeFill:false,readingDependencyButton:true}).check([false,false,true]);
});
for(const key of keys){
  test(key+": older rejection cannot overwrite the last click",async()=>{
    const p=panel({language:"en",[key]:true}),t=p.toggle(key),expected=p.state();
    expected[keys.indexOf(key)]=false;
    const pending=[t.click(false),t.click(true),t.click(false)];
    await p.disk(0,true);
    // Middle write is a no-op after rollback: it must not change the last intent.
    await new Promise(r=>setImmediate(r));assert.equal(t.value,false);assert.deepEqual(t.updates,[true]);
    await p.disk(1);await Promise.all(pending);p.check(expected);
  });
  for(const result of ["saved","failed","clicked again"])test(key+": re-enter before save, "+result,async()=>{
    const p=panel({[key]:true}),t=p.toggle(key),before=p.state(),first=t.click(false);
    await new Promise(r=>setImmediate(r));p.tab.hide();p.tab.display();
    const current=p.toggle(key);assert.equal(current.value,false);
    const next=result==="clicked again"?current.click(true):null;
    await p.disk(0,result==="failed");await first;
    if(next){
      assert.equal(current.value,true);await p.disk(1);await next;
    }
    if(result==="saved")before[keys.indexOf(key)]=false;
    assert.equal(p.queued,next?2:1,"rollback must not requeue a write");p.check(before,2);assert.deepEqual(t.updates,[true],"detached toggle changed");
    assert.equal(p.notices.length,result==="failed"?1:0);
  });
}
test("independent requests survive a failed fill, frame toggle and button change",async()=>{
  const p=panel(),pending=keys.map(k=>p.toggle(k).click(!p.toggle(k).value));
  await p.disk(0);await p.disk(1,true);await p.disk(2);
  await Promise.all(pending);p.check([false,true,true]);
  assert.equal(p.notices.length,1);assert.match(p.notices[0],/disk full/);
});
test("the latest failed request rolls back to the most recently committed setting",async()=>{
  const p=panel(),t=p.toggle("readingRangeFill"),pending=[t.click(false),t.click(true)];
  await p.disk(0);await p.disk(1,true);await Promise.all(pending);
  p.check([true,false,false]);assert.equal(p.notices.length,1);
});
test("plugin unload while a save is pending cannot update the retired control",async()=>{
  const p=panel(),t=p.toggle("readingRangeFill"),pending=t.click(false);
  await new Promise(r=>setImmediate(r));p.plugin.graphWindows=null;
  await p.disk(0,true);await pending;assert.deepEqual(t.updates,[true]);assert.deepEqual(p.notices,[]);
});
