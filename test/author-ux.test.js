"use strict";
// Exercises the assembled command and editor-menu entry. Simulated host; not a
// native Vim key driver or a substitute for the CodeMirror history integration.
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../main.js"),"utf8");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function host(text="## Results\n\nFirst result",types={}) {
  const popups=[],notices=[],transactions=[],events={},cleanup=[],commands=[];
  const file={path:"Example.md",extension:"md"}, at=(line,ch=0)=>({line,ch});
  let ranges=[{anchor:at(2),head:at(2,12)}],reads=0;
  const editor={listSelections:()=>ranges,getValue(){reads++;return text;},
    transaction(change,origin){transactions.push({change,origin});}};
  const info={getMode:()=>"source",file,editor};
  class Form {
    constructor(){this.contentEl={createEl(){return {setAttribute(){}};},empty(){}};}
    open(){popups.push(this);this.onOpen?.();}
    close(){this.onClose?.();}
    setPlaceholder(){}
  }
  let submit;
  class Setting{
    setName(){return this;}setDesc(){return this;}
    addText(){return this;}addDropdown(){return this;}
    addButton(fn){fn({setButtonText(){},onClick(f){submit=f;}});return this;}
  }
  class Notice{constructor(s){notices.push(s);}}
  const obs=new Proxy({Modal:Form,FuzzySuggestModal:Form,Setting,Notice},{get:(obj,key)=>obj[key]??class{}});
  const mod={exports:{}};
  const {install,template}=new Function("module","require","window",source+
    "\nreturn {install:installLocalTheoremWrapper,template:openGraphNodeTemplate};")(mod,()=>obs,{});
  const g=mod.exports.logic,settings=g.normalizeGraphSettings({language:"en",nodeKinds:types});
  const workspace={activeLeaf:{view:info},activeEditor:info,getActiveFile:()=>file,
    on(name,fn){events[name]=fn;return fn;}};
  const plugin={app:{workspace},settings,authorEpoch:0,register(fn){cleanup.push(fn);},
    registerEvent(){},addCommand(cmd){commands.push(cmd);},getIndex:async()=>g.makeIndex([{path:file.path,text}],settings)};
  install(plugin);
  const select=(line,ch,end=line,last=ch)=>{ranges=[{anchor:at(line,ch),head:at(end,last)}];};
  async function invoke(){await commands[0].editorCallback(editor,info);await tick();}
  async function pick(key){popups[0].onChooseItem(key);await tick();}
  function menu(){
    const items=[];
    events["editor-menu"]({addItem(f){
      const item={setTitle(t){this.title=t;return this;},setIcon(){return this;},onClick(fn){this.click=fn;}};
      items.push(item);f(item);
    }},editor,info);return items;
  }
  return {plugin,commands,popups,notices,transactions,select,invoke,pick,menu,reads:()=>reads,
    submit:async()=>{submit();await tick();},multi:()=>ranges.push(ranges[0]),
    template:()=>template(plugin,editor,info),close:()=>cleanup.splice(0).reverse().forEach(fn=>fn())};
}
const kind=label=>({label,color:"#123456"});
test("a single keyboard action and one context item; no menu scan or default binding",async()=>{
  const h=host();
  assert.equal(h.commands.length,1);assert.equal(h.commands[0].id,"wrap-theorem-selection");
  assert.equal(h.commands[0].hotkeys,undefined);
  const menu=h.menu();assert.deepEqual(menu.map(i=>i.title),[h.commands[0].name]);
  assert.equal(h.reads(),0);h.select(2,0);assert.deepEqual(h.menu(),[]);
  await menu[0].click();assert.equal(h.popups.length,0);assert.equal(h.transactions.length,0);
  h.multi();await h.invoke();assert.equal(h.popups.length,0);assert.equal(h.reads(),0);
});
test("single caret opens one shared named picker; cancellation is inert",async()=>{
  const h=host();h.select(2,0);await h.invoke();
  assert.equal(h.transactions.length,0);assert.equal(h.popups.length,1);
  h.popups[0].close();assert.equal(h.transactions.length,0);
  await h.template();assert.equal(h.popups[0].constructor,h.popups[1].constructor);
  const p=h.popups[1],choice=p.getItems().find(t=>t.kind==="lemma"&&t.after);
  p.onChooseItem(choice);await tick();assert.equal(h.transactions.length,1);
  const {change,origin}=h.transactions[0];assert.equal(origin,"math-dependency-template");
  assert.equal(change.changes.length,1);assert.match(change.changes[0].text,/math-range:end/);
  const chunk=change.changes[0].text;
  assert.match(chunk,/math-range:start/);
  assert.ok(chunk.indexOf("**Proof.**")>chunk.indexOf("math-range:end"));
  assert.ok(change.selection.from.ch<change.selection.to.ch);
});
test("empty notes, duplicate headings and older nodes accept templates outside existing results",async()=>{
  for(const md of ["Preamble","","## A\n\n## A","## A\n\n~~~math-dependency\nid: X\n~~~\n\n"]){
    const h=host(md),rows=md.split("\n");h.select(rows.length-1,rows.at(-1).length);await h.invoke();
    assert.equal(h.popups.length,1,md);assert.equal(h.transactions.length,0);
    await h.pick(h.popups[0].getItems()[0]);assert.equal(h.transactions.length,1);
  }
});
test("split paragraphs, orphaned markers and code refuse templates",async()=>{
  for(const [md,line,ch] of [["Text",0,2],["## A\n\n<!-- math-range:start X -->\n\nOrphan",4,0],["## A\n~~~js\ncode\n~~~",2,0]]){
    const h=host(md);h.select(line,ch);await h.invoke();
    assert.equal(h.popups.length,0);assert.equal(h.transactions.length,0);
  }
});
test("no label, colour, or key can waive the statement/proof boundary",async()=>{
  for(const type of ["lemma","proof","claim"])for(const label of ["Proof","证明","Anything"]){
    const h=host("## A\n\nResult\n\n**Proof.** Later.",{[type]:kind(label)});
    h.select(2,0,4,17);await h.invoke();
    assert.equal(h.popups.length,0);assert.match(h.notices.at(-1),/without the proof/);
    assert.equal(h.transactions.length,0);
    h.select(4,0,4,17);await h.invoke();await h.pick(type);
    assert.equal(h.transactions.length,1);
  }
});
test("shared display labels stay distinct; a changed key or renamed label invalidates only that choice",async()=>{
  for(const change of ["drop","rename","colour","other"]){
    const h=host(undefined,{claim:kind("Claim"),lemma:kind("Claim")});
    await h.invoke();const picker=h.popups[0];
    assert.deepEqual(["claim","lemma"].map(k=>picker.getItemText(k)),["Claim · claim","Claim · lemma"]);
    const {nodeKinds:k}=h.plugin.settings;
    if(change==="drop")delete k.claim;
    if(change==="rename")k.claim.label="Renamed";
    if(change==="colour")k.claim.color="#aa55cc";
    if(change==="other")k.lemma.label="Proposition";
    await h.pick("claim");
    if(["drop","rename"].includes(change)){assert.equal(h.transactions.length,0);assert.match(h.notices.at(-1),/changed/);}
    else {assert.equal(h.transactions.length,1);assert.match(h.transactions[0].change.changes[0].text,/"kind":"claim"/);}
  }
});
test("legacy marker without a native anchor gives an actionable rejection, not an accidental new node",async()=>{
  const h=host("## A\n<!-- math-range:start X -->\nFirst result\n<!-- math-range:end X -->\n\n~~~math-dependency\nid: X\n~~~");
  await h.invoke();assert.equal(h.popups.length,0);assert.equal(h.transactions.length,0);
  assert.equal(h.notices.at(-1),"This version supports only new-format nodes (v1). The note was not changed.");
});
test("closing the command while the picker is open prevents late writes",async()=>{
  const h=host();await h.invoke();h.close();await h.pick("lemma");
  assert.equal(h.transactions.length,0);assert.equal(h.plugin.mgGraphTransaction,undefined);
});
