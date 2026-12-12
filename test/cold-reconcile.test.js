"use strict";
// Exercise the shipped plugin's getIndex/getLatestIndex wrappers on the same
// simulated Vault as refresh.test.js. No disk timing or real-vault assertions.
const fs=require("node:fs"),assert=require("node:assert/strict"),{test}=require("node:test");
const setup=fs.readFileSync(require.resolve("./refresh.test.js"),"utf8").split("async function test(){")[0];
const {fake,lib,Plugin}=new Function("require",setup+"\nreturn {fake,lib,Plugin:host.exports};")(require);

function note(i){
  const dependencies=[i-1,i-2,i-3].filter(n=>n>=0);
  if(i===4||i===5)dependencies.push(0);
  return "## Results\n\n<!-- math-range:start L."+i+" -->\n\nLemma. ^l-"+i+
    "\n\n"+lib.packRangeEnd("L."+i,{v:1,kind:"lemma",anchor:"l-"+i,
      ...(dependencies.length?{depends_on:dependencies.map(x=>"L."+x)}:{})});
}
const path=i=>"folder/"+i+".md";
function start(t,size=48){
  const h=fake(),p=h.plugin;
  p.graphRefresh=h.refresh;
  p.getIndex=Plugin.prototype.getIndex;p.getLatestIndex=Plugin.prototype.getLatestIndex;
  for(let i=0;i<size;i++)h.put(path(i),i<97?note(i):"Plain.");
  h.save=(i,text)=>h.events.modify(h.put(path(i),text));
  h.calls=[];h.commits=[];
  const read=h.vault.cachedRead;
  h.vault.cachedRead=async file=>{
    const oldBytes=h.known.get(file.path),n=h.calls.push(file.path);
    if(h.onRead)return h.onRead(file,n,oldBytes);
    return read(file);
  };
  p.graphCore.subscribe(d=>h.commits.push({
    count:d.paths.length,records:p.cache.size,nodes:p.graphCore.index.nodes.size,
    changed:p.graphCore.index.nodes.get("L.8")?.deps.join("/"),
    file:p.graphCore.index.nodes.get("L.0")?.path,
    failed:p.graphCore.index.errors.length
  }));
  t.after(h.close);return h;
}
function compare(h,idx){
  const fresh=lib.makeIndex([...h.known].map(([path,text])=>({path,text})),{});
  for(const key of ["nodes","usedBy","papers","duplicates","errors"]){
    const normalize=value=>JSON.stringify(value,(_,v)=>v instanceof Set?[...v].sort():v instanceof Map?[...v].sort(([x],[y])=>x.localeCompare(y)):v);
    assert.equal(normalize(idx[key]),normalize(fresh[key]),key);
  }
  assert.equal(h.plugin.snapshotAttemptGeneration,h.plugin.generation);
  assert.equal(h.plugin.dirty.size,0);
}
const altered=note(8).replace('"L.5"]','"L.1"]');
test("10k inventory / read 9000 save: one complete 97-node 287-proof snapshot, one reread",async t=>{
  const h=start(t,10000),p=h.plugin,stats=h.refresh.stats;
  let nested,valid=true;
  h.onRead=(file,n,bytes)=>{
    if(n===1)nested=p.getIndex(); // synchronous re-entry on the very first file
    if(n===9000){assert.equal(p.cache.size+p.graphCore.index.nodes.size,0);valid=false;h.save(8,altered);}
    return bytes;
  };
  const jobs=[p.getLatestIndex(()=>valid),nested,p.getIndex(),p.getLatestIndex()];
  const [cancelled,...done]=await Promise.all(jobs);
  assert.equal(cancelled,null);assert.ok(done.every(x=>x===p.graphCore.index));
  assert.equal(stats.inventory,1);assert.equal(stats.reads,10001);assert.equal(stats.scans,10001);
  assert.equal(stats.discarded,0);
  assert.deepEqual(h.commits,[{count:10000,records:10000,nodes:97,changed:"L.7/L.6/L.1",file:path(0),failed:0}]);
  assert.equal([...p.graphCore.edges()].length,287);
  assert.deepEqual([...done[0].usedBy.get("L.1")],["L.2","L.3","L.4","L.8"]);
  assert.equal(h.calls.at(-1),path(8));
  assert.equal(new Set(h.calls.slice(0,-1)).size,10000);
  compare(h,done[0]);assert.equal(await p.getIndex(),done[0]);assert.equal(h.calls.length,10001);
  h.save(8,note(8));const updated=await p.getLatestIndex();
  assert.equal(stats.inventory,1);assert.equal(h.calls.length,10002);compare(h,updated);
});
test("in-flight save, future edit, stale rejection, undo and multiple saves coalesce by path",async t=>{
  const h=start(t);
  let release;
  h.onRead=(file,n,bytes)=>{
    if(n===9)return new Promise((_,reject)=>{release=()=>reject(Error("stale"));});
    if(n===17){
      for(let i=0;i<50;i++)h.save(8,i%2?altered:note(8));
      h.save(40,note(40).replace("L.39","L.31")); // not read yet
    }
    if(n===49){h.save(8,note(8));h.save(11,note(11).replace("L.10","L.2"));}
    return bytes;
  };
  const job=h.plugin.getLatestIndex();
  await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,48);assert.deepEqual(h.commits,[]);
  release();const result=await job;
  compare(h,result);assert.equal(h.commits.length,1);
  assert.equal(h.refresh.stats.inventory,1);assert.deepEqual(h.calls.slice(48),[path(8),path(8),path(11)]);
  assert.deepEqual(result.nodes.get("L.8").deps,["L.7","L.6","L.5"]);
});
for(const mode of ["folder delete","folder rename","ABA replacement","create","delete-recreate","language"]){
  test("cold restart rejects prior "+mode+" slots",async t=>{
    const h=start(t),p=h.plugin;
    h.put("hold.md","Plain.");
    h.onRead=(file,n,bytes)=>{
      if(n===49){
        const old=path(0);
        if(mode.startsWith("folder")){
          for(let i=0;i<48;i++){
            h.known.delete(path(i));h.map.delete(path(i));
            if(mode==="folder rename")h.put("renamed/"+i+".md",note(i));
          }
          if(mode==="folder rename")h.events.rename({path:"renamed",children:[]},"folder");
          else h.events.delete({path:"folder",children:[]});
        }else if(mode==="create")h.events.create(h.put("new.md",note(58)));
        else if(mode==="language"){p.settings={language:"en"};p.indexInventoryDirty=true;p.generation++;h.save(8,altered);}
        else{
          const gone=h.map.get(old);
          h.map.delete(old);h.known.delete(old);
          if(mode==="delete-recreate")h.events.delete(gone);
          const next=h.put(old,note(58));
          if(mode==="delete-recreate")h.events.create(next);
          // ABA replacement deliberately sends no event; stat fields are unchanged.
        }
      }
      return bytes;
    };
    const result=await p.getIndex();compare(h,result);
    assert.equal(h.commits.length,1);assert.equal(h.refresh.stats.inventory,2);
    assert.equal(h.refresh.stats.discarded,1);
    if(mode==="folder rename")assert.equal(h.commits[0].file,"renamed/0.md");
    if(mode==="ABA replacement"||mode==="delete-recreate"||mode==="folder delete")
      assert.equal(h.commits[0].file,undefined);
  });
}
test("latest retry failure discloses missing source, retries only that file",async t=>{
  const h=start(t);
  h.onRead=(file,n,bytes)=>{
    if(n===36)h.save(8,altered);
    if(n===49)throw Error("offline");
    return bytes;
  };
  const current=await h.plugin.getIndex();
  assert.equal(current.nodes.has("L.8"),false);assert.equal(current.errors.length,1);
  assert.equal(h.plugin.snapshotGeneration,-1);assert.equal(h.commits[0].records,47);
  assert.equal(h.plugin.cache.has(path(8)),false);assert.deepEqual([...h.plugin.dirty],[path(8)]);
  compare(h,await h.plugin.getLatestIndex());assert.equal(h.calls.length,50);
  assert.equal(h.calls.at(-1),path(8));assert.equal(h.refresh.stats.inventory,1);
});
test("continuous writes stop safely after 16 repair passes; next explicit read recovers",async t=>{
  const h=start(t);
  h.onRead=(file,n,bytes)=>{
    if(file.path===path(8))h.save(8,n%2?altered:note(8));
    return bytes;
  };
  await assert.rejects(h.plugin.getIndex(),/quickReadFail/);
  assert.equal(h.calls.length,64);assert.equal(h.commits.length,0);assert.equal(h.plugin.cache.size,0);
  assert.equal(h.refresh.stats.inventory,1);assert.equal(h.plugin.graphCore.index.nodes.size,0);
  h.onRead=null;compare(h,await h.plugin.getIndex());assert.equal(h.commits.length,1);
});
test("dispose during targeted retry cancels every joined reader without a commit",async t=>{
  const h=start(t);let resume;
  h.onRead=(file,n,bytes)=>{
    if(n===43)h.save(8,altered);
    if(n===49)return new Promise(resolve=>{resume=()=>resolve(bytes);});
    return bytes;
  };
  const results=Promise.allSettled([h.plugin.getIndex(),h.plugin.getLatestIndex()]);
  await new Promise(r=>setImmediate(r));h.close();h.close();resume();
  assert.ok((await results).every(x=>x.status==="rejected"&&/unloaded/.test(x.reason.message)));
  assert.equal(h.plugin.cache.size+h.plugin.dirty.size+h.plugin.graphCore.subscriberCount,0);
  assert.equal(h.plugin.snapshot,null);assert.equal(h.commits.length,0);
});
test("a listener can synchronously unload without locking or republishing the retiring core",async t=>{
  const h=start(t),p=h.plugin,core=p.graphCore;
  let notifications=0;
  core.subscribe(()=>{notifications++;h.refresh.dispose();h.refresh.dispose();});
  await assert.rejects(p.getIndex(),/unloaded/);
  assert.equal(notifications,1);
  assert.equal(core.disposed,true);assert.equal(core.index.nodes.size+core.subscriberCount,0);
  assert.equal(p.cache.size+p.dirty.size,0);assert.equal(p.snapshot,null);assert.equal(p.inflight,null);
});
test("reinstall on same object: late old read cannot resolve or clear the new in-flight request",async t=>{
  const h=start(t),p=h.plugin,old=p.graphCore;
  let first,second;
  h.onRead=(file,n,bytes)=>{
    if(!first)return new Promise(resolve=>{first=()=>resolve(bytes);});
    return bytes;
  };
  const oldRead=p.getIndex();
  h.refresh.dispose();
  h.onRead=(file,n,bytes)=>{
    if(!second)return new Promise(resolve=>{second=()=>resolve(bytes);});
    return bytes;
  };
  h.put(path(8),altered);
  p.graphRefresh=lib.installGraphRefresh(p,{...lib,graphText:(_,key)=>key});
  const newRead=p.getIndex(),active=p.inflight;
  assert.ok(active);assert.ok(second);
  first();await assert.rejects(oldRead,/unloaded/);
  assert.equal(p.inflight,active);assert.equal(p.cache.size,0);
  const joined=p.getLatestIndex();
  second();const result=await newRead;assert.equal(await joined,result);
  assert.equal(result.nodes.get("L.8").deps.at(-1),"L.1");
  assert.equal(p.graphRefresh.stats.inventory,1);assert.equal(p.graphRefresh.stats.reads,48);
  assert.equal(old.disposed,true);assert.equal(old.index.nodes.size+old.subscriberCount,0);
  assert.equal(p.inflight,null);compare(h,result);
});
