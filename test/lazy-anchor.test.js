"use strict";
// Drive the registered commands against an in-memory host and a real generated
// main.js. The cross-file fake emulates the Vault.process compare-and-set.
const fs=require("node:fs"),assert=require("node:assert/strict"),{test}=require("node:test");
const {host,meta,api}=require("./support.cjs");
const js=fs.readFileSync(require.resolve("../main.js"),"utf8");
const load=new Function("module","require",js+"\nreturn {graphText,graphLocations,graphLocationBody,mgChapterLocator,mgReaderTable,graphApplyLineEdits};");
const wait=()=>new Promise(r=>setImmediate(r));
async function setup(opts={}){
  const {separate=false,on=true,target="Prerequisite.",source="Using this.",declared,lang="en",reverse=false}=opts;
  const notices=[],pickers=[],writes=[],processes=[],commands=new Map(),events={};
  const obs=new Proxy({...api,Notice:class{constructor(s){notices.push(s);}},
    FuzzySuggestModal:class{setPlaceholder(s){this.message=s;}open(){pickers.push(this);}}},{get:(o,k)=>o[k]||class{}});
  const mod={exports:{}},rt=load(mod,()=>obs),g=mod.exports.logic,plugin=new mod.exports();
  const p="Theorem.md",q=separate?"Lemma.md":p;
  const note=(id,value,anchor)=>["<!-- math-range:start "+id+" -->","",value,"",
    g.packRangeEnd(id,{v:1,kind:id==="L"?"lemma":"theorem",anchor})].join("\n");
  const t=note("L",target,declared),s=note("T",source);
  const notes=separate?{[p]:s,[q]:t}:{[p]:(reverse?[s,t]:[t,s]).join("\n\n")};
  const base={...notes},h=host(notes),file=h.files.get(p);
  const caret={line:notes[p].split("\n").indexOf(source),ch:Math.max(0,source.indexOf("[[")+2)};
  if(!source.includes("[["))caret.ch=source.length;
  const save=path=>{
    const f=h.files.get(path);f.stat.mtime++;f.stat.size=notes[path].length;
    if(!opts.delayMeta)h.cache.set(path,meta(notes[path]));
    if(!opts.deferTarget||path===p)events.modify(f);
  };
  const editor={getValue:()=>notes[p],listSelections:()=>[{anchor:caret,head:caret}],
    transaction:({changes},origin)=>{
      assert.equal(origin,"math-dependency-relationship");
      writes.push({changes,prev:notes[p]});
      const rows=notes[p].split("\n");
      for(const edit of [...changes].reverse()){
        const i=edit.from.line,line=rows[i];
        rows[i]=line.slice(0,edit.from.ch)+edit.text+line.slice(edit.to?.ch??edit.from.ch);
      }
      notes[p]=rows.join("\n");save(p);
    }};
  const leaves=[{view:{file,editor,getMode:()=>"source"}}];
  Object.assign(h.app.workspace,{activeLeaf:leaves[0],getActiveFile:()=>file,getLeavesOfType:()=>leaves});
  Object.assign(h.app.vault,{getMarkdownFiles:()=>[...h.files.values()],on:(e,f)=>{events[e]=f;return {e,f};},
    process:async(f,update)=>{
      if(opts.before)opts.before(h,plugin,notes,f,leaves);
      const next=update(notes[f.path]);processes.push(f.path);
      notes[f.path]=next;save(f.path);
      if(opts.after)opts.after(h,plugin,notes,f,leaves);
      return next;
    }});
  Object.assign(plugin,{app:h.app,settings:g.normalizeGraphSettings({language:lang,insertRelationshipWiki:on}),
    authorEpoch:0,register(){},registerEvent(){},addCommand:c=>commands.set(c.id,c)});
  plugin.graphRefresh=g.installGraphRefresh(plugin,{...g,graphText:rt.graphText});
  plugin.installLocaleCommands();
  const invoke=async id=>{commands.get(id).editorCallback(editor,{file});await wait();};
  const pick=async mode=>{const menu=pickers.shift();assert(menu,notices.join());menu.onChooseItem(mode);await wait();};
  const add=async(kind="proof",place)=>{
    if(place)Object.assign(caret,place);
    else caret.ch=source.length;
    await invoke("add-graph-relationship");await pick(kind);
    const targetPick=pickers[0]?.getItems().find(x=>x.id==="L");
    assert(targetPick,notices.join());await pick(targetPick);
  };
  const current=()=>plugin.getIndex();
  const undo=()=>{notes[p]=writes.at(-1).prev;save(p);};
  return {...h,p,q,g,rt,plugin,events,notices,pickers,processes,leaves,base,writes,notes,editor,add,pick,current,undo,
    register:()=>invoke("register-wikilink-dependency")};
}


