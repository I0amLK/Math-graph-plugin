const QUERY_API=2;
function queryError(code,message){return {apiVersion:QUERY_API,ok:false,code,message};}
function serializeNode(index,id,depth){
  const n=index.nodes.get(id);
  if(!n)return {id,missing:true,...(depth===undefined?{}:{depth})};
  return {id,title:n.title,type:nodeKind(n,index.settings),paper:n.paper,path:n.path,heading:n.heading,
    remark:n.remark,tags:[...n.tags],...(n.anchor?{anchor:n.anchor}:{}),...(depth===undefined?{}:{depth})};
}
function serializeEdge(index,source,target){
  const a=index.nodes.get(source),b=index.nodes.get(target);
  const r=a?.related.find(x=>x.id===target);
  return {source,target,type:r?.kind||"proof",crossPaper:!!(a?.paper&&b?.paper&&a.paper!==b.paper)};
}
function queryGraph(index,request){
  if(!request||typeof request!=="object"||Array.isArray(request))return queryError("INVALID_REQUEST","Pass a query object.");
  const {scope,id,paper,relations="proof"}=request;
  if(!["node","paper","cross"].includes(scope)||!["proof","all"].includes(relations))return queryError("INVALID_REQUEST","Use scope node/paper/cross and relations proof/all.");
  const meta={apiVersion:QUERY_API,ok:true,scope,relations,direction:"result-to-premise"};
  if(scope==="node"){
    if(typeof id!=="string"||!ID.test(id))return queryError("INVALID_ID","Pass an explicit theorem ID.");
    if(!index.nodes.has(id))return queryError("NODE_NOT_FOUND","Unknown or duplicate theorem ID: "+id);
    const depth=request.depth??2, maxNodes=request.maxNodes??31;
    if(!(depth==="all"||(Number.isInteger(depth)&&depth>=0&&depth<=30))||!Number.isInteger(maxNodes)||maxNodes<1||maxNodes>150)
      return queryError("INVALID_LIMIT","depth must be 0–30 or all; maxNodes must be 1–150.");
    const g=subgraph(index,id,depth==="all"?Infinity:depth,maxNodes,relations);
    return {...meta,root:id,depth,nodes:[...g.depths].map(([key,d])=>serializeNode(index,key,d)),
      edges:g.edges.map(([a,b])=>serializeEdge(index,a,b)),capped:g.capped,cyclic:g.cyclic};
  }
  if(typeof paper!=="string"||!ID.test(paper))return queryError("INVALID_PAPER","Pass an explicit paper_id.");
  if(!index.papers.has(paper))return queryError("PAPER_NOT_FOUND","Unknown paper: "+paper);
  if(scope==="cross"){
    const max=request.maxNodes??38;
    if(!Number.isInteger(max)||max<2||max>38)return queryError("INVALID_LIMIT","Cross-paper maxNodes must be 2–38.");
    if(!(index.crossByPaper.get(paper)||[]).some(e=>relations==="all"||!e.aux))
      return {...meta,paper,papers:[paper],nodes:[],edges:[],crossEdges:[],capped:false};
    const g=overviewAcrossPapers(index,paper,max,relations);
    const edges=g.links.map(e=>serializeEdge(index,e.source,e.target));
    return {...meta,paper,papers:[...g.papers],nodes:g.nodes.map(n=>serializeNode(index,n.id)),edges,
      crossEdges:edges.filter(e=>e.crossPaper),capped:g.dropped>0||g.contextClipped};
  }
  if(index.papers.get(paper).size>150)return queryError("PAPER_TOO_LARGE","Use a node or cross-paper query for papers over 150 results.");
  const g=overviewFromIndex(index,paper), selected=g.links.filter(e=>relations==="all"||!e.aux);
  return {...meta,paper,nodes:g.nodes.map(n=>serializeNode(index,n.id)),edges:selected.map(e=>serializeEdge(index,e.source,e.target)),capped:false};
}
function registerQueryApi(plugin,host){
  const status=()=>{
    const idx=plugin.snapshot, ready=!!idx&&plugin.snapshotGeneration===plugin.generation;
    return {apiVersion:QUERY_API,ready,building:!!plugin.inflight,stale:!!idx&&!ready,
      papers:ready?idx.papers.size:0,nodes:ready?idx.nodes.size:0,
      indexIssues:idx?.errors.length||0,...(plugin.queryIssue?{error:plugin.queryIssue}:{})};
  };
  const prepare=()=>{
    if(!status().ready&&!plugin.inflight){
      plugin.queryIssue="";
      void plugin.getIndex().catch(e=>{plugin.queryIssue=e.message;});
    }
    return status();
  };
  const api=Object.freeze({apiVersion:QUERY_API,status,prepare,query(request){
    if(!status().ready){
      const st=prepare();
      return {...queryError("INDEX_NOT_READY","Index preparation started; retry after status().ready is true."),indexStatus:st};
    }
    return queryGraph(plugin.snapshot,request);
  }});
  if(host.MathDependencyGraph!==undefined)throw Error("MathDependencyGraph is already registered in this window.");
  Object.defineProperty(host,"MathDependencyGraph",{value:api,configurable:true,writable:false});
  plugin.register(()=>{if(host.MathDependencyGraph===api)delete host.MathDependencyGraph;});
}
