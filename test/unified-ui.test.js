"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api}=require("./support.cjs");
const {overviewStyleBatches,paintOverview,graphToolbar,showGraphOverview,NodeGraphSurface,renderDiagram,disposeDiagram,diagramPainters}=
  new Function("module","require",fs.readFileSync(require.resolve("../main.js"),"utf8")+
  "\nreturn {overviewStyleBatches,paintOverview,graphToolbar,showGraphOverview,NodeGraphSurface,renderDiagram,disposeDiagram,diagramPainters};")(
    {exports:{}},()=>new Proxy(api,{get:(o,k)=>o[k]||class{}}));
const noop=()=>{},palette={proof:"green",bridge:"deep",aux:"gray",paper:"white",dim:.35};
const record=e=>({e,x1:0,x2:10,y1:0,y2:0,nx:1,ny:0});

test("8, 9, filtered 9 and 882 nodes share ink; a camera paint does not touch the DOM",()=>{
  const strokes=[];
  const ctx={save:noop,restore:noop,beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop,arc:noop,fill:noop,setLineDash:noop,
    get canvas(){throw Error("Paint must not touch the DOM");},
    stroke(){strokes.push([this.strokeStyle,this.globalAlpha,this.lineWidth]);}};
  const edge=record({kind:"proof"});
  const view={left:0,top:0,right:50,bottom:50};
  function ink(total,shown=total){
    const nodes=Array.from({length:shown},(_,i)=>[i,{x:10,y:10,r:1}]);
    const scene={nodes,inks:new Map(Array.from({length:total},(_,i)=>[i,"blue"])),
      keyword:shown<total?{matches:new Set([0])}:null,batches:overviewStyleBatches([edge],{activeEdges:new Set()})};
    strokes.length=0;
    paintOverview(ctx,palette,view,scene);
    assert.equal(strokes.length,shown+1);
    return strokes[0];
  }
  const eight=ink(8);
  assert.equal(eight[0],palette.proof);
  assert.deepEqual(ink(9),eight);
  assert.deepEqual(ink(9,3),eight);
  assert.deepEqual(ink(882),eight);
});

test("active edges and chapter bundles stay above the rest without changing relation colors",()=>{
  const local=record({kind:"proof"}),bridge=record({kind:"proof",bridge:true}),aux=record({kind:"related",aux:true});
  const batches=ink=>overviewStyleBatches([local,bridge,aux],{activeEdges:new Set([local]),...ink})
    .map(b=>[b.color,b.top,b.dash.length>0]);
  assert.deepEqual(batches({}),[["bridge",false,false],["aux",false,true],["proof",true,false]]);
  assert.deepEqual(batches({bundle:bridge.e}),[["proof",false,false],["aux",false,true],["bridge",true,false]]);
});

// Minimal host. Nodes do not support DOM queries, so focus changes must use the card index.
class El{
  constructor({cls="",text=""}={}){
    this.children=[];this.attrs={};this.events={};this.ownerDocument={defaultView:{}};
    this.hidden=false;this.clientWidth=640;this.clientHeight=400;this.style={setProperty:noop};this.textContent=text;
    this.classList=new Set(cls.split(" "));
    this.classList.contains=k=>this.classList.has(k);
    this.classList.remove=k=>this.classList.delete(k);
    this.classList.toggle=(k,on)=>on?this.classList.add(k):this.classList.delete(k);
  }
  addClass(k){this.classList.add(k);}
  createEl(tag,props){const c=new El(props);this.children.push(c);return c;}
  createDiv(props){return this.createEl("div",props);}
  createSpan(props){return this.createEl("span",props);}
  setAttribute(k,v){this.attrs[k]=v;}
  getAttribute(k){return this.attrs[k]??null;}
  insertBefore(el,before){this.children.splice(this.children.indexOf(el),1);this.children.splice(this.children.indexOf(before),0,el);}
  empty(){this.children.length=0;}
  *descendants(){for(const c of this.children){yield c;yield* c.descendants();}}
  removeAttribute(k){delete this.attrs[k];}
  addEventListener(k,fn){this.events[k]=fn;}
  removeEventListener(k){delete this.events[k];}
}

