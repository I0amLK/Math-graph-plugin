function directCounts(nodes,links){
  const counts=new Map(nodes.map(n=>[n.id,0]));
  for(const e of links)if(!e.aux)counts.set(e.target,(counts.get(e.target)||0)+1);
  return counts;
}
function graphRadius(n){return Math.min(24,8+4.6*Math.sqrt(n));}
function graphLayout(nodes,links,counts=directCounts(nodes,links)){
  const anchor=chapterAnchors(nodes);
  const pos=new Map();
  const groups=[...new Set(nodes.filter(n=>n.group!==undefined).map(n=>n.group))];
  for(const [i,n] of nodes.entries()){
    const [cx,cy]=groups.length>1?[208+(520*n.group)/(groups.length-1),320]:anchor(n);
    const angle=i*2.39996, radius=35+(i%7)*9;
    pos.set(n.id,{x:cx+radius*Math.cos(angle),y:cy+radius*Math.sin(angle),cx,cy,r:graphRadius(counts.get(n.id))});
  }
  // Resolve spring endpoints once; the relaxation order stays the same.
  const points=[...pos.values()];
  const from=links.map(e=>pos.get(e.source)),to=links.map(e=>pos.get(e.target));
  for(let k=0;k<145;k++){
    for(const p of points){p.fx=(p.cx-p.x)*.017;p.fy=(p.cy-p.y)*.014;}
    // Keep each pair's arithmetic order, but update the current node's totals only once.
    for(let i=0;i<points.length;i++){
      const p=points[i],px=p.x,py=p.y,reach=43+p.r;
      let fx=p.fx,fy=p.fy;
      for(let j=i+1;j<points.length;j++){
        const q=points[j];
        let dx=q.x-px,dy=q.y-py;
        if(Math.abs(dx)+Math.abs(dy)<.001){dx=1;dy=.3;}
        const d=Math.max(8,Math.hypot(dx,dy)),min=reach+q.r,push=4900/(d*d)+(d<min?(min-d)*.59:0);
        const x=push*dx/d,y=push*dy/d;
        fx-=x;fy-=y;q.fx+=x;q.fy+=y;
      }
      p.fx=fx;p.fy=fy;
    }
    for(let i=0;i<links.length;i++){
      const p=from[i],q=to[i],dx=q.x-p.x,dy=q.y-p.y,d=Math.max(1,Math.hypot(dx,dy));
      const force=(d-(p.cx===q.cx?79:139))*(links[i].aux ? .012 : .024);
      p.fx+=force*dx/d;p.fy+=force*dy/d;q.fx-=force*dx/d;q.fy-=force*dy/d;
    }
    const cool=.72*(1-k/180);
    for(const p of points){p.x=Math.max(46,Math.min(906,p.x+Math.max(-17,Math.min(p.fx,17))*cool));p.y=Math.max(45,Math.min(597,p.y+Math.max(-17,Math.min(p.fy,17))*cool));}
  }
  return pos;
}
// Only the current drag warms the neighborhood; ordinary reading never runs a simulation.
function createOverviewMotion({positions,incident,nodeVisible,edgeVisible,paint,win,isLive,onSettle,visiblePositions=()=>positions}){
  const pref=win?.matchMedia?.("(prefers-reduced-motion: reduce)");
  let state=null,frame=null;
  const enabled=()=>!!win?.requestAnimationFrame&&!!win?.cancelAnimationFrame&&!pref?.matches&&isLive();
  const stop=()=>{
    if(frame!==null)win.cancelAnimationFrame(frame);
    frame=null;state=null;
  };
  const add=(s,id,weight,budget,bumpX=0,bumpY=0)=>{
    const p=positions.get(id),attached=incident.get(id)||[];
    if(!p||s.followers.size>=24||attached.length>budget)return false;
    const room=budget-s.edges.size;
    let extra=0;
    for(const link of attached)if(!s.edges.has(link)&&++extra>room)return false;
    for(const link of attached)s.edges.add(link);
    s.followers.set(id,{id,x:p.x,y:p.y,vx:0,vy:0,weight,bumpX,bumpY});
    return true;
  };
  const start=(id,origin)=>{
    const s={id,origin,followers:new Map(),edges:new Set(),spatial:0,spatialRejected:new Set(),trail:origin,pending:false,
      released:false,last:null,releaseStart:null,releaseFrames:0};
    // The set of affected edges only grows within a drag. A rejected candidate cannot fit later.
    const checked=new Set([id]);
    const extend=(from,weight)=>{
      for(const {e} of incident.get(from)||[]){
        if(s.followers.size>=18)break;
        const other=e.source===from?e.target:e.source;
        if(other===from||checked.has(other)||!edgeVisible(e))continue;
        checked.add(other);
        add(s,other,weight*(e.aux ? .58 : 1),360);
      }
    };
    extend(id,.34);
    for(const p of [...s.followers.values()])extend(p.id,p.weight*.36);
    return s;
  };
  function alongDragPath(s,root){
    const dx=root.x-s.trail.x,dy=root.y-s.trail.y,len=Math.hypot(dx,dy);
    s.trail={x:root.x,y:root.y};
    if(len<.5||s.spatial>=6||s.followers.size>=24)return;
    const span=Math.min(104,len),ux=dx/len,uy=dy/len;
    const startX=root.x-ux*span,startY=root.y-uy*span,near=[];
    // Visit this view's positions only when the pointer advances.
    for(const [id,p] of visiblePositions()){
      if(id===s.id||s.followers.has(id)||s.spatialRejected.has(id)||!nodeVisible(id))continue;
      const px=p.x-startX,py=p.y-startY;
      const t=Math.max(0,Math.min(span,px*ux+py*uy));
      const nx=px-t*ux,ny=py-t*uy,d=Math.hypot(nx,ny),reach=root.r+p.r+12;
      if(d<reach)near.push({id,d,nx,ny,reach});
    }
    near.sort((a,b)=>a.d-b.d);
    for(const {id,d,nx,ny,reach} of near){
      if(s.spatial>=6||s.followers.size>=24)break;
      const kick=Math.min(24,(reach-d)*.7);
      const sign=id.charCodeAt(id.length-1)%2?1:-1;
      const bx=(d>.1?nx/d:-uy*sign)*kick,by=(d>.1?ny/d:ux*sign)*kick;
      if(add(s,id,0,440,bx,by))s.spatial++;
      else s.spatialRejected.add(id);
    }
  }
  const schedule=()=>{if(frame===null&&state&&(state.followers.size||state.pending)&&enabled())frame=win.requestAnimationFrame(tick);};
  function tick(now){
    frame=null;
    if(!state||!enabled()){stop();return;}
    const s=state,root=positions.get(s.id),{origin,followers,released}=s;
    if(s.pending){s.pending=false;alongDragPath(s,root);}
    const dt=s.last===null?1:Math.max(.55,Math.min(1.6,(now-s.last)/16.67));s.last=now;
    if(released){s.releaseStart??=now;s.releaseFrames++;}
    const forceEnd=released&&(now-s.releaseStart>=470||s.releaseFrames>=32);
    const tx=root.x-origin.x,ty=root.y-origin.y;
    const range=Math.min(1,145/(Math.hypot(tx,ty)||1))*(released ? .22 : 1);
    const changed=new Set();let moving=false;
    for(const a of followers.values()){
      const p=positions.get(a.id);
      let dx=tx*a.weight*range,dy=ty*a.weight*range;
      a.bumpX=forceEnd?0:a.bumpX*.72**dt;a.bumpY=forceEnd?0:a.bumpY*.72**dt;
      dx+=a.bumpX;dy+=a.bumpY;
      const rx=a.x+dx-root.x,ry=a.y+dy-root.y,d=Math.hypot(rx,ry),min=root.r+p.r+9;
      if(d<min){
        const sx=a.x-origin.x,sy=a.y-origin.y,base=Math.hypot(sx,sy)||1;
        dx+=(d>.01?rx/d:sx/base)*(min-d);dy+=(d>.01?ry/d:sy/base)*(min-d);
      }
      const limit=Math.min(1,52/(Math.hypot(dx,dy)||1));
      const x=a.x+dx*limit,y=a.y+dy*limit;
      a.vx=(a.vx+(x-p.x)*.17*dt)*.71**dt;
      a.vy=(a.vy+(y-p.y)*.17*dt)*.71**dt;
      const rest=forceEnd||(Math.hypot(a.vx,a.vy)<.12&&Math.hypot(x-p.x,y-p.y)<.23);
      const sx=(rest?x:p.x+a.vx*dt)-a.x,sy=(rest?y:p.y+a.vy*dt)-a.y;
      const extent=Math.min(1,64/(Math.hypot(sx,sy)||1));
      const nx=a.x+sx*extent,ny=a.y+sy*extent;
      if(p.x!==nx||p.y!==ny){p.x=nx;p.y=ny;changed.add(a.id);}
      if(rest)a.vx=a.vy=0;
      if(!rest||Math.hypot(a.bumpX,a.bumpY)>.2)moving=true;
    }
    if(changed.size)paint(changed);
    if(moving)schedule();
    else if(released){state=null;onSettle?.();}
  }
  return {
    move(id,origin){
      if(!enabled()){stop();return;}
      if(!state||state.id!==id)state=start(id,origin);
      state.pending=true;
      schedule();
    },
    release(){
      if(!state||(!state.followers.size&&!state.pending)||!enabled()){stop();return false;}
      state.released=true;state.last=null;
      state.releaseStart=win.performance?.now?.()??null;
      schedule();return true;
    },
    stop
  };
}
// Use the stored result→premise proofs in reverse so prerequisites come first.
// Cycles (including a cycle produced by grouping) share a rank, not a false order.
function arrangeProofOverview(nodes,positions,spacing,links){
  const size=nodes.length;
  if(size<2||size>150||!links.length)return null;
  const byId=new Map(nodes.map((n,i)=>[n.id,i]));
  const before=Array.from({length:size},()=>new Set()),after=before.map(()=>new Set());
  let hasProof=false;
  for(const e of links){
    if(e.aux||e.kind&&e.kind!=="proof")continue;
    const a=byId.get(e.target),b=byId.get(e.source);
    if(a===undefined||b===undefined||a===b)continue;
    after[a].add(b);before[b].add(a);hasProof=true;
  }
  if(!hasProof)return null;

  // Condense strongly connected components. The overview is bounded to 150 nodes.
  const seen=Array(size).fill(-1),low=[],stack=[],live=new Set(),component=[];
  let time=0,components=0;
  function visit(v){
    seen[v]=low[v]=time++;stack.push(v);live.add(v);
    for(const w of after[v]){
      if(seen[w]===-1){visit(w);low[v]=Math.min(low[v],low[w]);}
      else if(live.has(w))low[v]=Math.min(low[v],seen[w]);
    }
    if(low[v]!==seen[v])return;
    let w;
    do{w=stack.pop();live.delete(w);component[w]=components;}while(w!==v);
    components++;
  }
  for(let v=0;v<size;v++)if(seen[v]===-1)visit(v);
  const arcs=Array.from({length:components},()=>new Set()),degree=Array(components).fill(0);
  for(let v=0;v<size;v++)for(const w of after[v]){
    const a=component[v],b=component[w];
    if(a!==b&&!arcs[a].has(b)){arcs[a].add(b);degree[b]++;}
  }
  if(!degree.some(Boolean))return null;
  const rank=degree.map(()=>0),ready=rank.map((_,i)=>i).filter(i=>degree[i]===0);
  for(let i=0;i<ready.length;i++)for(const w of arcs[ready[i]]){
    rank[w]=Math.max(rank[w],rank[ready[i]]+1);
    if(--degree[w]===0)ready.push(w);
  }
  if(ready.length!==components)return null;
  const nodeRank=nodes.map((_,i)=>rank[component[i]]),lanes=[];
  for(let i=0;i<size;i++)(lanes[nodeRank[i]]??=[]).push(i);
  const diameter=2*Math.max(...nodes.map(n=>positions.get(n.id).r));
  const scale=spacing/100,stepX=diameter+Math.max(12,23*scale);
  const columns=Math.max(1,1+Math.floor((GRAPH_WIDTH-36-diameter)/stepX));
  const points=nodes.map(n=>positions.get(n.id));
  const order=[],scores=[],update=lane=>lane.forEach((v,i)=>{order[v]=(i+.5)/lane.length;});
  for(const lane of lanes){
    const wrapped=lane.length>columns;
    lane.sort((a,b)=>(wrapped?points[a].y-points[b].y:0)||points[a].x-points[b].x||a-b);
    update(lane);
  }
  // Two downward/upward barycentric sweeps; stable ties follow the previous order.
  for(let sweep=0;sweep<4;sweep++){
    const down=sweep%2===0,edges=down?before:after;
    for(let i=0;i<lanes.length;i++){
      const r=down?i:lanes.length-1-i,lane=lanes[r];
      for(const v of lane){
        let sum=0,count=0;
        for(const w of edges[v])if(nodeRank[w]!==r){sum+=order[w];count++;}
        scores[v]=count?sum/count:order[v];
      }
      lane.sort((a,b)=>scores[a]-scores[b]||order[a]-order[b]);
      update(lane);
    }
  }
  const rows=lanes.map(lane=>Math.ceil(lane.length/columns));
  const rowSteps=rows.reduce((a,b)=>a+b,0)-1,rankSteps=lanes.length-1;
  // Trim whitespace first to fit typical chapters. For exceptional chains keep hit targets
  // apart and let the existing pan/zoom handle overflow rather than compress the nodes.
  const extraRow=Math.max(2,17*scale-10),extraRank=Math.max(4,18*scale-6);
  const minimum=diameter+rowSteps*(diameter+10)+rankSteps*6;
  const extra=rowSteps*extraRow+rankSteps*extraRank;
  const fit=Math.max(0,Math.min(1,(GRAPH_HEIGHT-32-minimum)/Math.max(1,extra)));
  const stepY=diameter+10+extraRow*fit,rankGap=6+extraRank*fit;
  const height=minimum+extra*fit;
  let y=(GRAPH_HEIGHT-height+diameter)/2;
  const result=new Map();
  // Wide ranks wrap as a whole; no row can overtake the next prerequisite rank.
  for(const [r,lane] of lanes.entries()){
    for(let i=0;i<lane.length;i+=columns){
      const row=lane.slice(i,i+columns),left=(GRAPH_WIDTH-(row.length-1)*stepX)/2;
      row.forEach((v,j)=>result.set(nodes[v].id,{x:left+j*stepX,y:y+(i/columns)*stepY}));
    }
    y+=rows[r]*stepY+rankGap;
  }
  return result;
}
function arrangeOverview(nodes,positions,spacing,links=[]){
  const proof=arrangeProofOverview(nodes,positions,spacing,links);
  if(proof)return proof;
  const result=new Map();
  if(!nodes.length)return result;
  const gap=Math.max(8,14*spacing/100),diameter=2*Math.max(...nodes.map(n=>positions.get(n.id).r));
  const stepX=diameter+gap,stepY=diameter+Math.max(10,16*spacing/100);
  const groupGap=Math.max(16,1.6*gap),widthLimit=GRAPH_WIDTH-22;
  const columns=Math.max(1,1+Math.floor((widthLimit-diameter)/stepX));
  const rows=Math.max(1,Math.min(1+Math.floor((GRAPH_HEIGHT-22-diameter)/stepY),Math.ceil(Math.sqrt(nodes.length*.72))));
  const byGroup=new Map();
  for(const n of nodes){
    const key=n.group??chapterNumber(n.section)??(n.section||"other");
    if(!byGroup.has(key))byGroup.set(key,[]);
    byGroup.get(key).push(n.id);
  }
  const grouped=[...byGroup].sort(([a],[b])=>typeof a==="number"&&typeof b==="number"?a-b:
    typeof a==="number"?-1:typeof b==="number"?1:String(a).localeCompare(String(b)));
  const shelves=[];
  let shelf=null;
  const byX=(a,b)=>positions.get(a).x-positions.get(b).x||a.localeCompare(b);
  const byY=(a,b)=>positions.get(a).y-positions.get(b).y||byX(a,b);
  for(const [,ids] of grouped){
    const cols=Math.min(columns,Math.ceil(ids.length/rows)),rowCount=Math.ceil(ids.length/cols);
    const w=diameter+(cols-1)*stepX,h=diameter+(rowCount-1)*stepY;
    if(!shelf||shelf.w+groupGap+w>widthLimit){shelf={w:0,h:0,groups:[]};shelves.push(shelf);}
    const offset=shelf.groups.length?shelf.w+groupGap:0;
    shelf.groups.push({ids:ids.sort(byY),cols,w,h,offset});
    shelf.w=offset+w;shelf.h=Math.max(shelf.h,h);
  }
  const height=shelves.reduce((sum,s)=>sum+s.h,0)+(shelves.length-1)*groupGap;
  let top=(GRAPH_HEIGHT-height)/2;
  for(const s of shelves){
    const left=(GRAPH_WIDTH-s.w)/2;
    for(const {ids,cols,w,h,offset} of s.groups){
      const y=top+(s.h-h)/2+diameter/2;
      for(let i=0;i<ids.length;i+=cols){
        const row=ids.slice(i,i+cols).sort(byX),x=left+offset+w/2-(row.length-1)*stepX/2;
        row.forEach((id,j)=>result.set(id,{x:x+j*stepX,y:y+i/cols*stepY}));
      }
    }
    top+=s.h+groupGap;
  }
  return result;
}
// Resolve duplicate truncations once. This affects SVG captions, not source titles or aliases.
function overviewCaptionMap(nodes){
  const original=new Map(),frequency=new Map(),used=new Set(),result=new Map(),ordinal=new Map();
  for(const n of nodes){
    const text=shortGraphText(n.label,14);
    original.set(n.id,text);frequency.set(text,(frequency.get(text)||0)+1);used.add(text);
  }
  for(const n of nodes){
    const text=original.get(n.id);
    if(frequency.get(text)===1){result.set(n.id,text);continue;}
    const base=shortGraphText(n.label,11);
    let i=ordinal.get(base)||0,label;
    do{label=base+"·"+(++i);}while(used.has(label));
    ordinal.set(base,i);used.add(label);result.set(n.id,label);
  }
  return result;
}
// Pack only at rest. Four tested anchors; a forced label always gets the least-bad anchor.
function placeOverviewLabels(cards,width,height,showAll,leftEdge=0,topEdge=0,smallEdges=null){
  const out=new Map(),ordered=[...cards].sort((a,b)=>b.priority-a.priority||b.count-a.count||a.id.localeCompare(b.id));
  const cell=68, blockers=new Map(), labels=new Map();
  const tiles=(b,visit)=>{
    for(let y=Math.floor(b.top/cell);y<=Math.floor(b.bottom/cell);y++)
      for(let x=Math.floor(b.left/cell);x<=Math.floor(b.right/cell);x++)visit(x+" "+y);
  };
  const occupy=(grid,b,item)=>tiles(b,key=>{let list=grid.get(key);if(!list)grid.set(key,list=[]);list.push(item);});
  for(const q of cards){
    const r=q.r+3;
    occupy(blockers,{left:q.x-r,right:q.x+r,top:q.y-r,bottom:q.y+r},q);
  }
  let stamp=0;const marked=new Map();
  const scan=(grid,b,visit)=>{
    stamp++;
    tiles(b,key=>{for(const item of grid.get(key)||[]){
      if(marked.get(item)===stamp)continue;
      marked.set(item,stamp);visit(item);
    }});
  };
  const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  for(const p of ordered){
    const gap=p.r+6, d=p.size, pad=2;
    let best=null,score=Infinity,fewest=Infinity;
    for(const [x,y,anchor] of [[0,gap+d*.76,"middle"],[gap,d*.28,"start"],[-gap,d*.28,"end"],[0,-gap,"middle"]]){
      const left=p.x+x-(anchor==="middle"?p.width/2:anchor==="end"?p.width:0);
      const box={left:left-pad,right:left+p.width+pad,top:p.y+y-d-pad,bottom:p.y+y+d*.25+pad};
      let cost=(Math.max(0,leftEdge-box.left)+Math.max(0,box.right-leftEdge-width)+
        Math.max(0,topEdge-box.top)+Math.max(0,box.bottom-topEdge-height))*d;
      scan(blockers,box,q=>{
        if(q===p)return;
        const dx=Math.max(box.left-q.x,0,q.x-box.right),dy=Math.max(box.top-q.y,0,q.y-box.bottom);
        const r=q.r+3;
        cost+=Math.max(0,r*r-dx*dx-dy*dy);
      });
      scan(labels,box,q=>{cost+=overlap(box,q);});
      // For a complete tiny graph, break ties between existing candidate slots
      // by keeping clear of its arrows. Never suppress a label for an edge.
      let hits=0;
      if(smallEdges&&cost<=score)for(const line of smallEdges){
        if(visibleSegment(line.x1,line.y1,line.x2,line.y2,box,4))hits++;
      }
      if(cost<score||cost===score&&hits<fewest){score=cost;fewest=hits;best={x,y,anchor,box};}
      if(cost===0&&!hits)break;
    }
    best.hidden=score>0&&!showAll&&!p.force;
    if(!best.hidden)occupy(labels,best.box,best.box);
    out.set(p.id,best);
  }
  return out;
}
async function showPaperGraph(app,el,ctx,src,getIndex,startSettings){
  const request=src.trim().match(/^paper:\s*([A-Za-z][A-Za-z0-9._-]*)(?:\r?\nscope:\s*(cross))?$/);
  const paper=request?.[1];
  if(!paper)throw Error(graphText(startSettings,"overviewConfig"));
  return showGraphOverview(app,el,ctx,{paper,scope:request[2]==="cross"?"cross":"paper"},getIndex,startSettings);
}
