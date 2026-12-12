const GRAPH_WIDTH=960,GRAPH_HEIGHT=650;
function chapterNumber(value){
  const s=String(value||"").toUpperCase();
  if(/^\d+$/.test(s))return Number(s);
  if(!/^[IVXLCDM]+$/.test(s))return null;
  const digit={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};
  return [...s].reduce((sum,ch,i)=>sum+(digit[ch]<digit[s[i+1]]?-digit[ch]:digit[ch]),0);
}
function overviewChapter(n){
  const candidates=[n.heading,n.title];
  for(const value of candidates){
    const m=/(?:^|\s)([IVXLCDM]+|\d+)\.\d+(?=$|[\s：:（(])/i.exec(value);
    if(m)return m[1];
  }
  return "other";
}
function chapterAnchors(nodes){
  const key=n=>chapterNumber(n.section)??(n.section||"other");
  const keys=[...new Set(nodes.map(key))].sort((a,b)=>
    typeof a==="number"&&typeof b==="number"?a-b:
      typeof a==="number"?-1:typeof b==="number"?1:String(a).localeCompare(String(b)));
  const cols=Math.min(5,keys.length),rows=Math.ceil(keys.length/Math.max(1,cols)), out=new Map();
  for(const [i,k] of keys.entries()){
    const row=Math.floor(i/cols),inRow=Math.min(cols,keys.length-row*cols);
    out.set(k,[inRow===1?480:150+660*(i%cols)/(inRow-1),rows===1?320+(i%2?25:-25):145+360*row/(rows-1)]);
  }
  return n=>out.get(key(n))||[480,325];
}
function asOverviewNode(n,settings){
  const kind={Lemma:"kindLemma",Theorem:"kindTheorem",Corollary:"kindCorollary",Definition:"kindDefinition",Remark:"kindRemarkShort",Example:"kindExampleCompact",Proposition:"kindProposition"};
  const h=/^(Lemma|Theorem|Corollary|Definition|Remark|Example|Proposition)\s+(([IVX]+|\d+)\.(\d+))$/.exec(n.heading);
  const type=nodeKind(n,settings), compatible=h&&!n.kind&&recognizesMathHeadings(settings);
  const compact=compatible?(settings?.nodeKinds?.[type]?.label||graphText(settings,kind[h[1]]))+" "+h[2]:n.title;
  return {id:n.id,paper:n.paper,kind:type,section:h?.[3]||overviewChapter(n),code:h?.[2]||n.id,label:compact,
    title:n.title,path:n.path,heading:n.heading,remark:n.remark,tags:n.tags,
    target:n.path+(n.heading?"#"+n.heading:"")};
}
// An ordinary neighbor can have a wiki caption but no annotated title.
function overviewFullTitle(n){
  if(n.neighborhoodSource&&n.alias)return n.heading||n.subpath?.slice(1)||neighborhoodName(n.path);
  return n.title||n.label;
}
function overviewAcrossPapers(index,paper,max=38,relations="all"){
  const candidates=(index.crossByPaper.get(paper)||[]).filter(e=>relations==="all"||!e.aux).sort((a,b)=>Number(a.aux)-Number(b.aux)||a.source.localeCompare(b.source)||a.target.localeCompare(b.target));
  if(!candidates.length)throw Error(graphText(index.settings,"noCrossEdges"));
  const visible=new Set(), ends=new Set();let dropped=0;
  for(const e of candidates){
    const extra=Number(!visible.has(e.source))+Number(!visible.has(e.target));
    if(visible.size+extra>max){dropped++;continue;}
    visible.add(e.source);visible.add(e.target);ends.add(e.source);ends.add(e.target);
  }
  let contextClipped=false;
  for(const id of ends)for(const dep of [...index.nodes.get(id).deps,...(index.usedBy.get(id)||[])]){
    if(visible.has(dep)||!index.nodes.has(dep))continue;
    if(visible.size>=max){contextClipped=true;continue;}
    visible.add(dep);
  }
  const papers=[paper,...new Set([...visible].map(id=>index.nodes.get(id).paper).filter(p=>p&&p!==paper))];
  const nodes=[...visible].map(id=>{
    const node=asOverviewNode(index.nodes.get(id),index.settings);
    const i=Math.max(0,papers.indexOf(node.paper));
    return {...node,group:i};
  });
  const links=[];
  for(const id of visible){
    const n=index.nodes.get(id);
    for(const e of [...n.deps.map(id=>({id,aux:false})),...n.related.map(r=>({id:r.id,aux:true,kind:r.kind}))]){
      if(!visible.has(e.id)||(relations==="proof"&&e.aux))continue;
      const bridge=index.nodes.get(e.id).paper!==n.paper;
      links.push({source:id,target:e.id,aux:e.aux,kind:e.kind,bridge});
    }
  }
  return {nodes,links,outside:[],papers,dropped,contextClipped};
}
function overviewFromIds(index,ids,reportOutside,maxEdges=Infinity,onLimit=null){
  const nodes=[...ids].map(id=>asOverviewNode(index.nodes.get(id),index.settings));
  const links=[],outside=new Set(),add=e=>{if(links.length>=maxEdges)onLimit?.();links.push(e);};
  for(const n of nodes){
    const item=index.nodes.get(n.id);
    for(const b of item.deps){
      if(ids.has(b))add({source:n.id,target:b,aux:false});
      else if(reportOutside)outside.add(b);
    }
    for(const b of item.related){
      if(ids.has(b.id))add({source:n.id,target:b.id,aux:true,kind:b.kind});
      else if(reportOutside)outside.add(b.id);
    }
  }
  return {nodes,links,outside:[...outside]};
}
const BOOK_LIMITS=Object.freeze({nodes:1800,edges:12000,groups:128});
function bookScopeValid(selection){
  const value=selection?.value;
  if(typeof value!=="string"||!value||value.length>1024||/[\\\x00-\x1f]/.test(value))return false;
  if(selection.kind==="tag")return value.startsWith("#")&&value.length>1&&!/\s/.test(value);
  return selection.kind==="folder"&&value.split("/").every(p=>p&&p!=="."&&p!=="..");
}
function bookTagSet(app,path){
  const file=app.vault.getAbstractFileByPath(path);
  const meta=file&&app.metadataCache.getFileCache(file);
  return new Set((meta&&typeof getAllTags==="function"?getAllTags(meta)||[]:[]).map(t=>t.toLowerCase()));
}
function bookProjection(index,selection,tagsAtPath){
  const tr=graphTranslator(index.settings),ids=new Set(),pathMatches=new Map(),groupSizes=new Map();
  if(!bookScopeValid(selection))throw Error(tr("bookEmpty"));
  const folder=selection.value+"/",tag=selection.value.toLowerCase(),cap=()=>{throw Error(tr("bookCap",BOOK_LIMITS));};
  for(const n of index.nodes.values()){
    let matches=pathMatches.get(n.path);
    if(matches===undefined){
      matches=selection.kind==="folder"?n.path.startsWith(folder):tagsAtPath(n.path).has(tag);
      pathMatches.set(n.path,matches);
    }
    if(!matches)continue;
    ids.add(n.id);
    const group=n.paper||"";
    groupSizes.set(group,(groupSizes.get(group)||0)+1);
    if(ids.size>BOOK_LIMITS.nodes||groupSizes.size>BOOK_LIMITS.groups)cap();
  }
  if(!ids.size)throw Error(tr("bookEmpty"));
  const compare=(a,b)=>a.localeCompare(b,undefined,{numeric:true});
  const groups=[...groupSizes].sort(([a],[b])=>a&&b?compare(a,b):a?-1:b?1:0)
    .map(([key,size])=>({key,size,label:key||tr("bookUngrouped")}));
  const order=new Map(groups.map((g,i)=>[g.key,i]));
  const {nodes,links,outside}=overviewFromIds(index,ids,false,BOOK_LIMITS.edges,cap);
  const edges=[],seen=new Set();
  for(const e of links){
    const kind=e.kind||"proof";
    const [a,b]=kind==="related"||kind==="note"?[e.source,e.target].sort():[e.source,e.target];
    const key=JSON.stringify([kind,a,b]);
    if(seen.has(key))continue;
    seen.add(key);edges.push(e);
  }
  const total=new Map(nodes.map(n=>[n.id,0])),direct=new Map(nodes.map(n=>[n.id,0]));
  let proof=0;
  for(const e of edges){
    total.set(e.source,total.get(e.source)+1);
    if(e.source!==e.target)total.set(e.target,total.get(e.target)+1);
    if(!e.aux){proof++;if(e.source!==e.target)direct.set(e.target,direct.get(e.target)+1);}
  }
  for(const n of nodes){n.bookGroup=n.paper||"";n.group=order.get(n.bookGroup);}
  return {nodes,links:edges,outside,bookGroups:groups,metrics:{direct,total},proof};
}
function bookProofReach(nodes,links,depth){
  const consumers=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of links)if(!e.aux)consumers.get(e.target)?.push(e.source);
  const scores=new Map();
  for(const node of nodes){
    const seen=new Set([node.id]),queue=[node.id];
    let start=0;
    for(let step=0;step<depth&&start<queue.length;step++){
      const end=queue.length;
      for(;start<end;start++)for(const id of consumers.get(queue[start])||[])if(!seen.has(id)){
        seen.add(id);queue.push(id);
      }
    }
    scores.set(node.id,seen.size-1);
  }
  return scores;
}
function bookRankRows(nodes,scores){
  const sorted=nodes.map(n=>({node:n,score:scores.get(n.id)}))
    .sort((a,b)=>b.score-a.score||overviewFullTitle(a.node).localeCompare(overviewFullTitle(b.node))||a.node.id.localeCompare(b.node.id));
  let rank=1;
  return sorted.map((row,i)=>{if(i&&row.score!==sorted[i-1].score)rank=i+1;return {...row,rank};});
}
function bookNodeRadius(score,max){
  return Math.sqrt(8**2+(28**2-8**2)*score/Math.max(1,max));
}
function bookGraphLayout(nodes,links,scores){
  const degree=new Map(nodes.map(n=>[n.id,0])),after=new Map(nodes.map(n=>[n.id,[]])),rank=new Map(nodes.map(n=>[n.id,0]));
  for(const {source,target,aux} of links){
    if(aux||source===target)continue;
    degree.set(source,degree.get(source)+1);after.get(target).push(source);
  }
  const queue=nodes.filter(n=>!degree.get(n.id)).map(n=>n.id);
  for(let i=0;i<queue.length;i++){
    const id=queue[i];
    for(const child of after.get(id)){
      rank.set(child,Math.max(rank.get(child),rank.get(id)+1));
      degree.set(child,degree.get(child)-1);
      if(degree.get(child)===0)queue.push(child);
    }
  }
  // If a scope contains a dependency cycle, keep unresolved nodes visible in the last row.
  const last=Math.max(0,...rank.values())+1,rows=new Map(),positions=new Map();
  for(const n of nodes){
    const key=degree.get(n.id)?last:rank.get(n.id);
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push(n);
  }
  const height=Math.max(0,...rows.keys())*66,max=Math.max(1,...scores.values());
  for(const [level,row] of rows){
    row.sort((a,b)=>a.group-b.group||a.id.localeCompare(b.id));
    row.forEach((n,i)=>positions.set(n.id,{x:GRAPH_WIDTH/2+(i-(row.length-1)/2)*70+(level%2)*14,
      y:GRAPH_HEIGHT/2-height/2+level*66,r:bookNodeRadius(scores.get(n.id),max)}));
  }
  return positions;
}
// Single-run chapter layout. Graph structure and proof scores never depend on positions.
function organicBookLayout(g,{centerId=null,radius=null}={}){
  if(!g.nodes.length)return new Map();
  const groups=g.bookGroups.map((info,i)=>({...info,i,members:[],internal:[]}));
  const lookup=new Map(g.nodes.map(n=>[n.id,n]));
  for(const n of g.nodes)groups[n.group].members.push(n);
  const n=groups.length, w=Array.from({length:n},()=>new Float64Array(n)), degree=new Map(g.nodes.map(n=>[n.id,0]));
  const external=new Map(g.nodes.map(n=>[n.id,[]]));
  for(const e of g.links){
    const a=lookup.get(e.source),b=lookup.get(e.target),weight=e.aux ? .22 : 1;
    degree.set(a.id,degree.get(a.id)+weight);degree.set(b.id,degree.get(b.id)+weight);
    if(a.group===b.group){groups[a.group].internal.push(e);continue;}
    w[a.group][b.group]+=weight;w[b.group][a.group]+=weight;
    external.get(a.id).push([b.group,weight]);external.get(b.id).push([a.group,weight]);
  }
  const totals=w.map(row=>row.reduce((a,b)=>a+b,0));
  const cells=[];
  const span=Math.max(5,Math.ceil(Math.sqrt(n)/2)+1);
  for(let r=-span;r<=span;r++)for(let q=-span;q<=span;q++){
    const x=q+r/2,y=r*Math.sqrt(3)/2;
    cells.push({q,r,x,y,d:x*x+y*y,angle:Math.atan2(y,x)});
  }
  cells.sort((a,b)=>a.d-b.d||a.angle-b.angle||a.r-b.r||a.q-b.q);cells.length=n;
  const assignment=new Int16Array(n);assignment.fill(-1);
  const used=new Set(),placed=[];
  const D=(a,b)=>{const dx=cells[a].x-cells[b].x,dy=cells[a].y-cells[b].y;return dx*dx+dy*dy;};
  for(let k=0;k<n;k++){
    let group=-1, best=-Infinity;
    for(let i=0;i<n;i++)if(assignment[i]<0){
      let conn=0;for(const q of placed)conn+=w[i][q];
      const s=conn*5+totals[i]+groups[i].members.length*.08;
      if(s>best){best=s;group=i;}
    }
    let slot=-1, cost=Infinity;
    for(let a=0;a<n;a++)if(!used.has(a)){
      let s=.04*cells[a].d;
      for(const j of placed)s+=w[group][j]*D(a,assignment[j]);
      if(s<cost-1e-8){cost=s;slot=a;}
    }
    assignment[group]=slot;used.add(slot);placed.push(group);
  }
  const sweeps=n<=48?6:n<=72?3:1;
  for(let sweep=0;sweep<sweeps;sweep++)for(let u=0;u<n;u++)for(let v=u+1;v<n;v++){
    const a=assignment[u],b=assignment[v];let delta=0;
    for(let j=0;j<n;j++)if(j!==u&&j!==v)delta+=(w[u][j]-w[v][j])*(D(b,assignment[j])-D(a,assignment[j]));
    if(delta<-1e-6){assignment[u]=b;assignment[v]=a;}
  }
  const edgeRadius=groups.map(a=>(a.members.length<=96?39:44)*Math.sqrt(Math.max(a.members.length-1,1))+66), grid=2*Math.max(...edgeRadius)+12,
      xy=groups.map(({i})=>{const c=cells[assignment[i]],phi=i*2.399963229728653;return {x:(c.x+.034*Math.cos(phi))*grid,y:(c.y+.034*Math.sin(phi))*grid,r:edgeRadius[i]};});
  // Bounded coarse relaxation shrinks empty gutters without merging chapters.
  for(let k=0;k<46;k++){
    const fx=new Float64Array(n),fy=new Float64Array(n);
    for(let a=0;a<n;a++){
      fx[a]-=xy[a].x*.003;fy[a]-=xy[a].y*.003;
      for(let b=a+1;b<n;b++){
        const dx=xy[b].x-xy[a].x,dy=xy[b].y-xy[a].y,d=Math.hypot(dx,dy)||1;
        const margin=xy[a].r+xy[b].r+46;
        const f=d<margin?-.24*(margin-d):w[a][b]>0?Math.min(.024,Math.sqrt(w[a][b])*.006)*(d-margin):0;
        fx[a]+=dx*f/d;fy[a]+=dy*f/d;fx[b]-=dx*f/d;fy[b]-=dy*f/d;
      }
    }
    for(let a=0;a<n;a++){xy[a].x+=Math.max(-25,Math.min(25,fx[a]));xy[a].y+=Math.max(-25,Math.min(25,fy[a]));}
  }
  const result=new Map(), max=Math.max(...g.metrics.direct.values(),1),radii=g.metrics.direct;
  let localBudget=90000;
  for(const c of groups){
    const nodes=c.members.slice().sort((a,b)=>Number(b.id===centerId)-Number(a.id===centerId)||
      radii.get(b.id)-radii.get(a.id)||degree.get(b.id)-degree.get(a.id)||a.id.localeCompare(b.id));
    const phi=c.i*2.399963229728653, cost=nodes.length*nodes.length;
    // Huge/concentrated scopes use a wider, static spiral; no quadratic local relaxation.
    const relax=nodes.length<=96&&cost<=localBudget;
    if(relax)localBudget-=cost;
    const spots=nodes.map((nd,i)=>{const scale=(relax?36:44)*Math.sqrt(i),angle=i*2.399963229728653+phi;return{x:scale*Math.cos(angle),y:scale*Math.sin(angle),r:radius?radius(nd.id):Math.sqrt(8**2+(28**2-8**2)*radii.get(nd.id)/max)}});
    const posIdx=new Map(nodes.map((nd,i)=>[nd.id,i]));
    const springs=c.internal.map(e=>[posIdx.get(e.source),posIdx.get(e.target),e.aux ? .31 : 1]);
    const outer=nodes.map(nd=>external.get(nd.id).reduce(([sx,sy],[j,w])=>{const dx=xy[j].x-xy[c.i].x,dy=xy[j].y-xy[c.i].y,d=Math.hypot(dx,dy)||1;return[sx+w*dx/d,sy+w*dy/d];},[0,0]));
    if(relax)for(let k=0;k<36;k++){
      const fx=new Float64Array(nodes.length),fy=new Float64Array(nodes.length);
      for(let a=0;a<nodes.length;a++){
        const p=spots[a];
        fx[a]+=-.008*p.x+Math.max(-3,Math.min(3,outer[a][0])); fy[a]+=-.008*p.y+Math.max(-3,Math.min(3,outer[a][1]));
        for(let b=a+1;b<nodes.length;b++){
          const q=spots[b],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy)||1,margin=43+p.r+q.r;
          if(d<margin){const f=-.074*(margin-d);fx[a]+=dx*f/d;fy[a]+=dy*f/d;fx[b]-=dx*f/d;fy[b]-=dy*f/d;}
        }
      }
      for(const [a,b,weight] of springs){
        const p=spots[a],q=spots[b],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy)||1;
        const f=.024*weight*(d-(58+p.r+q.r));fx[a]+=dx*f/d;fy[a]+=dy*f/d;fx[b]-=dx*f/d;fy[b]-=dy*f/d;
      }
      for(let a=0;a<nodes.length;a++){
        const p=spots[a];if(nodes[a].id===centerId)continue;
        p.x+=Math.max(-10,Math.min(10,fx[a]));p.y+=Math.max(-10,Math.min(10,fy[a]));
        const cap=xy[c.i].r-p.r-9,d=Math.hypot(p.x,p.y);
        if(d>cap){p.x*=cap/d;p.y*=cap/d;}
      }
    }
    if(relax)for(let round=0;round<18;round++)for(let a=0;a<nodes.length;a++)for(let b=a+1;b<nodes.length;b++){
      const p=spots[a],q=spots[b],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy)||1,min=Math.max(p.r+q.r+8,60);
      if(d<min){
        const fixA=nodes[a].id===centerId,fixB=nodes[b].id===centerId;
        const f=(min-d)*(fixA||fixB?1.02:.51)/d;
        if(!fixA){p.x-=dx*f;p.y-=dy*f;}
        if(!fixB){q.x+=dx*f;q.y+=dy*f;}
      }
    }
    const {x,y}=xy[c.i];
    for(const [i,p] of spots.entries())result.set(nodes[i].id,{x:p.x+x+GRAPH_WIDTH/2,y:p.y+y+GRAPH_HEIGHT/2,r:p.r});
  }
  return result;
}