test("focus cards restore the pinned one-hop set on exit, filter clear, and keyboard blur",()=>{
  const ids=["A","B","C","D"],edges=[["A","B"],["B","C"],["C","D"]];
  const graph={depths:new Map(ids.map((id,i)=>[id,i])),edges,mode:"before"};
  const index={nodes:new Map(ids.map(id=>[id,{id,title:id,kind:"lemma"}])),settings:{language:"en"}};
  const adjacent=new Map(ids.map(id=>[id,edges.filter(edge=>edge.includes(id)).flat().filter(k=>k!==id)]));
  const holder=renderDiagram(new El(),index,graph,"A",noop,noop,"proof",null,adjacent);
  assert(holder.classList.has("mg-graph-frame"));
  const painter=diagramPainters.get(holder);
  const cards=holder.children[0].children[0].children.filter(c=>c.classList.has("mg-graph-item"));
  const near=()=>cards.filter(c=>c.classList.has("mg-near")).map(c=>c.attrs["data-node-id"]).join("");
  assert.equal(near(),"AB");
  cards[2].events.pointerenter({pointerType:"mouse"});assert.equal(near(),"BCD");
  cards[2].events.pointerleave();assert.equal(near(),"AB");
  cards[3].events.focus();assert.equal(near(),"CD");
  cards[3].events.blur();assert.equal(near(),"AB");
  painter.filter({visible:new Set(["B"]),matches:new Set(["B"])});
  assert.equal(near(),"");assert.equal(painter.curves.length,0);
  painter.filter(null);assert.equal(near(),"AB");assert.equal(painter.curves.length,3);
  disposeDiagram(holder);assert(!diagramPainters.has(holder));
});

test("the shared toolbar keeps separate fit and focus camera handlers",()=>{
  for(const fit of [false,true]){
    const calls=[];
    const bar=graphToolbar(new El(),k=>k,{keyword:{value:""},onKeyword:noop,readerLabel:"Read",onRead:noop,
      onFocus:fit?noop:null,onStep:d=>calls.push(d),onReset:()=>calls.push(fit?"fit":"reset"),fit});
    assert.equal(!!bar.focus,fit);
    bar.plus.events.click();bar.out.events.click();bar.reset.events.click();
    assert.deepEqual(calls,[1,-1,fit?"fit":"reset"]);
    bar.search.dispose();
  }
});

test("scope walks prerequisites once, follows selection but survives clearing, and restores full graph",()=>{
  let count=0,visible=null;
  const {scope,actions}=graphToolbar(new El(),k=>k,{keyword:{value:""},onKeyword:noop,onRead:noop,
    dependencies:{selected:null,prerequisites:id=>{count++;return id>0?[id-1]:[1];},refresh:ids=>{visible=ids;}}});
  const [full,only]=actions.children[0].children;
  assert(only.disabled);
  scope.select(15000);assert(!only.disabled);assert.equal(count,0);
  only.events.click();assert.equal(visible.size,15001);assert.equal(count,15001);
  scope.select(15000);scope.select(null);assert.equal(count,15001);
  assert.equal(scope.root,15000);assert.equal(only.attrs["aria-pressed"],"true");
  scope.select(2);assert.deepEqual([...visible],[2,1,0]);assert.equal(count,15004);
  scope.select(null);full.events.click();assert.equal(visible,null);assert(only.disabled);
  assert.equal(full.attrs["aria-pressed"],"true");
});

for(const focused of [false,true])test((focused?"Focus":"Note")+" scope follows only loaded proof edges; no relayout or refetch",async()=>{
  const el=new El(),settings={language:"en"},nodes=new Map();
  for(const [id,deps,related] of [["D",[]],["L",["D"]],["S",["D"]],["T",["L","S"],["D","X"]],["X",[]],["C",["T"]]]){
    nodes.set(id,{id,title:id,path:"A.md",kind:"lemma",deps,related:(related||[]).map(id=>({id,kind:"related"}))});
  }
  const index={nodes,settings,usedBy:new Map([["T",["C"]]]),relatedBy:new Map(),duplicates:new Set(),errors:[]};
  let reads=0;
  const get=async()=>++reads===1?index:null;
  let view;
  if(focused){view=new NodeGraphSurface({},get,"T",el);view.limit=2;await view.draw();}
  else await showGraphOverview({},el,{},{scope:"note",sourcePath:"A.md"},get,settings);
  const all=[...el.descendants()],controls=all.filter(n=>n.attrs["data-scope"]);
  const cards=all.filter(n=>n.classList.has("mg-graph-item")),card=id=>cards.find(n=>n.attrs["data-node-id"]===id);
  const visible=()=>cards.filter(c=>!c.hidden).map(n=>n.attrs["data-node-id"]).sort().join("");
  const layout=()=>all.map(c=>[c.style.left,c.style.top,c.style.transform]);
  assert.equal(visible(),"CDLSTX");
  const [full,only]=controls;
  if(!focused){
    card("T").events.pointerenter({pointerType:"mouse"});assert(only.disabled);
    card("T").events.click({detail:0});
  }
  assert.equal(only.textContent,"Dependencies only");assert(!only.disabled);
  const initial=layout(),before=reads;
  only.events.click();assert.equal(visible(),"DLST");assert.deepEqual(layout(),initial);assert.equal(reads,before);
  assert(!card("D").classList.has("mg-near"),"auxiliary edge between two retained nodes must not highlight");
  if(focused)assert.equal(diagramPainters.get(view.holder).curves.length,4);
  card("L").events.keydown({key:"Enter",preventDefault:noop});assert.equal(visible(),"DL");
  full.events.click();assert.equal(visible(),"CDLSTX");assert.deepEqual(layout(),initial);
  if(focused){assert.equal(diagramPainters.get(view.holder).curves.length,7);view.dispose();}
});

