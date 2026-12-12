"use strict";
// Exercise the generated plugin through its registered settings controls,
// commands and choosers. The host owns all workspace leaves in this fixture.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api,host}=require("./support.cjs");
const code=fs.readFileSync(require.resolve("../main.js"),"utf8");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
function fixture(paper=false){
  const notes={"Folder/Test.md":(paper?"---\npaper_id: TEST\n---\n":"")+
    '## Same\n\n<!-- math-range:start T -->\n\nResult.\n\n<!-- math-range:end T {"v":1,"kind":"theorem"} -->',
    "Elsewhere.md":'---\npaper_id: OTHER\n---\n\n<!-- math-range:start L -->\n\nInput.\n\n<!-- math-range:end L {"v":1,"kind":"lemma"} -->'};
  const {app,files}=host(notes),file=files.get("Folder/Test.md"),window={};
  const commands=new Map(),cleanups=[],events=new Set(),pickers=[],notices=[],tabs=[],saves=[];
  const calls={add:0,remove:0,inventory:0,write:0,getLeaf:0,setView:0,reveal:0,ribbon:0,display:0,detach:0};
  const caret={line:4,ch:2},editor={getValue:()=>notes[file.path],transaction(){calls.write++;},
    listSelections:()=>[{anchor:caret,head:caret}]};
  const info={file,editor,getMode:()=>"source"};
  const leaf={view:info,detach(){calls.detach++;},getViewState:()=>({}),
    async setViewState(){calls.setView++;}};
  const on=()=>{const ref={};events.add(ref);return ref;};
  Object.assign(app.workspace,{on,activeLeaf:leaf,getActiveFile:()=>file,getLeavesOfType:()=>[leaf],
    getLeaf:()=>{calls.getLeaf++;return leaf;},async revealLeaf(){calls.reveal++;}});
  Object.assign(app.vault,{on,getMarkdownFiles(){calls.inventory++;return [...files.values()];}});
  class Plugin{
    constructor(){this.app=app;}
    loadData(){return {language:"en"};}
    async saveData(data){saves.push(data);await this.pendingWrite;}
    register(fn){cleanups.push(fn);}
    registerEvent(ref){this.register(()=>events.delete(ref));}
    registerDomEvent(){} registerView(){} registerMarkdownCodeBlockProcessor(){} registerMarkdownPostProcessor(){}
    addCommand(c){calls.add++;assert(!commands.has(c.id));commands.set(c.id,c);}
    removeCommand(id){calls.remove++;commands.delete(id);}
    addSettingTab(tab){
      tab.containerEl={controls:[],empty(){this.controls=[];calls.display++;}};
      tabs.push(tab);
    }
    addRibbonIcon(){return {setAttribute(){calls.ribbon++;},hasAttribute:()=>false};}
    unload(){for(const fn of cleanups.splice(0).reverse())fn();commands.clear();}
  }
  class Picker{
    setPlaceholder(){}
    open(){pickers.push(this);}
    close(){this.closes=(this.closes||0)+1;this.onClose?.();}
    onClose(){this.hostReleased=true;}
  }
  class Setting{
    constructor(el){this.el=el;}
    setName(label){this.label=label;return this;}
    setDesc(){return this;}
    field(init){
      const control={label:this.label,addOption(){return this;},setValue(){return this;},setButtonText(){return this;},
        onChange(fn){this.change=fn;},onClick(fn){this.click=fn;}};
      init(control);this.el.controls.push(control);return this;
    }
    addButton(init){return this.field(init);}
    addDropdown(init){return this.field(init);}
    addToggle(init){return this.field(init);}
  }
  const ob=new Proxy({...api,Plugin,Setting,FuzzySuggestModal:Picker,getAllTags:()=>[],
    Notice:class{constructor(s){notices.push(s);}}},{get:(o,k)=>o[k]||class {}});
  const mod={exports:{}};
  new Function("module","require","window",code)(mod,()=>ob,window);
  const p=new mod.exports();
  const load=async()=>{await p.onload();tabs.at(-1).display();assert.equal(commands.size,9);};
  const stop=()=>{p.unload();assert.equal(events.size,0);assert.equal(window.MathDependencyGraph,undefined);assert.equal(calls.detach,0);};
  return {p,commands,info,editor,load,stop,calls,notices,leaf,pickers,tabs,saves,Picker};
}
for(const stage of ["not-started","pending","pending-failure"])for(const reload of [false,true])
test("old settings work: "+stage+" reload="+reload,async()=>{
  const h=fixture(),{p,calls,saves}=h,gate=deferred();
  await h.load();p.pendingWrite=gate.promise;
  const controls=h.tabs[0].containerEl.controls,language=controls[0];
  const first=language.change("zh-CN");
  if(stage!=="not-started")await tick();
  const second=p.updateGraphSettings(s=>({...s,readingFrames:false}));
  const invoked=stage==="not-started"?0:1;
  assert.equal(saves.length,invoked);h.stop();
  if(reload)await h.load();
  const before={...calls};
  if(stage==="pending-failure")gate.reject(Error("write failed"));else gate.resolve();
  await Promise.all([first,second]);await tick();
  await language.change("zh-CN");controls.at(-1).click();await tick();
  assert.deepEqual(calls,before);assert.equal(saves.length,invoked);
  assert.equal(p.settings.language,"en");assert.equal(p.settings.readingFrames,true);
  assert.equal(p.settingsWrite,null);assert.deepEqual(h.notices,[]);
  if(reload){
    p.pendingWrite=null;await h.tabs.at(-1).containerEl.controls[0].change("zh-CN");
    assert.equal(p.settings.language,"zh-CN");assert.equal(saves.length,invoked+1);
    assert.equal(h.commands.size,9);assert.equal(calls.add-before.add,9);h.stop();
  }
});
for(const signal of ["resolve","reject"])
test("old graph command cannot reveal or notify after tab creation: "+signal,async()=>{
  for(const id of ["open-note-graph","open-paper-graph","open-whole-group-graph"]){
    const h=fixture(true),gate=deferred();await h.load();
    h.leaf.setViewState=()=>{h.calls.setView++;return gate.promise;};
    const old=h.commands.get(id);old.callback();
    if(id==="open-whole-group-graph"){
      const picker=h.pickers[0],item=picker.getItems()[0];picker.close();picker.onChooseItem(item);
    }
    await tick();assert.equal(h.calls.setView,1);
    h.stop();await h.load();const before={...h.calls};
    gate[signal](Error("old view"));old.callback();await tick();
    assert.deepEqual(h.calls,before);assert.equal(h.calls.reveal,0);assert.deepEqual(h.notices,[]);h.stop();
  }
});
test("pending paper context or choices cannot open tabs or dialogs on the next load",async()=>{
  for(const direct of [false,true]){
    const h=fixture(direct),gate=deferred();await h.load();
    if(!direct)h.p.paperChoices=()=>gate.promise;
    h.commands.get("open-paper-graph").callback();
    if(!direct)await tick();
    h.stop();await h.load();gate.resolve([{id:"Z",count:1}]);await tick();
    assert.equal(h.pickers.length+h.calls.getLeaf+h.calls.setView+h.calls.reveal,0);h.stop();
  }
});
test("unload retires only owned pickers, leaves unrelated dialogs and tabs alone",async()=>{
  const h=fixture(),other=new h.Picker();
  for(let i=0;i<12;i++){
    await h.load();
    for(const id of ["open-paper-graph","open-whole-group-graph"]){
      h.commands.get(id).callback();await tick();
    }
    h.commands.get("add-graph-relationship").editorCallback(h.editor,h.info);await tick();
    const [paper,book,kind]=h.pickers.splice(0);
    kind.close();kind.onChooseItem("proof");await tick();
    const target=h.pickers.shift();
    assert.deepEqual(target.getItems().map(n=>n.id),["L"]);
    h.stop();assert.equal(other.closes,undefined);
    for(const p of [kind,paper,book,target]){assert.equal(p.closes,1);assert.equal(p.hostReleased,true);}
    await h.load();const before={...h.calls};
    for(const p of [paper,book,target])p.onChooseItem(p.getItems()[0]);
    await tick();assert.deepEqual(h.calls,before);assert.deepEqual(h.notices,[]);
    h.commands.get("open-paper-graph").callback();await tick();
    const fresh=h.pickers.shift();fresh.close();fresh.onChooseItem(fresh.getItems()[0]);await tick();
    assert.equal(h.calls.reveal,i+1);h.stop();assert.equal(fresh.closes,1);
  }
});
test("a stale initial settings load cannot overwrite a newer activation",async()=>{
  const h=fixture(),gate=deferred(),load=h.p.loadData;
  h.p.loadData=()=>gate.promise;const old=h.p.onload();
  h.stop();h.p.loadData=load;await h.load();const before={...h.calls};
  gate.resolve({language:"zh-CN"});await old;
  assert.equal(h.p.settings.language,"en");assert.deepEqual(h.calls,before);h.stop();
});
