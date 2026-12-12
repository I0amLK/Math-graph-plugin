"use strict";
// Tests exercise the assembled command handlers. No real vault data or writes.
const {test}=require("node:test"), assert=require("node:assert/strict"),fs=require("node:fs");
const {api,host,meta}=require("./support.cjs");
function fixture(){
  const notices=[],pickers=[];
  const obs=new Proxy({...api,Notice:class{constructor(s){notices.push(s);}},
    FuzzySuggestModal:class{setPlaceholder(){}open(){pickers.push(this);}}},
    {get:(o,k)=>o[k]||class{}});
  const mod={exports:{}},runtime=new Function("module","require",
    fs.readFileSync(require.resolve("../main.js"),"utf8")+
    "\nreturn {openOverviewSource,mgChapterOpen,graphAuthorSource,graphAuthorWikiNode,blockProofSection};")(mod,()=>obs);
  const p="Demo.md",entry=(id,b)=>["<!-- math-range:start "+id+" -->",id+" ^"+id.toLowerCase(),"",b,
    mod.exports.logic.packRangeEnd(id,{v:1,kind:"lemma",anchor:id.toLowerCase(),title:id}),""].join("\n");
  const original="## Shared\n\n"+entry("L","Lemma detail.\n\n$$\nx+y\n$$")+
    entry("T","By [[#^l|the lemma]].")+"\nProof outside. [[#^l|reference]]\n";
  const notes={[p]:original},h=host(notes),file=h.files.get(p),commands=new Map(),writes=[];
  const g=mod.exports.logic,index=g.makeIndex([{path:p,text:original}],{});
  let caret;
  const editor={getValue:()=>notes[p],listSelections:()=>[{anchor:caret,head:caret}],
    transaction:({changes})=>{
      const lines=notes[p].split("\n");
      for(const edit of changes.slice().reverse()){
        const {line,ch}=edit.from;
        lines[line]=lines[line].slice(0,ch)+edit.text+lines[line].slice(edit.to?.ch??ch);
      }
      notes[p]=lines.join("\n");writes.push(changes);
    }};
  const leaf={view:{editor,file,getMode:()=>"source"}};
  Object.assign(h.app.workspace,{activeLeaf:leaf,getActiveFile:()=>file});
  const plugin={app:h.app,settings:{language:"en"},addCommand:o=>commands.set(o.id,o),getIndex:async()=>index,
    authorEpoch:0,generation:0};
  mod.exports.prototype.installLocaleCommands.call(plugin);
  async function register(pattern){
    const rows=notes[p].split("\n"),line=rows.findIndex(x=>x.includes(pattern));
    caret={line,ch:rows[line].indexOf("[[")+3};
    commands.get("register-wikilink-dependency").editorCallback(editor,{file});
    await new Promise(r=>setImmediate(r));
  }
  return {...h,p,plugin,file,commands,install:()=>mod.exports.prototype.installLocaleCommands.call(plugin),
    get text(){return notes[p];},original,writes,pickers,notices,index,runtime,register,g};
}
test("register wiki command: one uppercase editor hotkey survives locale changes",async()=>{
  const h=fixture(),id="register-wikilink-dependency";
  h.plugin.removeCommand=key=>h.commands.delete(key);
  for(const lang of ["en","zh-CN","en"]){
    if(lang!==h.plugin.settings.language){h.plugin.settings.language=lang;h.install();}
    const command=h.commands.get(id);
    assert.equal(command.name,lang==="en"?"Register wiki link at cursor as direct dependency":"将光标处双链登记为直接依赖");
    assert.equal(typeof command.editorCallback,"function");
    assert.equal(command.callback,undefined);
    assert.deepEqual(command.hotkeys,[{modifiers:["Mod","Alt","Shift"],key:"D"}]);
    assert.deepEqual([...h.commands.values()].filter(c=>c.hotkeys?.length).map(c=>c.id),[id]);
  }
  assert.equal(h.writes.length,0);
  await h.register("By [[");
  assert.equal(h.writes.length,1,h.notices.join(";"));
  assert.equal(h.text.replace(',"depends_on":["L"]',""),h.original);
});
test("registered command: one same-heading edge, only the selected v1 closing boundary changes",async()=>{
  const h=fixture();
  assert.equal(h.index.usedBy.get("L")?.size??0,0);
  await h.register("By [[");
  assert.equal(h.writes.length,1,h.notices.join(";"));assert.equal(h.writes[0].length,1);
  assert.equal(h.text.replace(',"depends_on":["L"]',""),h.original);
  const next=h.g.makeIndex([{path:h.p,text:h.text}]);
  assert.deepEqual([...next.usedBy.get("L")],["T"]);
  assert.deepEqual(next.nodes.get("L").deps,[]);
});
test("outside a range even a single eligible result must be chosen, exactly once",async()=>{
  const h=fixture();await h.register("Proof outside");
  assert.equal(h.writes.length,0);assert.equal(h.pickers.length,1);
  const picker=h.pickers[0],choices=picker.getItems();
  assert.deepEqual(choices.map(x=>x.node.id),["T"]);
  picker.onChooseItem(choices[0]);picker.onChooseItem(choices[0]);
  assert.equal(h.writes.length,1);
});
test("stale outside choice never writes after an update",async()=>{
  const h=fixture();await h.register("Proof outside");
  h.plugin.generation++;
  const picker=h.pickers[0];picker.onChooseItem(picker.getItems()[0]);
  assert.equal(h.text,h.original);
});
test("stale host positions block native link registration, not canonical graph navigation",async()=>{
  const h=fixture(),m=h.cache.get(h.p),n=h.index.nodes.get("L"),r=h.runtime;
  assert.equal(r.blockProofSection(h.text,n),"L\n\nLemma detail.\n\n$$\nx+y\n$$");
  assert.equal(r.graphAuthorWikiNode(h.app,h.file,h.text,"#Shared"),null);
  m.blocks.l.position=m.blocks.t.position;
  assert.equal(r.graphAuthorWikiNode(h.app,h.file,h.text,"#^l"),null);
  assert.equal(await r.mgChapterOpen(h.app,{path:h.p,expectedId:n.id,subpath:"#^l"}),false);
  const jumps=[];
  h.app.workspace.activeLeaf.view.editor.scrollIntoView=s=>jumps.push(s.from.line);
  assert(await r.openOverviewSource(h.app,n,s=>s,()=>true));
  assert(await r.mgChapterOpen(h.app,n));
  assert.deepEqual(jumps,[3,3]);
  await h.register("By [[");
  assert.deepEqual(h.calls,[]);assert.equal(h.writes.length,0);
});
test("a quoted marker in a code fence cannot break a valid unique block",()=>{
  const h=fixture(),md="## Result\n\n<!-- math-range:start X -->\nClaim. ^x\n"+h.g.packRangeEnd("X",{v:1,kind:"lemma",anchor:"x"})+"\n\n~~~md\n<!-- math-range:start X -->\n~~~";
  h.cache.set(h.p,meta(md));assert.equal(h.runtime.graphAuthorWikiNode(h.app,h.file,md,"#^x").id,"X");
});