for(const reverse of [false,true])for(const on of [false,true])for(const kind of ["proof","note"]){
  test("one note: on="+on+" reverse="+reverse+" "+kind+" with one Undo",async()=>{
    const h=await setup({on,reverse,delayMeta:true});
    assert.equal((await h.current()).nodes.size,2);
    await h.add(kind);assert.equal(h.writes.length,1,h.notices.join(";"));
    assert.equal(h.processes.length,0);
    const index=await h.current(),target=index.nodes.get("L"),source=index.nodes.get("T");
    assert.equal(source.anchor,undefined);
    if(kind==="proof")assert.deepEqual(source.deps,["L"]);
    else assert.deepEqual(source.related,[{id:"L",kind:"note"}]);
    assert.equal(h.writes[0].changes.length,on?4:1);
    if(on){
      const a=target.anchor;assert.match(a,/^mg-[\w-]+$/);
      assert(h.notes[h.p].includes("Prerequisite. ^"+a));
      assert(h.notes[h.p].includes("[[#^"+a+"|Prerequisite.]]"));
      assert.equal(h.rt.mgChapterLocator(h.notes[h.p],target,h.cache.get(h.p)),null);
      assert.equal(h.rt.mgChapterLocator(h.notes[h.p],target,meta(h.notes[h.p])),"#^"+a);
    }else assert.doesNotMatch(h.notes[h.p],/\^|"anchor"|\[\[/);
    const mapped=h.rt.graphLocations(h.notes[h.p],h.p,h.plugin.settings);
    assert(h.rt.mgReaderTable(h.notes[h.p],h.p,h.plugin.settings,mapped));
    assert.equal(h.rt.graphLocationBody(h.notes[h.p],target,mapped),"Prerequisite.");
    assert.equal(h.rt.mgChapterLocator(h.notes[h.p],source,h.cache.get(h.p)),null);
    h.undo();assert.deepEqual(h.notes,h.base);
    assert.equal((await h.current()).nodes.get("L").anchor,undefined);
    assert.equal(h.plugin.graphRefresh.stats.inventory,1);
    h.plugin.graphRefresh.dispose();
  });
}
for(const on of [false,true])test("register existing citation from anchor-free source, on="+on,async()=>{
  const h=await setup({on,source:"Using [[#^existing|original]].",target:"Prerequisite. ^existing"});
  await h.register();
  assert.equal(h.writes.length,1,h.notices.join(";"));
  assert.equal(h.writes[0].changes.length,1);
  assert.equal(h.notes[h.p].replace(',"depends_on":["L"]',""),h.base[h.p]);
  assert.deepEqual((await h.current()).nodes.get("T").deps,["L"]);
});
test("reuse a verified user-written anchor without altering its node",async()=>{
  const h=await setup({target:"Prerequisite. ^keep"});await h.add();
  assert.equal(h.writes[0].changes.length,2);assert(h.notes[h.p].includes("[[#^keep|Prerequisite.]]"));
  assert(!h.notes[h.p].includes('"anchor":'));assert.equal(h.processes.length,0);
});
test("same note already has exact link",async()=>{
  const h=await setup({source:"Using [[#^keep|custom]].",target:"Prerequisite. ^keep"});
  await h.add();assert.equal(h.writes[0].changes.length,1);
  assert.equal(h.notes[h.p].replace(',"depends_on":["L"]',""),h.base[h.p]);
});
for(const [target,declared] of [["Claim.", "lost"],["Wrong. ^wrong","intended"],
    ["Claim. ^key\n\nOther. ^KEY","key"],["Claim. ^bad.key"],["$$\na=b\n$$"],["> Quote"],["- List"],["1. First"],["~~~\ncode\n~~~"]]){
  test("unsafe or missing marker: "+target.slice(0,20),async()=>{
    const h=await setup({target,declared});await h.add();
    assert.equal(h.writes.length,1,h.notices.join(";"));assert.equal(h.writes[0].changes.length,1);
    assert.equal(h.notes[h.p].replace(',"depends_on":["L"]',""),h.base[h.p]);
    assert.match(h.notices.at(-1),/No wiki link/);
  });
}
for(const mode of ["off","cancel","relation","anchor","open","noProcess","diskBusy","stale","moved","changed","late","switch"]){
  test("cross-note "+mode,async()=>{
    const h=await setup({separate:true,on:mode!=="off",
      before:(host,p,notes,f,leaves)=>{
        if(mode==="stale")notes[f.path]+="\nConcurrent edit";
        if(mode==="moved")leaves.push({view:{file:f,editor:{}}});
        if(mode==="changed")p.authorEpoch++;
        if(mode==="diskBusy")throw Error("file busy");
      },
      after:(host,p,notes,f)=>{if(mode==="late")notes[f.path]+="\nLate edit";}});
    if(mode==="noProcess")delete h.app.vault.process;
    if(mode==="open")h.leaves.push({view:{file:h.files.get(h.q),editor:{}}});
    await h.add();
    assert.deepEqual(h.processes,[]);
    if(["open","off","noProcess"].includes(mode))assert.equal(h.pickers.length,0);
    else {
      assert.deepEqual(h.notes,h.base);const menu=h.pickers[0];assert(menu,h.notices.join(";"));
      assert(menu.message.includes(h.q));assert(menu.getItemText("anchor").includes(h.q));
      if(mode==="cancel")return;
      if(mode==="switch")h.plugin.settings.insertRelationshipWiki=false;
      await h.pick(mode==="relation"?"relation":"anchor");
    }
    if(mode==="late"){assert(h.notes[h.q].endsWith("Late edit"));assert.equal(h.notes[h.p],h.base[h.p]);return;}
    if(["changed","stale","switch"].includes(mode)){
      assert.equal(h.writes.length,0);assert.equal(h.processes.length,0);
      if(mode==="stale")assert(h.notes[h.q].endsWith("Concurrent edit"));
      return;
    }
    assert.equal(h.writes.length,1,h.notices.join(";"));
    const index=await h.current();assert.deepEqual(index.nodes.get("T").deps,["L"]);
    if(mode==="anchor"){
      assert.deepEqual(h.processes,[h.q]);const a=index.nodes.get("L").anchor;
      assert(h.notes[h.q].includes("Prerequisite. ^"+a));assert(h.notes[h.p].includes("[[Lemma#^"+a+"|Prerequisite.]]"));
      const anchored=h.notes[h.q];h.undo();assert.equal(h.notes[h.p],h.base[h.p]);assert.equal(h.notes[h.q],anchored);
      assert.deepEqual((await h.current()).nodes.get("T").deps,[]);
      await h.add();assert.equal(h.processes.length,1);assert(h.notes[h.p].includes("[[Lemma#^"+a));
    }else{
      assert.equal(h.notes[h.q],h.base[h.q]);
      assert.equal(h.notes[h.p].replace(',"depends_on":["L"]',""),h.base[h.p]);
    }
    assert.equal(h.plugin.graphRefresh.stats.inventory,1);
  });
}


for(const target of ["Alpha | Beta\n--- | ---\n2 | 3","A|B\n:-|:-\nC|D","This is\n_ _ _","This is\n* * *","This is\n- - -"]){
  test("no structural Markdown is turned into a block: "+target.slice(-9), async()=>{
    const h=await setup({target});await h.add();
    assert.equal(h.writes.length,1);
    assert.equal(h.notes[h.p].replace(',"depends_on":["L"]',""),h.base[h.p]);
    assert.match(h.notices.at(-1),/No wiki link/);
  });
}
for(const target of ["Line one\nLine two.\n\n$$\nx ^2\n$$","With $x ^2$","First.\n\n\\[\na ^2\n\\]"]){
  test("only anchor the ordinary paragraph before complete math: "+target.slice(-12),async()=>{
    const h=await setup({target});await h.add();
    const a=(await h.current()).nodes.get("L").anchor;
    assert(a,h.notices.join());assert.equal(h.notes[h.p].replace(" ^"+a,"").includes(target),true);
    assert.equal(h.writes[0].changes.length,4);
  });
}
for(const mode of ["relation","anchor"])test("confirmation cannot bind to a replaced target: "+mode,async()=>{
  const h=await setup({separate:true});await h.add();
  h.notes[h.q]=h.notes[h.q].replaceAll(" L "," Y ");
  await h.pick(mode);
  assert.equal(h.writes.length,0);assert.equal(h.processes.length,0);assert.match(h.notices.at(-1),/changed/i);
});
for(const mode of ["own","foreign","stat","twice"])test("readback spanning a late target notification: "+mode,async()=>{
  const h=await setup({separate:true,deferTarget:true});await h.add();
  let reads=0;const f=h.files.get(h.q);
  h.app.vault.read=async()=>{
    const previous=h.notes[h.q];
    if(++reads===1||mode==="twice"){
      if(mode==="foreign"||mode==="stat")h.notes[h.q]=h.notes[h.q].replaceAll(" L "," Y ");
      f.stat.mtime++;if(mode!=="stat")h.events.modify(f);
    }
    return previous;
  };
  await h.pick("anchor");assert.equal(h.processes.length,1);
  assert.equal(reads,2);
  if(mode==="own"){
    assert.equal(h.writes.length,1);assert.match(h.notes[h.p],/\[\[Lemma#\^mg-/);
  }else{
    assert.equal(h.writes.length,0);assert.equal(h.notes[h.p],h.base[h.p]);
    assert.match(h.notices.at(-1),/No automatic rollback/);
    if(mode!=="twice")assert(h.notes[h.q].includes("start Y "));
  }
});

for(const on of [false,true])for(const kind of ["proof","note","register"])for(const anchor of [false,true]){
  if(!anchor&&kind==="register")continue;
  test("a second editor removed the target: "+kind+", insertion="+on+", anchored="+anchor,async()=>{
    const h=await setup({separate:true,on,target:anchor?"Lemma. ^old":"Lemma.",
      source:kind==="register"?"See [[Lemma#^old|lemma]].":"Result."});
    h.leaves.push({view:{file:h.files.get(h.q),editor:{getValue:()=>h.notes[h.q].replaceAll(" L "," Y ")},getMode:()=>"source"}});
    if(kind==="register")await h.register();else await h.add(kind);
    assert.match(h.notices.at(-1),/another editor/);
    assert.equal(h.processes.length,0);assert.equal(h.writes.length,0);assert.deepEqual(h.notes,h.base);
  });
}
for(const mode of ["relation","anchor"])test("confirmation checks a newly opened other editor: "+mode,async()=>{
  const h=await setup({separate:true});await h.add();
  h.leaves.push({view:{file:h.files.get(h.q),editor:{getValue:()=>h.notes[h.q]+"\\nUnsaved"},getMode:()=>"source"}});
  await h.pick(mode);
  assert.match(h.notices.at(-1),/another editor/);assert.deepEqual(h.notes,h.base);
  assert.equal(h.processes.length,0);assert.equal(h.writes.length,0);
});

for(const type of ["no editor","throw","deferred"])for(const reverse of [false,true])for(const on of [false,true]){
  test("a dirty editor outranks a "+type+" pane; reverse="+reverse+" on="+on,async()=>{
    const h=await setup({separate:true,on}),file=h.files.get(h.q);
    const unknown=type==="deferred"?{view:{},getViewState:()=>({state:{file:h.q}})}:
      {view:{file,editor:type==="throw"?{getValue(){throw Error("Pending");}}:undefined}};
    const visible=value=>({view:{file,editor:{getValue:()=>value},getMode:()=>"source"}});
    const panes=[unknown,visible(h.notes[h.q]),visible(h.notes[h.q].replaceAll(" L "," Y "))];
    h.leaves.push(...(reverse?panes.reverse():panes));
    await h.add();
    assert.match(h.notices.at(-1),/another editor/);
    assert.equal(h.writes.length+h.pickers.length+h.processes.length,0);
    assert.deepEqual(h.notes,h.base);
  });
}
for(const reverse of [false,true])test("a matching editor cannot authorize a target edit through another unavailable pane; reverse="+reverse,async()=>{
  const h=await setup({separate:true}),file=h.files.get(h.q);
  const panes=[{view:{file}},{view:{file,editor:{getValue:()=>h.notes[h.q]}}}];
  h.leaves.push(...(reverse?panes.reverse():panes));await h.add();
  assert.equal(h.writes.length,1);assert.equal(h.writes[0].changes.length,1);
  assert.equal(h.processes.length+h.pickers.length,0);
  assert.equal(h.notes[h.q],h.base[h.q]);
});

for(const type of ["missing","throw","deferred"])for(const reverse of [false,true])for(const on of [false,true])
  test("existing citation: other editor outranks "+type+"; reverse="+reverse+" on="+on,async()=>{
    const h=await setup({separate:true,on,target:"Prerequisite. ^existing",source:"Using [[Lemma#^existing|the premise]]."});
    const file=h.files.get(h.q),busy=type==="deferred"?{view:{},getViewState:()=>({state:{file:h.q}})}:
      {view:{file,editor:type==="throw"?{getValue(){throw Error("Not loaded");}}:undefined}};
    const changed={view:{file,editor:{getValue:()=>h.notes[h.q].replaceAll(" L "," Y ")}}};
    h.leaves.push(...(reverse?[changed,busy]:[busy,changed]));
    await h.register();assert.match(h.notices.at(-1),/another editor/);
    assert.equal(h.writes.length+h.pickers.length+h.processes.length,0);
    assert.deepEqual(h.notes,h.base);
  });
test("CRLF on disk vs LF editor currently fails closed, without normalizing either copy",async()=>{
  const h=await setup({separate:true});
  const lf=h.notes[h.q],crlf=lf.replace(/\n/g,"\r\n");
  h.notes[h.q]=crlf;
  h.leaves.push({view:{file:h.files.get(h.q),editor:{getValue:()=>lf}}});
  await h.add();assert.match(h.notices.at(-1),/another editor/);
  assert.equal(h.writes.length+h.pickers.length+h.processes.length,0);
  assert.equal(h.notes[h.q],crlf);assert.equal(h.notes[h.p],h.base[h.p]);
});

// Source constraints must predate any writes to a target in another tab.
// Run the two real command pickers rather than just testing a Markdown regex.
async function slotFixture(sample,options={}){
  const source=sample.replace("¦",""),h=await setup({source,...options});
  const base=h.notes[h.p].indexOf(source),offset=base+sample.indexOf("¦");
  const prefix=h.notes[h.p].slice(0,offset).split("\n");
  assert(base>=0&&sample.indexOf("¦")>=0);
  h.at={line:prefix.length-1,ch:prefix.at(-1).length};
  h.editor.getLine=i=>h.notes[h.p].split("\n")[i];
  h.editor.lineCount=()=>h.notes[h.p].split("\n").length;
  return h;
}
const protectedSlots=[
  "| Header | Item |\n|:--|--:|\n| A¦ | B |",
  "A ¦| B\n:-|-:\na | b",
  "Name | Count\n:--¦- | ---:\na | b",
  "A | B\n:-|-:\na¦ | [[item\\|read]]",
  "A | B\n:-|-:\naliased [[item|read]]¦",
  "| A | B |\n|:-|-:|\n| one\\|two | 3 |¦",
  "A|B\n-|-\nrow without delimiters¦",
  "!¦[[image.png|120]]","¦![[image.png]]","![[image.svg]]¦","!¦[label](img.png)",
  "For [te¦xt](https://site.example)","See [website](https://site.example/a¦b).",
  "Read [site]¦(https://site.example)","[![al¦t](img.jpg)](https://site.example)",
  "https://example.org/lo¦ng","[broken li¦nk", "Text ends in \\¦",
  "See [[wi¦ki|label]].","$x¦^2$","$$\nA¦+B\n$$","\\[\nX¦\n\\]",
  "Code \x60x¦\x60 embedded","~~~md\nA¦\n~~~","> Quo¦ted","    Lite¦ral",
  "Write to me@example.¦com now","Email mailto:me@exam¦ple.org","open mail¦to:me","¦^id",
  "Alpha ^so¦urce","Alpha ^source¦","Lead. ^¦","- List ¦item","[id]: refer¦ence",
  "Text %%hi¦dden%%","<!-- no¦te -->","An \ud83d¦\ude00 emoji"
];
for(const separate of [false,true])for(const anchored of [false,true])for(const on of [false,true])
test("author insertion safety: separate="+separate+", anchored="+anchored+", wiki="+on,async()=>{
  for(const [i,sample] of protectedSlots.entries()){
    const kind=i%2?"proof":"note",lang=i%3?"en":"zh-CN";
    const h=await slotFixture(sample,{separate,on,lang,target:anchored?"Fact. ^known":"Fact."});
    await h.add(kind,h.at);
    if(on){
      assert.deepEqual(h.notes,h.base,sample);
      assert.equal(h.writes.length+h.processes.length,0,sample);
      const menu=h.pickers[0];assert(menu,sample+" "+h.notices);
      assert.deepEqual(menu.getItems(),["cancel","relation"]);
      assert.match(menu.getItemText("relation"),lang==="en"?/only the relationship/:/只建关系/);
      await h.pick("relation");
    }
    assert.equal(h.pickers.length+h.processes.length,0,sample);
    assert.equal(h.writes.length,1,sample+" "+h.notices);
    assert.equal(h.writes[0].changes.length,1,sample);
    const field=kind==="proof"?',"depends_on":["L"]':',"related_to":["L@note"]';
    assert(h.notes[h.p].includes(field));
    assert.equal(h.notes[h.p].replace(field,""),h.base[h.p],sample);
    if(separate)assert.equal(h.notes[h.q],h.base[h.q]);
    h.undo();assert.deepEqual(h.notes,h.base);
    assert.equal(h.plugin.graphRefresh.stats.inventory,1);
    h.plugin.graphRefresh.dispose();
  }
});
for(const separate of [false,true])for(const reason of ["cancel","cursor","source","revision","editor","switch","unknown","line-count","throw","epoch","leaf","stale"])
test("no write after protected slot approval: "+reason+" separate="+separate,async()=>{
  const h=await slotFixture("!¦[[pic.svg]]",{separate});
  await h.add("proof",h.at);
  if(reason==="cursor")h.editor.listSelections()[0].head.ch++;
  if(reason==="source")h.notes[h.p]=h.notes[h.p].replace("pic.svg","img.svg");
  if(reason==="revision")h.files.get(h.p).stat.mtime++;
  if(reason==="editor")h.app.workspace.activeLeaf.view.editor={...h.editor};
  if(reason==="switch")h.plugin.settings.insertRelationshipWiki=false;
  if(reason==="unknown")h.editor.getLine=()=>undefined;
  if(reason==="line-count")h.editor.lineCount=()=>1;
  if(reason==="throw")h.editor.getLine=()=>{throw Error("editor gone");};
  if(reason==="epoch")h.plugin.authorEpoch++;
  if(reason==="leaf")h.app.workspace.activeLeaf={view:h.leaves[0].view};
  if(reason==="stale")h.notes[h.q]=h.notes[h.q].replaceAll(" L "," Y ");
  const before={...h.notes};
  await h.pick(reason==="cancel"?"cancel":"relation");
  assert.deepEqual(h.notes,before);
  assert.equal(h.writes.length+h.processes.length,0);
  h.plugin.graphRefresh.dispose();
});
for(const choice of ["relation","anchor"])test("prose became a table before cross-note confirmation "+choice,async()=>{
  const h=await slotFixture("Plain text¦",{separate:true});
  await h.add("proof",h.at);
  assert.deepEqual(h.pickers[0].getItems(),["relation","anchor"]);
  h.notes[h.p]=h.notes[h.p].replace("Plain text","A|B\n-|-\n1|2");
  const before={...h.notes};await h.pick(choice);
  assert.deepEqual(h.notes,before);
  assert.equal(h.writes.length+h.processes.length,0);
  h.plugin.graphRefresh.dispose();
});
for(const sample of ["Ordinary¦ prose","原文¦，继续。","See $x^2$ and ¦compare.",
  "After \x60code\x60 cite¦.","Read [this](https://example.org) then ¦compare.",
  "Compare [[different|alias]] to ¦this.","End here.¦ ^keep","Emoji 🙂¦!","Ask us@example.org then cite¦ here."])
test("plain caret stays exact next to markup: "+sample,async()=>{
  const h=await slotFixture(sample);
  await h.add("note",h.at);
  assert.equal(h.pickers.length,0);
  assert.equal(h.writes.length,1,h.notices.join());
  const insertion=h.writes[0].changes.find(edit=>edit.text.includes("[[#^mg-"));
  assert.deepEqual(insertion?.from,h.at);
  h.undo();assert.deepEqual(h.notes,h.base);
  h.plugin.graphRefresh.dispose();
});
