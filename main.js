"use strict";
const { Plugin, Modal, MarkdownRenderChild, ItemView, FuzzySuggestModal, Notice, PluginSettingTab, Setting, MarkdownRenderer, parseLinktext, resolveSubpath, stripHeading, stripHeadingForLink } = require("obsidian");
const PAPER_VIEW="math-dependency-paper-view";
const TAG = "math-dependency";
const ID = /^[a-zA-Z][a-zA-Z0-9._-]*$/;
// Use a vault's settings explicitly rather than a process-wide language.
const GRAPH_MESSAGES=Object.freeze({
  language:["界面语言","Interface language"],
  languageHelp:["选择本库的界面语言。已打开的关系图可重开，已渲染的笔记可重新打开。","Choose the language for this vault. Reopen existing graphs or rendered notes to update them."],
  languageSave:["无法保存语言：","Could not save the language: "],
  proofMath:["证明依赖","Proof dependency"],
  proofGeneral:["直接依赖","Direct dependency"],
  exampleMath:["算例","Worked example"],
  exampleGeneral:["示例","Example"],
  kindTheorem:["定理","Theorem"],
  kindLemma:["引理","Lemma"],
  kindProposition:["命题","Proposition"],
  kindCorollary:["推论","Corollary"],
  kindDefinition:["定义","Definition"],
  kindExample:["例子","Example"],
  kindRemark:["附注","Remark"],
  kindRemarkShort:["注","Remark"],
  kindUnknown:["其他","Other"],
  method:["方法复用","Method reuse"],
  note:["笔记／对照","Note / comparison"],
  related:["关联","Related"],
  sepList:["、",", "],
  fieldsAllowed:["可用字段：id、title、kind、depends_on、related_to、tags、remark。","Supported fields: id, title, kind, depends_on, related_to, tags and remark."],
  idRequired:["请为这个节点填写稳定 ID，例如 AG-T01。","Enter a stable ID for this node, such as AG-T01."],
  kindInvalid:["kind 须以小写字母开头，最多 32 个小写字母、数字或连字符。","kind must start with a lowercase letter and contain at most 32 lowercase letters, digits or hyphens."],
  depsInvalid:["依赖须为用逗号隔开的节点 ID。","Enter dependency node IDs separated by commas."],
  relatedInvalid:["related_to 填 ID；也可加 @method、@note 或 @example。不能与直接依赖重复。","Enter an ID in related_to, optionally with @method, @note or @example. Do not also list it as a direct dependency."],
  fieldDuplicate:["重复字段：{field}","Duplicate field: {field}"],
  scanError:["{path}:{line}：{message}","{path}:{line}: {message}"],
  unclosedFence:["{path}:{line}：标注块未闭合。","{path}:{line}: Node block is not closed."],
  idDuplicate:["重复 ID：{id}","Duplicate ID: {id}"],
  kindFilter:["按节点类型显示或隐藏","Filter by node type"],
  kindLegend:["节点类型颜色图例","Node type colors"],
  showKinds:["显示全部类型","Show all types"],
  laneRoot:["当前节点","Focus node"],
  laneBefore:["所需前提","Prerequisites"],
  laneAfter:["使用此节点","Depends on this node"],
  laneRelated:["其他关联","Other connections"],
  lineLegend:["连线图例","Edge legend"],
  lineAux:["虚线 · 辅助关系","Dashed · Auxiliary connections"],
  lineCross:["强调色 · 跨论文","Accent color · Cross-paper"],
  lineSolid:["实线 · {label}","Solid · {label}"],
  lineOverviewProof:["实线 · {label}（前置 → 结果）","Solid · {label} (prerequisite → result)"],
  diagramAria:["节点关系图；实线为{label}，虚线为辅助关系","Node graph. Solid edges: {label}; dashed edges: auxiliary connections."],
  missingSuffix:["（未解析）"," (unresolved)"],
  readerAria:["节点正文阅读区","Source text reader"],
  readerCleanup:["无法清理正文预览组件","Could not clean up the source preview component"],
  readerTitle:["正文阅读区","Source text"],
  readerHint:["单击节点看正文，双击切换中心，也可以用「以它为中心」按钮。","Click to read a node, or double-click to focus it. You can also use Focus this node."],
  readerHeadingMissing:["找不到唯一的正文标题。","No unique source heading was found."],
  readerOpen:["在笔记标签页打开","Open note in a tab"],
  readerOpenFail:["无法打开正文：","Could not open source text: "],
  readerLoading:["正在载入正文…","Loading source text…"],
  readerFileGone:["原笔记已移动或找不到。","The source note may have moved or is missing."],
  readerHeadingGone:["未找到唯一标题：","No unique heading found: "],
  readerEmpty:["这个标题下没有可预览的正文。","There is no text to preview below this heading."],
  readerFail:["无法预览：","Could not preview: "],
  backFocus:["返回上一个中心","Back to previous focus"],
  backOverview:["返回总览","Back to overview"],
  before:["前置","Prerequisites"],
  after:["后续","Dependents"],
  relatedTab:["相关","Related"],
  all:["综合","All connections"],
  depth1:["1 层","1 level"],
  depth2:["2 层","2 levels"],
  depthMax:["最近 30 个","Nearest 30 nodes"],
  noAssociated:["尚未显式标注相关笔记。可在任一笔记的标注块用 related_to 关联此节点。","No related nodes are marked. Add related_to to a node block to link one."],
  localCap:["每次最多显示焦点以外 30 个节点；可切换关系类型缩小范围。","Up to 30 nodes are shown besides the focus. Switch connection types to narrow the view."],
  cycles:["注意：当前子图含循环，请检查依赖标注。","This subgraph contains a cycle. Check the dependency declarations."],
  readText:["看正文","Read source"],
  nodeDuplicate:["重复 ID，无法定位。","Duplicate ID. This node could not be resolved."],
  nodeUnresolved:["找不到该依赖；请核对 ID 或补录相应节点。","This dependency could not be resolved. Check its ID or add the missing node."],
  remarkPrefix:["备注：","Remark: "],
  tagsPrefix:["标签：","Tags: "],
  usedByPrefix:["被直接使用：","Directly used by: "],
  focusNode:["以它为中心","Focus this node"],
  tooDense:["子图超出绘图预算，改用分页节点列表。可选节点后继续追溯，也可切换到更浅层。","This subgraph is too dense to draw. Select a node from the list, or choose a shallower depth."],
  previousPage:["上一页","Previous page"],
  nextPage:["下一页","Next page"],
  previousDependencies:["上一批依赖","Previous dependencies"],
  nextDependencies:["下一批依赖","Next dependencies"],
  focusHeader:["节点关系：{title}","Node graph: {title}"],
  localSummary:["{nodes} 个节点，{edges} 条边。{relations}实线由节点指向其依赖，虚线不参与依赖遍历。","Nodes: {nodes}. Edges: {edges}. {relations}Solid edges point to dependencies. Dashed edges are not traversed."],
  relationsSummary:["关系：{names}。","Connections: {names}. "],
  depthSuffix:[" · 第 {depth} 层"," · Level {depth}"],
  dependenciesTitle:["直接依赖清单（{count}）","Direct dependencies ({count})"],
  indexIssues:["索引提示（{count}）","Index notices ({count})"],
  kindExampleCompact:["例","Example"],
  noCrossEdges:["这篇论文尚未记录已核实的跨论文关系；不会从相同标签自动补边。","No verified cross-paper connections are recorded for this paper. Shared tags do not create edges."],
  paperMissing:["找不到此论文的定理标注：{paper}","No annotated nodes found for paper: {paper}"],
  paperCap:["全篇视图的原型上限为 150 节点；可继续通过分节或单定理查看。","Paper view supports up to 150 nodes. Use a section or a focused node to browse further."],
  noteGraph:["当前笔记关系图谱","Current note graph"],
  noteMissing:["这篇笔记没有有效的节点标注；普通 Wiki 链接不会生成节点。","This note has no valid node annotations. Ordinary wiki links do not create nodes."],
  noteCap:["当前笔记超过 150 个节点。请从单个节点打开关系图谱。","This note exceeds the 150-node overview limit. Open the graph from a single node instead."],
  noteOverviewHelp:["总图只显示当前笔记；聚焦后可沿已标注关系查看其他笔记。","The overview is limited to this note. Focus a node to follow annotated connections into other notes."],
  noteViewFail:["无法显示当前笔记关系图：","Could not display the current note graph: "],
  backNote:["返回当前笔记图谱","Back to note graph"],
  neighborhoodGraph:["笔记邻域图","Note neighborhood"],
  neighborhoodHelp:["只显示中心笔记或节点的一跳关系。","Shows only one hop from the centered note or node."],
  neighborhoodWikiHelp:["点线仅表示普通 Wiki 链接，不参与证明依赖。","Dotted lines are ordinary wiki links, not proof dependencies."],
  neighborhoodWiki:["普通 Wiki 链接","Ordinary wiki link"],
  neighborhoodShowWiki:["显示普通 Wiki 链接","Show ordinary wiki links"],
  neighborhoodHideWiki:["隐藏普通 Wiki 链接","Hide ordinary wiki links"],
  neighborhoodBack:["返回上一个中心","Back to previous center"],
  neighborhoodOpen:["打开中心原文","Open centered source"],
  neighborhoodCapped:["邻域已截断：最多显示 30 个节点；还有节点或连线未展开。","Neighborhood truncated: up to 30 nodes are shown; some nodes or links were omitted."],
  neighborhoodEmpty:["尚无可显示的一跳关系。可选择显示普通 Wiki 链接。","No one-hop connections to display. You can turn on ordinary wiki links."],
  neighborhoodMissing:["中心笔记或节点已不可用。","The centered note or node is no longer available."],
  neighborhoodNativeSource:["这是普通 Wiki 链接的位置，不是证明节点。","This is an ordinary wiki-link destination, not a proof node."],
  overviewConfig:["请填 paper:，值为原笔记的 paper_id。","Set paper: to the paper_id in your source notes."],
  overviewHint:["单击看正文，双击切换中心。","Click to read the source. Double-click to focus the node."],
  overviewAria:["节点关系总图；依赖箭头从前置指向结果","Node graph overview; dependency arrows point from prerequisite to result"],
  backCross:["返回跨论文图","Back to cross-paper graph"],
  backPaper:["返回全篇图","Back to paper graph"],
  spacing:["节点间距","Node spacing"],
  arrange:["一键整理","Tidy layout"],
  arrangeHelp:["按分组摆开当前可见节点，不改变缩放与正文","Rearrange visible nodes by group without changing zoom or source text."],
  undoArrange:["撤销整理","Undo tidy layout"],
  undoArrangeHelp:["撤回上一次整理；拖动节点、改变间距或切换节点筛选会清除记录","Undo the last arrangement. Dragging nodes, changing spacing or filtering clears the undo history."],
  resetView:["重置视图","Reset view"],
  hideAux:["隐藏辅助线","Hide auxiliary edges"],
  showAux:["显示辅助线","Show auxiliary edges"],
  reread:["重新读取标注","Reload annotations"],
  overviewError:["无法显示全篇关系图：","Could not display the paper graph: "],
  allLabels:["显示全部标签","Show all labels"],
  zoomLabels:["按缩放显示标签","Show labels by zoom level"],
  crossHelp:["按论文分组；强调色连线跨论文","Nodes are grouped by paper. Accent edges connect papers."],
  hubHelp:["圆点越大，本图中直接使用它的结果越多","Larger nodes have more direct dependents in this graph."],
  paperGroupAria:["论文分组（从左到右）","Paper groups (left to right)"],
  spacingLabel:["节点间距 {percent}%","Node spacing {percent}%"],
  crossDropped:["另有 {count} 条跨论文边超出当前范围。","Cross-paper edges outside this view: {count}."],
  outsideTargets:["另有 {count} 个本篇之外或未定位的目标，未画入此图。","Targets omitted because they are unresolved or outside this paper: {count}."],
  overviewActive:["{label} · 直接依赖 {prerequisites} 个前置 · 被 {inbound} 个结果直接使用","{label} · Direct prerequisites: {prerequisites} · Direct dependents: {inbound}"],
  overviewSummary:["{visibleNodes}/{nodes} 个节点 · {edges} 条连线。{hint}","Nodes: {visibleNodes}/{nodes} · Edges: {edges}. {hint}"],
  overviewMouseHelp:["单击看正文，双击切换中心；拖空白平移，滚轮、双指或 ＋／− 缩放。","Click to read or double-click to focus. Drag empty space to pan. Scroll, pinch or use +/− to zoom."],
  overviewNothingVisible:["点上方的「显示全部类型」恢复。","Select Show all types to restore the view."],
  overviewNodeTooltip:["{label} · 被 {count} 个结果直接使用","{label} · Direct dependents: {count}"],
  paperGraph:["论文关系图谱","Paper graph"],
  viewSingle:["查看单篇","Show single paper"],
  viewCross:["查看跨论文关联","Show cross-paper connections"],
  paperViewFail:["无法显示论文关系图：","Could not display the paper graph: "],
  quickHeader:["查看论文关系图","Preview paper graph"],
  quickLoading:["正在读取定理标注…","Reading node annotations…"],
  noPaperIds:["这个库里还没有带 paper_id 的定理标注。","No annotated nodes with paper_id were found in this vault."],
  paperName:["论文","Paper"],
  quickCross:["查看跨论文关系","Show cross-paper graph"],
  openInTab:["在标签页打开","Open in tab"],
  paperOpenFail:["无法打开论文图谱：","Could not open the paper graph: "],
  quickReadFail:["无法读取图谱：","Could not read the graph: "],
  quickSingle:["返回单篇论文","Back to single paper"],
  quickDisplayFail:["无法显示图谱：","Could not display the graph: "],
  nodeCountSuffix:[" · {count} 个结果"," · Nodes: {count}"],
  mathPreset:["数学预设","Math preset"],
  mathPresetHelp:["为未自定义的依赖和示例添加数学名称，不改变类型识别、颜色或已有设置。","Use math terminology for dependencies and examples without changing type detection, colors, or custom names."],
  mathPresetApply:["应用","Apply"],
  mathPresetApplied:["已应用数学默认名称，保留已有自定义名称。","Math defaults applied. Existing custom names were kept."],
  mathHeadingDetection:["按标题识别数学类型","Recognize math types from headings"],
  mathHeadingHelp:["仅在未填 kind 时，根据标题识别定理、引理等。与数学预设独立。","Recognize headings such as Theorem and Lemma only when kind is missing. Independent of the Math preset."],
  graphSettingsSaveFail:["无法保存图谱设置：","Could not save graph settings: "],
  nodeTypes:["节点类型","Node types"],
  kindHelp:["为 kind 设置名称和颜色；不修改笔记。","Set names and colors for kind without editing notes."],
  manageKinds:["管理类型","Manage types"],
  relationNames:["关系名称","Connection names"],
  relationNamesHelp:["仅修改显示名称，不改变方向、推导或关联类型。","Rename connections without changing their direction, traversal or type."],
  editNames:["编辑名称","Edit names"],
  graphPreview:["图谱预览","Graph preview"],
  previewHelp:["预览当前笔记或论文。已打开的图可重新打开以应用显示设置。","Preview the current note or paper. Reopen a graph to apply display settings."],
  previewButton:["查看关系图","Preview graph"],
  previewFail:["无法打开预览：","Could not open the preview: "],
  nodeKindSyntax:["在节点的标注块填写 kind: 类型键。已有类型键不能改名；删除显示设置不会修改笔记。","Write kind: followed by the type key in a node block. Existing keys cannot be renamed. Removing a display override does not change notes."],
  customTypes:["自定义类型","Custom types"],
  addType:["添加类型","Add type"],
  edit:["编辑","Edit"],
  editType:["编辑类型","Edit type"],
  typeKey:["类型键","Type key"],
  keyFormat:["最多 32 字符，以小写字母开头，只允许小写字母、数字和连字符。","Up to 32 characters. Start with a lowercase letter; use only lowercase letters, digits or hyphens."],
  displayName:["显示名称","Display name"],
  procedure:["流程","Procedure"],
  color:["颜色","Color"],
  colorFormat:["使用六位十六进制颜色，如 #3b82f6。","Use a six-digit hex color, such as #3b82f6."],
  save:["保存","Save"],
  invalidKey:["请填写有效且未保留的类型键。","Enter a valid type key that is not reserved."],
  invalidName:["请输入 1–40 字符的显示名称。","Enter a display name of 1–40 characters."],
  invalidColor:["颜色须为 # 加六位十六进制数字。","Enter # followed by six hexadecimal digits."],
  existingKey:["类型键已存在，请编辑原类型。","This key already exists. Edit the existing type."],
  restoreDefault:["恢复默认","Restore default"],
  removeDisplay:["移除显示规则","Remove display override"],
  kindCap:["自定义类型已达到 {count} 个。","The limit of {count} custom types has been reached."],
  nameHelp:["清空一个名称可恢复通用默认名称。名称不会改变笔记字段或遍历规则。","Clear a name to restore its standard default. Labels do not change note fields or graph traversal."],
  proofField:["depends_on（依赖）","depends_on (dependency)"],
  relatedField:["related_to（普通关联）","related_to (related)"],
  invalidRelationName:["显示名称须为 1–40 字符。","Display names must have 1–40 characters."],
  chooseNode:["选择一个节点预览","Choose a node to preview"],
  choosePaper:["选择一篇已有定理标注的论文","Choose a paper with annotated nodes"],
  settingsReadFail:["无法读取图谱设置，已使用默认值。","Could not read graph settings. Defaults are in use."],
  apiFail:["无法开放图谱查询接口：","Could not register the graph query API: "],
  noPaperIdsPicker:["这个库还没有带 paper_id 的定理标注。","No annotated nodes with paper_id were found in this vault."],
  openPaper:["打开当前论文关系图谱","Open current paper graph"],
  openNote:["打开当前笔记关系图谱","Open current note graph"],
  openNeighborhood:["打开笔记邻域图","Open note neighborhood"],
  openNoteFirst:["请先打开一篇 Markdown 笔记。","Open a Markdown note first."],
  openCross:["打开跨论文关系图谱","Open cross-paper graph"],
  openCrossFail:["无法打开跨论文关系图谱：","Could not open the cross-paper graph: "],
  ribbon:["打开论文关系图谱","Open paper graph"],
  nodeEntry:["查看定理关系 · {id}","View node graph · {id}"],
  nodeOpenFail:["无法打开依赖图：","Could not open the node graph: "],
  noIndexedNodes:["尚未索引到有效节点。","No valid nodes have been indexed yet."],
  addRelationship:["添加关系","Add graph relationship"],
  registerWikiDependency:["将光标处双链登记为直接依赖","Register wiki link at cursor as direct dependency"],
  insertNodeTemplate:["插入节点模板","Insert graph node template"],
  templateHeading:["请把光标放在普通 Markdown 标题（#）或它的小节里。","Put the cursor on an ATX heading (#) or in its section."],
  templateSelection:["请取消选中文字或多光标，再插入节点模板。","Clear the selection or extra cursors before inserting a node template."],
  templateUnsafe:["请把光标移到标题或普通正文，避开属性、代码、公式和链接。","Move the cursor to a heading or ordinary text, outside frontmatter, code, math or links."],
  templateExists:["这个小节已有节点标注，未覆盖。要连接节点，请用「添加关系」。","This section already has a node block and was not changed. Use “Add graph relationship” to connect nodes."],
  templateHelp:["标注会插在「{heading}」下。标题可改；节点 ID 插入后请保持不变。","The block goes under “{heading}”. You can rename the title; keep the node ID fixed after insertion."],
  templateId:["节点 ID","Node ID"],
  templateIdHelp:["以英文字母开头，只用英文字母、数字、点、下划线或连字符。","Start with a letter. Use only ASCII letters, digits, dots, underscores or hyphens."],
  templateTitle:["显示标题","Display title"],
  templateTitleHelp:["可编辑；留空使用当前标题。","Editable. Leave blank to use the current heading."],
  templateKind:["节点类型","Node type"],
  templateRemark:["备注（可选）","Remark (optional)"],
  templateRemarkHelp:["一行补充说明或原文位置。不影响连线。","A single line of context or a source locator. Does not create connections."],
  templateKindNone:["不指定","Not specified"],
  templateKindHelp:["可选。不指定就不写入 kind。","Optional. If left unspecified, kind is omitted."],
  templateKindChanged:["所选节点类型已变更或移除。请重新打开模板选择。","The selected node type changed or was removed. Reopen the template to choose again."],
  templateTitleInvalid:["标题须为一行纯文本，不可包含换行或控制字符。","The title must fit on one line without control characters."],
  templateIdUsed:["节点 ID {id} 已使用，请换一个。","Node ID {id} is already in use. Choose another."],
  templateIndex:["暂时无法核实 ID 是否唯一，未修改。请稍后重试。","Could not verify that the ID is unique. Nothing was changed. Try again shortly."],
  templateFieldsChanged:["输入已变更。请再次点击插入。","The fields changed. Click Insert again."],
  templateInsert:["插入","Insert"],
  templateDone:["已插入节点 {id}。","Inserted node {id}."],
  templateFailed:["未能插入节点模板：{message}","Could not insert the node template: {message}"],
  authorEditNote:["请在 Markdown 笔记的编辑视图里运行此命令。","Run this command in the editing view of a Markdown note."],
  authorSelection:["请取消选中文字或多光标，把光标放在要插入链接的正文处。","Clear the selection or extra cursors, then put the cursor where the link should go."],
  authorUnsafeCursor:["请把光标放到普通正文中，不要放在标题、属性、代码或已有链接里。","Put the cursor in ordinary body text, not in a heading, frontmatter, code or existing link."],
  authorNoNode:["这个小节及其上级没有 math-dependency 节点。请先在来源标题下添加一个标注块。","This heading and its parents have no math-dependency node. Add a node block under the source heading first."],
  authorAmbiguous:["来源或目标的标题／标注不唯一。请改用有唯一标题和节点 ID 的小节。","The source or target heading or node is ambiguous. Use a section with a unique heading and node ID."],
  authorMalformed:["这处节点标注不完整或格式有误，未修改。","This node block is incomplete or invalid. Nothing was changed."],
  authorChooseKind:["选择要添加的关系","Choose a relationship to add"],
  authorDependency:["直接依赖（实线）","Direct dependency (solid)"],
  authorReference:["普通引用（虚线）","Reference (dashed)"],
  authorChooseTarget:["搜索并选择目标节点","Search for a target node"],
  authorNoTargets:["索引中没有其他带标题的可选节点。","No other indexed nodes with headings are available."],
  authorChanged:["笔记、光标或当前标签页变了，未修改。请重新运行命令。","The note, cursor or active tab changed. Nothing was changed. Run the command again."],
  authorTargetChanged:["目标已变化、不可定位，或其标题不适合生成 Wiki 链接。未修改。","The target changed, could not be resolved, or has a heading unsuitable for a wiki link. Nothing was changed."],
  authorOpposing:["这两个节点已有另一类关系，已保留原关系，未修改。","These nodes already have a different relationship. The existing relationship was left unchanged."],
  authorDuplicate:["这条关系已经存在，没有重复添加。","This relationship already exists. No duplicate was added."],
  authorDone:["已添加关系及正文链接。","Added the relationship and its link."],
  authorEdgeOnly:["已添加关系，保留原有正文链接。","Added the relationship and kept the existing link."],
  authorWikiCaret:["请把光标放在正文已有的普通 Wiki 双链内；如果刚编辑过链接，请等 Obsidian 更新后重试。","Put the cursor inside an existing wiki link in the body. If you just edited the link, wait for Obsidian to update it and try again."],
  authorWikiUnsafe:["请使用普通正文中的双链，不要在标题、属性、代码、公式、注释或引用块中登记。","Use a wiki link in ordinary body text, not in a heading, frontmatter, code, math, comment, or block quote."],
  authorWikiTarget:["双链没有指向唯一可确认的图谱节点，或指向来源自身。未修改。","The wiki link does not resolve to one verified graph node, or points to the source itself. Nothing was changed."],
  authorFailed:["未能添加关系：{message}","Could not add the relationship: {message}"],
  indexReadFail:["无法读取：{path}","Could not read: {path}"]
});
function graphText(settings,key,values={}){
  const pair=Object.hasOwn(GRAPH_MESSAGES,key)?GRAPH_MESSAGES[key]:null;
  const message=pair?.[settings?.language==="en"?1:0]??key;
  return message.replace(/\{([a-zA-Z]+)\}/g,(match,name)=>Object.hasOwn(values,name)?String(values[name]??""):match);
}
function graphTranslator(settings){return (key,values)=>graphText(settings,key,values);}
const GRAPH_KIND_KEY=/^[a-z][a-z0-9-]{0,31}$/;
const GRAPH_COLOR=/^#[0-9a-f]{6}$/i;
const MATH_RELATION_LABELS=Object.freeze({proof:"proofMath",example:"exampleMath"});
const STANDARD_RELATION_LABELS=Object.freeze({proof:"proofGeneral",example:"exampleGeneral"});
const GRAPH_BUILTIN_KINDS=Object.freeze({
  theorem:{labelKey:"kindTheorem",color:"#3b82f6"},lemma:{labelKey:"kindLemma",color:"#8b5cf6"},
  proposition:{labelKey:"kindProposition",color:"#0891b2"},corollary:{labelKey:"kindCorollary",color:"#21a166"},
  definition:{labelKey:"kindDefinition",color:"#c88a14"},example:{labelKey:"kindExample",color:"#eb6934"},
  remark:{labelKey:"kindRemark",color:"#788396"},unknown:{labelKey:"kindUnknown",color:"#9aa3ad"}
});
const GRAPH_RELATION_KEYS=Object.freeze(["proof","related","method","note","example"]);
const GRAPH_CUSTOM_KIND_LIMIT=64;
function graphHasControls(text,includeLineSeparators=false){
  for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i);
    if(code<32||code===127||(includeLineSeparators&&(code===0x2028||code===0x2029)))return true;
  }
  return false;
}
function graphLabel(value){
  if(typeof value!=="string")return "";
  const s=value.trim();
  return s&&[...s].length<=40&&!graphHasControls(s)?s:"";
}
function recognizesMathHeadings(settings){
  return typeof settings?.inferMathHeadings==="boolean"?settings.inferMathHeadings:settings?.preset==="math";
}
function normalizeGraphSettings(raw){
  const nodeKinds=Object.create(null),relationshipLabels=Object.create(null);
  const rawKinds=raw?.nodeKinds;
  if(rawKinds&&typeof rawKinds==="object"&&!Array.isArray(rawKinds)){
    let customCount=0;
    for(const [key,item] of Object.entries(rawKinds)){
      const label=graphLabel(item?.label), color=typeof item?.color==="string"?item.color.trim().toLowerCase():"";
      if(!GRAPH_KIND_KEY.test(key)||key==="unknown"||!label||!GRAPH_COLOR.test(color))continue;
      if(!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)&&customCount++>=GRAPH_CUSTOM_KIND_LIMIT)continue;
      nodeKinds[key]={label,color};
    }
  }
  for(const key of GRAPH_RELATION_KEYS){
    const label=graphLabel(raw?.relationshipLabels?.[key]);
    if(label)relationshipLabels[key]=label;
  }
  const language=raw?.language==="en"?"en":"zh-CN";
  const defaults=Array.isArray(raw?.mathRelationLabels)?raw.mathRelationLabels:raw?.preset==="math"?Object.keys(MATH_RELATION_LABELS):[];
  const mathRelationLabels=Object.keys(MATH_RELATION_LABELS).filter(key=>defaults.includes(key)&&!Object.hasOwn(relationshipLabels,key));
  return {language,inferMathHeadings:recognizesMathHeadings(raw),nodeKinds,relationshipLabels,mathRelationLabels};
}
function applyMathPreset(settings){
  return normalizeGraphSettings({...settings,mathRelationLabels:Object.keys(MATH_RELATION_LABELS)});
}
function nodeKindInfo(kind,settings){
  const key=GRAPH_KIND_KEY.test(kind||"")?kind:"unknown";
  if(settings?.nodeKinds&&Object.hasOwn(settings.nodeKinds,key))return settings.nodeKinds[key];
  if(Object.hasOwn(GRAPH_BUILTIN_KINDS,key)){
    const builtin=GRAPH_BUILTIN_KINDS[key];
    return {label:graphText(settings,builtin.labelKey),color:builtin.color};
  }
  return {label:key,color:GRAPH_BUILTIN_KINDS.unknown.color};
}
function standardRelationshipLabel(kind,settings){
  const key=Object.hasOwn(STANDARD_RELATION_LABELS,kind)?STANDARD_RELATION_LABELS[kind]:kind==="method"?"method":kind==="note"?"note":"related";
  return graphText(settings,key);
}
function relationshipLabel(kind,settings){
  if(settings?.relationshipLabels&&Object.hasOwn(settings.relationshipLabels,kind))return settings.relationshipLabels[kind];
  const math=Array.isArray(settings?.mathRelationLabels)?settings.mathRelationLabels.includes(kind):settings?.preset==="math";
  if(math&&Object.hasOwn(MATH_RELATION_LABELS,kind))return graphText(settings,MATH_RELATION_LABELS[kind]);
  return standardRelationshipLabel(kind,settings);
}
function parseFields(text,settings) {
  const tr=graphTranslator(settings);
  const data = Object.create(null);
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    // Older notes are read in place; their two old fields are folded into the remark below.
    const m = /^(id|title|kind|depends_on|related_to|tags|remark|source|evidence)\s*:\s*(.*?)\s*$/.exec(line);
    if (!m) throw Error(tr("fieldsAllowed"));
    if (Object.hasOwn(data,m[1])) throw Error(tr("fieldDuplicate",{field:m[1]}));
    data[m[1]] = m[2];
  }
  if (!ID.test(data.id || "")) throw Error(tr("idRequired"));
  if (data.kind&&!GRAPH_KIND_KEY.test(data.kind)) throw Error(tr("kindInvalid"));
  const raw = (data.depends_on || "").replace(/^\[(.*)\]$/, "$1");
  const deps = [...new Set(raw.split(",").map(s=>s.trim()).filter(Boolean))];
  if (deps.some(id=>!ID.test(id))) throw Error(tr("depsInvalid"));
  const tags = [...new Set((data.tags || "").replace(/^\[(.*)\]$/, "$1").split(",").map(s=>s.trim()).filter(Boolean))];
  const related=[];
  const relText=(data.related_to||"").replace(/^\[(.*)\]$/, "$1");
  for(const term of relText.split(",").map(x=>x.trim()).filter(Boolean)){
    const m=/^([A-Za-z][A-Za-z0-9._-]*)(?:@(related|method|note|example))?$/.exec(term);
    if(!m||deps.includes(m[1])||related.some(r=>r.id===m[1])) throw Error(tr("relatedInvalid"));
    related.push({id:m[1],kind:m[2]||"related"});
  }
  const remark=Object.hasOwn(data,"remark")?data.remark:[data.source,data.evidence].filter(Boolean).join(" · ");
  return {id:data.id,title:data.title || data.id,...(data.kind?{kind:copyIndexText(data.kind)}:{}),deps,related,tags,remark:copyIndexText(remark)};
}
// Copy indexed slices so V8 cannot keep the full Markdown string alive.
function copyIndexText(text){return text.split("").join("");}
function readPaperId(text){
  const front=/^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]||"";
  return copyIndexText(/^paper_id:\s*["']?([A-Za-z][A-Za-z0-9._-]*)["']?\s*$/m.exec(front)?.[1]||"");
}
function scan(text,path,settings) {
  // Missing the exact fence tag means there can be no indexed blocks or scan errors.
  if(!text.includes(TAG))return {nodes:[],errors:[]};
  const tr=graphTranslator(settings);
  const nodes=[],errors=[],paper=readPaperId(text);
  let heading="", fence=null;
  for (const [i,line] of text.split(/\r?\n/).entries()) {
    const m=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (m && m[1][0]===fence.char && m[1].length>=fence.len && !m[2].trim()) {
        if (fence.tag===TAG) {
          // A one-element join can return the original (sliced) line unchanged.
          const fields=fence.lines.length===1?copyIndexText(fence.lines[0]):fence.lines.join("\n");
          try { nodes.push({...parseFields(fields,settings),path,paper,heading:copyIndexText(fence.heading)}); }
          catch (e) { errors.push(tr("scanError",{path,line:fence.line,message:e.message})); }
        }
        fence=null;
      } else if (fence.tag===TAG) fence.lines.push(line);
      continue;
    }
    if (m) {
      fence={char:m[1][0],len:m[1].length,tag:m[2].trim(),heading,line:i+1,lines:[]};
    } else {
      const h=/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
      if (h) heading=h[1].trim();
    }
  }
  if (fence?.tag===TAG) errors.push(tr("unclosedFence",{path,line:fence.line}));
  return {nodes,errors};
}
function makeIndex(notes,settings,cached=false) {
  const tr=graphTranslator(settings);
  const nodes=new Map(), duplicates=new Set(), errors=[];
  for (const note of notes) {
    const text=note.text;
    const parsed=cached?note.parsed:typeof text==="object"&&text!==null?text:scan(text,note.path,settings);
    errors.push(...parsed.errors);
    for (const n of parsed.nodes) {
      if (nodes.has(n.id)) duplicates.add(n.id);
      else nodes.set(n.id,n);
    }
  }
  for (const id of duplicates) { nodes.delete(id); errors.push(tr("idDuplicate",{id})); }
  const tags=new Map(), usedBy=new Map(), papers=new Map(), crossByPaper=new Map(), relatedBy=new Map();
  // Node identity is final after duplicate removal; build reverse and cross indexes together.
  function bridge(n,id,aux,kind){
    const target=nodes.get(id);
    if(!target?.paper||target.paper===n.paper)return;
    const rel={source:n.id,target:target.id,aux,kind,bridge:true};
    let outgoing=crossByPaper.get(n.paper);
    if(!outgoing)crossByPaper.set(n.paper,outgoing=[]);
    outgoing.push(rel);
    let incoming=crossByPaper.get(target.paper);
    if(!incoming)crossByPaper.set(target.paper,incoming=[]);
    incoming.push(rel);
  }
  for(const n of nodes.values()) {
    if(n.paper){
      let group=papers.get(n.paper);
      if(!group)papers.set(n.paper,group=new Set());
      group.add(n.id);
    }
    for(const tag of n.tags){
      let group=tags.get(tag);
      if(!group)tags.set(tag,group=new Set());
      group.add(n.id);
    }
    for(const id of n.deps){
      let group=usedBy.get(id);
      if(!group)usedBy.set(id,group=new Set());
      group.add(n.id);
      if(n.paper)bridge(n,id,false);
    }
    for(const r of n.related){
      let group=relatedBy.get(r.id);
      if(!group)relatedBy.set(r.id,group=[]);
      group.push({source:n.id,target:r.id,kind:r.kind});
      if(n.paper)bridge(n,r.id,true,r.kind);
    }
  }
  return {nodes,duplicates,errors,tags,usedBy,papers,crossByPaper,relatedBy};
}
// An edited file can reuse the ordered reverse indexes if its exact graph contribution is unchanged.
function updateIndexMetadata(previous,changes) {
  const replacements=[];
  const same=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
  let remaining=128;
  for(const [before,after] of changes){
    if(!before||before.errors.length||after.errors.length||before.nodes.length!==after.nodes.length)return null;
    remaining-=after.nodes.length;
    if(remaining<0)return null;
    for(const [i,next] of after.nodes.entries()){
      const old=before.nodes[i];
      if(old.id!==next.id||old.paper!==next.paper||old.path!==next.path||
         !same(old.tags,next.tags)||!same(old.deps,next.deps)||old.related.length!==next.related.length||
         !old.related.every((r,j)=>r.id===next.related[j].id&&r.kind===next.related[j].kind))return null;
      if(old.heading!==next.heading||old.title!==next.title||old.kind!==next.kind||old.remark!==next.remark)
        replacements.push(next);
    }
  }
  if(!replacements.length)return {...previous};
  const nodes=new Map(previous.nodes);
  for(const next of replacements)nodes.set(next.id,next);
  return {...previous,nodes};
}
function subgraph(index,root,limit=Infinity,maxNodes=Infinity,relations="proof") {
  const depths=new Map([[root,0]]), edges=[], queue=[root];
  let capped=false;
  for (let i=0;i<queue.length;i++) {
    const id=queue[i], depth=depths.get(id);
    if (depth>=limit) continue;
    const node=index.nodes.get(id);
    const next=relations==="all"?[...(node?.deps||[]),...(node?.related||[]).map(r=>r.id)]:(node?.deps||[]);
    for (const dep of next) {
      if(!depths.has(dep)&&depths.size>=maxNodes){capped=true;continue;}
      edges.push([id,dep]);
      if (!depths.has(dep)) { depths.set(dep,depth+1); queue.push(dep); }
    }
  }
  const indeg=new Map([...depths].map(([id])=>[id,0])), out=new Map();
  for (const [a,b] of edges) {
    indeg.set(b,indeg.get(b)+1);
    if (!out.has(a)) out.set(a,[]);
    out.get(a).push(b);
  }
  const ready=[...indeg].filter(([,v])=>!v).map(([id])=>id);
  for (let i=0;i<ready.length;i++) for (const b of out.get(ready[i])||[]) {
    indeg.set(b,indeg.get(b)-1);
    if (!indeg.get(b)) ready.push(b);
  }
  return {depths,edges,capped,cyclic:ready.length!==depths.size};
}
const SVG="http://www.w3.org/2000/svg";
let diagramId=0;
function svg(parent,tag,attrs={},value) {
  const el=parent.ownerDocument.createElementNS(SVG,tag);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
  if (value!==undefined) el.textContent=value;
  parent.appendChild(el);
  return el;
}
function button(parent,label,fn) {
  const b=parent.createEl("button",{text:label});
  b.type="button";
  b.addEventListener("click",fn);
  return b;
}
function nodeKind(n,settings){
  if(n?.kind)return GRAPH_KIND_KEY.test(n.kind)?n.kind:"unknown";
  if(!recognizesMathHeadings(settings))return "unknown";
  const h=(n?.heading||"").trim(),t=(n?.title||"").trim();
  for(const text of [h,t]){
    const eng=/^(theorem|lemma|proposition|corollary|definition|example|remark)\b/i.exec(text);
    if(eng)return eng[1].toLowerCase();
    for(const [kind,alias] of [["theorem","定理"],["lemma","引理"],["proposition","命题"],["corollary","推论"],["definition","定义"],["example","例"],["remark","附注"],["remark","注"]]){
      if(text.startsWith(alias))return kind;
    }
  }
  return "unknown";
}
function connections(index,root,mode,limit=Infinity,max=31){
  if(mode==="before")return {...subgraph(index,root,limit,max),mode};
  const assoc=[
    ...(index.nodes.get(root)?.related||[]).map(v=>({source:root,target:v.id,kind:v.kind})),
    ...(index.relatedBy.get(root)||[])
  ].filter(e=>e.source!==e.target);
  const depths=new Map([[root,0]]), edges=[], edgeKeys=new Set();
  let capped=false;
  const add=(id,d)=>{
    if(depths.has(id)){if(depths.get(id)>d)depths.set(id,d);return true;}
    if(depths.size>=max){capped=true;return false;}
    depths.set(id,d);return true;
  };
  const directions=mode==="after"?["after"]:mode==="all"?["before","after"]:[];
  const todo=directions.map(dir=>({id:root,dir,d:0})), seen=new Map(directions.map(dir=>[dir,new Set([root])]));
  for(let i=0;i<todo.length;i++){
    const {id,dir,d}=todo[i];
    if(d>=limit)continue;
    const next=dir==="before"?(index.nodes.get(id)?.deps||[]):(index.usedBy.get(id)||[]);
    for(const other of next){
      if(seen.get(dir).has(other))continue;
      if(add(other,d+1)){seen.get(dir).add(other);todo.push({id:other,dir,d:d+1});}
    }
  }
  if(mode==="related"||mode==="all"){
    for(const e of assoc)add(e.source===root?e.target:e.source,1);
    for(const e of assoc){
      if(!depths.has(e.source)||!depths.has(e.target))continue;
      const unordered=e.kind==="related"||e.kind==="note";
      const pair=unordered?[e.source,e.target].sort():[e.source,e.target];
      const key=pair.join("|")+"|"+e.kind;
      if(edgeKeys.has(key))continue;edgeKeys.add(key);
      edges.push([e.source,e.target,e.kind]);
    }
  }
  const visibleBefore=seen.get("before"),visibleAfter=seen.get("after");
  const degree=new Map([...depths].map(([id])=>[id,0])), outgoing=new Map();
  for(const a of depths.keys()){
    for(const b of index.nodes.get(a)?.deps||[]){
      if(!(visibleBefore?.has(a)&&visibleBefore?.has(b))&&!(visibleAfter?.has(a)&&visibleAfter?.has(b)))continue;
      edges.push([a,b]);degree.set(b,degree.get(b)+1);
      if(!outgoing.has(a))outgoing.set(a,[]);outgoing.get(a).push(b);
    }
  }
  const ready=[...degree].filter(([,n])=>n===0).map(([id])=>id);
  for(let i=0;i<ready.length;i++)for(const b of outgoing.get(ready[i])||[]){
    degree.set(b,degree.get(b)-1);if(!degree.get(b))ready.push(b);
  }
  const lanes=new Map([...depths.keys()].map(id=>[id,visibleBefore?.has(id)?"before":visibleAfter?.has(id)?"after":"related"]));
  return {depths,edges,capped,cyclic:ready.length!==depths.size,mode,lanes};
}
function nodeLegend(el,filters,settings,types){
  const tr=graphTranslator(settings);
  const key=el.createDiv({cls:"mg-kind-legend"+(filters?" mg-kind-filters":"")});
  key.setAttribute("aria-label",filters?tr("kindFilter"):tr("kindLegend"));
  const actual=filters?.available||types||new Set();
  const ordered=[
    ...Object.keys(GRAPH_BUILTIN_KINDS).filter(k=>k!=="unknown"&&actual.has(k)),
    ...[...actual].filter(k=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,k)).sort(),
    ...(actual.has("unknown")?["unknown"]:[])
  ];
  const chips=new Map();
  for(const type of ordered){
    const info=nodeKindInfo(type,settings);
    const item=filters?button(key,"",()=>{filters.toggle(type);sync();}):key.createSpan();
    item.addClass("mg-kind-label","mg-kind-"+type);
    item.style.setProperty?.("--mg-kind",info.color);
    item.createSpan({cls:"mg-kind-swatch"});
    item.createSpan({text:info.label});
    if(filters){item.setAttribute("aria-label",info.label);chips.set(type,item);}
  }
  const showAll=filters?button(key,tr("showKinds"),()=>{filters.clear();sync();}):null;
  function sync(){
    if(!filters)return;
    let hidden=0;
    for(const [kind,chip] of chips){
      const visible=filters.visible(kind);
      chip.setAttribute("aria-pressed",String(visible));
      chip.classList.toggle("is-hidden-type",!visible);
      if(!visible)hidden++;
    }
    showAll.disabled=hidden===0;
  }
  sync();
}
const RELATION_LANES={root:"laneRoot",before:"laneBefore",after:"laneAfter",related:"laneRelated"};
function hasRelationArrow(kind){return kind!=="related"&&kind!=="note";}
function relationLegend(parent,cross=false,settings,overview=false){
  const tr=graphTranslator(settings);
  const key=parent.createDiv({cls:"mg-relation-legend"});
  key.setAttribute("aria-label",tr("lineLegend"));
  for(const [cls,caption] of [["proof",tr(overview?"lineOverviewProof":"lineSolid",{label:relationshipLabel('proof',settings)})],["aux",tr("lineAux")],...(cross?[["bridge",tr("lineCross")]]:[])]){
    const item=key.createSpan();
    item.createSpan({cls:"mg-relation-swatch "+cls});
    item.createSpan({text:caption});
  }
}
function shortGraphText(value,max){
  const chars=[...value];
  return chars.length>max?chars.slice(0,max-1).join("")+"…":value;
}
function localGeometry(graph,available,settings){
  const tr=graphTranslator(settings);
  const narrow=available<460, w=narrow?Math.min(240,Math.max(126,available-68)):166, h=48,dy=64;
  const positions=new Map(), captions=[], lanes={root:[],before:[],after:[],related:[]};
  for(const [id,depth] of graph.depths){
    const lane=depth===0?"root":graph.lanes?.get(id)||graph.mode;
    (lanes[lane]||lanes.related).push({id,depth});
  }
  const root=lanes.root[0]?.id;
  if(narrow){
    const width=Math.max(w+56,available),x=Math.round((width-w)/2);
    let y=12;
    for(const lane of ["root","before","after","related"]){
      if(!lanes[lane].length)continue;
      captions.push({x:x+w/2,y:y+12,text:tr(RELATION_LANES[lane])});
      y+=22;
      for(const {id} of lanes[lane].sort((a,b)=>a.depth-b.depth)){
        positions.set(id,{x,y});y+=dy;
      }
      y+=4;
    }
    return {narrow,w,h,width,height:y,positions,captions,root};
  }
  const columns=new Map();
  const put=(key,entry)=>{if(!columns.has(key))columns.set(key,[]);columns.get(key).push(entry);};
  for(const entry of lanes.root)put(0,entry);
  for(const entry of lanes.after)put(-entry.depth,entry);
  for(const entry of lanes.before)put(entry.depth,entry);
  const relatedColumn=Math.max(0,...columns.keys())+1;
  for(const entry of lanes.related)put(relatedColumn,entry);
  const keys=[...columns.keys()].sort((a,b)=>a-b);
  const left=keys[0]||0,right=keys[keys.length-1]||0,dx=208,pad=24;
  const width=Math.max(214,(right-left)*dx+w+pad*2);
  let height=106;
  const first=[...keys.filter(k=>k<0).slice(-1),0,...keys.filter(k=>k>0&&k!==relatedColumn).slice(0,1)];
  if(lanes.related.length)first.push(relatedColumn);
  for(const k of keys){
    const x=pad+(k-left)*dx,items=columns.get(k);
    height=Math.max(height,45+dy*items.length);
    if(first.includes(k)) captions.push({x:x+w/2,y:21,text:tr(RELATION_LANES[k===0?"root":k<0?"after":k===relatedColumn?"related":"before"])});
    items.forEach(({id},i)=>positions.set(id,{x,y:32+i*dy}));
  }
  return {narrow,w,h,width,height,positions,captions,root};
}
function selectDiagram(holder,id){
  for(const node of holder.querySelectorAll('[data-node-id]')){
    const active=node.getAttribute("data-node-id")===id;
    node.classList.toggle("is-selected",active);
    node.setAttribute("aria-pressed",String(active));
  }
  for(const edge of holder.querySelectorAll(".mg-edge")){
    const active=edge.getAttribute("data-from")===id||edge.getAttribute("data-to")===id;
    edge.classList.toggle("is-near",active);
    const marker=edge.getAttribute(active?"data-marker-active":"data-marker");
    if(marker)edge.setAttribute("marker-end",marker);
  }
}
function renderDiagram(container,index,graph,selected,onSelect,onFocus) {
  const settings=index.settings,tr=graphTranslator(settings);
  const available=Math.round(container.clientWidth||container.getBoundingClientRect().width||600);
  const {narrow,w,h,width,height,positions,captions,root}=localGeometry(graph,available,settings);
  const holder=container.createDiv({cls:"mg-graph"+(narrow?" mg-graph-vertical":"")});
  const pic=svg(holder,"svg",{width,height,...(narrow?{viewBox:"0 0 "+width+" "+height}:{}),"aria-label":tr("diagramAria",{label:relationshipLabel('proof',settings)}),"role":"group"});
  const markerId="mg-arrow-"+(++diagramId),defs=svg(pic,"defs");
  const markerFor=(id,cls)=>{
    const marker=svg(defs,"marker",{id,markerWidth:9,markerHeight:9,refX:8,refY:4,orient:"auto",markerUnits:"userSpaceOnUse"});
    svg(marker,"path",{d:"M 0 0 L 8 4 L 0 8 z",class:cls});
    return "url(#"+id+")";
  };
  const arrow=markerFor(markerId,"mg-arrow"),activeArrow=markerFor(markerId+"-active","mg-arrow active");
  for(const {x,y,text} of captions)svg(pic,"text",{x,y,"text-anchor":"middle",class:"mg-lane-label"},text);
  for (const [a,b,kind] of graph.edges) {
    const p=positions.get(a), q=positions.get(b), y=p.y+h/2, yy=q.y+h/2;
    let path;
    if(a===b) {
      path=`M ${p.x+w} ${y+6} C ${p.x+w+24} ${y+30}, ${p.x+w+24} ${y-30}, ${p.x+w+3} ${y-6}`;
    } else if(narrow||q.x===p.x) {
      const dir=yy>y?1:-1, x=dir>0?p.x+w:p.x, rail=x+dir*(13+Math.min(12,Math.abs(yy-y)/30));
      path=`M ${x} ${y} C ${rail} ${y}, ${rail} ${y}, ${rail} ${y+dir*12} L ${rail} ${yy-dir*12} C ${rail} ${yy}, ${rail} ${yy}, ${x+dir*3} ${yy}`;
    } else if(q.x>p.x) {
      const x=p.x+w,target=q.x-3,c=(x+target)/2;
      path=`M ${x} ${y} C ${c} ${y}, ${c} ${yy}, ${target} ${yy}`;
    } else {
      const x=p.x,target=q.x+w+3,c=(x+target)/2;
      path=`M ${x} ${y} C ${c} ${y}, ${c} ${yy}, ${target} ${yy}`;
    }
    const marker=hasRelationArrow(kind)?arrow:"none", highlighted=hasRelationArrow(kind)?activeArrow:"none";
    const edge=svg(pic,"path",{d:path,class:kind?"mg-edge mg-edge-aux":"mg-edge","data-from":a,"data-to":b,
      "data-marker":marker,"data-marker-active":highlighted,"marker-end":marker});
    svg(edge,"title",{},relationshipLabel(kind||"proof",settings));
  }
  for (const [id,p] of positions) {
    const node=index.nodes.get(id), title=node?.title||id,missing=!node,active=id===selected;
    const type=nodeKind(node,settings),info=nodeKindInfo(type,settings);
    const g=svg(pic,"g",{class:"mg-node mg-kind-"+type+(id===root?" mg-root":"")+(active?" is-selected":"")+(missing?" is-missing":""),role:"button",tabindex:"0","data-node-id":id,"aria-label":title,"aria-pressed":active});
    g.style.setProperty?.("--mg-kind",info.color);
    svg(g,"title",{},title+" · "+info.label);
    svg(g,"rect",{x:p.x,y:p.y,width:w,height:h,rx:8});
    svg(g,"circle",{cx:p.x+14,cy:p.y+15,r:4.8,class:"mg-kind-dot"});
    svg(g,"text",{x:p.x+25,y:p.y+19},shortGraphText(title,Math.max(8,Math.floor((w-32)/10.6))));
    svg(g,"text",{x:p.x+12,y:p.y+37,class:"mg-id"},shortGraphText(missing?id+tr("missingSuffix"):id,Math.max(14,Math.floor((w-24)/6.4))));
    let pointerType="";
    g.addEventListener("pointerdown",e=>{pointerType=e.pointerType;});
    g.addEventListener("click",e=>onSelect(id,e));
    g.addEventListener("dblclick",e=>{
      if(pointerType==="touch"||e.button!==0)return;
      e.preventDefault();onFocus(id,true);
    });
    g.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();if(e.shiftKey)onFocus(id,false);else onSelect(id);}
    });
  }
  selectDiagram(holder,selected);
  if(!narrow&&holder.clientWidth&&positions.has(root))
    holder.scrollLeft=Math.max(0,positions.get(root).x+(w-holder.clientWidth)/2);
  return holder;
}
function proofSection(text,heading){
  const rows=text.split(/\r?\n/),found=[];
  let fence=null;
  const trimHeading=s=>s.replace(/\s+#+\s*$/,"").trim().replace(/\s+/g," ");
  for(const [i,line] of rows.entries()){
    const s=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if(fence){
      if(s&&s[1][0]===fence.char&&s[1].length>=fence.length&&!s[2].trim())fence=null;
      continue;
    }
    if(s){fence={char:s[1][0],length:s[1].length};continue;}
    const h=/^ {0,3}(#{1,6})\s+(.+)$/.exec(line);
    if(h)found.push({line:i,level:h[1].length,heading:trimHeading(h[2])});
  }
  const wanted=found.filter(x=>x.heading===trimHeading(heading||""));
  if(wanted.length!==1)return null;
  const target=wanted[0], end=found.find(x=>x.line>target.line&&x.level<=target.level)?.line??rows.length;
  return rows.slice(target.line+1,end).join("\n")
    .replace(/^ {0,3}(?:`{3,}|~{3,})math-(?:dependency|overview)[ \t]*\n[\s\S]*?^ {0,3}(?:`{3,}|~{3,})[ \t]*(?:\n|$)/gm,"")
    .trim();
}
class SourceReader{
  constructor(app,parent,settings){
    this.tr=graphTranslator(settings);
    this.app=app;this.rev=0;this.child=null;this.disposed=false;
    this.panel=parent.createEl("section",{cls:"mg-source-reader"});
    this.panel.setAttribute("role","region");
    this.panel.setAttribute("aria-label",this.tr("readerAria"));
    this.header=this.panel.createDiv({cls:"mg-reader-head"});
    this.body=this.panel.createDiv({cls:"mg-reader-body"});
    this.clear();
  }
  releaseChild(){
    const child=this.child;
    this.child=null;
    try{child?.unload();}
    catch(e){console.error(this.tr("readerCleanup"),e);}
  }
  cancel(){const gen=++this.rev;this.releaseChild();return gen;}
  dispose(){this.disposed=true;this.cancel();}
  clear(){
    if(this.disposed)return;
    const gen=this.cancel();
    if(gen!==this.rev)return;
    this.header.empty();this.body.empty();
    this.header.createEl("strong",{text:this.tr("readerTitle")});
    this.body.createEl("p",{text:this.tr("readerHint")});
  }
  async show(n){
    if(this.disposed)return;
    const gen=this.cancel();
    if(gen!==this.rev)return;
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    const title=n?.title||n?.label||n?.heading||this.tr("readerTitle");
    this.header.createEl("strong",{text:title===n?.heading?graphHeadingDisplay(title):title});
    if(n?.neighborhoodSource){
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      actions.createSpan({text:n.path+n.subpath});
      button(actions,this.tr("readerOpen"),async()=>{
        try{await this.app.workspace.openLinkText(n.path+n.subpath,n.path,true);}
        catch(e){if(gen===this.rev)new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
      });
      this.body.createEl("p",{text:this.tr("neighborhoodNativeSource")});
      return;
    }
    if(!n?.path||!n.heading){this.body.createEl("p",{text:this.tr("readerHeadingMissing")});return;}
    const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
    if(n.remark)this.header.createEl("p",{text:this.tr("remarkPrefix")+n.remark});
    button(actions,this.tr("readerOpen"),async()=>{
      try{
        let heading=n.heading;
        if(graphHeadingDisplay(heading)!==heading||graphHeadingHasMath(heading)){
          const file=this.app.vault.getAbstractFileByPath(n.path);
          if(file?.extension!=="md")throw Error(this.tr("readerFileGone"));
          const mtime=file.stat?.mtime,text=await this.app.vault.cachedRead(file);
          if(gen!==this.rev)return;
          const match=file.path===n.path&&file.stat?.mtime===mtime&&graphAuthorTarget(text,n.path,n);
          heading=match&&graphAuthorAnchor(this.app,file,match);
          if(!heading)throw Error(this.tr("readerHeadingGone")+n.heading);
        }
        if(gen===this.rev)await this.app.workspace.openLinkText(n.path+"#"+heading,n.path,true);
      }catch(e){if(gen===this.rev)new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
    });
    const pending=this.body.createEl("p",{text:this.tr("readerLoading")});
    try{
      const file=this.app.vault.getAbstractFileByPath(n.path);
      if(!file||!file.path?.endsWith(".md"))throw Error(this.tr("readerFileGone"));
      const text=await this.app.vault.cachedRead(file);
      if(gen!==this.rev)return;
      const body=proofSection(text,n.heading);
      if(body===null)throw Error(this.tr("readerHeadingGone")+n.heading);
      pending.remove();
      if(!body){this.body.createEl("p",{text:this.tr("readerEmpty")});return;}
      const renderEl=this.body.createDiv({cls:"markdown-preview-view mg-rendered-excerpt"});
      if(!MarkdownRenderer){renderEl.createEl("pre",{text:body});return;}
      const comp=new MarkdownRenderChild(renderEl);
      this.child=comp;comp.load();
      if(gen!==this.rev)return;
      await MarkdownRenderer.render(this.app,body,renderEl,n.path,comp);
    }catch(e){
      if(gen!==this.rev)return;
      this.releaseChild();
      if(gen!==this.rev)return;
      this.body.empty();
      this.body.createEl("p",{text:this.tr("readerFail")+(e?.message??String(e)),cls:"mg-warning"});
    }
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
}
function readerSplit(parent){
  const shell=parent.createDiv({cls:"mg-reader-shell"});
  const split=shell.createDiv({cls:"mg-reader-split"});
  const graph=split.createDiv({cls:"mg-reader-graph"});
  return {shell,graph,split};
}

const MAX_FOCUS_HISTORY=50;
class NodeGraphSurface {
  constructor(app,index,root,contentEl,onExit=null,exitLabel) {
    this.app=app;this.index=index;this.root=root;this.contentEl=contentEl;
    this.selected=root;this.limit=Infinity;this.mode="before";this.previous=[];
    this.onExit=onExit;this.exitLabel=exitLabel;this.reader=null;this.holder=null;
  }
  draw(restore=null) {
    this.clickOrigin=null;this.holder=null;
    const content=this.contentEl;
    this.reader?.dispose();
    content.empty();
    const settings=this.index.settings,tr=graphTranslator(settings),root=this.index.nodes.get(this.root);
    content.createEl("h2",{text:tr("focusHeader",{title:root?.title||this.root})});
    const controls=content.createDiv({cls:"mg-controls"});
    for(const [mode,label] of [["before",tr("before")],["after",tr("after")],["related",tr("relatedTab")],["all",tr("all")]]){
      const b=button(controls,label,()=>{this.mode=mode;this.draw();});
      b.setAttribute("aria-pressed",String(this.mode===mode));
    }
    if(this.mode!=="related")for(const [caption,max] of [[tr("depth1"),1],[tr("depth2"),2],[tr("depthMax"),Infinity]]) {
      const b=button(controls,caption,()=>{ this.limit=max; this.selected=this.root; this.draw(); });
      b.setAttribute("aria-pressed",String(this.limit===max));
    }
    if(this.previous.length||this.onExit)
      button(controls,this.previous.length?tr("backFocus"):this.exitLabel||tr("backOverview"),()=>this.back());
    const g=connections(this.index,this.root,this.mode,this.limit,31);
    nodeLegend(content,null,settings,new Set([...g.depths.keys()].map(id=>nodeKind(this.index.nodes.get(id),settings))));
    relationLegend(content,false,settings);
    const relationNames=[...new Set(g.edges.map(e=>e[2]||"proof"))].map(kind=>relationshipLabel(kind,settings));
    content.createEl("p",{text:tr("localSummary",{nodes:g.depths.size,edges:g.edges.length,relations:relationNames.length?tr('relationsSummary',{names:relationNames.join(tr('sepList'))}):''})});
    if(this.mode==="related"&&g.edges.length===0)content.createEl("p",{text:tr("noAssociated")});
    if(g.capped) content.createEl("p",{text:tr("localCap")});
    if(g.cyclic) content.createEl("p",{text:tr("cycles"),cls:"mg-warning"});
    const {graph:graphCol,split}=readerSplit(content);
    const readerSpace=split.createDiv({cls:"mg-reader-side"});
    this.reader=new SourceReader(this.app,readerSpace,settings);
    const detail=readerSpace.createDiv({cls:"mg-detail"});
    const readingButton=button(controls,tr("readText"),()=>this.reader.scrollTo());
    readingButton.addClass("mg-scroll-to-reader");
    const show=(readTop=0)=>{
      detail.empty();
      const n=this.index.nodes.get(this.selected);
      detail.createEl("strong",{text:n?.title||this.selected});
      if(!n) {
        detail.createEl("p",{text:this.index.duplicates.has(this.selected)?tr("nodeDuplicate"):tr("nodeUnresolved"),cls:"mg-warning"});
        this.reader.clear();return;
      }
      if(n.tags.length) detail.createEl("p",{text:tr("tagsPrefix")+n.tags.join(" · ")});
      const back=this.index.usedBy.get(n.id);
      if(back?.size) detail.createEl("p",{text:tr("usedByPrefix")+[...back].join(tr("sepList"))});
      const actions=detail.createDiv({cls:"mg-controls"});
      if(n.id!==this.root) button(actions,tr("focusNode"),()=>this.focusNode(n.id));
      const reader=this.reader;
      void reader.show(n).then(()=>{if(this.reader===reader&&this.selected===n.id&&readTop)reader.body.scrollTop=readTop;});
    };
    const canvas=graphCol.createDiv();
    const select=(id,event)=>{
      if(event?.type==="click"&&event.detail===1){
        this.clickOrigin={id,selected:this.selected,readTop:this.reader.body.scrollTop};
      }else if(!event||event.detail===0)this.clickOrigin=null;
      this.selected=id; show();
      if(this.holder)selectDiagram(this.holder,id);
    };
    if(g.depths.size<=150 && g.edges.length<=400) {
      this.holder=renderDiagram(canvas,this.index,g,this.selected,select,(id,fromDouble)=>this.focusNode(id,fromDouble));
    } else {
      canvas.createEl("p",{text:tr("tooDense")});
      const ids=[...g.depths.keys()], list=canvas.createDiv(), nav=canvas.createDiv({cls:"mg-controls"});
      let page=0;
      const paginate=()=>{
        list.empty(); nav.empty();
        const size=40,pages=Math.ceil(ids.length/size);
        for(const id of ids.slice(page*size,(page+1)*size)){
          const n=this.index.nodes.get(id), row=list.createDiv({cls:"mg-controls"});
          button(row,(n?.title||id)+tr("depthSuffix",{depth:g.depths.get(id)}),()=>select(id));
        }
        if(page>0) button(nav,tr("previousPage"),()=>{page--;paginate();});
        nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextPage"),()=>{page++;paginate();});
      };
      paginate();
    }
    show(restore?.readTop);
    if((this.mode==="before"||this.mode==="all")&&root?.deps.length>30){
      const details=graphCol.createEl("details");
      details.createEl("summary",{text:tr("dependenciesTitle",{count:root.deps.length})});
      const group=details.createDiv(), nav=details.createDiv({cls:"mg-controls"});
      let page=0;
      const build=()=>{
        group.empty();nav.empty();
        const pages=Math.ceil(root.deps.length/20);
        for(const id of root.deps.slice(page*20,(page+1)*20)){
          const node=this.index.nodes.get(id);
          button(group.createDiv({cls:"mg-controls"}),node?.title||id,()=>select(id));
        }
        if(page>0) button(nav,tr("previousDependencies"),()=>{page--;build();});
        nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextDependencies"),()=>{page++;build();});
      };
      build();
    }
    if(this.index.errors.length) {
      const details=content.createEl("details");
      details.createEl("summary",{text:tr("indexIssues",{count:this.index.errors.length})});
      const ul=details.createEl("ul");
      for(const err of this.index.errors) ul.createEl("li",{text:err});
    }
    if(restore){
      if(this.holder){this.holder.scrollLeft=restore.left;this.holder.scrollTop=restore.top;}
      this.contentEl.scrollTop=restore.hostTop;
    }
  }
  focusNode(id,fromDouble=false){
    if(id===this.root||!this.index.nodes.has(id))return;
    const prior=fromDouble&&this.clickOrigin?.id===id?this.clickOrigin:null;
    const prev={root:this.root,limit:this.limit,mode:this.mode,selected:prior?.selected??this.selected,
      left:this.holder?.scrollLeft??0,top:this.holder?.scrollTop??0,hostTop:this.contentEl.scrollTop,
      readTop:prior?.readTop??this.reader?.body.scrollTop??0};
    this.previous.push(prev);
    if(this.previous.length>MAX_FOCUS_HISTORY)this.previous.shift();
    this.root=id;this.selected=id;this.contentEl.scrollTop=0;this.draw();
  }
  back(){
    const p=this.previous.pop();
    if(!p){this.onExit?.();return;}
    this.root=p.root;this.limit=p.limit;this.mode=p.mode;this.selected=p.selected;this.draw(p);
  }
  dispose(){this.reader?.dispose();this.reader=null;this.contentEl.empty();this.previous.length=0;}
}
class GraphModal extends Modal {
  constructor(app,index,root){super(app);this.index=index;this.root=root;}
  onOpen(){
    this.modalEl.addClass("mg-modal");
    this.surface=new NodeGraphSurface(this.app,this.index,this.root,this.contentEl);this.surface.draw();
  }
  onClose(){this.surface?.dispose();this.surface=null;}
}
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
    title:n.title,path:n.path,heading:n.heading,remark:n.remark,
    target:n.path+(n.heading?"#"+n.heading:"")};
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
function overviewFromIds(index,ids,reportOutside){
  const nodes=[...ids].map(id=>asOverviewNode(index.nodes.get(id),index.settings));
  const links=[],outside=new Set();
  for(const n of nodes){
    const item=index.nodes.get(n.id);
    for(const b of item.deps){
      if(ids.has(b))links.push({source:n.id,target:b,aux:false});
      else if(reportOutside)outside.add(b);
    }
    for(const b of item.related){
      if(ids.has(b.id))links.push({source:n.id,target:b.id,aux:true,kind:b.kind});
      else if(reportOutside)outside.add(b.id);
    }
  }
  return {nodes,links,outside:[...outside]};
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
const NEIGHBORHOOD_CAP=30, NEIGHBORHOOD_EDGE_CAP=180;
function neighborhoodName(path){return path.split("/").at(-1).replace(/\.md$/i,"");}
function neighborhoodKey(target){return target.id||"@"+JSON.stringify([target.path,target.subpath||""]);}
function neighborhoodHeadingKey(text){return graphAuthorHeadingKey(graphHeadingDisplay(text));}
function neighborhoodWikiAlias(ref){
  const original=ref.original,split=original.indexOf("|",2);
  if(split<0||!original.endsWith("]]"))return null;
  const written=original.slice(split+1,-2).trim();
  if(!written)return null;
  const cached=typeof ref.displayText==="string"?ref.displayText.trim():"",at=ref.position?.start;
  return {text:cached||written,line:at?.line??Infinity,col:at?.col??Infinity};
}
function neighborhoodNativeAnchor(meta,heading){
  const heads=meta?.headings, key=neighborhoodHeadingKey(heading);
  const matches=Array.isArray(heads)?heads.filter(h=>neighborhoodHeadingKey(h.heading)===key):[];
  if(matches.length!==1||typeof resolveSubpath!=="function")return null;
  const line=matches[0].position?.start?.line;
  const options=[graphHeadingDisplay(matches[0].heading),matches[0].heading];
  if(typeof stripHeadingForLink==="function")options.push(stripHeadingForLink(options[0]));
  if(typeof stripHeading==="function")options.push(stripHeading(options[0]));
  for(const text of options){
    const subpath="#"+text, result=resolveSubpath(meta,subpath);
    if(result?.type==="heading"&&result.current?.position?.start?.line===line)return {subpath,result};
  }
  return null;
}
function neighborhoodProjection(app,index,request){
  const metadata=app.metadataCache,vault=app.vault,{center,wiki}=request;
  const file=vault.getAbstractFileByPath(center.path);
  const sourceNode=center.id&&index.nodes.get(center.id);
  if(file?.extension!=="md"||center.id&&sourceNode?.path!==center.path)
    throw Error(graphText(index.settings,"neighborhoodMissing"));
  const local=path=>(request.localNodes(path)||[]).filter(n=>index.nodes.get(n.id)?.path===path);
  const centerMeta=wiki||center.subpath?(metadata.getFileCache?.(file)??{}):null;
  const section=center.subpath&&typeof resolveSubpath==="function"?resolveSubpath(centerMeta??{},center.subpath):null;
  if(center.subpath&&!section)throw Error(graphText(index.settings,"neighborhoodMissing"));
  const seeds=sourceNode?[sourceNode]:center.subpath?[]:local(center.path);
  const nodes=new Map(),links=[],seen=new Set();
  let capped=false,typedChecks=0;
  const firstCenter=sourceNode||null;
  const card=n=>({...asOverviewNode(n,index.settings),center:{path:n.path,id:n.id}});
  const native=(path,subpath="",name="",result=null,alias=null)=>{
    const label=alias?.text||name||(subpath?subpath.slice(1):neighborhoodName(path));
    return {
      id:neighborhoodKey({path,subpath:result?result.type+":"+result.start.line+":"+(result.start.col??0):subpath}),
      path,subpath,center:{path,subpath,alias},kind:"unknown",
      label,title:label,alias,section:"other",heading:name,neighborhoodSource:true
    };
  };
  const hub=firstCenter?card(firstCenter):native(center.path,center.subpath||"",
    section?.type==="heading"?graphHeadingDisplay(section.current.heading):"",section||null,center.alias);
  function add(node){
    const previous=nodes.get(node.id);
    if(previous){
      // Use the earliest explicit caption in source order, not cache enumeration order.
      const a=node.alias,b=previous.alias;
      if(node.id!==hub.id&&a&&(!b||a.line<b.line||a.line===b.line&&
        (a.col<b.col||a.col===b.col&&a.text<b.text))){
        previous.label=previous.title=a.text;previous.alias=a;
        previous.center={...previous.center,alias:a};
      }
      return true;
    }
    if(nodes.size===NEIGHBORHOOD_CAP){capped=true;return false;}
    nodes.set(node.id,node);return true;
  }
  function join(a,b,kind){
    if(a.id===b.id)return;
    const key=JSON.stringify([a.id,b.id,kind]);
    if(seen.has(key)){add(a);add(b);return;}
    const extra=Number(!nodes.has(a.id))+Number(!nodes.has(b.id));
    if(links.length===NEIGHBORHOOD_EDGE_CAP||nodes.size+extra>NEIGHBORHOOD_CAP){capped=true;return;}
    seen.add(key);add(a);add(b);
    links.push({source:a.id,target:b.id,kind,aux:kind!=="proof",bridge:kind!=="wiki"&&a.path!==b.path});
  }
  if(sourceNode||!seeds.length||wiki)add(hub);
  if(seeds.length>120)capped=true;
  const typed=seeds.slice(0,120), cards=new Map();
  const of=n=>{
    if(!cards.has(n.id))cards.set(n.id,card(n));
    return cards.get(n.id);
  };
  function typedEdge(a,b,kind,external){
    if(++typedChecks>4000){capped=true;return;}
    const source=index.nodes.get(a),target=index.nodes.get(b);
    if(source&&target&&(source.path!==target.path)===external)join(of(source),of(target),kind);
  }
  for(const external of [true,false]){
    for(const n of typed){
      if(typedChecks>=4000)break;
      for(const dep of n.deps){if(typedChecks>=4000){capped=true;break;}typedEdge(n.id,dep,"proof",external);}
      for(const user of index.usedBy.get(n.id)||[]){if(typedChecks>=4000){capped=true;break;}typedEdge(user,n.id,"proof",external);}
      for(const r of n.related){if(typedChecks>=4000){capped=true;break;}typedEdge(n.id,r.id,r.kind,external);}
      for(const r of index.relatedBy.get(n.id)||[]){if(typedChecks>=4000){capped=true;break;}typedEdge(r.source,n.id,r.kind,external);}
    }
  }
  if(typedChecks>=4000)capped=true;
  for(const n of typed)add(of(n));
  if(wiki&&centerMeta){
    let linkChecks=0;
    const metaByPath=new Map([[center.path,centerMeta]]), localByPath=new Map();
    const getMeta=f=>{
      if(!metaByPath.has(f.path))metaByPath.set(f.path,metadata.getFileCache?.(f));
      return metaByPath.get(f.path);
    };
    function matchesAnnotated(f,target){
      if(target?.type!=="heading")return null;
      const name=neighborhoodHeadingKey(target.current.heading);
      if(!localByPath.has(f.path))localByPath.set(f.path,local(f.path));
      const matches=localByPath.get(f.path).filter(n=>neighborhoodHeadingKey(n.heading)===name);
      const headingMatches=(getMeta(f)?.headings||[]).filter(h=>neighborhoodHeadingKey(h.heading)===name);
      return matches.length===1&&headingMatches.length===1?of(matches[0]):null;
    }
    const anchor=sourceNode?neighborhoodNativeAnchor(centerMeta,sourceNode.heading):null;
    const focused=sourceNode||center.subpath, resolved=sourceNode?anchor?.result:section;
    function wikiLink(ref,sourceFile){
      if(typeof ref.original!=="string"||!ref.original.startsWith("[[")||typeof ref.link!=="string")return null;
      const i=ref.link.indexOf("#");
      const parsed=typeof parseLinktext==="function"?parseLinktext(ref.link):{
        path:i<0?ref.link:ref.link.slice(0,i),subpath:i<0?"":ref.link.slice(i)
      };
      const dest=parsed.path?metadata.getFirstLinkpathDest?.(parsed.path,sourceFile.path):sourceFile;
      if(dest?.extension!=="md")return null;
      const alias=neighborhoodWikiAlias(ref);
      if(!parsed.subpath)return {dest,subpath:"",result:null,alias};
      const meta=getMeta(dest),result=meta&&typeof resolveSubpath==="function"?resolveSubpath(meta,parsed.subpath):null;
      return result?.type==="heading"||result?.type==="block"?{dest,subpath:parsed.subpath,result,alias}:null;
    }
    const toCard=({dest,subpath,result,alias},useAlias=false)=>matchesAnnotated(dest,result)||
      native(dest.path,subpath,result?.type==="heading"?graphHeadingDisplay(result.current.heading):"",result,useAlias?alias:null);
    function fromCard(source,ref){
      const meta=getMeta(source),line=ref.position?.start?.line;
      let nearest=null;
      for(const h of meta?.headings||[]){
        const at=h.position?.start?.line;
        if(Number.isInteger(at)&&at<=line&&(!nearest||at>nearest.position.start.line))nearest=h;
      }
      const anchor=nearest&&neighborhoodNativeAnchor(meta,nearest.heading);
      return anchor?toCard({dest:source,...anchor}):native(source.path);
    }
    if(!focused||resolved){
      for(const ref of centerMeta.links||[]){
        if(++linkChecks>1200){capped=true;break;}
        if(focused){
          const start=ref.position?.start;
          if(!start||start.line<resolved.start.line||resolved.end&&(start.line>resolved.end.line||
            start.line===resolved.end.line&&(start.col??0)>=(resolved.end.col??0)))continue;
        }
        const target=wikiLink(ref,file);
        if(target)join(hub,toCard(target,true),"wiki");
      }
      const sources=request.wikiIncoming(center.path);
      if(sources.length>120)capped=true;
      for(const path of sources.slice(0,120)){
        if(linkChecks>=1200)break;
        if(!focused&&path===center.path)continue;
        const from=vault.getAbstractFileByPath(path);
        if(from?.extension!=="md")continue;
        for(const ref of getMeta(from)?.links||[]){
          if(++linkChecks>1200){capped=true;break;}
          const target=wikiLink(ref,from);
          if(target?.dest.path!==center.path)continue;
          if(focused&&(!target.result||target.result.type!==resolved.type||target.result.start.line!==resolved.start.line))continue;
          join(fromCard(from,ref),focused?hub:toCard(target),"wiki");
        }
      }
      if(linkChecks>=1200)capped=true;
    }
  }
  return {nodes:[...nodes.values()],links,outside:[],capped,centerId:hub.id};
}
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
function createOverviewMotion({positions,incident,nodeVisible,edgeVisible,paint,win,isLive}){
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
    // Visit at most the 150 indexed positions, only when the pointer advances.
    for(const [id,p] of positions){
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
    else if(released)state=null;
  }
  return {
    move(id,origin){
      if(!enabled()){stop();return;}
      if(!state||state.id!==id)state=start(id,origin);
      state.pending=true;
      schedule();
    },
    release(){
      if(!state||(!state.followers.size&&!state.pending)||!enabled()){stop();return;}
      state.released=true;state.last=null;
      state.releaseStart=win.performance?.now?.()??null;
      schedule();
    },
    stop
  };
}
function arrangeOverview(nodes,positions,spacing){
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
let paperSvgSerial=0;
async function showPaperGraph(app,el,ctx,src,getIndex,startSettings){
  const request=src.trim().match(/^paper:\s*([A-Za-z][A-Za-z0-9._-]*)(?:\r?\nscope:\s*(cross))?$/);
  const paper=request?.[1];
  if(!paper)throw Error(graphText(startSettings,"overviewConfig"));
  return showGraphOverview(app,el,ctx,{paper,scope:request[2]==="cross"?"cross":"paper"},getIndex,startSettings);
}
async function showGraphOverview(app,el,ctx,request,getIndex,startSettings){
  const {paper,scope,sourcePath}=request, note=scope==="note",cross=scope==="cross",hood=scope==="neighborhood";
  const data=await getIndex(), settings=data.settings??startSettings,tr=graphTranslator(settings);
  if(ctx.isCurrent&&!ctx.isCurrent())return;
  const {nodes,links,outside,papers,dropped,capped,centerId}=hood?neighborhoodProjection(app,data,request):note?overviewFromNote(data,sourcePath):
    cross?overviewAcrossPapers(data,paper):overviewFromIndex(data,paper);
  const byId=hood?new Map(nodes.map(n=>[n.id,n])):null;
  const recenterable=id=>hood&&id!==centerId&&byId.has(id);
  const counts=directCounts(nodes,links);
  const rawLayout=graphLayout(nodes,links,counts);
  const featured=[];
  for(const {id} of [...nodes].sort((a,b)=>counts.get(b.id)-counts.get(a.id)||a.id.localeCompare(b.id))){
    const p=rawLayout.get(id);
    if(featured.every(key=>{const q=rawLayout.get(key);return Math.hypot(p.x-q.x,p.y-q.y)>135;}))featured.push(id);
    if(featured.length>=4)break;
  }
  const initial=new Map(), positions=new Map(), vertices=new Map(), lines=[],incident=new Map();
  const midX=GRAPH_WIDTH/2,midY=GRAPH_HEIGHT/2;
  let fit=1.18;
  for(const p of rawLayout.values()){
    fit=Math.min(fit,(midX-37)/Math.max(1,Math.abs(p.x-midX)),(midY-46)/Math.max(1,Math.abs(p.y-midY)));
  }
  const defaultSpacing=Math.max(100,Math.round(100*fit));
  let spacing=defaultSpacing;
  for(const [id,p] of rawLayout){
    const v={...p,x:midX+(p.x-midX)*spacing/100,y:midY+(p.y-midY)*spacing/100};
    initial.set(id,v);positions.set(id,{...v});
  }
  const pane=el.createDiv({cls:cross?"mg-overview mg-cross-paper-overview":"mg-overview"});
  const controls=pane.createDiv({cls:"mg-controls"});
  const focusPane=el.createDiv({cls:"mg-focus-pane"});
  focusPane.hidden=true;
  let focused=null,focusButton=null,arrangeButton=null,undoButton=null,arrangeUndo=null,mouseClicks=[];
  const kindsById=new Map(nodes.map(n=>[n.id,n.kind])),hiddenKinds=new Set();
  const {shell,graph:graphCol,split}=readerSplit(pane);
  const display=graphCol.createDiv({cls:"mg-overview-display"});
  const status=graphCol.createEl("p",{text:tr("overviewHint"),cls:"mg-overview-status"});
  const reader=new SourceReader(app,split,settings);
  const bridgeDetail=cross||hood?graphCol.createDiv({cls:"mg-bridge-detail"}):null;
  const pic=svg(display,"svg",{viewBox:`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`,role:"group","aria-label":tr("overviewAria")});
  const defs=svg(pic,"defs"), serial=++paperSvgSerial;
  const addMarker=which=>{
    const id=`mg-overview-${serial}-${which}`;
    const mark=svg(defs,"marker",{id,markerWidth:7,markerHeight:7,refX:6.5,refY:3.5,orient:"auto",markerUnits:"userSpaceOnUse"});
    svg(mark,"path",{d:"M 0 0 L 7 3.5 L 0 7 z",class:"mg-overview-arrow "+which});return `url(#${id})`;
  };
  const solidMarker=addMarker("main"),auxMarker=addMarker("aux"),bridgeMarker=addMarker("bridge"),activeMarker=addMarker("active");
  const localHoverMarker=cross?addMarker("local-hover"):null,layer=svg(pic,"g");
  let x=0,y=0,z=1,drag=null,pinch=null,dragInk=null,showAux=true,selected=null,pinned=null,allLabels=false,sizeObserver=null;
  const fingers=new Map();
  let pixelScale=1;
  const transform=()=>{
    layer.setAttribute("transform",`translate(${x} ${y}) scale(${z})`);
    const rect=pic.getBoundingClientRect();
    pixelScale=Math.min(rect.width/GRAPH_WIDTH,rect.height/GRAPH_HEIGHT)||1;
    display.classList.toggle("mg-overview-compact",!allLabels&&11*pixelScale*z<12);
    display.style.setProperty?.("--mg-readable-label",Math.min(64,12/(pixelScale*z))+"px");
  };
  function renderPositions(changed=null){
    const ids=changed||vertices.keys(),updated=changed?new Set():lines;
    for(const id of ids){
      const p=positions.get(id),g=vertices.get(id);
      g.setAttribute("transform",`translate(${p.x} ${p.y})`);
      if(changed)for(const item of incident.get(id)||[])updated.add(item);
    }
    for(const {e,l} of updated){
      // The overview draws proof flow from prerequisite to result, without changing the index's direction.
      const a=positions.get(e.aux?e.source:e.target),b=positions.get(e.aux?e.target:e.source),dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d;
      l.setAttribute("x1",a.x+nx*(a.r+1));l.setAttribute("y1",a.y+ny*(a.r+1));
      l.setAttribute("x2",b.x-nx*(b.r+4));l.setAttribute("y2",b.y-ny*(b.r+4));
    }
  }
  const nodeVisible=id=>!hiddenKinds.has(kindsById.get(id));
  const edgeVisible=e=>(showAux||!e.aux)&&nodeVisible(e.source)&&nodeVisible(e.target);
  const motion=createOverviewMotion({positions,incident,nodeVisible,edgeVisible,paint:renderPositions,win:pic.ownerDocument.defaultView,
    isLive:()=>!pane.hidden&&pane.isConnected!==false&&(!ctx.isCurrent||ctx.isCurrent())});
  function dragMark(id){
    if(dragInk||!nodeVisible(id))return;
    const marked=vertices.get(id),neighbors=new Set(),edges=[];
    for(const {e,l} of incident.get(id)||[]){
      if(!edgeVisible(e))continue;
      const g=vertices.get(e.source===id?e.target:e.source);
      if(g!==marked)neighbors.add(g);
      edges.push([l,l.getAttribute("marker-end")]);
      l.classList.add("mg-drag-edge");
      if(hasRelationArrow(e.kind))l.setAttribute("marker-end",activeMarker);
    }
    dragInk={marked,neighbors,edges};
    marked.classList.add("mg-drag-node");
    for(const g of neighbors)g.classList.add("mg-drag-neighbor");
    display.classList.add("mg-overview-dragging");
  }
  function clearDragMark(){
    if(!dragInk)return;
    const {marked,neighbors,edges}=dragInk;dragInk=null;
    display.classList.remove("mg-overview-dragging");
    marked.classList.remove("mg-drag-node");
    for(const g of neighbors)g.classList.remove("mg-drag-neighbor");
    for(const [l,marker] of edges){l.classList.remove("mg-drag-edge");l.setAttribute("marker-end",marker);}
  }
  const stopOverviewMotion=()=>{clearDragMark();motion.stop();};
  const clearArrangeUndo=()=>{arrangeUndo=null;if(undoButton)undoButton.disabled=true;};
  function tidy(){
    if(drag||pinch)return;
    motion.stop();
    const visible=nodes.filter(n=>nodeVisible(n.id));
    if(visible.length<2)return;
    const next=arrangeOverview(visible,positions,spacing),anchor=next.get(pinned),old=positions.get(pinned);
    let dx=0,dy=0;
    if(anchor&&old){
      // Keep the viewport unchanged; move the lane layout around the selected node instead.
      const margin=old.r*z+8;
      const atX=Math.max((margin-x)/z,Math.min((GRAPH_WIDTH-margin-x)/z,old.x));
      const atY=Math.max((margin-y)/z,Math.min((GRAPH_HEIGHT-margin-y)/z,old.y));
      dx=atX-anchor.x;dy=atY-anchor.y;
    }
    const previous=new Map();
    for(const [id,p] of next){
      const point=positions.get(id),nx=p.x+dx,ny=p.y+dy;
      if(Math.abs(point.x-nx)<.001&&Math.abs(point.y-ny)<.001)continue;
      previous.set(id,{x:point.x,y:point.y});point.x=nx;point.y=ny;
    }
    if(!previous.size)return;
    arrangeUndo=previous;undoButton.disabled=false;renderPositions(previous.keys());
  }
  function undoTidy(){
    if(!arrangeUndo||drag||pinch)return;
    motion.stop();
    const previous=arrangeUndo;
    for(const [id,p] of previous)Object.assign(positions.get(id),p);
    clearArrangeUndo();renderPositions(previous.keys());
  }
  let visibleNodes=0,visibleEdges=0,lastPinned=null;
  let activeEdges=new Set(),nearNodes=new Set(),hoverLocalInk=false;
  function updateVisibility(){
    visibleNodes=visibleEdges=0;
    for(const {e,l} of lines){
      const shown=edgeVisible(e),value=shown?"":"none";
      if(l.style.display!==value)l.style.display=value;
      if(shown)visibleEdges++;
    }
    for(const [id,g] of vertices){
      const shown=nodeVisible(id),value=shown?"":"none";
      if(g.style.display!==value)g.style.display=value;
      if(shown)visibleNodes++;
    }
  }
  function markEdge({e,l},active){
    l.classList.toggle("mg-emphasis",active);
    const emphasis=hoverLocalInk&&!e.bridge?localHoverMarker:activeMarker;
    if(hasRelationArrow(e.kind))l.setAttribute("marker-end",active?emphasis:e.bridge?bridgeMarker:e.aux?auxMarker:solidMarker);
  }
  function highlight(id,pointerHover=false){
    if(id&&!nodeVisible(id))id=null;
    const nextHover=!!(cross&&id&&pointerHover),hoverChanged=hoverLocalInk!==nextHover;
    if(hoverChanged){
      hoverLocalInk=nextHover;
      display.classList.toggle("mg-overview-hovering",hoverLocalInk);
    }
    if(selected!==id){
      if(!!selected!==!!id)display.classList.toggle("mg-overview-focused",!!id);
      if(selected)vertices.get(selected)?.classList.remove("mg-inspected");
      if(id)vertices.get(id)?.classList.add("mg-inspected");
    }
    selected=id;
    const near=new Set(id?[id]:[]),hot=new Set();let prerequisites=0;
    for(const record of id?incident.get(id)||[]:[]){
      const {e}=record;
      if(!edgeVisible(e))continue;
      hot.add(record);near.add(e.source);near.add(e.target);if(!e.aux&&e.source===id)prerequisites++;
    }
    for(const record of activeEdges)if(!hot.has(record))markEdge(record,false);
    for(const record of hot)if(!activeEdges.has(record)||hoverChanged&&!record.e.bridge)markEdge(record,true);
    activeEdges=hot;
    for(const node of nearNodes)if(!near.has(node))vertices.get(node)?.classList.remove("mg-near");
    for(const node of near)if(!nearNodes.has(node))vertices.get(node)?.classList.add("mg-near");
    nearNodes=near;
    if(lastPinned!==pinned){
      if(lastPinned)vertices.get(lastPinned)?.setAttribute("aria-pressed","false");
      if(pinned)vertices.get(pinned)?.setAttribute("aria-pressed","true");
      lastPinned=pinned;
    }
    if(focusButton)focusButton.disabled=!pinned||!nodeVisible(pinned)||(hood&&!recenterable(pinned));
    if(arrangeButton)arrangeButton.disabled=visibleNodes<2;
    if(bridgeDetail){
      bridgeDetail.empty();
      const visibleLinks=[...hot].filter(({e})=>hood||e.bridge);
      if(visibleLinks.length){
        const list=bridgeDetail.createEl("ul");
        for(const {e} of visibleLinks){
          const fromId=e.aux?e.source:e.target,toId=e.aux?e.target:e.source;
          const from=hood?byId.get(fromId):nodes.find(n=>n.id===fromId),to=hood?byId.get(toId):nodes.find(n=>n.id===toId);
          const connector=hasRelationArrow(e.kind)?"→":"—";
          const label=e.kind==="wiki"?tr("neighborhoodWiki"):relationshipLabel(e.kind||"proof",settings);
          list.createEl("li",{text:hood?`${from?.label} ${connector} ${to?.label} · ${label}`:
            `${from?.paper} ${from?.label} ${connector} ${to?.paper} ${to?.label} · ${label}`});
        }
      }
    }
    const selectedNode=nodes.find(n=>n.id===id);
    status.textContent=id?tr("overviewActive",{label:selectedNode?.label+(cross?" · "+selectedNode?.paper:""),prerequisites,inbound:counts.get(id)}):tr("overviewSummary",{visibleNodes,nodes:nodes.length,edges:visibleEdges,hint:tr(visibleNodes?"overviewMouseHelp":"overviewNothingVisible")});
  }
  function pointer(ev){
    const box=pic.getBoundingClientRect(), scale=Math.min(box.width/GRAPH_WIDTH,box.height/GRAPH_HEIGHT)||1;
    return [(ev.clientX-box.left-(box.width-GRAPH_WIDTH*scale)/2)/scale,(ev.clientY-box.top-(box.height-GRAPH_HEIGHT*scale)/2)/scale];
  }
  const zoom=(factor,px=GRAPH_WIDTH/2,py=GRAPH_HEIGHT/2)=>{
    const next=Math.min(4,Math.max(.4,z*factor));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;transform();
  };
  const pair=()=>{
    const [a,b]=[...fingers.values()];
    return a&&b?{px:(a[0]+b[0])/2,py:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1]))}:null;
  };
  const activate=(id,readTop=0)=>{
    pinned=id;highlight(id);
    const rev=reader.rev+1;
    void reader.show(nodes.find(item=>item.id===id)).then(()=>{
      if(readTop&&pinned===id&&reader.rev===rev)reader.body.scrollTop=readTop;
    });
  };
  const startPointer=(ev,node)=>{
    if(ev.pointerType!=="touch"&&ev.button!==0)return;
    stopOverviewMotion();
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    // Capture on the node (not the entire SVG) so native mouse double-clicks keep their target.
    (vertices.get(node)||pic).setPointerCapture?.(ev.pointerId);
    if(fingers.size>=2){mouseClicks=[];pinch={...pair(),x,y,z};drag=null;return;}
    drag={node,p,base:node?{...positions.get(node)}:{x,y},moved:false,id:ev.pointerId};
  };
  const resetSelection=()=>{pinned=null;highlight(null);reader.clear();};
  const focusNode=(id,prior=null)=>{
    if(hood){if(recenterable(id))request.onCenter(byId.get(id).center);return;}
    if(focused||!id||!data.nodes.has(id))return;
    stopOverviewMotion();
    const oldSelection=prior?prior.selected:pinned;
    const exit=()=>{
      const surface=focused;focused=null;surface?.dispose();
      focusPane.hidden=true;pane.hidden=false;
      if(oldSelection!==pinned){
        if(oldSelection&&nodeVisible(oldSelection))activate(oldSelection,prior?.readTop);
        else resetSelection();
      }else highlight(pinned);
      transform();
    };
    mouseClicks=[];pane.hidden=true;focusPane.hidden=false;
    focused=new NodeGraphSurface(app,data,id,focusPane,exit,tr(note?"backNote":cross?"backCross":"backPaper"));
    focused.draw();
  };
  focusButton=button(controls,tr("focusNode"),()=>focusNode(pinned));
  focusButton.disabled=true;
  button(controls,"＋",()=>zoom(1.22));button(controls,"−",()=>zoom(1/1.22));
  const spacingWrap=controls.createEl("label",{cls:"mg-spacing-control"});
  const spacingLabel=spacingWrap.createSpan({text:tr("spacingLabel",{percent:spacing})});
  const spacingInput=spacingWrap.createEl("input");
  spacingInput.type="range";spacingInput.min="80";spacingInput.max="155";spacingInput.step="1";spacingInput.value=String(spacing);
  spacingInput.setAttribute("aria-label",tr("spacing"));
  spacingInput.addEventListener("input",()=>{
    stopOverviewMotion();
    const value=Math.min(155,Math.max(80,Number(spacingInput.value)||defaultSpacing));
    if(value===spacing)return;
    clearArrangeUndo();
    const ratio=value/spacing;
    for(const p of positions.values()){p.x=midX+(p.x-midX)*ratio;p.y=midY+(p.y-midY)*ratio;}
    spacing=value;spacingLabel.textContent=tr("spacingLabel",{percent:spacing});renderPositions();
  });
  const arrangeTools=controls.createSpan({cls:"mg-arrange-tools"});
  arrangeButton=button(arrangeTools,tr("arrange"),tidy);
  arrangeButton.addClass("mg-arrange-trigger");
  arrangeButton.setAttribute("title",tr("arrangeHelp"));
  undoButton=button(arrangeTools,tr("undoArrange"),undoTidy);
  undoButton.disabled=true;
  undoButton.setAttribute("title",tr("undoArrangeHelp"));
  button(controls,tr("readText"),()=>reader.scrollTo()).addClass("mg-scroll-to-reader");
  button(controls,tr("resetView"),()=>{
    stopOverviewMotion();clearArrangeUndo();
    x=0;y=0;z=1;spacing=defaultSpacing;spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of initial)positions.set(id,{...p});transform();renderPositions();resetSelection();
  });
  const auxButton=button(controls,tr("hideAux"),()=>{
    stopOverviewMotion();
    showAux=!showAux; auxButton.textContent=showAux?tr("hideAux"):tr("showAux");updateVisibility();highlight(selected);
  });
  button(controls,tr("reread"),async()=>{
    if(ctx.isCurrent&&!ctx.isCurrent())return;
    if(ctx.releaseGraph)ctx.releaseGraph();
    else{stopOverviewMotion();clearArrangeUndo();sizeObserver?.disconnect();reader.dispose();}
    el.empty();
    try { await showGraphOverview(app,el,ctx,request,getIndex,settings); }
    catch(e){if(!ctx.isCurrent||ctx.isCurrent())el.createEl("p",{text:tr(note||hood?"noteViewFail":"overviewError")+e.message,cls:"mg-warning"});}
  });
  const labelButton=button(controls,tr("allLabels"),()=>{
    allLabels=!allLabels; labelButton.textContent=allLabels?tr("zoomLabels"):tr("allLabels");transform();
  });
  controls.createSpan({text:tr(hood?"neighborhoodHelp":note?"noteOverviewHelp":cross?"crossHelp":"hubHelp")});
  if(hood&&request.wiki)controls.createSpan({text:tr("neighborhoodWikiHelp")});
  if(capped)graphCol.createEl("p",{text:tr("neighborhoodCapped"),cls:"mg-overview-status"});
  else if(hood&&!links.length)graphCol.createEl("p",{text:tr("neighborhoodEmpty"),cls:"mg-overview-status"});
  const filters=pane.createDiv({cls:"mg-overview-filters"});
  pane.insertBefore(filters,shell);
  nodeLegend(filters,{
    available:new Set(kindsById.values()),
    visible:kind=>!hiddenKinds.has(kind),
    toggle:kind=>{
      stopOverviewMotion();clearArrangeUndo();
      if(hiddenKinds.has(kind))hiddenKinds.delete(kind);else hiddenKinds.add(kind);
      updateVisibility();
      if(pinned&&!nodeVisible(pinned))resetSelection();
      else highlight(selected||pinned);
    },
    clear:()=>{stopOverviewMotion();if(hiddenKinds.size)clearArrangeUndo();hiddenKinds.clear();updateVisibility();highlight(selected||pinned);}
  },settings);
  relationLegend(filters,cross,settings,true);
  if(cross){
    const groups=graphCol.createDiv({cls:"mg-paper-badges"});
    groups.setAttribute("aria-label",tr("paperGroupAria"));
    for(const name of papers)groups.createSpan({text:name.replace(/[-_]+/g," ")});
    graphCol.insertBefore(groups,display);
    if(dropped)pane.createEl("p",{text:tr("crossDropped",{count:dropped}),cls:"mg-overview-status"});
  }
  if(outside.length)pane.createEl("p",{text:tr("outsideTargets",{count:outside.length}),cls:"mg-overview-status"});
  for(const e of links){
    const l=svg(layer,"line",{class:"mg-overview-edge"+(e.aux?" aux":"")+(e.bridge?" bridge":""),"marker-end":hasRelationArrow(e.kind)?(e.bridge?bridgeMarker:e.aux?auxMarker:solidMarker):"none"});
    if(e.kind==="wiki")l.style.strokeDasharray="2 5";
    svg(l,"title",{},e.kind==="wiki"?tr("neighborhoodWiki"):relationshipLabel(e.kind||"proof",settings));
    const record={e,l};lines.push(record);
    for(const id of (e.source===e.target?[e.source]:[e.source,e.target])){
      if(!incident.has(id))incident.set(id,[]);
      incident.get(id).push(record);
    }
  }
  for(const records of incident.values())records.sort((a,b)=>Number(a.e.aux)-Number(b.e.aux));
  for(const n of nodes){
    const g=svg(layer,"g",{class:"mg-overview-node mg-kind-"+n.kind+(featured.includes(n.id)?" mg-hub mg-featured":""),tabindex:0,role:"button","aria-label":n.label,"aria-pressed":false,"data-node-id":n.code,"data-stable-id":n.id});
    const r=positions.get(n.id).r;
    const info=nodeKindInfo(n.kind,settings);
    g.style.setProperty?.("--mg-kind",info.color);
    svg(g,"title",{},tr("overviewNodeTooltip",{label:n.label+" · "+info.label+
      (cross?" · "+n.paper:hood?" · "+n.path+(n.subpath||""):""),count:counts.get(n.id)}));
    svg(g,"circle",{r:Math.max(r+4,17),class:"mg-hit",fill:"transparent","aria-hidden":"true"});
    svg(g,"circle",{r,"data-incoming":counts.get(n.id),class:"mg-dot"});
    const label=svg(g,"text",{"text-anchor":"middle",y:r+16},shortGraphText(n.label,14));
    label.style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    vertices.set(n.id,g);
    g.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(n.id,true);});
    g.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(pinned);});
    g.addEventListener("focus",()=>{if(!dragInk)highlight(n.id);});
    g.addEventListener("blur",()=>{if(!drag&&!pinch)highlight(pinned);});
    g.addEventListener("keydown",ev=>{
      if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();if(ev.shiftKey)focusNode(n.id);else activate(n.id);}
    });
    g.addEventListener("pointerdown",ev=>{ev.stopPropagation();startPointer(ev,n.id);});
  }
  pic.addEventListener("pointerdown",ev=>startPointer(ev,null));
  pic.addEventListener("pointermove",ev=>{
    if(!fingers.has(ev.pointerId))return;
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    if(pinch){
      const now=pair();
      if(now){
        z=Math.min(4,Math.max(.4,pinch.z*now.d/pinch.d));
        x=now.px-(pinch.px-pinch.x)*z/pinch.z;y=now.py-(pinch.py-pinch.y)*z/pinch.z;transform();
      }
      return;
    }
    if(!drag||drag.id!==ev.pointerId)return;
    const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
    if(!drag.moved&&Math.hypot(dx,dy)*pixelScale<(ev.pointerType==="touch"?7:4))return;drag.moved=true;
    if(drag.node){
      if(!nodeVisible(drag.node))return;
      dragMark(drag.node);
      if(arrangeUndo)clearArrangeUndo();
      const v=positions.get(drag.node);v.x=drag.base.x+dx/z;v.y=drag.base.y+dy/z;
      renderPositions([drag.node]);motion.move(drag.node,drag.base);
    }else{x=drag.base.x+dx;y=drag.base.y+dy;transform();}
  });
  const finish=(ev,commit)=>{
    if(!fingers.has(ev.pointerId))return;
    fingers.delete(ev.pointerId);
    if(pinch){pinch=fingers.size>=2?{...pair(),x,y,z}:null;drag=null;return;}
    if(!drag||drag.id!==ev.pointerId)return;
    const old=drag;drag=null;
    clearDragMark();
    if(!commit)motion.stop();
    else if(old.node&&old.moved)motion.release();
    if(commit&&old.node&&!old.moved){
      if(ev.pointerType==="mouse"){
        mouseClicks.push({id:old.node,selected:pinned,readTop:reader.body.scrollTop});
        if(mouseClicks.length>2)mouseClicks.shift();
      }else mouseClicks=[];
      activate(old.node);
    }else mouseClicks=[];
  };
  pic.addEventListener("pointerup",ev=>finish(ev,true));
  pic.addEventListener("pointercancel",ev=>finish(ev,false));
  pic.addEventListener("lostpointercapture",ev=>finish(ev,false));
  pic.addEventListener("dblclick",ev=>{
    if(ev.button!==0||mouseClicks.length!==2)return;
    const [a,b]=mouseClicks;
    const targetId=ev.target.closest?.("[data-stable-id]")?.getAttribute("data-stable-id");
    if(a.id!==b.id||(targetId&&targetId!==b.id))return;
    ev.preventDefault();focusNode(b.id,a);
  });
  pic.addEventListener("wheel",ev=>{ev.preventDefault();const [px,py]=pointer(ev);zoom(Math.exp(Math.max(-.3,Math.min(.3,-ev.deltaY*.002))),px,py);},{passive:false});
  renderPositions();transform();updateVisibility();highlight(null);
  if(MarkdownRenderChild&&ctx.addChild){
    const child=new MarkdownRenderChild(pane);
    if(typeof ResizeObserver!=="undefined"){
      sizeObserver=new ResizeObserver(transform);
      sizeObserver.observe(display);
    }
    child.register(()=>{stopOverviewMotion();clearArrangeUndo();sizeObserver?.disconnect();reader.dispose();focused?.dispose();focused=null;});
    ctx.addChild(child);
  }
}

