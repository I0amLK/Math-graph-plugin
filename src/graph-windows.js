"use strict";

// Only graph surfaces opened by this plugin are owned here. Workspace leaves,
// notes, native previews and dialogs belonging to others remain host-owned.
function installGraphWindows(plugin) {
  const active=new Set(),pickers=new Set();
  let live=true;
  function open(modal){
    if(!live)return;
    active.add(modal);
    modal.graphWindows=active;
    try{modal.open();}
    catch(error){
      if(active.has(modal))modal.onClose();
      throw error;
    }
  }
  // The registry is also the identity of this plugin load. It is never
  // shared across activations, even if the host reuses the Plugin object.
  const registry={
    trackPicker(picker){if(live)pickers.add(picker);},
    releasePicker(picker){pickers.delete(picker);},
    node(id,mode="all"){
      if(!live)return;
      const modal=new GraphModal(plugin.app,valid=>plugin.getLatestIndex(valid),id,plugin.settings);
      // Project the already verified entry synchronously. A second async
      // lookup could resolve this ID in a different note after a move.
      if(mode==="before")modal.initial=focusProjection(plugin.snapshot,id,"before",1);
      open(modal);
    },
    quick(scope){
      if(!live||plugin.quickGraph?.opened)return;
      plugin.quickGraph=new QuickGraphModal(plugin,scope);
      open(plugin.quickGraph);
    }
  };
  // One cleanup per plugin lifetime, not one closure per historical window.
  plugin.register(()=>{
    if(!live)return;
    live=false;
    if(plugin.graphWindows===registry)plugin.graphWindows=null;
    for(const picker of [...pickers]){
      try{picker.close();}catch(error){console.error("Could not close graph picker",error);}
    }
    pickers.clear();
    for(const modal of [...active]){
      try{modal.close();}
      catch(error){console.error("Could not close graph window",error);}
      finally{
        // Some hosts defer onClose. Retire graph resources synchronously.
        if(active.has(modal))try{modal.onClose();}catch(error){console.error("Could not release graph window",error);}
      }
    }
    active.clear();
  });
  return registry;
}

