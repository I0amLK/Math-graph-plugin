class MathGraphSettingsTab extends PluginSettingTab{
  constructor(plugin){super(plugin.app,plugin);this.plugin=plugin;this.owner=plugin.graphWindows;}
  // Keep only the last requested value per key across settings tab changes.
  readingPending={};
  hide(){this.readingToggles=null;}
  display(){
    const plugin=this.plugin,current=()=>this.owner!==null&&this.owner===plugin.graphWindows;
    if(!current())return;
    const el=this.containerEl;el.empty();
    const settings=plugin.settings,tr=graphTranslator(settings);
    const save=change=>plugin.updateGraphSettings(change,this.owner);
    new Setting(el).setName(tr("language")).setDesc(tr("languageHelp"))
      .addDropdown(d=>{
        d.addOption("zh-CN","简体中文");d.addOption("en","English");
        d.setValue(settings.language).onChange(async language=>{
          try{if(await save(s=>({...s,language}))&&current())this.display();}
          catch(e){if(!current())return;d.setValue(plugin.settings.language);new Notice(tr("languageSave")+e.message);}
        });
      });
    new Setting(el).setName(tr("mathHeadingDetection")).setDesc(tr("mathHeadingHelp"))
      .addToggle(t=>{
        t.setValue(settings.inferMathHeadings).onChange(async enabled=>{
          try{await save(s=>({...s,inferMathHeadings:enabled}));}
          catch(e){if(!current())return;t.setValue(plugin.settings.inferMathHeadings);new Notice(tr("graphSettingsSaveFail")+e.message);}
        });
      });
    new Setting(el).setName(tr("mathPreset")).setDesc(tr("mathPresetHelp"))
      .addButton(b=>b.setButtonText(tr("mathPresetApply")).onClick(async()=>{
        try{if(await save(applyMathPreset)&&current())new Notice(tr("mathPresetApplied"));}
        catch(e){if(current())new Notice(tr("graphSettingsSaveFail")+e.message);}
      }));
    new Setting(el).setName(tr("nodeTypes")).setDesc(tr("kindHelp"))
      .addButton(b=>b.setButtonText(tr("manageKinds")).onClick(()=>current()&&new GraphKindsModal(plugin).open()));
    new Setting(el).setName(tr("relationNames")).setDesc(tr("relationNamesHelp"))
      .addButton(b=>b.setButtonText(tr("editNames")).onClick(()=>current()&&new GraphRelationNamesModal(plugin).open()));
    new Setting(el).setName(tr("insertRelationshipWiki")).setDesc(tr("insertRelationshipWikiHelp"))
      .addToggle(t=>{
        t.setValue(settings.insertRelationshipWiki!==false).onChange(async enabled=>{
          try{await save(s=>({...s,insertRelationshipWiki:enabled}));}
          catch(e){if(!current())return;t.setValue(plugin.settings.insertRelationshipWiki!==false);new Notice(tr("graphSettingsSaveFail")+e.message);}
        });
      });
    const pending=this.readingPending;
    this.readingToggles={};
    for(const key of ["readingFrames","readingRangeFill","readingDependencyButton"]){
      new Setting(el).setName(tr(key)).setDesc(tr(key+"Help")).addToggle(t=>{
        this.readingToggles[key]=t;
        t.setValue(pending[key]?.enabled??settings[key]).onChange(async enabled=>{
          if(!current()||this.readingToggles?.[key]!==t)return;
          if(!pending[key]&&enabled===plugin.settings[key])return; // Host echoes setValue on rollback.
          const request=pending[key]={enabled};
          try{await save(s=>({...s,[key]:enabled}));}
          catch(e){if(current()&&pending[key]===request)new Notice(graphText(plugin.settings,"graphSettingsSaveFail")+e.message);}
          if(pending[key]!==request)return;
          delete pending[key];
          if(current())this.readingToggles?.[key]?.setValue(plugin.settings[key]);
        });
      });
    }
    new Setting(el).setName(tr("graphPreview")).setDesc(tr("previewHelp"))
      .addButton(b=>b.setButtonText(tr("previewButton")).onClick(()=>{
        if(current())void plugin.openSettingsPreview().catch(e=>current()&&new Notice(tr("previewFail")+e.message));
      }));
  }
}
class GraphKindsModal extends Modal{
  constructor(plugin){super(plugin.app);this.plugin=plugin;this.opened=false;}
  onOpen(){this.opened=true;this.draw();}
  onClose(){this.opened=false;this.contentEl.empty();}
  draw(){
    if(!this.opened)return;
    const el=this.contentEl,tr=graphTranslator(this.plugin.settings),owner=this.plugin.graphWindows;el.empty();
    el.createEl("h2",{text:tr("nodeTypes")});
    el.createEl("p",{text:tr("nodeKindSyntax")});
    new Setting(el).setName(tr("templatePresets")).setDesc(tr("templatePresetsHelp"))
      .addButton(b=>b.setButtonText(tr("templateManage")).onClick(()=>owner===this.plugin.graphWindows&&new GraphTemplateList(this.plugin).open()));
    new Setting(el).setName(tr("customTypes"))
      .addButton(b=>b.setButtonText(tr("addType")).onClick(()=>owner===this.plugin.graphWindows&&new GraphKindEditor(this.plugin,null,()=>this.draw()).open()));
    const settings=this.plugin.settings;
    const custom=Object.keys(settings.nodeKinds).filter(key=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)).sort();
    const keys=[...custom,...Object.keys(GRAPH_BUILTIN_KINDS).filter(k=>k!=="unknown")];
    for(const key of keys){
      const info=nodeKindInfo(key,settings);
      new Setting(el).setName(info.label).setDesc(key+" · "+info.color)
        .addButton(b=>b.setButtonText(tr("edit")).onClick(()=>owner===this.plugin.graphWindows&&new GraphKindEditor(this.plugin,key,()=>this.draw()).open()));
    }
  }
}
class GraphKindEditor extends Modal{
  constructor(plugin,key,changed){super(plugin.app);this.plugin=plugin;this.key=key;this.changed=changed;}
  onOpen(){
    const owner=this.plugin.graphWindows,el=this.contentEl, old=this.key, saved=this.plugin.settings,tr=graphTranslator(saved),existing=old?nodeKindInfo(old,saved):null;
    let key=old||"",label=existing?.label||"",color=existing?.color||"#3b82f6";
    el.createEl("h2",{text:old?tr("editType"):tr("addType")});
    const keySetting=new Setting(el).setName(tr("typeKey"))
      .setDesc(old?"kind: "+old:tr("keyFormat"));
    if(!old)keySetting.addText(t=>t.setPlaceholder("procedure").onChange(v=>{key=v;}));
    new Setting(el).setName(tr("displayName")).addText(t=>t.setPlaceholder(tr("procedure")).setValue(label).onChange(v=>{label=v;}));
    const colorSetting=new Setting(el).setName(tr("color")).setDesc(tr("colorFormat"));
    if(typeof colorSetting.addColorPicker==="function"){
      colorSetting.addColorPicker(t=>t.setValue(color).onChange(v=>{color=v;}));
    }else colorSetting.addText(t=>t.setValue(color).onChange(v=>{color=v;}));
    const message=el.createEl("p",{cls:"mg-warning"});
    message.setAttribute("aria-live","polite");
    const commit=async(fn)=>{
      if(this.saving)return;
      this.saving=true;
      try{if(await this.plugin.updateGraphSettings(fn,owner)){this.changed();this.close();}}
      catch(e){message.textContent=e.message;}
      finally{this.saving=false;}
    };
    const actions=new Setting(el);
    actions.addButton(b=>b.setButtonText(tr("save")).onClick(()=>{
      const k=key.trim(),name=graphLabel(label),hex=color.trim().toLowerCase();
      if(!GRAPH_KIND_KEY.test(k)||k==="unknown"){message.textContent=tr("invalidKey");return;}
      if(!name){message.textContent=tr("invalidName");return;}
      if(!GRAPH_COLOR.test(hex)){message.textContent=tr("invalidColor");return;}
      void commit(s=>{
        if(!old&&(Object.hasOwn(s.nodeKinds,k)||Object.hasOwn(GRAPH_BUILTIN_KINDS,k)))
          throw Error(tr("existingKey"));
        if(!old&&Object.keys(s.nodeKinds).filter(k=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,k)).length>=GRAPH_CUSTOM_KIND_LIMIT)
          throw Error(tr("kindCap",{count:GRAPH_CUSTOM_KIND_LIMIT}));
        return {...s,nodeKinds:{...s.nodeKinds,[k]:{label:name,color:hex}}};
      });
    }));
    if(old&&Object.hasOwn(saved.nodeKinds,old)){
      const builtIn=Object.hasOwn(GRAPH_BUILTIN_KINDS,old);
      actions.addButton(b=>b.setButtonText(builtIn?tr("restoreDefault"):tr("removeDisplay")).onClick(()=>{
        void commit(s=>{const nodeKinds={...s.nodeKinds};delete nodeKinds[old];return {...s,nodeKinds};});
      }));
    }
  }
  onClose(){this.contentEl.empty();}
}
class GraphRelationNamesModal extends Modal{
  constructor(plugin){super(plugin.app);this.plugin=plugin;this.saving=false;}
  onOpen(){
    const owner=this.plugin.graphWindows,el=this.contentEl, settings=this.plugin.settings,tr=graphTranslator(settings),values=Object.create(null),edited=new Set();
    el.createEl("h2",{text:tr("relationNames")});
    el.createEl("p",{text:tr("nameHelp")});
    for(const key of GRAPH_RELATION_KEYS){
      const fallback=standardRelationshipLabel(key,settings);
      values[key]=settings.relationshipLabels[key]||(settings.mathRelationLabels.includes(key)?relationshipLabel(key,settings):"");
      new Setting(el).setName(fallback).setDesc(key==="proof"?tr("proofField"):key==="related"?tr("relatedField"):"related_to @"+key)
        .addText(t=>t.setPlaceholder(fallback).setValue(values[key]).onChange(v=>{values[key]=v;edited.add(key);}));
    }
    const message=el.createEl("p",{cls:"mg-warning"});message.setAttribute("aria-live","polite");
    new Setting(el).addButton(b=>b.setButtonText(tr("save")).onClick(async()=>{
      if(this.saving)return;
      for(const key of GRAPH_RELATION_KEYS){
        if(values[key]?.trim()&&!graphLabel(values[key])){message.textContent=tr("invalidRelationName");return;}
      }
      this.saving=true;
      try{
        if(await this.plugin.updateGraphSettings(s=>{
          const names={...s.relationshipLabels};
          for(const key of edited)names[key]=values[key];
          return {...s,relationshipLabels:names,mathRelationLabels:s.mathRelationLabels.filter(key=>!edited.has(key))};
        },owner))this.close();
      }
      catch(e){message.textContent=e.message;}
      finally{this.saving=false;}
    }));
  }
  onClose(){this.contentEl.empty();}
}
// Track only our live choosers. Native selection may close a picker before
// calling onChooseItem, so a close is not itself an invalidation of the choice.
class GraphScopedPicker extends FuzzySuggestModal{
  constructor(plugin){
    super(plugin.app);this.plugin=plugin;this.graphOwner=plugin.graphWindows;
  }
  isCurrentGraph(){return this.graphOwner!==null&&this.plugin.graphWindows===this.graphOwner;}
  open(){
    if(!this.isCurrentGraph())return;
    this.graphOwner?.trackPicker?.(this);
    try{super.open();}catch(e){this.graphOwner?.releasePicker?.(this);throw e;}
  }
  close(){this.graphOwner?.releasePicker?.(this);super.close?.();}
  onClose(){this.graphOwner?.releasePicker?.(this);super.onClose?.();}
  onChooseItem(item){
    if(!this.isCurrentGraph())return;
    this.graphOwner?.releasePicker?.(this);
    this.commitGraphChoice(item);
  }
}
class GraphNodePreviewPicker extends GraphScopedPicker{
  constructor(plugin,nodes,scope){super(plugin);this.scope=scope;this.nodes=nodes.map(graphSourceCard);this.setPlaceholder(graphText(plugin.settings,scope.dependencies?"chooseDependencyNode":"chooseNode"));}
  getItems(){return this.nodes;}
  getItemText(n){return n.title+" · "+n.id;}
  commitGraphChoice(n){if(this.nodes.includes(n))graphPreviewPick(this.plugin,this.scope,n);}
}