// Adapt a view's existing projection, without adding nodes/links or rescaling its score.
function overviewLayoutProjection(scope,nodes,links,counts){
  const groupIndex=new Map(),bookGroups=[];
  const groupKey=n=>scope==="bases"?n.id:scope==="cross"?(n.paper||""):
    scope==="paper"?(n.section||""):"";
  const grouped=nodes.map(n=>{
    const key=groupKey(n);
    if(!groupIndex.has(key)){groupIndex.set(key,bookGroups.length);bookGroups.push({key,size:0});}
    const group=groupIndex.get(key);bookGroups[group].size++;
    return {...n,group};
  });
  return {nodes:grouped,links,bookGroups,metrics:{direct:counts}};
}
function layoutSelect(parent,tr,mode,onChange,cls=""){
  const wrap=parent.createEl("label",{cls:"mg-spacing-control mg-view-layout"+(cls?" "+cls:"")});
  wrap.createSpan({text:tr("bookLayout")});
  const select=wrap.createEl("select");
  for(const [value,key] of [["overview","bookLayoutOverview"],["proof","bookLayoutProof"]]){
    const option=select.createEl("option",{text:tr(key)});option.value=value;
  }
  select.value=mode;
  select.addEventListener("change",()=>{const next=onChange(select.value);if(next)select.value=next;});
  return select;
}
function bookScopeItems(app,file,metadata=undefined){
  if(file?.extension!=="md")return [];
  const items=[],parts=file.path.split("/");parts.pop();
  while(parts.length){items.push({kind:"folder",value:parts.join("/")});parts.pop();}
  const tags=metadata===undefined?bookTagSet(app,file.path):
    new Set((metadata&&typeof getAllTags==="function"?getAllTags(metadata)||[]:[]).map(tag=>tag.toLowerCase()));
  for(const tag of tags)items.push({kind:"tag",value:tag});
  return items.filter(bookScopeValid);
}
function overviewFromIndex(index,paper){
  const ids=index.papers.get(paper);
  if(!ids?.size) throw Error(graphText(index.settings,"paperMissing",{paper}));
  if(ids.size>150) throw Error(graphText(index.settings,"paperCap"));
  return overviewFromIds(index,ids,true);
}
function overviewFromNote(index,sourcePath){
  const ids=new Set();
  for(const n of index.nodes.values()){
    if(n.path!==sourcePath)continue;
    if(ids.size===150)throw Error(graphText(index.settings,"noteCap"));
    ids.add(n.id);
  }
  if(!ids.size)throw Error(graphText(index.settings,"noteMissing"));
  return overviewFromIds(index,ids,false);
}