const QUERY_API=2;
function queryError(code,message){return {apiVersion:QUERY_API,ok:false,code,message};}
function serializeNode(index,id,depth){
  const n=index.nodes.get(id);
  if(!n)return {id,missing:true,...(depth===undefined?{}:{depth})};
  return {id,title:n.title,type:nodeKind(n,index.settings),paper:n.paper,path:n.path,heading:n.heading,
    remark:n.remark,tags:[...n.tags],...(depth===undefined?{}:{depth})};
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
class PaperGraphView extends ItemView{
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.paper="";this.scope="paper";this.sourcePath="";this.center=null;this.history=[];this.wiki=false;this.revision=0;this.renderChild=null;}
  getViewType(){return PAPER_VIEW;}
  getDisplayText(){
    if(this.scope==="note")return graphText(this.plugin.settings,"noteGraph")+" · "+this.sourcePath.split("/").at(-1);
    if(this.scope==="neighborhood")return graphText(this.plugin.settings,"neighborhoodGraph")+" · "+neighborhoodName(this.sourcePath);
    return graphText(this.plugin.settings,"paperGraph")+(this.paper?" · "+this.paper:"");
  }
  getIcon(){return "network";}
  getState(){return {...super.getState(),paper:this.paper,scope:this.scope,sourcePath:this.sourcePath};}
  async setState(state,result){
    await super.setState(state,result);
    this.scope=["note","neighborhood","cross"].includes(state?.scope)?state.scope:"paper";
    this.paper=(this.scope==="paper"||this.scope==="cross")&&typeof state?.paper==="string"&&ID.test(state.paper)?state.paper:"";
    this.sourcePath=typeof state?.sourcePath==="string"?state.sourcePath:"";
    this.center={path:this.sourcePath};this.history=[];this.wiki=false;
    await this.render();
  }
  async onOpen(){await this.render();}
  async onClose(){this.revision++;this.clearGraphChild();this.contentEl.empty();}
  clearGraphChild(){
    if(this.renderChild){this.removeChild(this.renderChild);this.renderChild=null;}
  }
  async render(){
    const rev=++this.revision,settings=this.plugin.settings,tr=graphTranslator(settings);this.clearGraphChild();this.contentEl.empty();
    const note=this.scope==="note",hood=this.scope==="neighborhood";
    if((note||hood)?!this.sourcePath:!this.paper)return;
    this.contentEl.createEl("h2",{text:hood?tr("neighborhoodGraph")+" · "+this.center.path+(this.center.subpath||"")+(this.center.id?" · "+this.center.id:""):
      note?tr("noteGraph")+" · "+this.sourcePath:tr("paperGraph")+" · "+this.paper});
    if(hood){
      const tools=this.contentEl.createDiv({cls:"mg-controls"});
      if(this.history.length)button(tools,tr("neighborhoodBack"),()=>{this.center=this.history.pop();void this.render();});
      const toggle=button(tools,tr(this.wiki?"neighborhoodHideWiki":"neighborhoodShowWiki"),()=>{this.wiki=!this.wiki;void this.render();});
      toggle.setAttribute("aria-pressed",String(this.wiki));
      if(!this.center.id)button(tools,tr("neighborhoodOpen"),async()=>{
        try{await this.app.workspace.openLinkText(this.center.path+(this.center.subpath||""),this.center.path,true);}
        catch(e){new Notice(tr("readerOpenFail")+(e?.message??String(e)));}
      });
    }else if(!note){
      const scopeToggle=this.contentEl.createDiv({cls:"mg-controls"});
      button(scopeToggle,this.scope==="cross"?tr("viewSingle"):tr("viewCross"),()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.render();
      });
    }
    const body=this.contentEl.createDiv();
    const ctx={
      sourcePath:this.sourcePath,
      isCurrent:()=>rev===this.revision,
      releaseGraph:()=>{if(rev===this.revision)this.clearGraphChild();},
      addChild:child=>{
        if(rev!==this.revision)return;
        this.clearGraphChild();this.renderChild=this.addChild(child);
      }
    };
    const request={scope:this.scope,paper:this.paper,sourcePath:this.sourcePath};
    if(hood)Object.assign(request,{
      center:this.center,wiki:this.wiki,
      localNodes:path=>this.plugin.cache.get(path)?.parsed.nodes,
      wikiIncoming:path=>this.plugin.neighborhoodWikiIncoming(path),
      onCenter:target=>{
        if(rev!==this.revision)return;
        if(this.history.length===24)this.history.shift();
        this.history.push(this.center);this.center=target;void this.render();
      }
    });
    try{await showGraphOverview(this.app,body,ctx,request,()=>this.plugin.getIndex(),settings);}
    catch(e){if(rev===this.revision)body.createEl("p",{text:tr(note||hood?"noteViewFail":"paperViewFail")+e.message,cls:"mg-warning"});}
  }
}
class QuickGraphModal extends Modal{
  constructor(plugin){
    super(plugin.app);this.plugin=plugin;this.opened=false;this.rev=0;this.graphChild=null;this.scope="paper";
  }
  async onOpen(){
    const tr=graphTranslator(this.plugin.settings);
    this.opened=true;this.modalEl.addClass("mg-modal");this.contentEl.empty();
    this.contentEl.createEl("h2",{text:tr("quickHeader")});
    const loading=this.contentEl.createEl("p",{text:tr("quickLoading")});
    try{
      const [current,choices]=await Promise.all([this.plugin.activePaperContext(),this.plugin.paperChoices()]);
      if(!this.opened)return;
      this.choices=choices;
      if(!choices.length){loading.textContent=tr("noPaperIds");return;}
      loading.remove();
      this.choice=choices.find(v=>v.id===current?.paper)||choices[0];
      new Setting(this.contentEl).setName(tr("paperName")).addDropdown(drop=>{
        for(const v of choices)drop.addOption(v.id,v.id+tr("nodeCountSuffix",{count:v.count}));
        drop.setValue(this.choice.id).onChange(id=>{
          this.choice=choices.find(v=>v.id===id)||this.choice;
          this.scope="paper";void this.drawGraph();
        });
      });
      const controls=this.contentEl.createDiv({cls:"mg-controls"});
      this.scopeButton=button(controls,tr("quickCross"),()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.drawGraph();
      });
      button(controls,tr("openInTab"),async()=>{
        try{
          await this.plugin.openPaperView(this.choice.id,this.choice.sourcePath,this.scope);
          this.close();
        } catch(e){new Notice(tr("paperOpenFail")+e.message);}
      });
      this.graphWrap=this.contentEl.createDiv();
      await this.drawGraph();
    }catch(e){if(this.opened)loading.textContent=tr("quickReadFail")+e.message;}
  }
  clearGraphChild(){if(this.graphChild){this.graphChild.unload();this.graphChild=null;}}
  async drawGraph(){
    const rev=++this.rev,settings=this.plugin.settings,tr=graphTranslator(settings);
    this.clearGraphChild();this.graphWrap.empty();
    this.scopeButton.textContent=this.scope==="cross"?tr("quickSingle"):tr("quickCross");
    const body=this.graphWrap.createDiv(), choice=this.choice, scope=this.scope;
    const ctx={
      sourcePath:choice.sourcePath,
      isCurrent:()=>this.opened&&rev===this.rev,
      releaseGraph:()=>{if(this.opened&&rev===this.rev)this.clearGraphChild();},
      addChild:child=>{
        if(!this.opened||rev!==this.rev)return;
        this.clearGraphChild();this.graphChild=child;child.load();
      }
    };
    try{await showPaperGraph(this.app,body,ctx,"paper: "+choice.id+(scope==="cross"?"\nscope: cross":""),()=>this.plugin.getIndex(),settings);}
    catch(e){if(ctx.isCurrent())body.createEl("p",{text:tr("quickDisplayFail")+e.message,cls:"mg-warning"});}
  }
  onClose(){
    this.opened=false;this.rev++;this.clearGraphChild();this.contentEl.empty();
    if(this.plugin.quickGraph===this)this.plugin.quickGraph=null;
  }
}
class MathGraphSettingsTab extends PluginSettingTab{
  constructor(plugin){super(plugin.app,plugin);this.plugin=plugin;}
  display(){
    const el=this.containerEl;el.empty();
    const plugin=this.plugin, settings=plugin.settings,tr=graphTranslator(settings);
    new Setting(el).setName(tr("language")).setDesc(tr("languageHelp"))
      .addDropdown(d=>{
        d.addOption("zh-CN","简体中文");d.addOption("en","English");
        d.setValue(settings.language).onChange(async language=>{
          try{await plugin.updateGraphSettings(s=>({...s,language}));this.display();}
          catch(e){d.setValue(plugin.settings.language);new Notice(tr("languageSave")+e.message);}
        });
      });
    new Setting(el).setName(tr("mathHeadingDetection")).setDesc(tr("mathHeadingHelp"))
      .addToggle(t=>{
        t.setValue(settings.inferMathHeadings).onChange(async enabled=>{
          try{await plugin.updateGraphSettings(s=>({...s,inferMathHeadings:enabled}));}
          catch(e){t.setValue(plugin.settings.inferMathHeadings);new Notice(tr("graphSettingsSaveFail")+e.message);}
        });
      });
    new Setting(el).setName(tr("mathPreset")).setDesc(tr("mathPresetHelp"))
      .addButton(b=>b.setButtonText(tr("mathPresetApply")).onClick(async()=>{
        try{await plugin.updateGraphSettings(applyMathPreset);new Notice(tr("mathPresetApplied"));}
        catch(e){new Notice(tr("graphSettingsSaveFail")+e.message);}
      }));
    new Setting(el).setName(tr("nodeTypes")).setDesc(tr("kindHelp"))
      .addButton(b=>b.setButtonText(tr("manageKinds")).onClick(()=>new GraphKindsModal(plugin).open()));
    new Setting(el).setName(tr("relationNames")).setDesc(tr("relationNamesHelp"))
      .addButton(b=>b.setButtonText(tr("editNames")).onClick(()=>new GraphRelationNamesModal(plugin).open()));
    new Setting(el).setName(tr("graphPreview")).setDesc(tr("previewHelp"))
      .addButton(b=>b.setButtonText(tr("previewButton")).onClick(()=>{
        void plugin.openSettingsPreview().catch(e=>new Notice(tr("previewFail")+e.message));
      }));
  }
}
class GraphKindsModal extends Modal{
  constructor(plugin){super(plugin.app);this.plugin=plugin;this.opened=false;}
  onOpen(){this.opened=true;this.draw();}
  onClose(){this.opened=false;this.contentEl.empty();}
  draw(){
    if(!this.opened)return;
    const el=this.contentEl,tr=graphTranslator(this.plugin.settings);el.empty();
    el.createEl("h2",{text:tr("nodeTypes")});
    el.createEl("p",{text:tr("nodeKindSyntax")});
    new Setting(el).setName(tr("customTypes"))
      .addButton(b=>b.setButtonText(tr("addType")).onClick(()=>new GraphKindEditor(this.plugin,null,()=>this.draw()).open()));
    const settings=this.plugin.settings;
    const custom=Object.keys(settings.nodeKinds).filter(key=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)).sort();
    const keys=[...custom,...Object.keys(GRAPH_BUILTIN_KINDS).filter(k=>k!=="unknown")];
    for(const key of keys){
      const info=nodeKindInfo(key,settings);
      new Setting(el).setName(info.label).setDesc(key+" · "+info.color)
        .addButton(b=>b.setButtonText(tr("edit")).onClick(()=>new GraphKindEditor(this.plugin,key,()=>this.draw()).open()));
    }
  }
}
class GraphKindEditor extends Modal{
  constructor(plugin,key,changed){super(plugin.app);this.plugin=plugin;this.key=key;this.changed=changed;}
  onOpen(){
    const el=this.contentEl, old=this.key, saved=this.plugin.settings,tr=graphTranslator(saved),existing=old?nodeKindInfo(old,saved):null;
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
      try{await this.plugin.updateGraphSettings(fn);this.changed();this.close();}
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
    const el=this.contentEl, settings=this.plugin.settings,tr=graphTranslator(settings),values=Object.create(null),edited=new Set();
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
        await this.plugin.updateGraphSettings(s=>{
          const names={...s.relationshipLabels};
          for(const key of edited)names[key]=values[key];
          return {...s,relationshipLabels:names,mathRelationLabels:s.mathRelationLabels.filter(key=>!edited.has(key))};
        });
        this.close();
      }
      catch(e){message.textContent=e.message;}
      finally{this.saving=false;}
    }));
  }
  onClose(){this.contentEl.empty();}
}
class GraphNodePreviewPicker extends FuzzySuggestModal{
  constructor(plugin,index,nodes){super(plugin.app);this.index=index;this.nodes=nodes;this.setPlaceholder(graphText(plugin.settings,"chooseNode"));}
  getItems(){return this.nodes;}
  getItemText(n){return n.title+" · "+n.id;}
  onChooseItem(n){new GraphModal(this.app,this.index,n.id).open();}
}
// These ranges only guard editor writes; they do not change note indexing.
function graphAuthorMathRow(row,mode){
  if(!mode&&!row.includes("$"))return {mode,ranges:[]};
  const ranges=[],tokens=/`+|\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\)|\$+/g;
  let from=-1,code=0;
  for(const {0:token,index} of row.matchAll(tokens)){
    if(token[0]==="`"){
      if(!mode&&(!code||code===token.length))code=code?0:token.length;
      continue;
    }
    if(code||token[0]!=="$")continue;
    let at=index,size=token.length,slashes=0;
    while(at>slashes&&row[at-slashes-1]==="\\")slashes++;
    if(slashes%2){
      // Do not insert between an escape and the escaped dollar.
      ranges.push([at-1,at+1]);
      at++;size--;
      if(!size)continue;
    }
    const delimiter=size===1?1:2;
    if(!mode){mode=delimiter;from=at;continue;}
    if(mode===1&&delimiter===2){mode=2;continue;}
    if(mode!==delimiter)continue;
    ranges.push([from,at+size]);
    mode=size>2?1:0;from=at+size-1;
  }
  if(mode)ranges.push([from,Infinity]);
  return {mode,ranges};
}
function graphAuthorUnsafeMath(outline,line,ch){
  return outline.math.get(line)?.some(([from,to])=>ch>from&&ch<to)??false;
}
// Authoring uses its own range scanner and the same validation as the read-only index.
function graphAuthorOutline(text){
  const rows=text.split(/\r?\n/),headings=[],fences=[],opaque=new Set(),math=new Map(),stack=[];
  let front=false,frontEnd=-1,fence=null,comment="",mathMode=0,lastPlain=-2,plainStart=0;
  let body=0;
  if(/^\uFEFF?---[ \t]*$/.test(rows[0])){
    front=true;frontEnd=rows.findIndex((line,i)=>i>0&&/^(?:---|\.\.\.)[ \t]*$/.test(line));
    body=frontEnd<0?rows.length:frontEnd+1;
  }
  const readMath=(row,i)=>{
    const {mode,ranges}=graphAuthorMathRow(row,mathMode);
    mathMode=mode;
    if(ranges.length)math.set(i,ranges);
  };
  for(let i=body;i<rows.length;i++){
    const row=rows[i], match=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(row);
    if(mathMode===2){readMath(row,i);continue;}
    if(fence){
      if(match&&match[1][0]===fence.char&&match[1].length>=fence.len&&!match[2].trim()){
        fence.end=i;fence=null;
      }
      continue;
    }
    if(comment){opaque.add(i);if(row.includes(comment))comment="";continue;}
    const commentAt=row.search(/<!--|%%/);
    if(commentAt>=0){
      opaque.add(i);
      readMath(row.slice(0,commentAt),i);
      if(mathMode===2)continue;
      mathMode=0;
      const close=row.startsWith("<!--",commentAt)?"-->":"%%";
      if(row.indexOf(close,commentAt+(close==="%%"?2:4))<0)comment=close;
      continue;
    }
    if(/^(?: {4}|\t| {0,3}>)/.test(row)){opaque.add(i);mathMode=0;continue;}
    if(match){
      mathMode=0;
      const owner=stack.at(-1);
      fence={start:i,end:null,char:match[1][0],len:match[1].length,tag:match[2].trim()};
      fences.push(fence);
      if(owner&&fence.tag===TAG)owner.blocks.push(fence);
      continue;
    }
    const h=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(row);
    const underline=/^ {0,3}(=+|-+)[ \t]*$/.exec(row),setext=Boolean(underline&&lastPlain===i-1);
    if(h||underline||!row.trim())mathMode=0;
    readMath(row,i);
    if(!h&&!setext){
      if(!underline&&row.trim()&&!/^ {0,3}(?:[-+*][ \t]|[0-9]+[.)][ \t])/.test(row)){
        if(lastPlain!==i-1)plainStart=i;
        lastPlain=i;
      }
      continue;
    }
    // A Setext heading is a boundary, not an authorable graph node.
    const level=h?h[1].length:underline[1][0]==="="?1:2,line=h?i:plainStart;
    while(stack.length&&stack.at(-1).level>=level)stack.pop().stop=line;
    const name=h?h[2].trim():rows.slice(line,i).map(r=>r.trim()).join(" ");
    const section={name,line,endHeading:i,setext,stop:rows.length,level,parent:stack.at(-1)||null,blocks:[]};
    headings.push(section);stack.push(section);
  }
  return {rows,headings,fences,opaque,math,body,brokenFront:front&&frontEnd<0};
}
// Keep raw headings and IDs unchanged; only pair emphasis for display and link matching.
function graphHeadingDisplay(heading){
  if(!/[*_]/.test(heading))return heading;
  const {ranges}=graphAuthorMathRow(heading,0);
  const escaped=at=>{
    let i=at;while(i>0&&heading[i-1]==="\\")i--;
    return (at-i)%2===1;
  };
  const ticks=[...heading.matchAll(/\x60+/g)];
  for(let i=0;i<ticks.length;i++){
    const {index:from,0:tick}=ticks[i];
    if(escaped(from)||ranges.some(([a,b])=>from>=a&&from<b))continue;
    const end=ticks.findIndex((m,j)=>j>i&&m[0]===tick);
    if(end<0)continue;
    ranges.push([from,ticks[end].index+tick.length]);i=end;
  }
  const opaque=at=>ranges.some(([from,to])=>at>=from&&at<to);
  // Do not infer emphasis across links/images or HTML.
  if([...heading.matchAll(/[\x60[\]<>]/g)].some(m=>!opaque(m.index)))return heading;
  const punct=c=>/^[\p{P}!-/:-@[-\x60{-~]$/u.test(c);
  const before=i=>i?(String.fromCodePoint(heading.codePointAt(/[\uDC00-\uDFFF]/.test(heading[i-1])?Math.max(0,i-2):i-1))):"";
  const after=i=>i<heading.length?String.fromCodePoint(heading.codePointAt(i)):"";
  const space=c=>!c||/\s/u.test(c);
  const marks=[...heading.matchAll(/\*+|_+/g)].filter(m=>!escaped(m.index)&&!opaque(m.index));
  if(marks.length>128)return heading;
  const stack=[],runs=[];
  for(const {index:at,0:mark} of marks){
    const end=at+mark.length,prev=before(at),next=after(end),star=mark[0]==="*";
    const left=!space(next)&&(!punct(next)||space(prev)||punct(prev));
    const right=!space(prev)&&(!punct(prev)||space(next)||punct(next));
    const canOpen=left&&(star||!right||punct(prev));
    const canClose=right&&(star||!left||punct(next));
    const close={at,end,star,canOpen,canClose,size:mark.length,openUsed:0,closeUsed:0};
    const leftOver=r=>r.size-r.openUsed-r.closeUsed;
    runs.push(close);
    while(canClose&&leftOver(close)>0){
      let i=stack.length-1;
      for(;i>=0;i--){
        const open=stack[i];
        const ruleOfThree=(open.canClose||canOpen)&&(open.size+close.size)%3===0&&(open.size%3||close.size%3);
        if(open.star===star&&!ruleOfThree)break;
      }
      if(i<0)break;
      const open=stack[i],used=Math.min(leftOver(open),leftOver(close))>=2?2:1;
      open.openUsed+=used;close.closeUsed+=used;
      stack.length=i+(leftOver(open)>0?1:0);
    }
    if(canOpen&&leftOver(close)>0)stack.push(close);
  }
  let out="",at=0;
  for(const r of runs){
    if(!r.openUsed&&!r.closeUsed)continue;
    out+=heading.slice(at,r.at)+heading.slice(r.at+r.closeUsed,r.end-r.openUsed);
    at=r.end;
  }
  return at?out+heading.slice(at):heading;
}
function graphHeadingHasMath(heading){
  return heading.includes("$")&&graphAuthorMathRow(heading,0).ranges.some(([from,to])=>
    heading[from]==="$"&&Number.isFinite(to)&&heading[to-1]==="$");
}
function graphAuthorHeadingKey(s){return s.trim().replace(/\s+/g," ").normalize("NFC").toLowerCase();}
function graphAuthorHeadingMatches(outline,name){
  const key=graphAuthorHeadingKey(graphHeadingDisplay(name));
  return outline.headings.filter(h=>graphAuthorHeadingKey(graphHeadingDisplay(h.name))===key);
}
function graphAuthorInFence(outline,line){
  return outline.fences.some(f=>line>=f.start&&line<=(f.end??outline.rows.length));
}
function graphAuthorUnsafeInline(line,ch){
  const marker=String.fromCharCode(96),work=/\[[^\]\n]*\]\([^)\n]*\)|\[\[|\]\]/g;
  let open=-1;
  for(const item of line.matchAll(work)){
    const start=item.index,end=start+item[0].length;
    if(item[0]==="[["){open=start;continue;}
    if(item[0]==="]]"){if(open>=0&&ch>open&&ch<end)return true;open=-1;continue;}
    if(ch>start&&ch<end)return true;
  }
  if(open>=0&&ch>open)return true;
  let run=0,from=0;
  for(let i=0;i<line.length;i++){
    if(line[i]!==marker)continue;
    const start=i;
    while(line[i+1]===marker)i++;
    const size=i-start+1;
    if(!run){run=size;from=start;}
    else if(size===run){if(ch>from&&ch<=i)return true;run=0;}
  }
  return run>0&&ch>from;
}
function graphAuthorSource(text,path,cursor,settings){
  const outline=graphAuthorOutline(text),{rows,headings}=outline;
  if(outline.brokenFront||cursor.line<outline.body||!Number.isInteger(cursor.ch)||
    typeof rows[cursor.line]!=="string"||cursor.ch<0||cursor.ch>rows[cursor.line].length||
    outline.opaque.has(cursor.line)||graphAuthorInFence(outline,cursor.line)||
    graphAuthorUnsafeInline(rows[cursor.line],cursor.ch)||
    graphAuthorUnsafeMath(outline,cursor.line,cursor.ch))return {error:"authorUnsafeCursor"};
  let section=null;
  for(const heading of headings){if(heading.line>cursor.line)break;section=heading;}
  if(section&&cursor.line<=section.endHeading)return {error:"authorUnsafeCursor"};
  while(section&&!section.setext&&!section.blocks.length)section=section.parent;
  if(!section||section.setext)return {error:"authorNoNode"};
  if(section.blocks.length!==1||graphAuthorHeadingMatches(outline,section.name).length!==1)
    return {error:"authorAmbiguous"};
  const block=section.blocks[0];
  if(block.end===null)return {error:"authorMalformed"};
  let node;
  try{node=parseFields(rows.slice(block.start+1,block.end).join("\n"),settings);}
  catch{return {error:"authorMalformed"};}
  if(scan(text,path,settings).nodes.filter(n=>n.id===node.id).length!==1)return {error:"authorAmbiguous"};
  return {outline,section,block,node};
}
function graphAuthorTarget(text,path,target,settings){
  const outline=graphAuthorOutline(text);
  if(outline.brokenFront||!target.heading)return null;
  const matches=graphAuthorHeadingMatches(outline,target.heading);
  if(matches.length!==1||matches[0].setext||matches[0].blocks.length!==1||matches[0].blocks[0].end===null)return null;
  const nodes=scan(text,path,settings).nodes.filter(n=>n.id===target.id);
  return nodes.length===1&&graphAuthorHeadingKey(nodes[0].heading)===graphAuthorHeadingKey(matches[0].name)
    ?{heading:matches[0],headings:outline.headings}:null;
}
function graphAuthorAnchor(app,file,{heading,headings}){
  const raw=heading.name,label=graphHeadingDisplay(raw),math=graphHeadingHasMath(raw);
  const safe=s=>s&&!/[[\]#|\\<>\x60^]/u.test(s)&&!graphHasControls(s);
  const clean=s=>safe(s)&&!s.includes("*");
  if(raw===label&&!math)return clean(raw)?raw:"";
  const cache=app.metadataCache?.getFileCache?.(file);
  const native=typeof resolveSubpath==="function"&&Array.isArray(cache?.headings);
  if(!native)return !math&&clean(label)?label:"";
  const key=s=>{
    const display=graphHeadingDisplay(s);
    return graphAuthorHeadingKey(typeof stripHeading==="function"?stripHeading(display):display);
  };
  const line=heading.line, intended=key(raw);
  const cached=cache.headings.filter(h=>h.position?.start?.line===line);
  if(cached.length!==1||typeof cached[0].heading!=="string"||key(cached[0].heading)!==intended)return "";
  if(headings.filter(h=>key(h.name)===intended).length!==1)return "";
  const hostHeading=cached[0].heading, candidates=new Set([label,graphHeadingDisplay(hostHeading)]);
  for(const s of [label,hostHeading]){
    if(typeof stripHeadingForLink==="function")candidates.add(stripHeadingForLink(s));
    if(typeof stripHeading==="function")candidates.add(stripHeading(s));
  }
  candidates.add(hostHeading);
  for(const anchor of candidates){
    // A remaining asterisk must be actual paired emphasis, not guessed literal markup.
    if(!safe(anchor)||key(anchor)!==intended||(anchor.includes("*")&&graphHeadingDisplay(anchor).includes("*")))continue;
    const resolved=resolveSubpath(cache,"#"+anchor);
    if(resolved?.type==="heading"&&resolved.current?.position?.start?.line===line)return anchor;
  }
  return "";
}
function graphAuthorWiki(app,sourcePath,target){
  const heading="#"+target.heading;
  if(sourcePath===target.path)return "[["+heading+"]]";
  if(!target.path.endsWith(".md")||/[[\]#|\\<>\r\n]/.test(target.path))return "";
  const stem=target.path.slice(0,-3),from=sourcePath.split("/").slice(0,-1),to=stem.split("/");
  let common=0;
  while(common<from.length&&common<to.length&&from[common]===to[common])common++;
  const relative="../".repeat(from.length-common)+to.slice(common).join("/");
  const variants=[stem,relative.startsWith("../")?relative:"./"+relative];
  const cache=app.metadataCache;
  for(const name of variants){
    const dest=cache?.getFirstLinkpathDest?.(name,sourcePath);
    if(dest?.path===target.path||(!cache?.getFirstLinkpathDest&&name===stem))return "[["+name+heading+"]]";
  }
  return "";
}
function graphAuthorField(source,kind,targetId){
  const {outline:{rows},block}=source, field=kind==="proof"?"depends_on":"related_to";
  const token=targetId+(kind==="proof"?"":"@note");
  for(let i=block.start+1;i<block.end;i++){
    const row=rows[i],colon=row.indexOf(":");
    if(colon<0||row.slice(0,colon).trim()!==field)continue;
    const value=row.slice(colon+1).trim();
    if(!value)return {from:{line:i,ch:row.length},text:(row.length===colon+1?" ":"")+"["+token+"]"};
    if(value.startsWith("[")&&value.endsWith("]")){
      const open=row.indexOf("[",colon+1),close=row.lastIndexOf("]"),items=row.slice(open+1,close).trimEnd();
      return {from:{line:i,ch:open+1+items.length},text:(items.trim()?items.endsWith(",")?" ":", ":"")+token};
    }
    return {from:{line:i,ch:row.trimEnd().length},text:(value.endsWith(",")?" ":", ")+token};
  }
  const indent=/^[ \t]*/.exec(rows.slice(block.start+1,block.end).find(l=>l.trim())||"")[0];
  return {from:{line:block.end,ch:0},text:indent+field+": ["+token+"]\n"};
}
function graphAuthorChange(source,cursor,kind,targetId,wiki){
  const proof=source.node.deps.includes(targetId),reference=source.node.related.some(r=>r.id===targetId);
  if(proof&&kind!=="proof"||reference&&kind==="proof")return {error:"authorOpposing"};
  if(proof||reference)return {error:"authorDuplicate"};
  const {rows,opaque}=source.outline;
  const inner=wiki.slice(2,-2);
  let existing=false;
  for(let i=source.section.line+1;i<source.section.stop&&!existing;i++){
    if(opaque.has(i)||graphAuthorInFence(source.outline,i))continue;
    for(const m of rows[i].matchAll(/\[\[([^\]\n]+)\]\]/g)){
      if(m[1].split("|",1)[0]===inner&&m.index> -1&&rows[i][m.index-1]!=="\\"&&rows[i][m.index-1]!=="!"&&
        !graphAuthorUnsafeInline(rows[i].slice(0,m.index),m.index)&&
        !graphAuthorUnsafeMath(source.outline,i,m.index)){existing=true;break;}
    }
  }
  const edits=[graphAuthorField(source,kind,targetId)];
  if(!existing){
    const row=rows[cursor.line],prior=row[cursor.ch-1],next=row[cursor.ch];
    edits.push({from:cursor,text:(prior&&!/\s|[(（【「]/u.test(prior)?" ":"")+wiki+
      (next&&!/[\s.,!?;:）)\]】」。，！？；：]/u.test(next)?" ":"")});
  }
  edits.sort((a,b)=>a.from.line-b.from.line||a.from.ch-b.from.ch);
  return {edits,existing};
}
class GraphAuthorPicker extends FuzzySuggestModal{
  constructor(plugin,key,items,label,choose){
    super(plugin.app);this.items=items;this.label=label;this.choose=choose;
    this.setPlaceholder(graphText(plugin.settings,key));
  }
  getItems(){return this.items;}
  getItemText(item){return this.label(item);}
  onChooseItem(item){const fn=this.choose;this.choose=null;fn?.(item);}
}
function graphAuthorCaret(editor){
  const selections=editor.listSelections();
  if(selections.length!==1)return null;
  const {anchor,head}=selections[0];
  return anchor.line===head.line&&anchor.ch===head.ch?{line:head.line,ch:head.ch}:null;
}
function graphAuthorLeaf(workspace){return workspace.activeLeaf??workspace.getMostRecentLeaf?.();}
function graphAuthorStillCurrent(plugin,capture){
  const {app}=plugin,leaf=graphAuthorLeaf(app.workspace),caret=graphAuthorCaret(capture.editor);
  return plugin.authorRequest===capture.request&&plugin.authorEpoch===capture.epoch&&leaf===capture.leaf&&leaf?.view?.editor===capture.editor&&
    leaf.view?.getMode?.()!=="preview"&&app.workspace.getActiveFile()?.path===capture.path&&
    caret?.line===capture.caret.line&&caret?.ch===capture.caret.ch&&capture.editor.getValue()===capture.text;
}
function graphAuthorNotice(plugin,key,values){new Notice(graphText(plugin.settings,key,values));}
function graphAuthorCachedWiki(app,file,text,caret){
  const row=text.split(/\r?\n/)[caret.line];
  const refs=app.metadataCache?.getFileCache?.(file)?.links;
  if(typeof row!=="string"||!Array.isArray(refs))return null;
  let hit=null;
  for(const ref of refs){
    const {start,end}=ref.position||{},from=start?.col,to=end?.col;
    if(start?.line!==caret.line||end?.line!==caret.line||!Number.isInteger(from)||!Number.isInteger(to)||
      from<0||to>row.length||caret.ch<from||caret.ch>=to)continue;
    const raw=ref.original;
    if(typeof raw!=="string"||raw!==row.slice(from,to)||!raw.startsWith("[[")||!raw.endsWith("]]")||
      row[from-1]==="!"||((row.slice(0,from).match(/\\+$/)?.[0].length||0)%2))continue;
    const link=raw.slice(2,-2).split("|",1)[0].trim();
    if(!link||link!==ref.link?.trim()||hit)return null;
    hit={raw,from,link};
  }
  return hit;
}
function graphAuthorWikiDestination(app,file,link){
  if(typeof parseLinktext!=="function")return null;
  const {path,subpath}=parseLinktext(link);
  const dest=path?app.metadataCache?.getFirstLinkpathDest?.(path,file.path):file;
  return dest?.extension==="md"&&dest.path?{dest,subpath:subpath||""}:null;
}
function graphAuthorWikiNode(app,file,text,subpath,settings){
  const {nodes,errors}=scan(text,file.path,settings);
  if(!subpath)return nodes.length===1&&!errors.length?nodes[0]:null;
  if(typeof resolveSubpath!=="function")return null;
  const meta=app.metadataCache?.getFileCache?.(file), result=meta&&resolveSubpath(meta,subpath);
  if(!result)return null;
  const outline=graphAuthorOutline(text),{headings,rows}=outline;
  if(outline.brokenFront)return null;
  let section=null;
  if(result.type==="heading"){
    const h=result.current,line=h?.position?.start?.line;
    const matched=headings.filter(s=>s.line===line&&typeof h?.heading==="string"&&
      neighborhoodHeadingKey(s.name)===neighborhoodHeadingKey(h.heading));
    if(matched.length!==1)return null;
    section=matched[0];
  }else if(result.type==="block"){
    const block=result.block,id=block?.id,start=block?.position?.start?.line,end=block?.position?.end?.line;
    if(!/^[A-Za-z0-9-]+$/.test(id||"")||subpath!=="#^"+id||!Number.isInteger(start)||!Number.isInteger(end))return null;
    const marker=new RegExp("(?:^|\\s)\\^"+id+"\\s*$");
    const places=[];
    for(let i=outline.body;i<rows.length;i++)if(marker.test(rows[i])&&!outline.opaque.has(i)&&
      !graphAuthorInFence(outline,i)&&!graphAuthorUnsafeMath(outline,i,rows[i].lastIndexOf("^")))places.push(i);
    if(places.length!==1||places[0]<start||places[0]>end+2)return null;
    const source=graphAuthorSource(text,file.path,{line:start,ch:0},settings);
    if(source.error||places[0]>=source.section.stop)return null;
    section=source.section;
  }else return null;
  if(section.setext||section.blocks.length!==1||graphAuthorHeadingMatches(outline,section.name).length!==1)return null;
  const block=section.blocks[0];
  if(block.end===null)return null;
  try{
    const {id}=parseFields(rows.slice(block.start+1,block.end).join("\n"),settings);
    const matches=nodes.filter(n=>n.id===id);
    return matches.length===1&&matches[0].heading===section.name?matches[0]:null;
  }catch{return null;}
}
async function registerGraphWikiDependency(plugin,editor,ctx){
  const {app}=plugin,{workspace}=app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  const notice=key=>graphAuthorNotice(plugin,key);
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function")
    return notice("authorEditNote");
  const caret=graphAuthorCaret(editor);
  if(!caret)return notice("authorWikiCaret");
  const text=editor.getValue(),ref=graphAuthorCachedWiki(app,file,text,caret);
  if(!ref)return notice("authorWikiCaret");
  // The native reference itself is allowed, but its opener must still be in safe body text.
  const source=graphAuthorSource(text,file.path,{line:caret.line,ch:ref.from},plugin.settings);
  if(source.error)return notice(source.error==="authorUnsafeCursor"?"authorWikiUnsafe":source.error);
  const target=graphAuthorWikiDestination(app,file,ref.link);
  if(!target)return notice("authorWikiTarget");
  const {dest,subpath}=target,path=dest.path,mtime=dest.stat?.mtime,size=dest.stat?.size,generation=plugin.generation;
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,path:file.path,text,caret,source};
  plugin.authorRequest=capture.request;
  const current=()=>graphAuthorStillCurrent(plugin,capture)&&plugin.generation===generation&&
    dest.path===path&&dest.stat?.mtime===mtime&&dest.stat?.size===size&&
    app.vault.getAbstractFileByPath(path)===dest;
  const index=await plugin.getIndex();
  if(!current())return notice("authorChanged");
  if(index.duplicates.has(source.node.id)||index.nodes.has(source.node.id)&&index.nodes.get(source.node.id).path!==file.path)
    return notice("authorAmbiguous");
  const targetText=path===file.path?text:await app.vault.cachedRead(dest);
  if(!current())return notice("authorChanged");
  const now=graphAuthorCachedWiki(app,file,text,caret);
  const resolved=now&&graphAuthorWikiDestination(app,file,now.link);
  if(!now||now.raw!==ref.raw||now.from!==ref.from||resolved?.dest!==dest||resolved.subpath!==subpath)
    return notice("authorChanged");
  const chosen=graphAuthorWikiNode(app,dest,targetText,subpath,plugin.settings),indexed=chosen&&index.nodes.get(chosen.id);
  if(!indexed||indexed.path!==path||indexed.heading!==chosen.heading||chosen.id===source.node.id)
    return notice("authorWikiTarget");
  if(source.node.related.some(r=>r.id===chosen.id)||chosen.related.some(r=>r.id===source.node.id))
    return notice("authorOpposing");
  if(source.node.deps.includes(chosen.id))return notice("authorDuplicate");
  if(!current())return notice("authorChanged");
  editor.transaction({changes:[graphAuthorField(source,"proof",chosen.id)]},"math-dependency-relationship");
  notice("authorEdgeOnly");
}
async function finishGraphAuthoring(plugin,capture,kind,chosen){
  const {app}=plugin;
  if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
  const index=await plugin.getIndex(),sourceNode=index.nodes.get(capture.source.node.id),target=index.nodes.get(chosen.id);
  if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
  if(index.duplicates.has(capture.source.node.id)||sourceNode&&sourceNode.path!==capture.path){
    graphAuthorNotice(plugin,"authorAmbiguous");return;
  }
  if(!target||target.id===capture.source.node.id||target.path!==chosen.path||target.heading!==chosen.heading){
    graphAuthorNotice(plugin,"authorTargetChanged");return;
  }
  const file=app.vault.getAbstractFileByPath(target.path);
  if(!file||file.extension!=="md"){graphAuthorNotice(plugin,"authorTargetChanged");return;}
  const mtime=file.stat?.mtime;
  const targetText=target.path===capture.path?capture.text:await app.vault.cachedRead(file);
  if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
  const matched=file.path===target.path&&file.stat?.mtime===mtime&&graphAuthorTarget(targetText,target.path,target,plugin.settings);
  const anchor=matched&&graphAuthorAnchor(app,file,matched);
  const wiki=anchor&&graphAuthorWiki(app,capture.path,{...target,heading:anchor});
  if(!wiki){graphAuthorNotice(plugin,"authorTargetChanged");return;}
  const planned=graphAuthorChange(capture.source,capture.caret,kind,target.id,wiki);
  if(planned.error){graphAuthorNotice(plugin,planned.error);return;}
  if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
  capture.editor.transaction({changes:planned.edits},"math-dependency-relationship");
  graphAuthorNotice(plugin,planned.existing?"authorEdgeOnly":"authorDone");
}
async function openGraphAuthoring(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function"){
    graphAuthorNotice(plugin,"authorEditNote");return;
  }
  const caret=graphAuthorCaret(editor);
  if(!caret){graphAuthorNotice(plugin,"authorSelection");return;}
  const text=editor.getValue(),source=graphAuthorSource(text,file.path,caret,plugin.settings);
  if(source.error){graphAuthorNotice(plugin,source.error);return;}
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,path:file.path,text,caret,source};
  plugin.authorRequest=capture.request;
  const index=await plugin.getIndex();
  if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
  if(index.duplicates.has(source.node.id)||index.nodes.has(source.node.id)&&index.nodes.get(source.node.id).path!==file.path){
    graphAuthorNotice(plugin,"authorAmbiguous");return;
  }
  const targets=[...index.nodes.values()].filter(n=>n.id!==source.node.id&&n.heading);
  if(!targets.length){graphAuthorNotice(plugin,"authorNoTargets");return;}
  const failure=e=>graphAuthorNotice(plugin,"authorFailed",{message:e?.message??String(e)});
  new GraphAuthorPicker(plugin,"authorChooseKind",["proof","note"],kind=>graphText(plugin.settings,kind==="proof"?"authorDependency":"authorReference"),kind=>{
    if(!graphAuthorStillCurrent(plugin,capture)){graphAuthorNotice(plugin,"authorChanged");return;}
    new GraphAuthorPicker(plugin,"authorChooseTarget",targets,n=>
      (n.title===n.heading?graphHeadingDisplay(n.title):n.title)+" · "+n.path+"#"+graphHeadingDisplay(n.heading),target=>{
      void finishGraphAuthoring(plugin,capture,kind,target).catch(failure);
    }).open();
  }).open();
}
function graphTemplateSource(text,caret){
  const outline=graphAuthorOutline(text),row=outline.rows[caret.line];
  if(outline.brokenFront||caret.line<outline.body||typeof row!=="string"||
    !Number.isInteger(caret.ch)||caret.ch<0||caret.ch>row.length||
    outline.opaque.has(caret.line)||graphAuthorInFence(outline,caret.line)||
    graphAuthorUnsafeInline(row,caret.ch)||graphAuthorUnsafeMath(outline,caret.line,caret.ch))
    return {error:"templateUnsafe"};
  let heading=null;
  for(const h of outline.headings){if(h.line>caret.line)break;heading=h;}
  if(!heading||heading.setext||!heading.name||/^#+$/.test(heading.name))return {error:"templateHeading"};
  if(graphAuthorHeadingMatches(outline,heading.name).length!==1)return {error:"authorAmbiguous"};
  if(heading.blocks.length)return {error:"templateExists"};
  if(graphAuthorUnsafeMath(outline,heading.line,outline.rows[heading.line].length))return {error:"templateUnsafe"};
  const ids=new Set();
  for(const f of outline.fences){
    if(f.tag!==TAG)continue;
    for(let i=f.start+1;i<(f.end??outline.rows.length);i++){
      const id=/^\s*id\s*:\s*(.*?)\s*$/.exec(outline.rows[i])?.[1];
      if(ID.test(id||""))ids.add(id);
    }
  }
  return {heading,outline,ids};
}
function graphTemplateHasId(index,source,id){
  return index.nodes.has(id)||index.duplicates.has(id)||source.ids.has(id);
}
function graphTemplateSuggestedId(index,source){
  const slug=source.heading.name.normalize("NFKD").replace(/\p{M}/gu,"").toUpperCase()
    .replace(/[^A-Z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,36).replace(/-+$/g,"");
  const stem=slug?"NODE-"+slug:"NODE";
  const available=id=>!graphTemplateHasId(index,source,id)&&!index.usedBy.has(id)&&!index.relatedBy.has(id);
  if(slug&&available(stem))return stem;
  const nonce=window.crypto?.randomUUID?.().slice(0,8)||Math.random().toString(36).slice(2,10)||"new";
  const base=stem+"-"+nonce;
  let id=base,n=2;
  while(!available(id))id=base+"-"+n++;
  return id;
}
async function graphTemplateFreshIndex(plugin,capture){
  // An already-running refresh may predate an unrelated vault change.
  for(let attempt=0;attempt<2;attempt++){
    if(!graphAuthorStillCurrent(plugin,capture))return {error:"authorChanged"};
    const index=await plugin.getIndex();
    if(!graphAuthorStillCurrent(plugin,capture))return {error:"authorChanged"};
    if(plugin.snapshotGeneration===plugin.generation)return {index};
  }
  return {error:"templateIndex"};
}
function graphTemplateKinds(settings){
  const custom=Object.keys(settings.nodeKinds).filter(key=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,key)).sort();
  const builtIn=Object.keys(GRAPH_BUILTIN_KINDS).filter(key=>key!=="unknown");
  return new Map([...custom,...builtIn].map(key=>[key,nodeKindInfo(key,settings)]));
}
function graphTemplateEdit(capture,id,title,kind,remark,settings){
  const {source:{heading,outline},text,path}=capture,{rows}=outline;
  const from={line:heading.line,ch:rows[heading.line].length};
  // Use the note's first line-ending convention; never replace existing bytes.
  const firstNewline=text.indexOf("\n"),eol=firstNewline>0&&text[firstNewline-1]==="\r"?"\r\n":"\n";
  const fence=String.fromCharCode(96).repeat(3);
  const template=["","",fence+TAG,"id: "+id,"title: "+title,...(kind?["kind: "+kind]:[]),...(remark?["remark: "+remark]:[]),fence].join(eol)
    +(rows[heading.line+1]?.trim()?eol:"");
  let start=0;
  for(let line=0;line<from.line;line++)start=text.indexOf("\n",start)+1;
  const offset=start+from.ch;
  const candidate=text.slice(0,offset)+template+text.slice(offset);
  const nodes=scan(candidate,path,settings).nodes.filter(n=>n.id===id);
  if(nodes.length!==1||nodes[0].heading!==heading.name||nodes[0].title!==title||(nodes[0].kind||"")!==kind||nodes[0].remark!==remark)return null;
  return {from,text:template};
}
class GraphNodeTemplateModal extends Modal{
  constructor(plugin,capture,id){super(plugin.app);this.plugin=plugin;this.capture=capture;this.suggestedId=id;this.opened=false;this.busy=false;}
  onOpen(){
    this.opened=true;
    const {plugin,capture,contentEl:el}=this,tr=graphTranslator(plugin.settings),
      heading=graphHeadingDisplay(capture.source.heading.name);
    const shownKinds=graphTemplateKinds(plugin.settings);
    let id=this.suggestedId,title=heading,kind="",remark="";
    el.createEl("h2",{text:tr("insertNodeTemplate")});
    el.createEl("p",{text:tr("templateHelp",{heading})});
    new Setting(el).setName(tr("templateId")).setDesc(tr("templateIdHelp"))
      .addText(t=>t.setValue(id).onChange(v=>{id=v;}));
    new Setting(el).setName(tr("templateTitle")).setDesc(tr("templateTitleHelp"))
      .addText(t=>t.setValue(title).onChange(v=>{title=v;}));
    new Setting(el).setName(tr("templateKind")).setDesc(tr("templateKindHelp"))
      .addDropdown(d=>{
        d.addOption("",tr("templateKindNone"));
        for(const [key,info] of shownKinds)d.addOption(key,info.label+" · "+key);
        d.setValue("").onChange(v=>{kind=v;});
      });
    new Setting(el).setName(tr("templateRemark")).setDesc(tr("templateRemarkHelp"))
      .addText(t=>t.onChange(v=>{remark=v;}));
    const message=el.createEl("p",{cls:"mg-warning"});
    message.setAttribute("aria-live","polite");
    const submit=async()=>{
      if(!this.opened||this.busy)return;
      const nextId=id.trim(),nextTitle=title.trim()||heading,nextKind=kind,nextRemark=remark.trim();
      if(!ID.test(nextId)){message.textContent=tr("templateIdHelp");return;}
      if(graphHasControls(nextTitle,true)){message.textContent=tr("templateTitleInvalid");return;}
      if(graphHasControls(nextRemark,true)){message.textContent=tr("templateRemarkHelp");return;}
      this.busy=true;message.textContent="";
      try{
        const {index,error}=await graphTemplateFreshIndex(plugin,capture);
        if(!this.opened)return;
        if(error==="authorChanged"){this.close();graphAuthorNotice(plugin,error);return;}
        if(error){message.textContent=tr(error);return;}
        if(id.trim()!==nextId||(title.trim()||heading)!==nextTitle||kind!==nextKind||remark.trim()!==nextRemark){
          message.textContent=tr("templateFieldsChanged");return;
        }
        const settings=plugin.settings;
        if(nextKind){
          const shown=shownKinds.get(nextKind),current=graphTemplateKinds(settings).get(nextKind);
          if(!shown||!current||shown.label!==current.label||shown.color!==current.color){
            message.textContent=tr("templateKindChanged");return;
          }
        }
        if(graphTemplateHasId(index,capture.source,nextId)){message.textContent=tr("templateIdUsed",{id:nextId});return;}
        const edit=graphTemplateEdit(capture,nextId,nextTitle,nextKind,nextRemark,settings);
        if(!edit){message.textContent=tr("templateUnsafe");return;}
        if(!graphAuthorStillCurrent(plugin,capture)){this.close();graphAuthorNotice(plugin,"authorChanged");return;}
        capture.editor.transaction({changes:[edit]},"math-dependency-template");
        this.close();graphAuthorNotice(plugin,"templateDone",{id:nextId});
      }catch(e){if(this.opened)message.textContent=tr("templateFailed",{message:e?.message??String(e)});}
      finally{this.busy=false;}
    };
    new Setting(el).addButton(b=>{
      b.setButtonText(tr("templateInsert"));b.setCta?.();b.onClick(()=>void submit());
    });
  }
  onClose(){this.opened=false;this.contentEl.empty();}
}
async function openGraphNodeTemplate(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function"){
    graphAuthorNotice(plugin,"authorEditNote");return;
  }
  const caret=graphAuthorCaret(editor);
  if(!caret){graphAuthorNotice(plugin,"templateSelection");return;}
  const text=editor.getValue(),source=graphTemplateSource(text,caret);
  if(source.error){graphAuthorNotice(plugin,source.error);return;}
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,path:file.path,text,caret,source};
  plugin.authorRequest=capture.request;
  const {index,error}=await graphTemplateFreshIndex(plugin,capture);
  if(error){graphAuthorNotice(plugin,error);return;}
  new GraphNodeTemplateModal(plugin,capture,graphTemplateSuggestedId(index,source)).open();
}
class PaperPicker extends FuzzySuggestModal{
  constructor(plugin,items,scope){super(plugin.app);this.plugin=plugin;this.items=items;this.scope=scope;this.setPlaceholder(graphText(plugin.settings,"choosePaper"));}
  getItems(){return this.items;}
  getItemText(item){return item.id+graphTranslator(this.plugin.settings)("nodeCountSuffix",{count:item.count});}
  onChooseItem(item){void this.plugin.openPaperView(item.id,item.sourcePath,this.scope).catch(e=>new Notice(graphText(this.plugin.settings,"paperOpenFail")+e.message));}
}
class MathGraphPrototype extends Plugin {
  async onload() {
    try{this.settings=normalizeGraphSettings(await this.loadData());}
    catch{this.settings=normalizeGraphSettings();new Notice(graphText(this.settings,"settingsReadFail"));}
    this.cache=new Map();
    this.dirty=new Set();
    this.generation=0;
    this.snapshotGeneration=-1;
    try{registerQueryApi(this,window);}
    catch(e){new Notice(graphText(this.settings,"apiFail")+e.message);}
    const invalidate=(file,oldPath)=>{
      this.generation++;
      if(file?.path) this.dirty.add(file.path);
      if(oldPath) this.dirty.add(oldPath);
    };
    for(const event of ["create","modify","delete","rename"]){
      this.registerEvent(this.app.vault.on(event,invalidate));
    }
    this.wikiBacklinks=null;
    if(this.app.metadataCache?.on)this.registerEvent(this.app.metadataCache.on("resolved",()=>{this.wikiBacklinks=null;}));
    for(const event of ["rename","delete"])this.registerEvent(this.app.vault.on(event,()=>{this.wikiBacklinks=null;}));
    this.register(()=>{this.wikiBacklinks=null;});
    this.registerView(PAPER_VIEW,leaf=>new PaperGraphView(leaf,this));
    this.addSettingTab(new MathGraphSettingsTab(this));
    this.register(()=>this.quickGraph?.close());
    this.authorEpoch=0;
    if(this.app.workspace.on){
      const invalidateAuthor=()=>{this.authorEpoch++;};
      this.registerEvent(this.app.workspace.on("active-leaf-change",invalidateAuthor));
      this.registerEvent(this.app.workspace.on("editor-change",invalidateAuthor));
    }
    this.register(()=>{this.authorRequest=null;});
    this.installLocaleCommands();
    this.localeRibbon=this.addRibbonIcon("network",graphText(this.settings,"ribbon"),()=>this.launchPaper("paper"));
    this.registerMarkdownCodeBlockProcessor("math-overview",async(src,el,ctx)=>{
      // Register once before awaiting the index so leaving the note also cancels a pending render.
      let live=true, graph=null, renderCtx=ctx;
      if(MarkdownRenderChild&&ctx.addChild){
        const owner=new MarkdownRenderChild(el);
        const releaseGraph=()=>{if(graph){owner.removeChild(graph);graph=null;}};
        owner.register(()=>{live=false;graph=null;});
        ctx.addChild(owner);
        renderCtx={sourcePath:ctx.sourcePath,isCurrent:()=>live,releaseGraph,addChild(child){
          if(live){releaseGraph();graph=owner.addChild(child);}
        }};
      }
      try { await showPaperGraph(this.app,el,renderCtx,src,()=>this.getIndex(),this.settings); }
      catch(e){if(live)el.createEl("p",{text:graphText(this.settings,"overviewError")+e.message,cls:"mg-warning"});}
    });
    this.registerMarkdownCodeBlockProcessor(TAG,(src,el)=>{
      let node;
      try { node=parseFields(src,this.settings); }
      catch(e){ el.createEl("p",{text:e.message,cls:"mg-warning"});return; }
      const b=button(el,graphText(this.settings,"nodeEntry",{id:node.id}),async()=>{
        b.disabled=true;
        try {
          const index=await this.getIndex();
          new GraphModal(this.app,index,node.id).open();
        } catch(e) { el.createEl("p",{text:graphText(this.settings,"nodeOpenFail")+e.message,cls:"mg-warning"}); }
        finally { b.disabled=false; }
      });
      b.addClass("mg-entry");
    });
  }
  launchPaper(scope){
    return this.openFromActiveNote(scope).catch(e=>new Notice(graphText(this.settings,scope==="cross"?"openCrossFail":"paperOpenFail")+e.message));
  }
  installLocaleCommands(){
    const entries=[["open-paper-graph","openPaper","paper"],["open-paper-bridge","openCross","cross"],["open-note-graph","openNote","note"],["open-note-neighborhood","openNeighborhood","neighborhood"]];
    if(this.localeCommandsRegistered){
      if(typeof this.removeCommand!=="function")return;
      for(const [id] of entries)this.removeCommand(id);
      this.removeCommand("add-graph-relationship");
      this.removeCommand("register-wikilink-dependency");
      this.removeCommand("insert-graph-node-template");
    }
    for(const [id,key,scope] of entries)this.addCommand({id,name:graphText(this.settings,key),callback:()=>void
      (scope==="note"||scope==="neighborhood"?this.launchNoteGraph(scope):this.launchPaper(scope))});
    this.addCommand({id:"add-graph-relationship",name:graphText(this.settings,"addRelationship"),
      editorCallback:(editor,ctx)=>void openGraphAuthoring(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"register-wikilink-dependency",name:graphText(this.settings,"registerWikiDependency"),
      hotkeys:[{modifiers:["Mod","Alt","Shift"],key:"d"}],
      editorCallback:(editor,ctx)=>void registerGraphWikiDependency(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"insert-graph-node-template",name:graphText(this.settings,"insertNodeTemplate"),
      editorCallback:(editor,ctx)=>void openGraphNodeTemplate(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"templateFailed",{message:e?.message??String(e)}))});
    this.localeCommandsRegistered=true;
  }
  openQuickGraph(){
    if(this.quickGraph?.opened)return;
    this.quickGraph=new QuickGraphModal(this);this.quickGraph.open();
  }
  async openSettingsPreview(){
    const index=await this.getIndex(), active=this.app.workspace.getActiveFile();
    const all=[...index.nodes.values()], here=all.filter(n=>n.path===active?.path);
    if(here.some(n=>n.paper)){this.openQuickGraph();return;}
    const choices=here.length?here:all;
    if(!choices.length){new Notice(graphText(this.settings,"noIndexedNodes"));return;}
    if(choices.length===1){new GraphModal(this.app,index,choices[0].id).open();return;}
    new GraphNodePreviewPicker(this,index,choices).open();
  }
  updateGraphSettings(change){
    const previous=this.settingsWrite||Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      const next=normalizeGraphSettings(change(this.settings));
      if(JSON.stringify(this.settings)===JSON.stringify(next))return this.settings;
      await this.saveData(next);
      const languageChanged=this.settings.language!==next.language;
      this.settings=next;
      if(this.snapshot)this.snapshot.settings=next;
      if(languageChanged){
        this.generation++;
        this.installLocaleCommands();
        const title=graphText(next,"ribbon");
        this.localeRibbon?.setAttribute("aria-label",title);
        this.localeRibbon?.setAttribute("title",title);
      }
      return next;
    });
    this.settingsWrite=task;
    const clear=()=>{if(this.settingsWrite===task)this.settingsWrite=null;};
    void task.then(clear,clear);
    return task;
  }
  neighborhoodWikiIncoming(path){
    const map=this.app.metadataCache?.resolvedLinks;
    if(!map)return [];
    if(this.wikiBacklinks?.source!==map){
      const byTarget=new Map();
      for(const [from,destinations] of Object.entries(map)){
        if(!from.endsWith(".md"))continue;
        for(const to of Object.keys(destinations||{})){
          if(!to.endsWith(".md"))continue;
          if(!byTarget.has(to))byTarget.set(to,[]);
          byTarget.get(to).push(from);
        }
      }
      this.wikiBacklinks={source:map,byTarget};
    }
    return this.wikiBacklinks.byTarget.get(path)||[];
  }
  async launchNoteGraph(scope="note"){
    const ws=this.app.workspace,file=ws.getActiveFile();
    if(file?.extension!=="md"){new Notice(graphText(this.settings,"openNoteFirst"));return;}
    const sourcePath=file.path;
    try{
      let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
        const state=l.getViewState()?.state;
        return state?.scope===scope&&state.sourcePath===sourcePath;
      });
      if(!leaf)leaf=ws.getLeaf("tab");
      await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope,sourcePath}});
      await ws.revealLeaf(leaf);
    }catch(e){new Notice(graphText(this.settings,"noteViewFail")+(e?.message??String(e)));}
  }
  async activePaperContext(){
    const file=this.app.workspace.getActiveFile();
    if(file?.extension!=="md")return null;
    const cached=this.app.metadataCache.getFileCache(file)?.frontmatter?.paper_id;
    const paper=typeof cached==="string"&&ID.test(cached)?cached:readPaperId(await this.app.vault.cachedRead(file));
    return paper?{paper,sourcePath:file.path}:null;
  }
  async paperChoices(){
    const idx=await this.getIndex();
    return [...idx.papers].map(([id,ids])=>({id,count:ids.size,sourcePath:idx.nodes.get(ids.values().next().value)?.path||""})).sort((a,b)=>a.id.localeCompare(b.id));
  }
  async openFromActiveNote(scope="paper"){
    const current=await this.activePaperContext();
    if(current){await this.openPaperView(current.paper,current.sourcePath,scope);return;}
    const choices=await this.paperChoices();
    if(!choices.length){new Notice(graphText(this.settings,"noPaperIdsPicker"));return;}
    new PaperPicker(this,choices,scope).open();
  }
  async openPaperView(paper,sourcePath,scope="paper"){
    const ws=this.app.workspace;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>l.getViewState()?.state?.paper===paper);
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{paper,sourcePath,scope}});
    await ws.revealLeaf(leaf);
  }
  async getIndex(){
    if(this.snapshot && this.snapshotGeneration===this.generation) return this.snapshot;
    if(this.inflight) return this.inflight;
    this.inflight=this.refresh();
    try { return await this.inflight; }
    finally { this.inflight=null; }
  }
  async refresh(){
    const generation=this.generation, dirty=this.dirty, settings=this.settings;
    this.dirty=new Set();
    const files=this.app.vault.getMarkdownFiles(), active=new Set(files.map(f=>f.path)), errors=[];
    const previous=this.snapshot;
    let removed=false;
    for(const path of this.cache.keys()) if(!active.has(path)){this.cache.delete(path);removed=true;}
    const changed=files.filter(f=>{
      const old=this.cache.get(f.path);
      return !old||dirty.has(f.path)||old.mtime!==f.stat?.mtime||old.size!==f.stat?.size
        ||(old.parsed.errors.length>0&&old.errorLanguage!==settings.language);
    });
    const updates=previous&&this.snapshotGeneration>=0&&!removed&&!previous.errors.length&&!previous.duplicates.size&&
      active.size===files.length&&changed.length>0&&changed.length<=32 ? [] : null;
    let offset=0;
    const worker=async()=>{
      while(offset<changed.length){
        const f=changed[offset++], path=f.path, mtime=f.stat?.mtime, size=f.stat?.size;
        try {
          const text=await this.app.vault.cachedRead(f),parsed=scan(text,path,settings);
          if(updates)updates.push([this.cache.get(path)?.parsed,parsed]);
          this.cache.set(path,{mtime,size,parsed,errorLanguage:settings.language});
        } catch {
          this.cache.delete(path);
          errors.push(graphTranslator(settings)("indexReadFail",{path}));
        }
      }
    };
    await Promise.all(Array.from({length:Math.min(8,changed.length)},()=>worker()));
    const updated=updates&&!errors.length&&this.generation===generation&&this.snapshot===previous ?
      updateIndexMetadata(previous,updates) : null;
    const index=updated??makeIndex(this.cache.values(),settings,true);
    if(errors.length)index.errors.push(...errors);
    index.settings=this.settings;
    this.snapshot=index;
    this.snapshotGeneration=errors.length ? -1 : generation;
    return index;
  }
}
module.exports=MathGraphPrototype;
module.exports.logic={parseFields,scan,makeIndex,subgraph,readPaperId,overviewFromIndex,overviewAcrossPapers,connections,proofSection,queryGraph,registerQueryApi,nodeKind,directCounts,graphRadius,graphLayout,normalizeGraphSettings,applyMathPreset,relationshipLabel};

