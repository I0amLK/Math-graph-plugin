"use strict";
// Exercise actual settings, registered commands and dirty-file refresh;
// Obsidian editor and files are in-memory fixtures.
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {host,api,meta}=require("./support.cjs");
const src=fs.readFileSync(require.resolve("../main.js"),"utf8");
const settle=()=>new Promise(r=>setImmediate(r));
async function fixture({settings={},existing=false,linked=false,sourceState="valid",targetState="valid",sub="#^l"}={}){
  const notices=[],pickers=[],commands=new Map(),writes=[],rows=[],saved=[],events={};
  class Setting{
    constructor(){rows.push(this);}
    setName(n){this.name=n;return this;}
    setDesc(s){this.desc=s;return this;}
    addButton(){return this;} addDropdown(){return this;}
    addToggle(fn){fn(this);return this;}
    setValue(x){this.value=x;return this;}
    onChange(f){this.change=f;return this;}
  }
  const obs=new Proxy({...api,Setting,Notice:class{constructor(s){notices.push(s);}},
    FuzzySuggestModal:class{setPlaceholder(){}open(){pickers.push(this);}}},{get:(o,k)=>o[k]||class{}});
  const mod={exports:{}},runtime=new Function("module","require",src+"\nreturn {MathGraphSettingsTab,graphText};")(mod,()=>obs);
  const g=mod.exports.logic,plugin=new mod.exports(),p="Result.md",t="Premise.md";
  const raw=["## Result","","<!-- math-range:start T -->",sourceState==="valid"?"Result. ^t":"Result.","","Apply here."+
    (existing?" [[Premise"+sub+"|previous wording]]":""),g.packRangeEnd("T",{v:1,anchor:sourceState==="none"?undefined:"t",kind:"theorem",...(linked?{depends_on:["L"]}:{})}),""].join("\n");
  const notes={[p]:raw,[t]:["## Input","","<!-- math-range:start L -->","",targetState==="valid"?"Lemma ^l":"Lemma","",g.packRangeEnd("L",{v:1,kind:"lemma",anchor:targetState==="none"?undefined:"l"}),""].join("\n")};
  const h=host(notes),file=h.files.get(p);
  let caret={line:5,ch:5},lookups=0;
  const editor={getValue:()=>notes[p],listSelections:()=>[{anchor:caret,head:caret}],
    transaction:({changes},origin)=>{
      const lines=notes[p].split("\n");
      for(const change of changes.slice().reverse()){
        const {line,ch}=change.from;lines[line]=lines[line].slice(0,ch)+change.text+lines[line].slice(change.to?.ch??ch);
      }
      notes[p]=lines.join("\n");writes.push({changes,origin});h.cache.set(p,meta(notes[p]));events.modify(file);
    }};
  const orig=h.app.metadataCache.getFirstLinkpathDest;
  h.app.metadataCache.getFirstLinkpathDest=(...a)=>{lookups++;return orig(...a);};
  Object.assign(h.app.workspace,{activeLeaf:{view:{editor,file,getMode:()=>"source"}},getActiveFile:()=>file});
  Object.assign(h.app.vault,{getMarkdownFiles:()=>Array.from(h.files.values()),on:(e,f)=>{events[e]=f;return {e,f};}});
  Object.assign(plugin,{app:h.app,settings:g.normalizeGraphSettings({language:"en",...settings}),authorEpoch:0,
    saveData:async x=>saved.push(JSON.parse(JSON.stringify(x))),addCommand:o=>commands.set(o.id,o),register(){},registerEvent(){}});
  const refresh=plugin.graphRefresh=g.installGraphRefresh(plugin,{...g,graphText:runtime.graphText});
  const index=await plugin.getIndex();plugin.installLocaleCommands();
  const tab=new runtime.MathGraphSettingsTab(plugin);tab.containerEl={empty(){rows.length=0;}};tab.display();
  const toggle=rows.find(r=>/Insert a wiki link|添加关系时同时插入正文双链/.test(r.name));
  async function add(kind="proof",before=()=>{}){
    commands.get("add-graph-relationship").editorCallback(editor,{file});await settle();
    const picker=pickers.shift();assert(picker,notices.join(";"));picker.onChooseItem(kind);
    const ts=pickers.shift();assert(ts,notices.join(";"));const target=ts.getItems().find(n=>n.id==="L");
    assert(target);await before();ts.onChooseItem(target);await settle();
  }
  async function register(){caret={line:5,ch:notes[p].split("\n")[5].indexOf("[[")+3};
    commands.get("register-wikilink-dependency").editorCallback(editor,{file});await settle();}
  return {p,t,raw,get text(){return notes[p];},plugin,add,register,g,rows,saved,notices,writes,refresh,index,toggle,...h,
    get lookups(){return lookups;}};
}
test("legacy settings default to on; only literal false disables; math preset preserves the choice",async()=>{
  const h=await fixture();assert.equal(h.toggle.value,true);assert.equal(h.saved.length,0);
  for (const raw of [undefined,null,"false",0,{},true,false]){
    const s=h.g.normalizeGraphSettings({insertRelationshipWiki:raw});
    assert.equal(s.insertRelationshipWiki,raw!==false);
    assert.equal(h.g.applyMathPreset(s).insertRelationshipWiki,raw!==false);
  }
});
for(const language of ["en","zh-CN"])test(language+" settings: persistence, rollback, no inventory, read, scan or graph revision",async()=>{
  const h=await fixture({settings:{language}}),{toggle,plugin,refresh,index}=h;
  const stats=JSON.stringify(refresh.stats),revision=index.nodeRevision,gen=plugin.generation;
  assert.match(toggle.desc,/direct dependencies|直接依赖/);assert.match(toggle.desc,/references|普通引用/);
  assert.match(toggle.desc,/cursor|光标/);assert.equal(h.rows.filter(r=>r.name===toggle.name).length,1);
  for(let i=0;i<100;i++)await toggle.change(i%2!==0);
  await toggle.change(false);assert.equal(h.saved.length,101);assert.equal(plugin.settings.insertRelationshipWiki,false);
  assert.equal(h.g.normalizeGraphSettings(h.saved.at(-1)).insertRelationshipWiki,false);
  assert.equal(await plugin.getIndex(),index);assert.equal(index.nodeRevision,revision);
  assert.equal(plugin.generation,gen);assert.equal(JSON.stringify(refresh.stats),stats);assert.equal(h.text,h.raw);
  plugin.saveData=async()=>{throw Error("Disk full");};await toggle.change(true);
  assert.equal(toggle.value,false);assert.equal(plugin.settings.insertRelationshipWiki,false);
  assert.match(h.notices.at(-1),/Disk full/);assert(!plugin.settingsWrite);refresh.dispose();
});
for(const kind of ["proof","note"])for(const on of [true,false])test(kind+" command, insert="+on+"; single transaction and incremental edge",async()=>{
  const h=await fixture({settings:{insertRelationshipWiki:on}});
  await h.add(kind);assert.equal(h.writes.length,1,h.notices.join(";"));
  const {origin,changes}=h.writes[0];assert.equal(origin,"math-dependency-relationship");
  assert.equal(changes.length,on?2:1);
  const field=kind==="proof"?',"depends_on":["L"]':',"related_to":["L@note"]';
  assert(h.text.includes(field));
  if(on){assert.match(h.text,/\[\[Premise#\^l\|Lemma\]\]/);assert(h.lookups>0);}
  else {assert.equal(h.text.replace(field,""),h.raw);assert.equal(h.lookups,0);assert.match(h.notices.at(-1),/without changing/);}
  const next=await h.plugin.getIndex();
  if(kind==="proof"){assert.deepEqual(next.nodes.get("T").deps,["L"]);assert(next.usedBy.get("L").has("T"));}
  else assert(next.nodes.get("T").related.some(x=>x.id==="L"));
  assert.equal(h.refresh.stats.inventory,1);assert.equal(h.refresh.stats.scans,3);
  h.refresh.dispose();
});
for(const on of [true,false])for(const register of [true,false])test("existing aliased link stays byte-identical, insert="+on+", register="+register,async()=>{
  const h=await fixture({settings:{insertRelationshipWiki:on},existing:true});
  await (register?h.register():h.add());
  assert.equal(h.writes.length,1,h.notices.join(";"));assert.equal(h.writes[0].changes.length,1);
  assert.equal(h.text.replace(',"depends_on":["L"]',""),h.raw);
  if(register||on)assert.match(h.notices.at(-1),/kept the existing link/);
  if(!register&&!on)assert.equal(h.lookups,0);
});
test("off still rejects duplicate, opposing, changed source generation and a replaced canonical target",async()=>{
  for(const reason of ["duplicate","opposing","changed file","generation"]){
    const h=await fixture({settings:{insertRelationshipWiki:false},linked:["duplicate","opposing"].includes(reason)});
    await h.add(reason==="opposing"?"note":"proof",()=>{
      if(reason==="changed file"){
        const read=h.app.vault.read;
        h.app.vault.read=async f=>(await read(f)).replace('"anchor":"l"','"anchor":"different"');
      }
      if(reason==="generation")h.plugin.generation++;
    });
    assert.equal(h.writes.length,0,reason);assert.equal(h.text,h.raw);
    assert.match(h.notices.at(-1),/already|changed|resolved/i);
  }
});
test("use newly committed toggle; refuse an unfinished setting save",async()=>{
  const a=await fixture();await a.add("proof",()=>a.toggle.change(false));
  assert.equal(a.text.replace(',"depends_on":["L"]',""),a.raw);
  const b=await fixture();let release,pending;
  b.plugin.saveData=()=>new Promise(resolve=>{release=resolve;});
  await b.add("proof",()=>{pending=b.toggle.change(false);});
  assert.equal(b.text,b.raw);assert.equal(b.writes.length,0);assert.match(b.notices.at(-1),/being saved/);
  release();await pending;await b.add();assert.equal(b.text.replace(',"depends_on":["L"]',""),b.raw);
});

// A metadata-cache miss is not the same as a changed declaration. Only native
// links depend on a confirmed target. Registration verifies the target, not the source block.
for(const absent of ["source","target"])for(const on of [true,false])test("missing native "+absent+" cache, insert="+on,async()=>{
  const h=await fixture({settings:{insertRelationshipWiki:on}});
  const drop=h=>{if(absent==="source")delete h.cache.get(h.p).blocks.t;else delete h.cache.get(h.t).blocks.l;};
  await h.add("proof",()=>drop(h));
  assert.equal(h.writes.length,1,h.notices.join(";"));
  assert(h.text.includes(',"depends_on":["L"]'));
  assert.equal(h.text.includes("[["),on&&absent==="source");
  if(on&&absent==="target")assert.match(h.notices.at(-1),/No wiki link was inserted/);
  h.refresh.dispose();
  const reg=await fixture({settings:{insertRelationshipWiki:on},existing:true});
  drop(reg);await reg.register();
  assert.equal(reg.writes.length,absent==="source"?1:0);
  assert.equal(reg.text.replace(',"depends_on":["L"]',""),reg.raw);
  reg.refresh.dispose();
});

// Keep the actual command and placement checks. Only the clicked native block
// must have a physical marker. Mere file and heading links need a unique result.
for(const dest of ["","input","native"])for(const s of ["valid","none","broken"])for(const d of ["valid","none","broken"]){
  test("register existing "+(dest||"file")+" link from "+s+" to "+d,async()=>{
    const h=await fixture({existing:true,sourceState:s,targetState:d,sub:dest===""?"":dest==="input"?"#Input":"#^l"});
    const expected=dest!=="native"||d==="valid";
    await h.register();
    assert.equal(h.writes.length,expected?1:0,h.notices.join("; "));
    assert.equal(h.text.replace(',"depends_on":["L"]',""),h.raw);
    assert.deepEqual((await h.plugin.getIndex()).nodes.get("T").deps,expected?["L"]:[]);
    h.refresh.dispose();
  });
}
