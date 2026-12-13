"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const {api}=require("./support.cjs");
const {overviewStyleBatches,paintOverview,graphToolbar,renderDiagram,disposeDiagram,diagramPainters}=
  new Function("module","require",fs.readFileSync(require.resolve("../main.js"),"utf8")+
  "\nreturn {overviewStyleBatches,paintOverview,graphToolbar,renderDiagram,disposeDiagram,diagramPainters};")(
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
    this.classList.remove=k=>this.classList.delete(k);
    this.classList.toggle=(k,on)=>on?this.classList.add(k):this.classList.delete(k);
  }
  addClass(k){this.classList.add(k);}
  createEl(tag,props){const c=new El(props);this.children.push(c);return c;}
  createDiv(props){return this.createEl("div",props);}
  createSpan(props){return this.createEl("span",props);}
  setAttribute(k,v){this.attrs[k]=v;}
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