test("focus background clears only a primary tap, never pan, wheel, lost capture or a card",()=>{
  const ids=["A","B"],graph={depths:new Map([["A",0],["B",1]]),edges:[["A","B"]],mode:"before"};
  const index={nodes:new Map(ids.map(id=>[id,{id,kind:"lemma"}])),settings:{language:"en"}};
  const changes=[],select=id=>{changes.push(id);diagramPainters.get(holder).select(id);};
  const holder=renderDiagram(new El(),index,graph,"A",select,noop,"proof",null,new Map());
  const stage=holder.children[0],card=stage.children[0].children.find(c=>c.classList.has("mg-node"));
  const event=(type,extra={})=>stage.events[type]({type,pointerId:1,pointerType:"mouse",isPrimary:true,
    button:0,buttons:1,target:stage,clientX:5,clientY:5,...extra});
  stage.ownerDocument.elementFromPoint=()=>stage;
  stage.contains=el=>el===card;
  event("pointerdown",{target:card});event("pointerup");
  event("pointerdown",{button:2});event("pointerup");
  event("pointerdown",{isPrimary:false});event("pointerup");
  event("pointerdown");event("pointermove",{clientX:25});event("pointerup");
  event("pointerdown");event("pointerup",{clientY:28});
  event("pointerdown");event("pointercancel");event("pointerup");
  event("pointerdown");event("lostpointercapture");event("pointerup");
  event("pointerdown");event("wheel");event("pointerup");
  stage.ownerDocument.elementFromPoint=()=>card;
  event("pointerdown");event("pointerup");
  assert.deepEqual(changes,[]);
  stage.ownerDocument.elementFromPoint=()=>stage;
  event("pointerdown");event("pointerup");
  assert.deepEqual(changes,[null]);assert(!holder.classList.has("mg-graph-focused"));
  assert.equal(card.attrs["aria-pressed"],"false");
  event("pointerdown");event("pointerup");assert.equal(changes.length,1);
  select("A");
  const key={key:"Escape",target:card,preventDefault:noop,stopPropagation:noop};
  stage.events.keydown({...key,isComposing:true});
  stage.ownerDocument.fullscreenElement=holder;stage.events.keydown(key);stage.ownerDocument.fullscreenElement=null;
  stage.events.keydown({...key,target:new El()});
  assert.deepEqual(changes,[null,"A"]);
  stage.events.keydown(key);assert.deepEqual(changes,[null,"A",null]);
  disposeDiagram(holder);assert(!stage.events.keydown&&!stage.events.wheel);
});

test("blank hit test clips far straight edges before path allocation, keeps curved paths and both tap endpoints",()=>{
  const testTap=new Function("module","require",fs.readFileSync(require.resolve("../main.js"),"utf8")+
    "\nreturn graphBlankTap;")({exports:{}},()=>new Proxy(api,{get:(o,k)=>o[k]||class{}}));
  let paths=0,curves=0,restored=0;
  class Path2D{
    constructor(){paths++;}moveTo(){}lineTo(){}closePath(){}bezierCurveTo(){curves++;}
  }
  const ctx={save:noop,restore:()=>restored++,resetTransform:noop,setLineDash:noop,isPointInStroke:(_,x)=>x===5,isPointInPath:()=>false};
  const stage={ownerDocument:{defaultView:{Path2D}}},layer={getBoundingClientRect:()=>({left:20,top:40})};
  const ev={target:stage,button:0,clientX:32,clientY:40};
  const tap=edges=>testTap(ev,{x:30,y:40},stage,layer,{getContext:()=>ctx},2,edges);
  const far=Array(1570).fill({...record({}),x1:100,x2:200});
  assert(tap(far));assert.equal(paths,0);
  assert(!tap([...far,record({kind:"proof"})]));assert.equal(restored,1);
  assert(!tap([{start:[100,100],curves:[[0,0,0,0,100,100]],end:[100,100],nx:1,ny:0}]));
  assert.equal(curves,1);assert.equal(restored,2);
});
