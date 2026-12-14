"use strict";
const { Plugin, TFile, Menu, Platform, BasesView, NullValue, Modal, MarkdownRenderChild, ItemView, FuzzySuggestModal, Notice, PluginSettingTab, Setting, MarkdownRenderer, getAllTags, parseLinktext, resolveSubpath, stripHeading, stripHeadingForLink } = require("obsidian");
const PAPER_VIEW="math-dependency-paper-view";
const TAG = Symbol("range-declaration");
const ID = /^[a-zA-Z][a-zA-Z0-9._-]*$/;
const NATIVE_BLOCK_ID=/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/;
const NATIVE_PARAGRAPH_ANCHOR=/^ {0,3}(?![#>|])\S.*[ \t]+\^([A-Za-z0-9][A-Za-z0-9-]{0,127})[ \t]*$/;
const NATIVE_ANY_BLOCK_MARK=/(?:^|[ \t])\^([A-Za-z0-9][A-Za-z0-9-]{0,127})[ \t]*$/;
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
  fieldsAllowed:["可用字段：id、title、kind、anchor、depends_on、related_to、tags、remark。","Supported fields: id, title, kind, anchor, depends_on, related_to, tags and remark."],
  blockSyntax:["anchor 只接受英文字母、数字和连字符，不写 ^。","Use letters, digits and hyphens in anchor, without the ^."],
  blockInvalid:["块锚缺失、重复或不在此结果前：","The block anchor is missing, ambiguous or not before this result: "],
  blockNativePending:["Obsidian 尚未识别这个块锚，请检查标题段中的 ^标记后重试：","Obsidian has not found this block yet. Check the ^ marker and retry: "],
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
  lineVisualProof:["实线 · {label}（前置 → 结果）","Solid · {label} (prerequisite → result)"],
  diagramAria:["节点关系图。{label}用实线，箭头从前置指向结果；辅助关系用虚线。","Node graph. Solid {label} arrows go from prerequisite to result. Dashed edges are auxiliary connections."],
  missingSuffix:["（未解析）"," (unresolved)"],
  readerAria:["节点正文阅读区","Source text reader"],
  readerCleanup:["无法清理正文预览组件","Could not clean up the source preview component"],
  readerTitle:["正文阅读区","Source text"],
  readerHint:["单击节点看正文，双击切换中心，也可以用「以它为中心」按钮。","Click to read a node, or double-click to focus it. You can also use Focus this node."],
  readerHeadingMissing:["找不到唯一的正文标题。","No unique source heading was found."],
  readerOpen:["在笔记标签页打开","Open note in a tab"],
  readerFileOnly:["已打开笔记，未定位到该块。","Opened the note, but could not locate this block."],
  readerChanged:["原文已变更，请重新选择节点。","The source changed. Select the node again."],
  readerOpenFail:["无法打开正文：","Could not open source text: "],
  readerLoading:["正在载入正文…","Loading source text…"],
  readerFileGone:["原笔记已移动或找不到。","The source note may have moved or is missing."],
  readerHeadingGone:["未找到唯一标题：","No unique heading found: "],
  readerAnchorAmbiguous:["存在同名标题，已打开笔记，未跳到指定小节。","This title appears more than once. Opened the note without jumping to a section."],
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
  noAssociated:["还没有普通关联。请在节点内选择「添加关系」→「普通引用」。","No other connections yet. Use Add relationship → Reference inside a node."],
  localCap:["每次最多显示焦点以外 30 个节点；可切换关系类型缩小范围。","Up to 30 nodes are shown besides the focus. Switch connection types to narrow the view."],
  cycles:["注意：当前子图含循环，请检查依赖标注。","This subgraph contains a cycle. Check the dependency declarations."],
  readText:["看正文","Read source"],
  nodeDuplicate:["重复 ID，无法定位。","Duplicate ID. This node could not be resolved."],
  nodeUnresolved:["找不到该依赖；请核对 ID 或补录相应节点。","This dependency could not be resolved. Check its ID or add the missing node."],
  remarkPrefix:["备注：","Remark: "],
  tagsPrefix:["标签：","Tags: "],
  incomingLabel:["入边 · 使用的前提","Incoming · prerequisites"],
  outgoingLabel:["出边 · 被谁使用","Outgoing · used by"],
  otherLabel:["普通关联","Other links"],
  focusNode:["以它为中心","Focus this node"],
  graphScope:["显示范围","Graph scope"],
  graphFull:["全图","Full graph"],
  graphDependencies:["只看依赖","Dependencies only"],
  graphDependenciesHelp:["选择节点，逐层查看当前图内的证明前提。","Select a node to follow its proof dependencies within this graph."],
  tooDense:["子图超出绘图预算，改用分页节点列表。可选节点后继续追溯，也可切换到更浅层。","This subgraph is too dense to draw. Select a node from the list, or choose a shallower depth."],
  previousPage:["上一页","Previous page"],
  nextPage:["下一页","Next page"],
  previousDependencies:["上一批依赖","Previous dependencies"],
  nextDependencies:["下一批依赖","Next dependencies"],
  focusHeader:["节点关系：{title}","Node graph: {title}"],
  focusZoom:["图谱缩放","Graph zoom"],
  focusZoomOut:["缩小图谱","Zoom graph out"],
  focusZoomIn:["放大图谱","Zoom graph in"],
  focusZoomReset:["恢复原始大小（当前 {percent}%）","Reset graph zoom (currently {percent}%)"],
  localSummary:["{nodes} 个节点，{edges} 条边。{relations}实线箭头从前提指向结果，虚线不参与依赖遍历。","Nodes: {nodes}. Edges: {edges}. {relations}Solid arrows point from prerequisites to results. Dashed edges are not traversed."],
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
  fitView:["适应图谱","Fit graph"],
  fitViewHelp:["让所有可见节点进入视图，不改节点位置。","Fit all visible nodes without changing their positions."],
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
  overviewActive:["直接依赖 {prerequisites} 个前置 · 被 {inbound} 个结果直接使用","Direct prerequisites: {prerequisites} · Direct dependents: {inbound}"],
  overviewSummary:["{visibleNodes}/{nodes} 个节点 · {edges} 条连线。{hint}","Nodes: {visibleNodes}/{nodes} · Edges: {edges}. {hint}"],
  overviewMouseHelp:["单击看正文，双击切换中心；拖空白平移，滚轮、双指或 ＋／− 缩放。","Click to read or double-click to focus. Drag empty space to pan. Scroll, pinch or use +/− to zoom."],
  overviewNothingVisible:["点上方的「显示全部类型」恢复。","Select Show all types to restore the view."],
  overviewNodeTooltip:["{label} · 被 {count} 个结果直接使用","{label} · Direct dependents: {count}"],
  basesGraph:["分组证明关系图","Grouped proof graph"],
  basesHelp:["只显示此 Bases 视图内两端都匹配的直接证明依赖。点组可查看相邻连线，点线可查看具体依据。","Only direct proof dependencies with both ends in this Bases view are shown. Select a group to browse its connections, or select a line to inspect the proofs."],
  basesConfigure:["请在 Bases 的「分组」中选择一个笔记属性，例如 paper_id。","In Bases → Group, select a note property such as paper_id."],
  basesAmbiguous:["同一笔记落入多个分组。请选择每篇笔记只有一个值的分组属性。","A note appears in multiple groups. Choose a grouping property with only one value per note."],
  basesUngrouped:["未分组","Ungrouped"],
  basesEmpty:["此 Bases 视图没有匹配的图谱节点。","This Bases view has no matching graph nodes."],
  basesLimit:["当前范围超过安全上限（{limit} {unit}）。请缩小 Bases 筛选范围。没有显示不完整的图。","This view exceeds the safety limit ({limit} {unit}). Narrow the Bases filter. No partial graph was drawn."],
  basesUnitFiles:["篇笔记","notes"],
  basesUnitGroups:["个组","groups"],
  basesUnitNodes:["个标注节点","annotated nodes"],
  basesUnitBundles:["条组间连线","group connections"],
  basesUnitChecks:["条候选证明依赖","candidate proof dependencies"],
  basesSummary:["{groups} 组 · {nodes} 个节点 · {links} 条组间连线，包含 {cross} 条直接证明依赖","{groups} groups · {nodes} annotated nodes · {links} group connections containing {cross} direct proof dependencies"],
  basesGroupSummary:["{name} · {nodes} 个节点 · {inner} 条组内证明依赖","{name} · {nodes} nodes · {inner} within-group proof dependencies"],
  basesNoCross:["没有在筛选范围内连接其他组的证明依赖。","No proof dependencies connect this group to another group in the filtered view."],
  basesProofPanel:["组间证明依赖","Proofs between groups"],
  basesProofHint:["点击一条箭头，或先点一个组再选择连线。","Select an arrow, or select a group first and choose a connection."],
  basesBundle:["{from} → {to} · {count} 条直接证明依赖","{from} → {to} · {count} direct proof dependencies"],
  basesShowGroup:["查看 {name} 的连线","Show connections for {name}"],
  basesProofRange:["第 {start}–{end} 条，共 {count} 条","{start}–{end} of {count}"],
  basesPrevious:["上一页","Previous"],
  basesNext:["下一页","Next"],
  basesSourceTip:["在新标签页打开 {name}","Open {name} in a new tab"],
  basesProofDirection:["前置 → 结果","Prerequisite → result"],
  basesReadFail:["无法显示分组证明关系图：","Could not display the grouped proof graph: "],
  basesChanged:["笔记仍在更新。稍候会尝试重新读取。","Notes are still changing. The graph will retry shortly."],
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
  kindHelp:["设置类型名称和颜色。关系图与阅读模式的框共用类型色，编辑框保持灰色。","Set type names and colors. Graph nodes and Reading view frames share type colors. Editor frames stay gray."],
  manageKinds:["管理类型","Manage types"],
  readingDependencyButton:["阅读模式显示依赖按钮","Show dependency button in Reading view"],
  readingDependencyButtonHelp:["仅在阅读模式能定位范围框时，悬停在框内才会显示。关闭范围框或页边空间不足时，仍可使用关系图菜单。","Hover over a mapped range in Reading view to see the button. If frames are off or the margin is too narrow, use the Graph menu."],
  readingDependencyOpen:["查看此处依赖","View prerequisites"],
  readingFrames:["阅读模式显示范围框","Show range frames in Reading view"],
  readingRangeFill:["阅读模式显示范围底色","Show range fill in Reading view"],
  readingRangeFillHelp:["按节点类型为阅读范围框添加浅色底纹。若主题遮挡底色，关闭此项即可只保留边框。","Tint Reading view frames by node type. If your theme covers the fill, turn this off to keep just the outline."],
  readingFramesHelp:["仅影响阅读模式，不改变编辑框或正文。重新开启后，切换到阅读模式即可查看。","This does not change editor frames or your notes. Switch to Reading view again to see re-enabled frames."],
  framesUnavailable:["范围框未能启动，关系图仍可使用。","Range frames could not start. Graphs are still available."],
  insertRelationshipWiki:["添加关系时同时插入正文双链","Insert a wiki link when adding a relationship"],
  insertRelationshipWikiHelp:["关闭后，添加直接依赖或普通引用只会记录图谱关系，不改正文。现有双链和「将光标处双链登记为直接依赖」不受影响。","Turn off to record direct dependencies and references without changing the body text. Existing links and the command to register a link at the cursor are unaffected."],
  authorTargetDirty:["另一窗口的目标笔记与保存内容不同。请先保存后重试，未改动笔记。","The target has different text in another editor. Save it and try again. Nothing was changed."],
  authorProtectedSlot:["此处无法安全插入双链。要只建关系吗？","A wiki link is unsafe here. Record just the relationship?"],
  authorGraphOnlyChoice:["只建关系，不插双链、不添加锚点","Record only the relationship, without a wiki link or anchor"],
  authorAcrossTitle:["是否同时在目标笔记添加块锚点？","Add a block anchor to another note?"],
  authorAcrossWarning:["添加锚点会改动 {path}。撤销本篇操作不会移除该锚点。","Adding an anchor edits {path}. Undo in this note will not remove it."],
  authorAcrossOnly:["只建关系，不改目标笔记","Record the relationship only; leave the other note unchanged"],
  authorAcrossAdd:["在 {path} 添加锚点并插入双链（目标锚点需单独移除）","Add an anchor in {path} and insert the link (anchor removal is separate)"],
  authorAcrossDone:["已记录关系并插入双链。目标锚点已添加至 {path}，不随本篇撤销。","Added the relationship and link. The anchor in {path} remains if you undo here."],
  authorPartial:["操作未能安全完成，请检查 {path} 是否已添加锚点。未自动回滚。","Could not safely finish. Check {path} for a new anchor. No automatic rollback was attempted."],
  authorFailedSafe:["关系未能安全写入，请核对两篇笔记。","Could not safely save the relationship. Check both notes."],
  authorUnlinked:["已添加关系。无法确认目标块锚点，未插入正文双链。","Relationship added. No wiki link was inserted because the target block anchor could not be verified."],
  authorMetadataOnly:["已添加关系，正文未改动。","Added the relationship without changing the body text."],
  authorSettingsBusy:["设置正在保存，未修改笔记。请稍后重试。","Settings are being saved. The note was not changed. Try again shortly."],
  relationNames:["关系名称","Connection names"],
  relationNamesHelp:["仅修改显示名称，不改变方向、推导或关联类型。","Rename connections without changing their direction, traversal or type."],
  editNames:["编辑名称","Edit names"],
  graphPreview:["图谱预览","Graph preview"],
  previewHelp:["预览当前笔记或论文。已打开的图可重新打开以应用显示设置。","Preview the current note or paper. Reopen a graph to apply display settings."],
  previewButton:["查看关系图","Preview graph"],
  previewFail:["无法打开预览：","Could not open the preview: "],
  nodeKindSyntax:["选中陈述，再选择节点类型。已有类型键不能改名；删除显示设置不会修改笔记。","Select a statement and choose a node type. Existing keys cannot be renamed. Removing a display override does not change notes."],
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
  openBook:["打开整组关系图","Open whole-group graph"],
  bookGraph:["整组关系图","Whole-group graph"],
  bookChoose:["选择当前笔记所在的文件夹或已有标签","Choose an ancestor folder or an existing tag on this note"],
  bookFolder:["文件夹 · {name}","Folder · {name}"],
  bookTag:["标签 · {name}","Tag · {name}"],
  bookNeedNote:["先打开一篇笔记，再选择它所在的文件夹或已有标签。","Open a note first, then choose one of its folders or existing tags."],
  bookEmpty:["所选范围内没有可绘制的标注节点。","No annotated nodes were found in this scope."],
  bookCap:["整组视图最多支持 {nodes} 个节点、{edges} 条关系、{groups} 个分组。请选择更小范围。","The whole-group view supports up to {nodes} nodes, {edges} relationships and {groups} groups. Choose a smaller scope."],
  bookUngrouped:["未分组（无 paper_id）","Ungrouped (no paper_id)"],
  bookChapters:["折叠或展开分组","Collapse or expand groups"],
  bookChapLine:["{name} · {count} 个节点","{name} · {count} nodes"],
  overviewFullscreen:["全屏图谱","Full screen graph"],
  overviewOptions:["布局与显示","Layout & display"],
  overviewExitFullscreen:["退出全屏","Exit full screen"],
  overviewFullscreenTip:["放大图谱工作区，按 Esc 退出","Expand the graph workspace. Press Esc to exit."],
  overviewExitFullscreenTip:["恢复原来的图谱窗格，也可按 Esc","Restore the graph pane. You can also press Esc."],
  bookExpand:["展开全部","Expand all groups"],
  bookCollapse:["折叠全部","Collapse all groups"],
  keywordFilter:["筛选图谱","Filter graph"],
  keywordEntryLabel:["关键词","Keyword"],
  keywordPlaceholder:["输入标题、ID 或标签","Enter a title, ID or tag"],
  keywordContext:["显示直接相连节点","Include directly linked nodes"],
  keywordClear:["清除关键词","Clear keyword"],
  keywordResults:["匹配 {direct} 个，另显示 {near} 个直接相连节点。","{direct} matches and {near} directly linked nodes."],
  keywordNoneVisible:["当前没有显示的匹配节点。","No matching nodes are currently visible."],
  keywordNoMatch:["此图谱内没有匹配节点。","No matches in this graph."],
  keywordHidden:["另有 {count} 个匹配被现有筛选隐藏。","{count} additional matches are hidden by existing filters."],
  keywordFolded:["其中 {count} 个位于已折叠分组。","{count} of those matches are in collapsed groups."],
  bookLayout:["布局","Layout"],
  bookLayoutOverview:["概览","Overview"],
  bookLayoutProof:["证明层级","Proof tiers"],
  bookMetric:["节点大小","Node size"],
  bookDirect:["证明使用数","Proof uses"],
  bookDepth:["统计深度","Proof depth"],
  bookDepthOne:["1 层 · 只计直接","1 step · direct only"],
  bookDepthN:["最多 {depth} 层","Up to {depth} steps"],
  bookDepthHelp:["按最多 {depth} 层内使用该节点的不同证明结果计算。多条路径通向同一结果只计一次。","Counts distinct proof results that use the node within {depth} downstream steps. Multiple paths to a result count once."],
  bookReachStat:["{depth} 层内使用：{count}。","Proof uses within {depth} steps: {count}."],
  bookTotal:["总连接数","Total connections"],
  bookDirectHelp:["面积随直接使用该节点的不同证明结果增大；不计辅助关系。","Area grows with the number of distinct proof results that use the node directly. Auxiliary relationships are excluded."],
  bookTotalHelp:["面积随连接该节点的不同关系增大；计入前置、后续和辅助关系。","Area grows with distinct relationships incident to the node, including prerequisites, uses and auxiliary relationships."],
  bookSummary:["显示 {shown}/{nodes} 个节点、{visible}/{links} 条关系；全组有 {proof} 条证明边。","Showing {shown}/{nodes} nodes and {visible}/{links} relationships; the full group has {proof} proof edges."],
  bookRank:["排行榜","Ranked nodes"],
  bookMatch:["搜索结果","Search results"],
  bookSearch:["搜索标题、ID 或分组","Search titles, IDs or groups"],
  bookSearchNone:["没有匹配的节点。","No matching nodes."],
  bookRankScope:["榜单跟随节点类型筛选。次数按整个范围统计，不受折叠影响。","The ranking follows the node type filter. Scores use the full scope, even when groups are collapsed."],
  bookNodeScore:["{rank}  ·  {score}  ·  {name}","{rank}  ·  {score}  ·  {name}"],
  bookNodeStats:["直接使用：{direct}；总连接：{total}。","Direct proof uses: {direct}; total connections: {total}."],
  bookScopeFail:["无法打开整组关系图：","Could not open the whole-group graph: "],
  openPaper:["打开当前论文关系图谱","Open current paper graph"],
  openNote:["打开当前笔记关系图谱","Open current note graph"],
  openNeighborhood:["打开笔记邻域图","Open note neighborhood"],
  openNoteFirst:["请先打开一篇 Markdown 笔记。","Open a Markdown note first."],
  openCross:["打开跨论文关系图谱","Open cross-paper graph"],
  openCrossFail:["无法打开跨论文关系图谱：","Could not open the cross-paper graph: "],
  ribbon:["关系图","Graph"],
  graphFileMenu:["关系图…","Graph…"],
  graphLauncherNeedNote:["先打开一篇 Markdown 笔记，再选择关系图。","Open a Markdown note to choose a graph."],
  graphLauncherMissingFile:["这篇笔记已移动或关闭，请从当前文件重新打开关系图。","This note has moved or is no longer available. Open its graph again from the file."],
  graphLauncherNode:["节点关系图 · {title}","Node graph · {title}"],
  graphLauncherCursor:["查看光标处节点…","Inspect node at cursor…"],
  graphLauncherDependencies:["本笔记的节点依赖…","Node dependencies in this note…"],
  dependencySaveFirst:["笔记尚未同步，请保存后再查看依赖。","Save the note before viewing its dependencies."],
  chooseDependencyNode:["选择本笔记中的节点，查看它的前置依赖","Choose a node from this note to see its prerequisites"],
  graphLauncherNoNode:["此处没有可确认的唯一节点。请将光标放在节点框内再试。","No unique node at the cursor. Put the cursor inside a node frame and try again."],
  graphEntryChanged:["当前笔记或选择已变化，请重新打开。","The note or selection changed. Please reopen the graph."],
  graphPreviewEmpty:["当前笔记没有有效节点。请先选中完整陈述并创建节点。","No valid nodes in this note. Select a complete statement and create a node first."],
  graphLauncherNote:["笔记关系图","Note graph"],
  graphLauncherNeighborhood:["笔记邻域","Note neighbourhood"],
  graphLauncherPaper:["论文关系图","Paper graph"],
  graphLauncherCross:["跨论文关系图","Cross-paper graph"],
  graphLauncherBook:["整组关系图…","Whole-group graph…"],
  nodeEntry:["查看定理关系 · {id}","View node graph · {id}"],
  nodeOpenFail:["无法打开依赖图：","Could not open the node graph: "],
  noIndexedNodes:["尚未索引到有效节点。","No valid nodes have been indexed yet."],
  addRelationship:["添加关系","Add graph relationship"],
  registerWikiDependency:["将光标处双链登记为直接依赖","Register wiki link at cursor as direct dependency"],
  insertNodeTemplate:["插入节点模板","Insert graph node template"],
  templateSelection:["插入模板时只保留一个光标。要标记已有文字，请选中完整陈述并运行「创建节点或调整范围」。","Use one caret to insert a template. To mark existing text, select a complete statement and run “Create node or adjust range”."],
  templateUnsafe:["请在框外的空行、段首、段末或标题末尾插入，避开属性、代码、公式和链接。","Insert on a blank line, at a paragraph boundary or after a heading. Stay outside result ranges, properties, code, math and links."],
  templateInside:["此处已在节点范围或其标注内。请在整条标注后的空行插入。","This position is inside a node or its metadata. Use a blank line after the complete declaration."],
  templateChoose:["按名称选择模板，回车插入","Find a template by name and press Enter to insert"],
  templatePresets:["节点模板","Node templates"],
  templatePresetsHelp:["每种节点类型都有默认模板。可以为同一类型添加多套具名模板。","Each node type has a default template. Add multiple named templates for the same type."],
  templateManage:["管理模板","Manage templates"],
  templateAdd:["新增模板","Add template"],
  templateEdit:["编辑模板","Edit template"],
  templateRemove:["删除模板","Delete template"],
  templateName:["模板名称","Template name"],
  templateKind:["节点类型","Node type"],
  templateBody:["框内陈述","Statement inside the frame"],
  templateAfter:["框外续文（可选）","Text after the frame (optional)"],
  templateHelp:["使用 {{cursor}} 设置光标，或用 ${1:待填内容} 设置一处选区。陈述以普通段落开头，完整公式可放在后面。请勿填写标题、锚或元数据。","Use {{cursor}} for the caret or ${1:your text} for one selected field. Start with a paragraph; complete equations may follow. Omit headings, anchors and metadata."],
  templateAfterHelp:["例如「**证明。**」。续文不在框内，也不会自动登记依赖。","For example, **Proof.** This stays outside the frame and never creates dependencies."],
  templateNameInvalid:["模板名称需为 1–40 个字符，并且不能与已有模板重名。","Use a unique template name of 1–40 characters."],
  templateSize:["最多 64 个自定义模板。陈述需 1–4096 字符，续文最多 2048 字符。","Up to 64 custom templates. Use 1–4096 characters for the statement and at most 2048 for the text after it."],
  templateSlot:["只支持一个 {{cursor}} 或 ${1:待填内容}，不能放进公式、代码或链接。","Use at most one {{cursor}} or ${1:your text}, outside math, code and links."],
  templateBlocked:["模板只能包含普通段落与完整公式。请将证明单独放在框外，不要填写锚点、属性、代码块或标注。","Use paragraphs and complete math only. Put the proof after the frame. Omit anchors, properties, fences and declarations."],
  templateChanged:["模板或节点类型已更改，请重新选择。","The template or node type changed. Choose again."],
  templateSavedError:["未能保存模板。请检查设置后重试。","Could not save the template. Check your settings and try again."],
  templateDone:["已插入「{name}」。可撤销本次插入。","Inserted “{name}”. Undo reverses this insertion."],
  templateDefault:["**{label}。** ${1:在此填写陈述。}","**{label}.** ${1:Write the statement here.}"],
  templateDefinition:["**{label}。** ${1:在此填写定义。}","**{label}.** ${1:Write the definition here.}"],
  templateWithProof:["{label}＋证明","{label} + proof"],
  templateProof:["**证明。** ","**Proof.** "],
  templateCancel:["取消","Cancel"],
  templateSavedErrorInsert:["无法插入模板。请检查笔记和索引。","Could not insert the template. Check the note and graph index."],
  templateMissingKind:["类型已移除，请选择其他类型。","This type was removed. Choose a different type."],
  templateCustom:["自定义","Custom"],
  templateBuiltin:["内置模板（复制后编辑）","Built-in templates (copy to edit)"],
  templateCopy:["复制为新模板","Copy as new template"],
  templateCopyName:["{name} 副本","Copy of {name}"],
  templateSafeLabel:["结果","Result"],

  templateIndex:["暂时无法核实 ID 是否唯一，未修改。请稍后重试。","Could not verify that the ID is unique. Nothing was changed. Try again shortly."],
  markCommand:["创建节点或调整范围","Create node or adjust range"],
  markChoose:["选择节点类型（只选陈述，不含证明）","Choose a node type for the statement, excluding its proof"],
  markSelect:["请选择从段首到段尾的完整陈述，证明另放。","Select complete paragraphs of the statement, excluding its proof."],
  markFormat:["只支持普通 Markdown 正文和完整公式。请避开标题、属性、代码、列表和引用块。","Select Markdown paragraphs and complete formulas, not headings, properties, code, lists or quotes."],
  markMath:["请选完整的公式，避开未闭合的公式或其他区块。","Select complete formulas and stay outside unclosed blocks."],
  markFirst:["请从一个普通段落开始，公式放在后面。","Start with a text paragraph, followed by any display math."],
  markProof:["请只选择陈述，证明另放。未修改。","Select the statement without the proof. Nothing was changed."],
  markOverlap:["选区跨越其他节点或标注，未修改。","The selection overlaps another node or annotation. Nothing was changed."],
  markUnsupported:["此版本只支持新格式的节点（v1）。原笔记未改动。","This version supports only new-format nodes (v1). The note was not changed."],
  markBroken:["范围标记不完整或互相重叠，请先修复。","Repair incomplete or overlapping range markers first."],
  markConflict:["节点 ID 或范围有冲突，未修改。","A node ID or range conflicts. Nothing was changed."],
  markKind:["节点类型已更改，请重新选择。","Node types changed. Choose again."],
  markLimit:["超过标注范围的安全上限，未修改。","Range safety limit exceeded. Nothing was changed."],
  markSame:["范围未变，保留原节点。","No change to this node’s range."],
  markDone:["已标记为节点。","Marked the selection as a node."],
  markAdjusted:["范围已调整，保留原节点和关系。","Updated the range, preserving the node and its relationships."],
  markFailed:["无法完成标注，请检查笔记和索引。","Could not mark the selection. Check the note and index."],
  authorEditNote:["请在 Markdown 笔记的编辑视图里运行此命令。","Run this command in the editing view of a Markdown note."],
  authorSelection:["请取消选中文字或多光标，把光标放在来源节点的正文处。","Clear the selection or extra cursors, then put the cursor in the source node’s text."],
  authorUnsafeCursor:["请把光标放到普通正文中，不要放在标题、属性、代码或已有链接里。","Put the cursor in ordinary body text, not in a heading, frontmatter, code or existing link."],
  authorNoNode:["请先选中陈述，使用「创建节点或调整范围」。","Select the statement and choose Create node or adjust range first."],
  authorAmbiguous:["来源或目标不唯一。请确认节点 ID 和范围。","The source or target is ambiguous. Check the node IDs and ranges."],
  authorMalformed:["这处节点标注不完整或格式有误，未修改。","This node block is incomplete or invalid. Nothing was changed."],
  authorChooseSource:["这处引用属于哪个结果？","Which result uses this citation?"],
  authorRangeInvalid:["无法确认唯一节点。请检查范围标记和节点 ID。","Could not verify a unique node. Check the range markers and node ID."],
  authorChooseKind:["选择要添加的关系","Choose a relationship to add"],
  authorDependency:["本节点使用目标（目标 → 本节点）","This node uses the target (target → this node)"],
  authorReference:["普通引用（虚线，不计入证明）","Reference (dashed, not a proof dependency)"],
  authorChooseTarget:["搜索并选择目标节点","Search for a target node"],
  authorNoTargets:["没有其他可选节点。","No other indexed nodes are available."],
  authorChanged:["笔记、光标或当前标签页变了，未修改。请重新运行命令。","The note, cursor or active tab changed. Nothing was changed. Run the command again."],
  authorTargetChanged:["目标已变化或无法准确定位。未修改。","The target changed or could not be resolved. Nothing was changed."],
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
  const nodeTemplates=graphTemplateRecords(raw?.nodeTemplates);
  return {...(nodeTemplates.length?{nodeTemplates}:{}),language,inferMathHeadings:recognizesMathHeadings(raw),nodeKinds,relationshipLabels,mathRelationLabels,insertRelationshipWiki:raw?.insertRelationshipWiki!==false,readingFrames:raw?.readingFrames!==false,readingRangeFill:raw?.readingRangeFill!==false,readingDependencyButton:raw?.readingDependencyButton===true};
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
// Copy indexed slices so V8 cannot keep the full Markdown string alive.
function copyIndexText(text){return text.split("").join("");}
function readPaperId(text){
  const front=/^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]||"";
  return copyIndexText(/^paper_id:\s*["']?([A-Za-z][A-Za-z0-9._-]*)["']?\s*$/m.exec(front)?.[1]||"");
}
// Declarations are virtual one-line blocks on closing boundaries. They reuse
// native anchor validation, per-note scope, core deltas and the normal reader.
function mgDerivedTitle(row){
  const raw=row.replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"").trim();
  // A body wiki, including one inserted by the relationship command, must not
  // silently rename the result to its target. Keep links only as a last resort.
  const head=raw.slice(0,512),plain=head.replace(/\[\[[^\]\n]+\]\]/g," ").trim();
  const text=plain||head.replace(/\[\[([^\]\n]+)\]\]/g,(_,v)=>v.split("|").at(-1));
  return [...graphHeadingDisplay(text.replace(/[\t ]+/g," "))].slice(0,96).join("").trim();
}
function scan(text,path,settings,blockRanges=null,preparedOutline=null,byFence=null,context=null) {
  if(!text.includes("math-range"))return {nodes:[],errors:[]};
  const tr=graphTranslator(settings),outline=preparedOutline??graphAuthorOutline(text);
  const {rows,headings,fences,rangeScan}=outline;
  if(context){context.rows=rows;context.fences=fences;context.rangeScan=rangeScan;context.titleLines=new Map();}
  const nodes=[],errors=[],paper=readPaperId(text);
  if(rangeScan.limited||rangeScan.broken)errors.push(tr(rangeScan.limited?"markLimit":"markBroken"));
  let heading="",h=0;
  for(const fence of fences){
    if(fence.tag!==TAG)continue;
    const {range}=fence,{id,data,startLine,endLine}=range;
    while(h<headings.length&&headings[h].line<fence.start){
      const current=headings[h++];heading=current.setext?"":current.name;
    }
    let first=startLine;
    while(first<=endLine&&!rows[first].trim())first++;
    const title=data.title||first<=endLine&&mgDerivedTitle(rows[first]);
    if(!title||graphHasControls(title,true)||headings[h-1]?.endHeading>=startLine){
      errors.push(tr("scanError",{path,line:fence.start+1,message:tr("markBroken")}));continue;
    }
    if(context&&!data.title)context.titleLines.set(first,nodes.length);
    const native=data.anchor??graphExistingParagraphAnchor(outline,first,endLine);
    const node={id:copyIndexText(id),title:copyIndexText(title),anchor:native?copyIndexText(native):undefined,kind:copyIndexText(data.kind),
      deps:(data.depends_on||[]).map(copyIndexText),related:(data.related_to||[]).map(term=>{
        const [target,kind]=term.split("@");return {id:copyIndexText(target),kind:copyIndexText(kind)};
      }),path,paper,heading:copyIndexText(heading),tags:(data.tags||[]).map(copyIndexText),remark:copyIndexText(data.remark||"")};
    nodes.push(node);byFence?.set(fence.start,node);
  }
  if(rangeScan.ranges.length!==nodes.length&&!errors.length)errors.push(tr("markBroken"));
  // A v1 declaration belongs to its paired range, not to a native block.
  // Only consumers that need native links pay for checking physical markers.
  if(nodes.length&&(blockRanges||context)){
    const spans=blockRanges??new Map();
    mgGraphAnchorSpans(outline,nodes,spans);
    if(context){
      // -1 means explicitly unverified. Undefined is used by projections that
      // receive no parser evidence and must not be substituted here.
      context.anchorLines=new Map();
      for(const n of nodes)context.anchorLines.set(n.id,spans.get(n.id)?.start??-1);
    }
  }
  return {nodes,errors};
}

// A user may already have written a native block ID after creating a frame.
// Only the end of a complete first paragraph is eligible. A declaration, if
// present, always wins: editing or moving a declared marker cannot rebind it.
function graphExistingParagraphAnchor(outline,first,last){
  const {rows,opaque}=outline;
  let end=first;
  while(end<=last&&rows[end].trim()&&!/^ {0,3}(?:\$\$|\\\[)/.test(rows[end])){
    if(opaque.has(end)||graphUnsafeParagraphRow(rows[end]))return;
    end++;
  }
  if(end===first)return;
  const row=rows[end-1],match=NATIVE_PARAGRAPH_ANCHOR.exec(row);
  if(!match||graphAuthorUnsafeMath(outline,end-1,row.lastIndexOf("^")))return;
  // With no explicit binding, several existing paragraph IDs must not make
  // the first one the implicit destination of the entire statement.
  for(let i=first;i<=last;i++){
    if(i===end-1||opaque.has(i)||!NATIVE_ANY_BLOCK_MARK.test(rows[i]))continue;
    if(!graphAuthorUnsafeMath(outline,i,rows[i].lastIndexOf("^"))&&!graphAuthorInFence(outline,i))return;
  }
  return match[1];
}
function graphUnsafeParagraphRow(row){
  // Markdown thematic breaks may contain spaces. Table separators do not
  // require outer pipes. Neither can be turned into an anchored paragraph.
  if(/^\s*[-_*][\s*_-]*$/.test(row)||row.includes("|")&&/^[\t :|=-]+$/.test(row))return true;
  return /^(?: {4}| {0,3}\t| {0,3}(?:[>#|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|(?:---+|\*\*\*+|___+)\s*$|\[[^\]]+\]:))/.test(row);
}

// Masked examples are not native locators. A duplicate claim, duplicate marker,
// mismatch or placement outside this exact range invalidates only the locator.
function mgGraphAnchorSpans(outline,nodes,spans){
  const claims=new Map(),nodesById=new Map();
  for(const n of nodes){
    if(!n.anchor)continue;
    nodesById.set(n.id,n.anchor);
    const key=n.anchor.toLowerCase();
    claims.set(key,claims.has(key)?null:{node:n,line:-1});
  }
  if(!claims.size)return;
  let i=0;
  for(let line=outline.body;line<outline.rows.length;line++){
    const fence=outline.fences[i];
    if(fence?.start===line){
      if(fence.end===null)break;
      line=fence.end;i++;continue;
    }
    if(outline.opaque.has(line))continue;
    const row=outline.rows[line],m=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(!m)continue;
    const key=m[1].toLowerCase(),record=claims.get(key);
    if(!record)continue;
    const marker=row.lastIndexOf("^"+m[1]);
    if(outline.math.get(line)?.some(([from,to])=>marker>=from&&marker<to))continue;
    if(record.line!==-1||m[1]!==record.node.anchor||!NATIVE_PARAGRAPH_ANCHOR.test(row))claims.set(key,null);
    else record.line=line;
  }
  for(const {id,data,startLine,endLine} of outline.rangeScan.ranges){
    const key=data.anchor??nodesById.get(id);
    if(!key)continue;
    const claim=claims.get(key.toLowerCase());
    if(claim?.node.id===id&&startLine<=claim.line&&claim.line<=endLine)
      spans.set(id,{start:claim.line,end:endLine+1});
  }
}

function blockProofSection(text,n){return graphLocationBody(text,n);}
const MGIndex={
...(()=>{const module={exports:{}};
"use strict";

/**
 * Single, synchronous, versioned commit point for the block index.
 * The public Map/Set collections are live, not historic snapshots. A caller awaiting
 * I/O must recheck generation; consumers must not mutate index values themselves.
 * Files are losslessly reconciled from scan(), or patched by exact old/new records.
 * No chapter ownership, raw note text, DOM, or derived chapter edges are retained here.
 */
function createGraphCore({scan,settings,duplicateMessage=id=>"Duplicate node ID: "+id,onError=()=>{}}={}) {
  const nodes=new Map(),duplicates=new Set(),tags=new Map(),usedBy=new Map();
  const papers=new Map(),crossByPaper=new Map(),relatedBy=new Map();
  const records=new Map(),claims=new Map(),issues=new Map(),listeners=new Set();
  const crossSlots=new Map(),relatedSlots=new Map();
  let generation=0,locked=false,closed=false;
  const index={nodes,duplicates,errors:[],tags,usedBy,papers,crossByPaper,relatedBy,settings,generation,nodeRevision:0};
  const sameList=(a,b,eq=(x,y)=>x===y)=>a.length===b.length&&a.every((x,i)=>eq(x,b[i]));
  const sameRel=(x,y)=>x.id===y.id&&x.kind===y.kind;
  function same(a,b){
    return a===b||!!a&&!!b&&a.id===b.id&&a.path===b.path&&a.paper===b.paper&&a.heading===b.heading&&
      a.title===b.title&&a.kind===b.kind&&a.anchor===b.anchor&&a.remark===b.remark&&
      sameList(a.deps,b.deps)&&sameList(a.tags,b.tags)&&sameList(a.related,b.related,sameRel);
  }
  function requireState(condition,code){if(!condition)throw Error(code);}
  const validId=id=>typeof id==="string"&&/^[A-Za-z][A-Za-z0-9._-]*$/.test(id);
  function verified(n,path){
    requireState(n&&validId(n.id)&&n.path===path&&typeof n.title==="string"&&typeof n.paper==="string"&&
      typeof n.heading==="string"&&Array.isArray(n.deps)&&n.deps.every(validId)&&
      Array.isArray(n.tags)&&n.tags.every(tag=>typeof tag==="string")&&
      Array.isArray(n.related)&&n.related.every(r=>r&&validId(r.id)&&
        ["method","example","related","note"].includes(r.kind))&&
      (n.kind===undefined||typeof n.kind==="string"&&/^[a-z][a-z0-9-]{0,31}$/.test(n.kind))&&
      (n.anchor===undefined||typeof n.anchor==="string"&&/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/.test(n.anchor))&&
      (n.remark===undefined||typeof n.remark==="string"),"INVALID_NODE");
    requireState(new Set([...n.deps,...n.related.map(r=>r.id)]).size===n.deps.length+n.related.length,"CONFLICTING_EDGE");
    return Object.freeze({...n,deps:Object.freeze([...n.deps]),tags:Object.freeze([...n.tags]),
      related:Object.freeze(n.related.map(r=>Object.freeze({...r})))});
  }
  function stage(file,seen,touched){
    const {path}=file;
    requireState(typeof path==="string"&&path&&!seen.has(path),"DUPLICATE_OR_INVALID_PATH");seen.add(path);
    const fields=["text","parsed","deleted","edits"].filter(k=>Object.hasOwn(file,k));
    requireState(fields.length===1,"INVALID_OPERATION");
    const prev=records.get(path),patch=new Map();
    let errors;
    if(fields[0]==="edits"){
      requireState(prev&&!prev.errors.length&&Array.isArray(file.edits),"NEED_RECONCILIATION");
      errors=prev.errors;
      for(const edit of file.edits){
        const {id,before,after}=edit,existing=prev.byId.get(id)||[];
        requireState(validId(id)&&!patch.has(id)&&existing.length<=1&&
          Object.hasOwn(edit,"before")&&Object.hasOwn(edit,"after")&&
          (before===null?!existing.length:before&&before.id===id&&same(existing[0],before)),"STALE_RECORD");
        requireState(after===null||after&&after.id===id,"INVALID_EDIT");
        patch.set(id,after===null?[]:[verified(after,path)]);
      }
    }else{
      if(fields[0]==="deleted")requireState(file.deleted===true,"INVALID_DELETE");
      if(fields[0]==="text")requireState(typeof file.text==="string"&&typeof scan==="function","INVALID_TEXT");
      const parsed=file.deleted?{nodes:[],errors:[]}:fields[0]==="parsed"?file.parsed:scan(file.text,path,index.settings);
      requireState(parsed&&Array.isArray(parsed.nodes)&&Array.isArray(parsed.errors)&&
        parsed.errors.every(msg=>typeof msg==="string"),"INVALID_PARSE");
      errors=parsed.errors.slice();
      if(prev)for(const id of prev.byId.keys())patch.set(id,[]);
      for(const raw of parsed.nodes){
        const n=verified(raw,path);
        if(!patch.has(n.id))patch.set(n.id,[]);
        patch.get(n.id).push(n);
      }
    }
    for(const [id,list] of patch){
      if(sameList(prev?.byId.get(id)||[],list,same))patch.delete(id);else touched.add(id);
    }
    return {path,patch,errors,prev,drop:file.deleted===true};
  }
  function addTo(map,key,id){let set=map.get(key);if(!set)map.set(key,set=new Set());set.add(id);}
  function removeFrom(map,key,id){const set=map.get(key);if(set?.delete(id)&&!set.size)map.delete(key);}
  // Keep the legacy arrays for graph/API readers and a slot per entry for O(1) detach.
  function editList(map,slots,group,key,value){
    let list=map.get(group),pos=slots.get(group);
    if(value){
      if(!list){map.set(group,list=[]);slots.set(group,pos=new Map());}
      if(!pos.has(key)){pos.set(key,list.length);list.push(value);}
      return;
    }
    if(!pos?.has(key))return;
    const i=pos.get(key),last=list.pop();pos.delete(key);
    if(i<list.length){
      list[i]=last;
      pos.set(map===relatedBy?last.source:edgeKey(last.source,last.target,last.kind||"proof"),i);
    }
    if(!list.length){map.delete(group);slots.delete(group);}
  }
  function reverse(n,add){
    const act=add?addTo:removeFrom;
    if(n.paper)act(papers,n.paper,n.id);
    for(const tag of n.tags)act(tags,tag,n.id);
    // Keep references even when a target is missing/duplicated. Restoring its ID
    // must repair all incoming links without parsing any other note.
    for(const id of n.deps)act(usedBy,id,n.id);
    for(const r of n.related)editList(relatedBy,relatedSlots,r.id,n.id,
      add?{source:n.id,target:r.id,kind:r.kind}:null);
  }
  const edgeKey=(source,target,kind)=>JSON.stringify([kind,source,target]);
  function edge(source,target,kind){return {key:edgeKey(source,target,kind),source,target,kind,aux:kind!=="proof"};}
  function* outgoing(n){
    if(!n)return;
    for(const id of n.deps)if(nodes.has(id))yield edge(n.id,id,"proof");
    for(const r of n.related)if(nodes.has(r.id))yield edge(n.id,r.id,r.kind);
  }
  function* edges(){for(const n of nodes.values())yield* outgoing(n);}
  function* incident(id){
    if(!nodes.has(id))return;
    yield* outgoing(nodes.get(id));
    for(const source of usedBy.get(id)||[])if(source!==id)yield edge(source,id,"proof");
    for(const r of relatedBy.get(id)||[])if(r.source!==id)yield edge(r.source,id,r.kind);
  }
  function affected(ids){
    const out=new Map();
    for(const id of ids)for(const e of incident(id)){
      if(e.source!==id&&ids.has(e.source))continue;
      out.set(e.key,e);
    }
    return out;
  }
  function bridge(e,add){
    const from=nodes.get(e.source)?.paper,to=nodes.get(e.target)?.paper;
    if(!from||!to||from===to)return;
    const item=add?{source:e.source,target:e.target,aux:e.aux,kind:e.aux?e.kind:undefined,bridge:true}:null;
    editList(crossByPaper,crossSlots,from,e.key,item);
    editList(crossByPaper,crossSlots,to,e.key,item);
  }
  function fail(code){return {ok:false,code,generation};}
  function apply(tx){
    if(closed)return fail("DISPOSED");
    if(locked)return fail("REENTRANT");
    if(!tx||tx.base!==generation)return fail("STALE_GENERATION");
    if(!Array.isArray(tx.files))return fail("INVALID_TRANSACTION");
    const paths=new Set(),touched=new Set(),plans=[];
    locked=true;
    try{
      // Read, validate and normalize ALL inputs before modifying any live map.
      try{for(const file of tx.files)plans.push(stage(file,paths,touched));}
      catch(error){return fail(error?.message||"INVALID_TRANSACTION");}
      const prior=new Map();
      for(const id of touched)prior.set(id,nodes.get(id));
      const refreshErrors=plans.some(p=>p.prev?.errors.length||p.errors.length)||
        [...touched].some(id=>duplicates.has(id));
      for(const p of plans){
        const record=p.prev||{byId:new Map()};
        record.errors=p.errors;
        if(p.errors.length)issues.set(p.path,p.errors);else issues.delete(p.path);
        for(const [id,values] of p.patch){
          let owners=claims.get(id);
          if(values.length){
            if(!owners)claims.set(id,owners=new Map());
            owners.set(p.path,values);record.byId.set(id,values);
          }else{
            record.byId.delete(id);
            if(owners?.delete(p.path)&&!owners.size)claims.delete(id);
          }
        }
        if(p.drop)records.delete(p.path);else records.set(p.path,record);
      }
      const changedIds=[],structural=new Map();
      let duplicateChanged=false;
      for(const id of touched){
        const owners=claims.get(id),only=owners?.size===1?owners.values().next().value:null;
        const old=prior.get(id),next=only?.length===1?only[0]:undefined;
        const isDuplicate=!!owners&&!next;
        if(duplicates.has(id)!==isDuplicate){
          duplicateChanged=true;
          if(isDuplicate)duplicates.add(id);else duplicates.delete(id);
        }
        if(!same(old,next)||!next)changedIds.push(id);
        if(!old||!next||old.paper!==next.paper||!sameList(old.tags,next.tags)||
             !sameList(old.deps,next.deps)||!sameList(old.related,next.related,sameRel))structural.set(id,next);
      }
      const structuralIds=new Set(structural.keys()),oldEdges=affected(structuralIds);
      for(const e of oldEdges.values())bridge(e,false);
      for(const id of changedIds){
        const old=prior.get(id),next=structural.has(id)?structural.get(id):claims.get(id).values().next().value[0];
        if(old&&structural.has(id))reverse(old,false);
        if(next)nodes.set(id,next);else nodes.delete(id);
        if(next&&structural.has(id))reverse(next,true);
      }
      const newEdges=affected(structuralIds);
      for(const e of newEdges.values())bridge(e,true);
      if(refreshErrors||duplicateChanged||tx.refreshErrors===true){
        const messages=[];
        for(const errs of issues.values())for(const msg of errs)messages.push(msg);
        for(const id of duplicates){
          try{messages.push(duplicateMessage(id,index.settings));}
          catch{messages.push("Duplicate node ID: "+id);}
        }
        index.errors=messages;
      }
      const diff=(a,b)=>Array.from(a.values()).filter(e=>!b.has(e.key));
      // A committed file generation may have changed only native headings / reference sites.
      if(changedIds.length)index.nodeRevision++;
      if(paths.size||tx.refreshErrors)index.generation=++generation;
      const result={ok:true,generation,index,paths:[...paths],changedIds,
        addedEdges:diff(newEdges,oldEdges),removedEdges:diff(oldEdges,newEdges)};
      if(paths.size)for(const listener of [...listeners]){
        try{listener(result);}catch(error){try{onError(error);}catch{}}
      }
      return result;
    }finally{locked=false;}
  }
  function subscribe(listener){
    if(closed||typeof listener!=="function")throw Error("Invalid graph subscription");
    listeners.add(listener);return ()=>listeners.delete(listener);
  }
  function dispose(){
    if(locked)throw Error("REENTRANT");
    closed=true;
    for(const map of [records,claims,issues,crossSlots,relatedSlots,nodes,duplicates,tags,usedBy,
      papers,crossByPaper,relatedBy,listeners])map.clear();
    index.errors=[];index.generation=++generation;
  }
  return {apply,subscribe,dispose,edges,incident,index,sameNode:same,get generation(){return generation;},
    get subscriberCount(){return listeners.size;},get disposed(){return closed;}};
}
module.exports={createGraphCore};

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

// Pure model: host injects the official @codemirror/state classes. No Obsidian,
// editor UI, node-index reads, or dependencies on on-disk Markdown rewrites.
const {readRangeEnd,packRangeEnd,mgIdentity}=(()=>{const module={exports:{}};
"use strict";
// One canonical declaration, only on the closing boundary of the bounded range.
// Kept as a host-independent codec so Graph and the renderer can use the same tests.
const MG_END_LIMIT=16384, MG_REL_LIMIT=256;
const mgIdentity=s=>typeof s==="string"&&/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(s)&&!s.includes("--");
const mgScalar=(s,n)=>typeof s==="string"&&s.length>0&&s.length<=n&&!/[\u0000-\u001f\u007f\u2028\u2029]/.test(s);
// The wire form is intentionally strict. Exact re-encoding also catches duplicated
// JSON keys, non-canonical escaping, unsupported keys and attempts to smuggle markup.
function packRangeEnd(id,data){
  if(!mgIdentity(id)||!data||data.v!==1||
     typeof data.kind!=="string"||!/^[a-z][a-z0-9-]{0,31}$/.test(data.kind)||
     data.anchor!==undefined&&(typeof data.anchor!=="string"||!/^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/.test(data.anchor)))
    return null;
  const out={v:1,kind:data.kind},seen=new Set([id]);
  if(data.anchor!==undefined)out.anchor=data.anchor;
  if(data.title!==undefined){if(!mgScalar(data.title,256))return null;out.title=data.title;}
  for(const key of ["depends_on","related_to"]){
    if(data[key]===undefined)continue;
    const values=data[key];
    if(!Array.isArray(values)||!values.length||values.length+seen.size-1>MG_REL_LIMIT)return null;
    for(const entry of values){
      if(!mgScalar(entry,140))return null;
      const target=key==="depends_on"?entry:/^([^@]+)@(?:note|related|method|example)$/.exec(entry)?.[1];
      if(!mgIdentity(target)||seen.has(target))return null;
      seen.add(target);
    }
    out[key]=values;
  }
  if(data.tags!==undefined){
    if(!Array.isArray(data.tags)||!data.tags.length||data.tags.length>32||
       !data.tags.every(t=>mgScalar(t,64))||new Set(data.tags).size!==data.tags.length)return null;
    out.tags=data.tags;
  }
  if(data.remark!==undefined){if(!mgScalar(data.remark,512))return null;out.remark=data.remark;}
  const json=JSON.stringify(out).replace(/[<>%]|-(?=-)|\[(?=\[)|\](?=\])/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  const row="<!-- math-range:end "+id+" "+json+" -->";
  return row.length<=MG_END_LIMIT?row:null;
}
function readRangeEnd(row){
  if(typeof row!=="string"||row.length>MG_END_LIMIT||!row.startsWith("<!-- math-range:end ")||/[\n\r\u2028\u2029]/.test(row))return null;
  const clean=row.trimEnd();
  const m=/^<!-- math-range:end ([A-Za-z][A-Za-z0-9._-]{0,127}) (\{[^\r\n<>]+\}) -->$/.exec(clean);
  if(!m)return null;
  try{
    const data=JSON.parse(m[2]);
    return packRangeEnd(m[1],data)===clean?{id:m[1],data}:null;
  }catch{return null;}
}
module.exports={readRangeEnd,packRangeEnd,mgIdentity,MG_END_LIMIT,MG_REL_LIMIT};


return module.exports;})();
const MATH_RANGE_MARKER = /^<!-- math-range:start ([A-Za-z][A-Za-z0-9_.-]{0,127}) -->[ \t]*$/;
const MAX_DOC_LINES = 100000;
const MAX_DOC_CHARS = 4000000;
const MAX_MARKERS = 8192;
const KNOWN_RAW_BLOCK_TAG = /^(?:pre|script|style|textarea|div|table|section|article|aside|figure|blockquote|details|summary|ul|ol|li|dl|h[1-6])$/i;
const HTML_TAG_LINE = /^ {0,3}<\/?([A-Za-z][A-Za-z0-9:-]*)(?:[\t />]|$)/;

// One scanner per document. Preserve comment state across rows, but a literal
// comment token in a matched same-line code span does not mask later results.
function graphComments(){
  let until="";
  const token=/\x60+|<!--|%%/g;
  function read(row){
    // Disabling a complete result with a surrounding comment must not let
    // its own paired math-range delimiters reactivate the declaration.
    if(until==="-->"&&/^\s*<!--\s*math-range\s*:/.test(row))return 0;
    if(!until&&!row.includes("%%")&&!row.includes("<!--"))return -1;
    let first=until?0:-1,offset=0,ticks;
    while(offset<row.length){
      if(until){
        const end=row.indexOf(until,offset);
        if(end<0)break;
        offset=end+until.length;until="";continue;
      }
      token.lastIndex=offset;
      const match=token.exec(row);
      if(!match)break;
      const at=match.index,word=match[0];offset=token.lastIndex;
      let slash=at;
      while(slash>0&&row[slash-1]==="\\")slash--;
      if((at-slash)%2)continue;
      if(word[0]==="\x60"){
        if(!ticks){
          ticks=new Map();const last=new Map(),runs=[...row.matchAll(/\x60+/g)];
          for(let i=runs.length-1;i>=0;i--){
            const {0:s,index}=runs[i];
            if(last.has(s.length))ticks.set(index,last.get(s.length));
            last.set(s.length,index+s.length);
          }
        }
        offset=ticks.get(at)??offset;
        continue;
      }
      if(first<0)first=at;
      until=word==="%%"?"%%":"-->";
    }
    return first;
  }
  return {read,get active(){return !!until;}};
}

// Shared by the range scanner and the editor/index outline. Ignore tokens
// inside raw HTML including a multiline preformatted example after a heading.
function graphRawBlock(){
  let raw=null;
  return text=>{
    if(!raw){
      const tag=HTML_TAG_LINE.exec(text)?.[1];
      if(!tag||!KNOWN_RAW_BLOCK_TAG.test(tag)||text.trimStart().startsWith("</"))return false;
      raw={depth:0,events:new RegExp("<(/?)"+tag+"(?=[\\t />])[^>]*>","gi")};
      // A raw opening tag can place its attributes on following lines.
      // Keep it opaque until closed, without retaining the raw tag text.
      if(!text.includes(">")){raw.depth=1;raw.pending=true;return true;}
    }else if(raw.pending){
      const close=text.indexOf(">");
      if(close<0)return true;
      raw.pending=false;
      if(text[close-1]==="/")raw.depth--;
      text=text.slice(close+1);
    }
    for(const event of text.matchAll(raw.events)){
      if(event[1])raw.depth--;
      else if(!event[0].endsWith("/>"))raw.depth++;
    }
    if(raw.depth<=0)raw=null;
    return true;
  };
}

// Four columns of indentation introduce literal code, not another annotation.
function graphIndentedCode(row){return /^(?: {4}| {0,3}\t)/.test(row);}
function scanMathRanges(doc) {
  const ranges = [], pending = [], bad = new Set(), seen = new Set();
  let examined = 0, markers = 0, pos = 0, fence = null, math = "", yaml = false;
  let broken=false,unsupported=0;
  const result = (value, limited = false) => ({ranges:value,examined,limited,unsupported:unsupported>0,broken:broken||markers-unsupported!==2*value.length});
  if (doc.lines > MAX_DOC_LINES || doc.length > MAX_DOC_CHARS) return result([], true);
  const comments=graphComments(),rawBlock=graphRawBlock();
  for (const text of doc.iterLines()) {
    const from = pos;
    pos += text.length + 1;
    examined++;
    if (examined === 1 && /^\uFEFF?---[ \t]*$/.test(text)) { yaml = true; continue; }
    if (yaml) { if (/^(?:---|\.\.\.)[ \t]*$/.test(text)) yaml = false; continue; }
    if (fence) {
      const end = /^ {0,3}([\x60~]+)[ \t]*$/.exec(text)?.[1];
      if (end && end.length >= fence.length && [...end].every(c => c === fence[0])) fence = null;
      continue;
    }
    if (comments.active) { comments.read(text); continue; }
    if (math) { if (text.includes(math)) math = ""; continue; }
    if (rawBlock(text)||graphIndentedCode(text)) continue;
    const close=readRangeEnd(text),open=MATH_RANGE_MARKER.exec(text);
    const id=close?.id??open?.[1];
    if(!id&&/^\s*<!--\s*math-range\s*:/.test(text)){
      // A complete bare pair has no v1 payload. It is unsupported, not
      // corrupt. Never make it an identity, a range, or a dependency.
      if(pending.length===1&&text.trimEnd()==="<!-- math-range:end "+pending[0].id+" -->"){
        pending.pop();unsupported++;continue;
      }
      broken=true;
      const hinted=/^\s*<!--\s*math-range\s*:\s*(?:start|end)\s+([A-Za-z0-9_.-]+)/.exec(text)?.[1];
      if(hinted){bad.add(hinted);doc.onMarker?.(hinted,examined-1);}
      for(const entry of pending)bad.add(entry.id);
    }
    if(id){
      if(++markers>MAX_MARKERS)return result([],true);
      doc.onMarker?.(id,examined-1);
      const kind=open?"start":"end",event=kind+":"+id;
      if(!mgIdentity(id))bad.add(id);
      if (seen.has(event)) bad.add(id);
      seen.add(event);
      if (kind === "start") {
        if (pending.length) {
          bad.add(pending[pending.length - 1].id);
          bad.add(id);
        }
        pending.push({ id, from: pos, first:examined });
      } else {
        const top = pending[pending.length - 1];
        if (!top || top.id !== id) {
          bad.add(id);
          for (const open of pending) bad.add(open.id);
          pending.length = 0;
        } else {
          pending.pop();
          if (pending.length === 0 && top.from < from) ranges.push({ id, data:close.data, from: top.from, to: from, startLine:top.first, endLine:examined-2 });
        }
      }
      continue;
    }
    const openedFence = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(text);
    if (openedFence && (openedFence[1][0] !== "\x60" || !openedFence[2].includes("\x60"))) {
      fence = openedFence[1];
      continue;
    }
    const dm = /^ {0,3}(\$\$|\\\[)/.exec(text);
    if (dm) {
      const close = dm[1] === "$$" ? "$$" : "\\]";
      if (!text.slice(dm[0].length).includes(close)) math = close;
      continue;
    }
    comments.read(text);
  }
  for (const open of pending) bad.add(open.id);
  return result(ranges.filter(r => !bad.has(r.id)));
}

// Range grammar with line numbers
// and lexical guards shared with declarations. No cross-plugin private objects.
function graphFileContext(text,path,parsed,review){
  const guards=[],ranges=new Map();
  if(!text.includes("math-range"))return {guards,ranges};
  const rows=review?.rows??text.split(/\r?\n/);
  // Keep one ordered interval list. Front matter, fenced blocks and possible
  // multi-line Setext titles may overlap; binary search requires non-overlap.
  // A range is emitted at its final row, so a backwards merge is amortized O(1).
  function guard(first,last){
    while(guards.length&&guards[guards.length-1][1]+1>=first){
      const [a,b]=guards.pop();first=Math.min(first,a);last=Math.max(last,b);
    }
    guards.push([first,last]);
  }
  let front=/^\uFEFF?---[ \t]*$/.test(rows[0]), paragraph=0, fence=null;
  let current=0;
  const collect=function*(){
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      // readPaperId can consume a scalar on a later line, including after blank
      // lines. Keep malformed/ambiguous front matter conservative until the
      // exact closer accepted by that parser. Never mark the scalar as prose.
      if(front&&i>0&&row==="---"){guard(0,i);front=false;}
      // The host's metadata cache owns the title and level. This is only a
      // conservative edit guard: include every possible preceding title line.
      if(/^ {0,3}(?:-+|=+)[ \t]*$/.test(row)){guard(paragraph,i);paragraph=i+1;}
      else if(!row.trim())paragraph=i+1;
      if(review?.fences){
        const span=review.fences[current];
        if(span&&(span.end??rows.length-1)===i){
          guard(span.start,i);current++;
        }
        yield row;continue;
      }
      const m=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(row);
      if(m){
        if(!fence)fence={line:i,char:m[1][0],len:m[1].length};
        else if(m[1][0]===fence.char&&m[1].length>=fence.len&&!m[2].trim()){
          guard(fence.line,i);fence=null;
        }
      }
      yield row;
    }
    if(fence)guard(fence.line,rows.length);
    if(front)guard(0,rows.length);
  };
  if(review&&text.includes("math-range:")&&(rows.length>MAX_DOC_LINES||text.length>MAX_DOC_CHARS))review.limited=true;
  if((text.includes("<!-- math-range:")||review&&text.includes("math-range:"))&&rows.length<=MAX_DOC_LINES&&text.length<=MAX_DOC_CHARS){
    // Reuse the paired records and plaintext guard walk: do not deserialize twice.
    const result=review?.rangeScan??scanMathRanges({lines:rows.length,length:text.length,iterLines:collect,onMarker:review?.onMarker});
    if(review?.rangeScan){
      if(!review.lookupOnly)for(const unused of collect()){}
      if(review.onMarker)for(const r of result.ranges){
        review.onMarker(r.id,r.startLine-1);review.onMarker(r.id,r.endLine+1);
      }
    }
    if(review&&result.limited)review.limited=true;
    if(result.limited)return {guards:[[0,rows.length]],ranges};
    const ids=new Set(),dups=new Set();
    for(const node of parsed.nodes){if(ids.has(node.id))dups.add(node.id);ids.add(node.id);}
    for(const {id,startLine,endLine} of result.ranges)if(ids.has(id)&&!dups.has(id)&&startLine<=endLine)
      ranges.set(id,{path,startLine,endLine});
  }else for(const unused of collect()){}
  return {guards,ranges};
}
module.exports={graphFileContext,scanMathRanges,rangeGrammar:Object.freeze({scanMathRanges,MATH_RANGE_MARKER,MAX_DOC_LINES,MAX_DOC_CHARS,KNOWN_RAW_BLOCK_TAG,HTML_TAG_LINE})};
Object.assign(module.exports,{graphIndentedCode,graphComments,graphRawBlock,readRangeEnd,packRangeEnd,scanMathRanges});

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

/* Only attached editors carry a short-lived, bounded proof of equivalent text edits.
 * We do not infer identity from stat, equal sizes, an event order, or a cached title.
 * A Vault event does not carry CodeMirror's transaction token. Confirm the persisted
 * bytes once on the affected file before reusing its parse; no scan on keystrokes.
 */
function createGraphEditorWitnesses(){
  const active=new Set(), MAX_SOURCE=2_000_000, MAX_EDITS=256;
  const stats={inspectedLines:0,verified:0,verifiedChars:0};
  function detach(s){s.source=null;s.changes=null;s.base=null;s.titles=null;s.count=0;}
  function editor(path){
    const s={path};active.add(s);
    return {
      update(u,nextPath=path){
        if(nextPath!==s.path){s.path=nextPath;detach(s);return;}
        if(!u.docChanged||!s.base)return;
        if(++s.count>MAX_EDITS||u.state.doc.length>MAX_SOURCE){detach(s);return;}
        let ok=true;
        try{
          u.changes.iterChangedRanges((a,b,c,d)=>{
            if(!ok)return;
            const old=u.startState.doc.lineAt(a),row=u.state.doc.lineAt(c);
            stats.inspectedLines+=2;
            if(old.number!==row.number||old.to<b||row.to<d||old.length>16384||row.length>16384||
              !graphBodyEdit(old.text,row.text)||guarded(s.base.guards,old.number-1)){ok=false;return;}
            // The first statement line can be an automatic title. Save just the
            // changed scalar against this entry; never serialize or parse a doc.
            const i=s.base.titleLines?.get(old.number-1);
            if(i!==undefined){
              const title=mgDerivedTitle(row.text);
              if(!title||graphHasControls(title,true)){ok=false;return;}
              (s.titles??=new Map()).set(i,copyIndexText(title));
            }
          });
          if(ok)s.changes=s.changes?s.changes.compose(u.changes):u.changes;
          else detach(s);
        }catch{detach(s);}
      },
      // The host view is held only by the owner extension; dispose clears its references.
      bind(getDocument){s.getDocument=getDocument;},
      destroy(){active.delete(s);detach(s);s.getDocument=null;}
    };
  }
  function guarded(spans,line){
    let lo=0,hi=spans.length;
    while(lo<hi){const mid=(hi+lo)>>>1;if(spans[mid][1]<line)lo=mid+1;else hi=mid;}
    return lo<spans.length&&spans[lo][0]<=line;
  }
  // Extend reuse only for a single unambiguous math span or an unchanged
  // wikilink. Ignore host offsets here: a changed title is recalculated above
  // and native reference/column positions come from the current file cache.
  function stableInlineEdit(a,b,display=false){
    let i=0,x=a.length,y=b.length;
    while(i<x&&i<y&&a[i]===b[i])i++;
    while(x>i&&y>i&&a[x-1]===b[y-1]){x--;y--;}
    // A range edit may replace the entire line, including its delimiters.
    // Prove equality from the actual old/new rows, not from cursor offsets.
    const special=/[^\p{L}\p{N} \t]/u;
    if(special.test(a.slice(i,x))||special.test(b.slice(i,y)))return false;
    if(display)return true;
    if(a.includes("[[")||b.includes("[[")){
      const wiki=/^[^\\$\[\]^]*(\[\[[^\\$\[\]\r\n]+\]\])[^\\$\[\]^]*$/;
      const before=wiki.exec(a),after=wiki.exec(b);
      return !!before&&!!after&&before[1]===after[1];
    }
    // No adjacent or escaped dollar, Markdown nested delimiters, or stray
    // caret outside math. Never treat a new native ID as an exponent.
    const formula=/^[^$\[\]^]*\$[^$\[\]]+\$[^$\[\]^]*$/;
    return !a.includes("\\$")&&!b.includes("\\$")&&formula.test(a)&&formula.test(b);
  }
  function graphBodyEdit(a,b){
    // Any earlier row can make the last line of a first paragraph cease
    // to be an implicit native anchor, even when the ^ line never changed.
    if(graphUnsafeParagraphRow(a)!==graphUnsafeParagraphRow(b))return false;
    // No heading, setext, front matter, fence, comment, range, or native block
    // mutation. Inline display formulae may change only inside their two delimiters.
    // A fixed native suffix need not make editing the first paragraph
    // structural. Any change to that anchor itself must go through full validation.
    if(a.includes("^")||b.includes("^")){
      const suffix=/[ \t]+\^([A-Za-z0-9][A-Za-z0-9-]{0,127})[ \t]*$/;
      const x=suffix.exec(a),y=suffix.exec(b);
      if(x||y){
        if(!x||!y||x[1]!==y[1]||!NATIVE_PARAGRAPH_ANCHOR.test(a)||!NATIVE_PARAGRAPH_ANCHOR.test(b))return false;
        a=a.slice(0,x.index);b=b.slice(0,y.index);
      }
    }
    const structural=/^(?:[ \t]*(?:[#~>|]|\x60|---|\.\.\.|=+|paper_id\s*:)|\uFEFF)|<!--|-->|%%|<\/?[A-Za-z]|\x60|\\[\[\]]/;
    if(structural.test(a)||structural.test(b)||!!a.trim()!==!!b.trim())return false;
    // An attribute on a continuation line can close a raw opening tag without
    // repeating "<pre". Keep ordinary prose and unchanged comparisons fast.
    if(a.includes(">")!==b.includes(">")||a.includes("/>")||b.includes("/>"))return false;
    // A lone "-" or "--" can create a heading even when no heading existed
    // in the prior parse. Indentation/list changes may also change ownership.
    const underline=/^ {0,3}-+[ \t]*$/, indent=/^(?: {4}| {0,3}\t)/;
    const list=/^ {0,3}(?:[-+*][ \t]|[0-9]+[.)][ \t])/;
    if(underline.test(a)||underline.test(b)||indent.test(a)!==indent.test(b)||
      list.test(a)!==list.test(b))return false;
    if(/\[\[|\]\]/.test(a)||/\[\[|\]\]/.test(b))return stableInlineEdit(a,b);
    const caret=a.includes("^")||b.includes("^");
    if(!a.includes("$")&&!b.includes("$"))return !caret;
    const formula=/^( {0,3})\$\$[^$\r\n]*[^$\\\r\n]\$\$([ \t]*)$/;
    const x=formula.exec(a),y=formula.exec(b);
    if(!x&&!y)return stableInlineEdit(a,b);
    return !!x&&!!y&&x[1]===y[1]&&x[2]===y[2]&&(!caret||stableInlineEdit(a,b,true));
  }
  function equalsDoc(doc,text){
    if(!doc||doc.length!==text.length||text.includes("\r"))return false;
    let pos=0;
    for(const piece of doc.iter()){
      if(!text.startsWith(piece,pos))return false;
      pos+=piece.length;
    }
    return pos===text.length;
  }
  function equalsChanges(s,text){
    if(!s.changes)return s.source===text;
    if(s.changes.newLength!==text.length||s.changes.length!==s.source.length)return false;
    let same=true,previous=0,target=0;
    const span=end=>{
      if(same&&!text.startsWith(s.source.slice(previous,end),target))same=false;
      target+=end-previous;
    };
    s.changes.iterChanges((from,to,at,end,inserted)=>{
      if(!same)return;
      span(from);
      if(target!==at){same=false;return;}
      for(const str of inserted.iter()){
        if(!text.startsWith(str,target)){same=false;break;}
        target+=str.length;
      }
      if(target!==end)same=false;
      previous=to;
    });
    span(s.source.length);
    return same&&target===text.length;
  }
  function confirm(path,base,text){
    if(!base||text.length>MAX_SOURCE)return null;
    for(const s of active)if(s.path===path&&s.base===base){
      try{
        if(equalsChanges(s,text)){stats.verified++;stats.verifiedChars+=text.length;return {s,changes:s.changes,base:s.base,titles:s.titles&&new Map(s.titles)};}
      }catch{/* Unexpected host state: parse exactly the saved file. */}
    }
    return null;
  }
  function commit(path,entry,text,known){
    for(const s of active)if(s.path===path){
      const proven=known&&known.s===s&&known.changes===s.changes&&known.base===s.base;
      detach(s);
      if(!entry||entry.parsed.errors.length||text.length>MAX_SOURCE)continue;
      try{
        if(proven||equalsDoc(s.getDocument?.(),text)){
          s.base=entry;s.source=text;
        }
      }catch{/* An unavailable view is not evidence of unchanged text. */}
    }
  }
  function attach(plugin,{ViewPlugin,editorInfoField}){
    if(!ViewPlugin?.fromClass||!editorInfoField||!plugin.registerEditorExtension)return;
    const pathOf=state=>state.field(editorInfoField,false)?.file?.path;
    plugin.registerEditorExtension(ViewPlugin.fromClass(class {
      constructor(view){this.owner=editor(pathOf(view.state));this.owner.bind(()=>view.state.doc);}
      update(update){this.owner.update(update,pathOf(update.state));}
      destroy(){this.owner.destroy();}
    }));
  }
  function dispose(){for(const s of active){detach(s);s.getDocument=null;}active.clear();}
  function stable(path,entry){
    let found=false;
    for(const s of active)if(s.path===path){
      if(!entry||s.base!==entry)return false;
      found=true;
    }
    return found;
  }
  // For explicit navigation only. A structural edit can detach a witness
  // before the underlying file is saved. In that case compare against one
  // fresh read rather than treating the visible and committed IDs as proof.
  function sourceConfirmed(path,entry,source=null){
    let seen=false;
    for(const s of active)if(s.path===path){
      if(!entry||s.base!==entry||s.changes||source!==null&&source!==s.source)return false;
      seen=true;
    }
    return seen||source===null;
  }
  function matchesSaved(path,text){
    for(const s of active)if(s.path===path&&!equalsDoc(s.getDocument?.(),text))return false;
    return true;
  }
  return {editor,attach,commit,confirm,dispose,stats,stable,sourceConfirmed,matchesSaved,has(path){for(const s of active)if(s.path===path)return true;return false;},get size(){return active.size;}};
}

function installGraphRefresh(plugin,{createGraphCore,scan,proofAffectedPaths,graphText,graphFileContext,editorAPI,invalidateReaders}){
  const {vault}=plugin.app;
  const witnesses=createGraphEditorWitnesses();
  const core=createGraphCore({scan,settings:plugin.settings,duplicateMessage:(id,s)=>graphText(s,"idDuplicate",{id}),
    onError:error=>console.error("Graph subscriber failed",error)});
  Object.assign(plugin,{graphCore:core,cache:new Map(),dirty:new Set(),generation:0,snapshotGeneration:-1,
    snapshotAttemptGeneration:-1,indexInventoryDirty:true});
  const stats={inventory:0,reads:0,scans:0,reused:0,discarded:0,editor:witnesses.stats};
  let disposed=false,committing=false,timer=null,cold=null;
  function schedule(){
    if(disposed||!core.subscriberCount||timer!==null)return;
    timer=setTimeout(()=>{
      timer=null;
      if(!disposed&&core.subscriberCount)void getIndex().catch(error=>{if(!disposed)console.error(error);});
    },100);
  }
  function change(file,oldPath,event){
    if(disposed)return;
    // A folder can be deleted with children=[] before even ONE cache record exists.
    const paths=proofAffectedPaths(file,oldPath,event,cold?.known||plugin.cache);
    // An empty deleted directory may still contain a dirty, not-yet-committed file.
    if(Array.isArray(file?.children)&&(event==="delete"||event==="rename"))
      for(const key of plugin.dirty)if(key.startsWith((event==="rename"?oldPath:file.path)+"/"))paths.add(key);
    if(!paths.size)return;
    invalidateReaders?.(vault,paths);
    if(event==="rename"||event==="delete")plugin.wikiBacklinks=null;
    for(const p of paths)plugin.dirty.add(p);
    // Advance the private ticket only across known, same-object file saves.
    // No other event (including language, move, delete, recreate) can be bridged.
    if(cold&&cold.generation===plugin.generation&&event==="modify"&&paths.size===1){
      const slot=cold.known.get(file.path);
      if(slot?.file===file&&paths.has(file.path)){
        cold.generation++;
        // A future slot has not begun reading and will see the latest bytes anyway.
        if(slot.i!==undefined)cold.pending.add(slot.i);
      }
    }
    // A user-approved target write may cause exactly one vault event before
    // its promise resolves. Never excuse a different save, rename or deletion.
    const author=plugin.nativeTargetWrite;
    if(author?.approved&&author.file===file&&author.generation===plugin.generation&&
       event==="modify"&&!author.seen){author.generation++;author.seen=true;}
    plugin.generation++;
    plugin.notifyBasesGraph?.();
    schedule();
  }
  for(const event of ["create","modify","delete","rename"])
    plugin.registerEvent(vault.on(event,(file,oldPath)=>change(file,oldPath,event)));
  if(editorAPI)witnesses.attach(plugin,editorAPI);
  const ensureOpen=()=>{if(disposed)throw Error("Graph unloaded");};
  async function refresh(){
    ensureOpen();
    let generation=plugin.generation;
    const base=core.generation,settings=plugin.settings;
    const plan=[],files=[],paths=new Set(plugin.dirty);
    const inventory=plugin.indexInventoryDirty||!plugin.snapshot;
    let known;
    if(inventory){
      stats.inventory++;
      known=new Map();
      for(const file of vault.getMarkdownFiles())known.set(file.path,{file});
      for(const [path,{file:f}] of known){
        const old=plugin.cache.get(path);
        if(!old||old.mtime!==f.stat?.mtime||old.size!==f.stat?.size||
          old.parsed.errors.length&&old.errorLanguage!==settings.language)paths.add(path);
      }
      for(const path of plugin.cache.keys())if(!known.has(path))paths.add(path);
    }
    const input=[...paths];
    // Nothing in this request-local journal is visible to views or subscriptions.
    // Preserve inventory order (including proof ties), even when reads finish late.
    let cursor=0,invalid=false,retry=null;
    const stage=!plugin.snapshot&&!plugin.cache.size&&base===0&&known&&vault.getAbstractFileByPath?
      {known,generation,pending:new Set(),release(){
        known.clear();paths.clear();plan.length=files.length=input.length=0;
        retry=null;this.pending.clear();
      }}:null;
    const current=()=>!disposed&&!invalid&&(stage?.generation??generation)===plugin.generation;
    async function worker(){
      while(current()&&cursor<(retry||input).length){
        const i=retry?retry[cursor++]:cursor++,path=input[i],slot=known?.get(path);
        const file=known?slot?.file:vault.getAbstractFileByPath(path);
        if(!file||file.extension?.toLowerCase()!=="md"){
          files[i]={path,deleted:true};plan[i]={path};continue;
        }
        // The pending bit belongs to this path's one outstanding read. Saves before
        // it starts coalesce; a save after it starts invalidates even a same-stat hit.
        if(stage){slot.i=i;stage.pending.delete(i);}
        const mtime=file.stat?.mtime,size=file.stat?.size,old=plugin.cache.get(path);
        try{
          stats.reads++;
          const text=await vault.cachedRead(file);
          if(!current())return;
          if(stage?.pending.has(i))continue;
          if(file.path!==path||file.stat?.mtime!==mtime||file.stat?.size!==size||
            (!stage&&vault.getAbstractFileByPath&&vault.getAbstractFileByPath(path)!==file)){invalid=true;return;}
          const proof=witnesses.confirm(path,old,text);
          let parsed,guards,titleLines;
          if(proof){
            ({parsed,guards,titleLines}=old);
            const edits=[];
            for(const [at,title] of proof.titles||[]){
              const before=parsed.nodes[at];
              if(before.title===title)continue;
              const after={...before,title};
              if(!edits.length)parsed={...parsed,nodes:parsed.nodes.slice()};
              parsed.nodes[at]=after;
              edits.push({id:before.id,before,after});
            }
            stats.reused++;files[i]={path,edits};
          }else{
            const context={};
            stats.scans++;parsed=scan(text,path,settings,null,null,null,context);
            const ctx=graphFileContext(text,path,parsed,context);
            guards=ctx.guards;parsed.ranges=ctx.ranges;
            if(context.anchorLines)parsed.anchorLines=context.anchorLines;
            if(witnesses.has(path))titleLines=context.titleLines;
            files[i]={path,parsed};
          }
          const entry={mtime,size,parsed,guards,titleLines,errorLanguage:settings.language};
          // Cold builds may cover thousands of files: hold raw text for attached editors only.
          plan[i]={path,entry,proof,text:witnesses.has(path)?text:null};
        }catch{
          if(!current())return;
          if(stage?.pending.has(i))continue;
          files[i]={path,parsed:{nodes:[],errors:[graphText(settings,"indexReadFail",{path})]}};
          plan[i]={path,failed:true};
        }
      }
    }
    if(stage)cold=stage;
    try{
      for(let round=0; ;round++){
        cursor=0;
        await Promise.all(Array.from({length:Math.min((retry||input).length,6)},()=>worker()));
        ensureOpen();
        if(!current()||base!==core.generation){stats.discarded++;return null;}
        if(!stage?.pending.size)break;
        // Bound continuous writers without restarting a 10k-file batch five times.
        if(round>=16){stats.discarded++;throw Error(graphText(settings,"quickReadFail"));}
        retry=[...stage.pending];
      }
      if(stage){
        // Check identity once, right before the synchronous commit, not just when
        // each individual read resolves. This also catches early slot replacement.
        generation=stage.generation;
        for(const {path,entry} of plan){
          const file=known.get(path)?.file,live=vault.getAbstractFileByPath(path);
          if((live?.extension?.toLowerCase()==="md"?live:undefined)!==file||file&&(
            file.path!==path||entry&&(file.stat?.mtime!==entry.mtime||file.stat?.size!==entry.size))){
            stats.discarded++;return null;
          }
        }
        if(!current()||stage.pending.size||generation!==plugin.generation){stats.discarded++;return null;}
      }
    }finally{if(stage&&cold===stage)cold=null;}
    // No await in the commit. Subscriptions observe the matching file cache.
    let failed=false;
    const restore=[];
    for(const item of plan){
      if(item.failed)failed=true;
      restore.push([item.path,plugin.cache.get(item.path)]);
      if(item.entry)plugin.cache.set(item.path,item.entry);else plugin.cache.delete(item.path);
    }
    const previousSettings=core.index.settings;
    core.index.settings=plugin.settings;
    // Subscribers run synchronously under the core commit lock. If one of them
    // unloads this plugin, release this instance's core as soon as it unlocks.
    let result;
    committing=true;
    try{result=core.apply({base,files,refreshErrors:inventory});}
    finally{committing=false;if(disposed)core.dispose();}
    ensureOpen();
    if(!result.ok){
      for(const [path,entry] of restore)if(entry)plugin.cache.set(path,entry);else plugin.cache.delete(path);
      core.index.settings=previousSettings;
      throw Error("Index commit rejected: "+result.code);
    }
    for(const item of plan){
      witnesses.commit(item.path,item.text==null?null:item.entry,item.text,item.proof);
      if(!item.failed&&plugin.generation===generation)plugin.dirty.delete(item.path);
      if(item.failed)plugin.dirty.add(item.path);
    }
    plugin.indexInventoryDirty=false;
    plugin.snapshot=result.index;plugin.snapshotAttemptGeneration=generation;
    plugin.snapshotGeneration=failed?-1:generation;
    return result.index;
  }
  async function getIndex(){
    ensureOpen();
    if(plugin.snapshot&&plugin.snapshotGeneration===plugin.generation&&!plugin.indexInventoryDirty)return plugin.snapshot;
    if(plugin.inflight)return plugin.inflight;
    const request=async()=>{
      for(let n=0;n<5;n++){
        const result=await refresh();
        ensureOpen();
        if(result&&plugin.snapshotAttemptGeneration===plugin.generation)return result;
      }
      throw Error(graphText(plugin.settings,"quickReadFail"));
    };
    // Publish the shared promise before cachedRead: hosts may re-enter getIndex
    // synchronously from the first file callback.
    let start;
    const mine=new Promise((resolve,reject)=>{start=()=>request().then(resolve,reject);});
    plugin.inflight=mine;
    start();
    try{return await mine;}finally{if(plugin.inflight===mine)plugin.inflight=null;}
  }
  function dispose(){
    if(disposed)return;
    disposed=true;if(timer!==null)clearTimeout(timer);timer=null;
    invalidateReaders?.(vault);
    cold?.release();cold=null;
    witnesses.dispose();
    if(!committing)core.dispose();
    if(plugin.graphCore===core){
      plugin.inflight=null;
      plugin.cache.clear();plugin.dirty.clear();
      plugin.snapshot=null;plugin.snapshotGeneration=plugin.snapshotAttemptGeneration=-1;
    }
  }
  plugin.register(dispose);
  return {getIndex,refresh:getIndex,change,dispose,stats,witnesses};
}
module.exports={installGraphRefresh,createGraphEditorWitnesses};

return module.exports;})()
};

const MGChapters={
...(()=>{const module={exports:{}};
"use strict";

// Projection only. Do not use the quotient graph for ranking, reachability or cycle detection.
// Neither the Markdown, the source index nor the proof edges are altered.
const CHAPTER_KINDS = new Map(["proof", "related", "method", "note", "example", "wiki"].map((k, i) => [k, i]));
const chapterId = value => typeof value === "string" && value.length > 0;
const chapterLive = (signal, isCurrent) => !signal?.aborted && (!isCurrent || isCurrent());

function chapterCount(snapshot, options, query) {
  const {scope, kinds, owners, isCurrent, signal, chapterScope} = options;
  if (!chapterLive(signal, isCurrent)) return null;
  const groups = new Map(), ownership = new Map(), duplicates = new Set(), invalid = new Set();
  const buckets = new Map();
  const skipped = {duplicates: 0, unknown: 0, outside: 0, invalid: 0, self: 0};
  function addGroup(key, label) {
    if (!chapterId(key) || invalid.has(key) || (chapterScope && !chapterScope.has(key))) return;
    if (!groups.has(key)) groups.set(key, {key, label: label || key, size: 0, innerCount: 0});
  }
  for (const group of snapshot.bookGroups || []) {
    if (groups.has(group.key)) {
      invalid.add(group.key);
      groups.delete(group.key);
    } else addGroup(group.key, group.label);
  }
  const nodes = snapshot.nodes instanceof Map ? snapshot.nodes.values() : snapshot.nodes;
  for (const n of nodes) {
    if (!chapterId(n.id) || (scope && !scope.has(n.id))) continue;
    // Never let a duplicate id silently take an existing node's ownership.
    if (ownership.has(n.id)) {
      duplicates.add(n.id);
      ownership.set(n.id, null);
      continue;
    }
    const group = owners ? owners.get(n.id) : (n.bookGroup ?? n.paper);
    ownership.set(n.id, chapterId(group) ? group : null);
  }
  skipped.duplicates = duplicates.size;
  let uid = 0;
  for (const [id, key] of ownership) {
    if (!key || invalid.has(key)) { ownership.set(id, null); skipped.unknown++; continue; }
    if (chapterScope && !chapterScope.has(key)) { ownership.set(id, null); continue; }
    addGroup(key);
    groups.get(key).size++;
    ownership.set(id, {id: uid++, key});
  }
  const ordinals = new Map();
  for (const key of groups.keys()) ordinals.set(key, {id: uid++, key});
  const seen = new Set(), seenSites = new Set();
  const selected = query && new Map(), from = query && new Set(), to = query && new Set();
  let visited = 0, siteCount = 0;
  function collect(input, origin, witnessOnly = false) {
    const direct = origin === "chapter";
    if (query && query.origin !== origin) return true;
    const links = typeof input === "function" ? input() : input;
    const ids = direct ? ordinals : ownership;
    for (const link of links || []) {
      if (!(++visited % 256) && !chapterLive(signal, isCurrent)) return false;
      const kind = link.kind ?? (direct ? "wiki" : link.aux ? null : "proof");
      const type = CHAPTER_KINDS.get(kind);
      if (type === undefined || (direct && kind === "proof") || !chapterId(link.source) || !chapterId(link.target)) {
        skipped.invalid++; continue;
      }
      if (query && query.kind !== kind || kinds && !kinds.has(kind)) continue;
      let a = link.source, b = link.target;
      if (a === b && !direct) { skipped.self++; continue; }
      // Stored proof: result -> premise. Draw exactly one reversal.
      if (kind === "proof") [a, b] = [b, a];
      let x = ids.get(a), y = ids.get(b);
      if (!x || !y) { skipped.outside++; continue; }
      const directed = kind !== "related" && kind !== "note";
      if (!directed && (x.key > y.key || (x.key === y.key && a > b))) {
        [x, y] = [y, x]; [a, b] = [b, a];
      }
      const left = x.key, right = y.key;
      if (query && (left !== query.from || right !== query.to)) continue;
      // Collision-free for ordinary scopes. Chapter and block ordinals are disjoint.
      const pair = (x.id * uid + y.id) * CHAPTER_KINDS.size + type;
      const key = Number.isSafeInteger(pair) ? pair : JSON.stringify([origin, kind, a, b]);
      const fresh = !seen.has(key);
      if (fresh && witnessOnly) continue;
      if (fresh) seen.add(key);
      let site = false;
      if (chapterId(link.witness)) {
        const location = JSON.stringify([key, link.witness]);
        if (!seenSites.has(location)) { seenSites.add(location); site = true; siteCount++; }
      }
      if (!fresh && !site) continue;
      if (query) {
        if (fresh) {
          from.add(a); to.add(b);
          if (seen.size > query.start && selected.size < query.limit)
            selected.set(key, {from: a, to: b, sites: 0, witnesses: [], evidence: []});
        }
        const row = selected.get(key);
        if (row && site) {
          // Count every distinct occurrence, but copy only the requested window.
          // A pager for one proof pair must not rebuild evidence for its siblings.
          const i = row.sites++, window = query.window;
          if (window && (i < window.start || i >= window.end ||
              (window.from != null && (a !== window.from || b !== window.to)))) continue;
          const {witness, sourcePath, targetPath, subpath, line} = link;
          const evidence = {witness, sourcePath, targetPath, subpath, line};
          if (window) evidence.ordinal = link.ordinal;
          row.evidence.push(evidence);
          row.witnesses.push(witness);
        }
        continue;
      }
      const slot = ((ordinals.get(left).id * uid + ordinals.get(right).id) * CHAPTER_KINDS.size + type) * 2 + Number(direct);
      const cluster = Number.isSafeInteger(slot) ? slot : JSON.stringify([origin, kind, left, right]);
      let bucket = buckets.get(cluster);
      if (!bucket) {
        bucket = {key: JSON.stringify([origin, kind, left, right]), from: left, to: right, kind, origin, directed, count: 0, sites: 0};
        buckets.set(cluster, bucket);
        if (buckets.size > (options.maxBundles ?? Infinity)) throw new RangeError("chapter bundle limit");
      }
      if (fresh) {
        bucket.count++;
        if (left === right) groups.get(left).innerCount++;
      }
      if (site) bucket.sites++;
    }
    return true;
  }
  if (!collect(snapshot.links, "block") || !collect(options.witnessed, "block", true)
      || !collect(options.directLinks, "chapter")
      || !chapterLive(signal, isCurrent)) return null;
  if (query) return {total: seen.size, sites: siteCount, fromCount: from.size, toCount: to.size, items: [...selected.values()]};
  const bundles = [], innerBundles = [];
  for (const b of buckets.values()) (b.from === b.to ? innerBundles : bundles).push(b);
  return {chapters: [...groups.values()], bundles, innerBundles, skipped};
}

// During construction dedup sets are transient. The view keeps counts only;
// callers may supply a current-generation loader to avoid holding the inputs.
// In-memory fixtures may instead reuse their existing arrays (no copies).
function reuseChapterSource(snapshot, options) {
  return () => ({snapshot, options});
}
function projectChapters(snapshot, options = {}) {
  const result = chapterCount(snapshot, options, null);
  if (!result) return null;
  return chapterView(result, options.reload || reuseChapterSource(snapshot, options), options.signal, options.isCurrent, options.maxBundles, options.generation, !!(options.scope || options.kinds || options.chapterScope));
}
function chapterView(result, reload, signal, isCurrent, cap = Infinity, generation = -1, filtered = false) {
  const {chapters, bundles, innerBundles} = result;
  let closed = false;
  function valid() { return !closed && chapterLive(signal, isCurrent); }
  function details(bundleOrKey, page = 0, limit = 25, sites = null) {
    if (!valid()) return null;
    const match = b => typeof bundleOrKey === "string" ? b.key === bundleOrKey : b === bundleOrKey;
    const bucket = bundles.find(match) || innerBundles.find(match);
    if (!bucket) return null;
    const size = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 100) : 25;
    const start = Number.isSafeInteger(page) && page > 0 ? page * size : 0;
    // The public three-argument API still returns complete evidence.
    let window;
    if (sites) {
      const {from, to, start = 0, limit = 20} = sites;
      if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1) return null;
      window = {from, to, start, end: start + Math.min(100,limit)};
    }
    const inputs = reload(bucket);
    if (!inputs || !valid()) return null;
    const data = chapterCount(inputs.snapshot, inputs.options || {}, {...bucket, limit: size, start, window});
    return valid() && data && data.total === bucket.count && data.sites === bucket.sites ? data : null;
  }
  // Verified structural deltas from graphCore only. The view owner must first
  // exclude membership/range/site changes. A false return means reconcile the
  // scoped view. No partial mutation, copy of graph edges, or proof-rank updates.
  let byChapter, byBucket;
  function applyDelta(delta, owners, opts = {}) {
    if (!valid() || filtered || !delta || delta.ok === false || !owners || typeof opts.reload !== "function"
        || !Number.isSafeInteger(delta.generation) || delta.generation <= generation
        || (generation >= 0 && delta.generation !== generation + 1
          && opts.confirmThrough !== delta.generation - 1)) return false;
    if (!byChapter) {
      byChapter = new Map(chapters.map(c => [c.key, c]));
      byBucket = new Map();
      for (const rows of [bundles, innerBundles]) for (const row of rows) byBucket.set(row.key, row);
    }
    const change = new Map(), unique = new Set();
    for (const sign of [-1, 1]) for (const e of (sign < 0 ? delta.removedEdges : delta.addedEdges) || []) {
      // For undirected associations deleting one direction need not remove
      // the edge. Reconcile rather than guessing whether the reverse survived.
      if (!["proof","example","method"].includes(e.kind) || e.witness) return false;
      if (e.source === e.target) continue;
      const token = JSON.stringify([sign, e.kind, e.source, e.target]);
      if (unique.has(token)) continue;
      unique.add(token);
      let from = owners.get(e.source), to = owners.get(e.target);
      if (!byChapter.has(from) || !byChapter.has(to)) return false;
      if (e.kind === "proof") [from, to] = [to, from];
      const key = JSON.stringify(["block", e.kind, from, to]);
      if (!change.has(key)) change.set(key, {from, to, kind:e.kind, net:0});
      change.get(key).net += sign;
    }
    let resultingSize = byBucket.size;
    for (const [key, c] of change) {
      const bucket = byBucket.get(key);
      const count = (bucket?.count || 0) + c.net;
      if (count < 0 || (!opts.allowTopology && (!bucket || count === 0))) return false;
      if (!bucket && count) resultingSize++;
      if (bucket && !count) {
        if (bucket.sites > 0) return false;
        resultingSize--;
      }
    }
    if (resultingSize > cap || !valid()) return false;
    for (const [key, c] of change) {
      if (!c.net) continue;
      const {from,to,kind} = c, rows = from === to ? innerBundles : bundles;
      let bucket = byBucket.get(key);
      if (!bucket) {
        bucket = {key,from,to,kind,directed:true,origin:"block",count:0,sites:0};
        byBucket.set(key,bucket); rows.push(bucket);
      }
      if (from === to) byChapter.get(from).innerCount += c.net;
      bucket.count += c.net;
      if (!bucket.count) { byBucket.delete(key); rows.splice(rows.indexOf(bucket),1); }
    }
    generation = delta.generation;
    reload = opts.reload;
    return true;
  }
  function dispose() {
    if (closed) return;
    closed = true;
    chapters.length = bundles.length = innerBundles.length = 0;
    signal?.removeEventListener?.("abort", dispose);
    isCurrent = signal = reload = byChapter = byBucket = null;
  }
  signal?.addEventListener?.("abort", dispose, {once: true});
  return Object.assign(result, {details, valid, dispose, applyDelta});
}

// One slot per mounted reader. The caller's token must include scope, visible
// tier, filter and membership revisions. Cold readers do no work.
function createChapterCache() {
  let key, current = null;
  function clear() {
    current?.dispose();
    current = null; key = undefined;
  }
  function get(token, load) {
    if (typeof token !== "string") throw new TypeError("Expected a chapter view revision key");
    if (current && token === key && current.valid()) return current;
    clear();
    const value = load();
    if (!value?.valid()) { value?.dispose(); return null; }
    current = value; key = token;
    return current;
  }
  return {get, clear, dispose: clear};
}
module.exports = {projectChapters, createChapterCache};

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

// Official Obsidian cache adapter. Ownership is a temporary view of a named
// scope; never walk the vault or infer a chapter from a basename, title prefix,
// number, source order, or a nearby result. Positions below are zero-based.
// Rebuild evidence on demand, without retaining a second link/metadata index.
function chapterReload(app, api, snapshot, config) {
  return () => chapterMetadata(app, api, snapshot, config);
}

// Scope the cache to one source and one synchronous pass only. Different
// sources may resolve the same basename differently, even inside one folder.
function chapterLinkResolver(api,cache,path) {
  const refs = new Map();
  return value => {
    if (refs.has(value)) return refs.get(value);
    const parsed = api.parseLinktext?.(value);
    const dest = parsed?.path ? cache.getFirstLinkpathDest(parsed.path,path)?.path : path;
    const ref = parsed && {path:parsed.path, subpath:parsed.subpath, dest};
    refs.set(value,ref);
    return ref;
  };
}
// A native block can span multiple rows; its END, not necessarily its start,
// must be the exact Markdown row on which the scanner validated ^anchor.
function chapterBlockValid(block,id,range,anchorLine) {
  const first=block?.position?.start?.line,last=block?.position?.end?.line;
  return !!id && block?.id===id && Number.isSafeInteger(first) && first>=0 &&
    Number.isSafeInteger(last) && first<=last &&
    (anchorLine===undefined || last===anchorLine) &&
    (!range || first>=range.startLine && last<=range.endLine);
}
function chapterMetadata(app, api, snapshot, config = {}) {
  const {paths, tier = "book", level = 6, signal, isCurrent, fresh, indexNodes, ranges} = config;
  const live = () => !signal?.aborted && (!isCurrent || isCurrent());
  if (!live()) return null;
  const maxPaths = config.maxPaths ?? 2000, maxLinks = config.maxLinks ?? 12000,
    maxGroups = config.maxGroups ?? 128, maxBundles = config.maxBundles ?? 2048;
  const nodes = snapshot.nodes instanceof Map ? snapshot.nodes.values() : snapshot.nodes;
  const claims = new Map(), witnessed = [], duplicates = new Set(), present = new Set();
  const files = new Map(), owners = new Map(), directLinks = [], groups = new Map();
  const cache = app.metadataCache, vault = app.vault;
  let unknown = 0, outOfScope = 0;
  const validLine = line => Number.isSafeInteger(line) && line >= 0;
  const lineOf = item => item?.position?.start?.line;
  const add = (key, label) => {
    if (!groups.has(key)) groups.set(key, {key, label});
    if (groups.size > maxGroups) throw new RangeError("chapter group limit");
    return key;
  };
  function include(path) {
    if (typeof path === "string" && /\.md$/i.test(path) && !files.has(path))
      files.set(path, {path, nodes: [], papers: new Set(), anchors: new Map(), intervals: []});
    if (files.size > maxPaths) throw new RangeError("chapter file limit");
  }
  if (paths) for (const path of paths) include(path);
  for (const n of nodes) {
    if (!paths) include(n.path);
    const entry = files.get(n.path);
    if (!entry) { outOfScope++; continue; }
    if (present.has(n.id)) duplicates.add(n.id);
    present.add(n.id);
    entry.nodes.push(n);
    const paper = n.bookGroup || n.paper;
    if (paper) entry.papers.add(paper);
  }
  const byPaper = new Map((snapshot.bookGroups || []).map(g => [g.key, g.label]));
  const asFile = f => add(JSON.stringify(["file", f.path]), f.path.replace(/\.md$/i, ""));
  // Count the selected native metadata first, before sorting stamps or resolving
  // a single destination. The exact same cache objects feed the synchronous pass.
  let linkBudget = maxLinks;
  for (const f of files.values()) {
    if (!live()) return null;
    f.file = vault.getFileByPath?.(f.path) || vault.getAbstractFileByPath?.(f.path);
    f.meta = f.file && cache.getFileCache(f.file);
    linkBudget -= f.meta?.links?.length || 0;
    if (linkBudget < 0) throw new RangeError("chapter link limit");
  }
  function prepare(f) {
    const meta = f.meta;
    if (!meta) { unknown++; return; }
    f.ref = chapterLinkResolver(api,cache,f.path);
    f.targets = new Map();
    if (fresh && !fresh(f.path, meta, f.ref)) { f.meta = null; unknown++; return; }
    if (tier === "book") {
      const paper = meta.frontmatter?.paper_id;
      if (typeof paper === "string" && paper) f.papers.add(paper);
      if (f.papers.size > 1) { f.meta = null; unknown++; return; }
      const [key] = f.papers;
      f.book = key ? add(key, byPaper.get(key) || key) : asFile(f);
      return;
    }
    f.headings = []; f.named = new Map();
    const stack = [];
    for (const h of meta.headings || []) {
      const line = lineOf(h);
      if (!validLine(line) || !Number.isInteger(h.level) || h.level < 1 || h.level > 6
          || (f.headings.length && line <= f.headings[f.headings.length - 1].line)) {
        f.meta = null; unknown++; return;
      }
      while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
      const key = h.level <= level ? JSON.stringify(["heading", f.path, f.headings.length]) : stack[stack.length - 1]?.key;
      const row = {line, ordinal: f.headings.length + 1, level: h.level, key, name: h.heading};
      stack.push(row); f.headings.push(row);
      f.named.set(h.heading, f.named.has(h.heading) ? null : row);
    }
    for (const h of f.headings) if (h.level <= level) {
      const where = f.path.replace(/\.md$/i, "");
      add(h.key, where + " › " + h.name + (f.named.get(h.name) ? "" : " · " + h.ordinal));
    }
    if (!f.headings.some(h => h.key)) asFile(f);
  }
  function at(f, line) {
    if (!validLine(line)) return null;
    if (f.book) return f.book;
    let lo = 0, hi = f.headings.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (f.headings[mid].line <= line) lo = mid + 1;
      else hi = mid;
    }
    return f.headings[lo - 1]?.key || asFile(f);
  }
  function resolve(f, subpath) {
    if (!subpath) return f.book || asFile(f);
    if (subpath.startsWith("#^")) {
      const id=subpath.slice(2);
      if (f.anchors.get(id)===null || !chapterBlockValid(f.meta.blocks?.[id],id)) return null;
    }
    if (!f.targets.has(subpath)) f.targets.set(subpath,api.resolveSubpath?.(f.meta,subpath));
    const ref = f.targets.get(subpath);
    if (ref?.type === "block") {
      if (!ref.block?.id || "#^" + ref.block.id !== subpath) return null;
      const native=f.meta.blocks?.[ref.block.id];
      if (!chapterBlockValid(ref.block,ref.block.id,null,native?.position?.end?.line) ||
          lineOf(ref.block)!==lineOf(native)) return null;
      return at(f, lineOf(ref.block));
    }
    if (ref?.type === "heading") {
      const name = ref.current?.heading;
      if (!name) return null;
      // A bare duplicate title cannot identify a result or a unique chapter.
      if (!f.book && !subpath.slice(1).includes("#") && !f.named.get(name)) return null;
      return at(f, lineOf(ref.current));
    }
    return null;
  }
  function locate(f, node) {
    const src = indexNodes?.get(node.id) || node, range = ranges?.get(node.id);
    if (src.path && src.path !== f.path) return null;
    if (duplicates.has(node.id)) return null;
    const block = src.anchor && f.meta.blocks?.[src.anchor];
    const blockLine = lineOf(block), blockEnd = block?.position?.end?.line;
    const anchorLine = config.anchorLines?.get(node.id);
    if (range && (range.path && range.path !== f.path || !validLine(range.startLine)
        || range.endLine != null && (!validLine(range.endLine) || range.endLine < range.startLine)
        || at(f, range.startLine) !== at(f, range.endLine ?? range.startLine))) return null;
    const confirmed = chapterBlockValid(block,src.anchor,range,anchorLine);
    const anchorGroup = confirmed ? resolve(f, "#^" + src.anchor) : null;
    if (src.anchor && (!anchorGroup || range && anchorGroup !== at(f,range.startLine))) {
      // A stale native destination cannot be cited by #^. The v1 source
      // interval remains valid for citations *from* this result.
      f.anchors.set(src.anchor,null);
      if (!range) return null;
    } else if (anchorGroup) f.anchors.set(src.anchor, f.anchors.has(src.anchor) ? null : node.id);
    // Only a stable, explicitly owned interval can attach a textual occurrence to
    // an existing proof. Neither a shared heading nor a nearby node is evidence.
    const span = range || (confirmed && anchorGroup && {startLine: blockLine, endLine: blockEnd});
    if (span && validLine(span.endLine)) f.intervals.push({start: span.startLine, end: span.endLine, id: node.id});
    if (f.book) return f.book;
    if (range) return at(f, range.startLine);
    if (src.anchor) return anchorGroup;
    if (validLine(src.line)) return at(f, src.line);
    return f.named.get(src.heading)?.key || null;
  }
  // First establish all targets. Then resolve cross-file links; backreferences
  // are not traversed a second time. Bare links stay at the file level.
  for (const f of files.values()) {
    if (!live()) return null;
    prepare(f);
    if (f.meta) for (const n of f.nodes) {
      const owner = locate(f, n);
      if (!owner) unknown++;
      owners.set(n.id, owner);
    }
  }
  // Use disjoint closed intervals only. A conflict in a pasted range invalidates
  // that overlapping cluster rather than assigning all its links to one result.
  let canAttach = false;
  for (const f of files.values()) {
    const spans = f.intervals.sort((a, b) => a.start - b.start);
    let first = 0, end = -1;
    for (let i = 0; i < spans.length; i++) {
      const item = spans[i];
      if (item.start > end) first = i;
      else { spans[first].conflict = true; item.conflict = true; }
      end = Math.max(end, item.end);
    }
    if (spans.length) canAttach = true;
  }
  function sourceId(f, line) {
    let lo = 0, hi = f.intervals.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (f.intervals[mid].start <= line) lo = mid + 1;
      else hi = mid;
    }
    const item = f.intervals[lo - 1];
    return item && !item.conflict && item.end >= line ? item.id : null;
  }
  const rawLinks = () => typeof snapshot.links === "function" ? snapshot.links() : snapshot.links || [];
  if (canAttach) for (const e of rawLinks()) {
    if (e.kind !== "proof" && (e.kind || e.aux)) continue;
    if (!claims.has(e.source)) claims.set(e.source, new Set());
    claims.get(e.source).add(e.target);
  }
  let visited = 0;
  for (const f of files.values()) {
    if (!live()) return null;
    let ordinal = -1;
    for (const link of f.meta?.links || []) {
      if (++visited > maxLinks) throw new RangeError("chapter link limit");
      if (!(visited % 128) && !live()) return null;
      if (!link.original?.startsWith("[[") || !link.link) continue;
      const line = lineOf(link), pos = link.position?.start;
      ordinal++;
      const parsed = f.ref(link.link);
      if (!parsed || !validLine(line) || !(validLine(pos.col) || validLine(pos.offset))) { unknown++; continue; }
      if (!parsed.dest) { unknown++; continue; }
      const to = files.get(parsed.dest);
      if (!to) { outOfScope++; continue; }
      if (!to.meta) { unknown++; continue; }
      const subpath = parsed.subpath || "";
      const source = at(f, line), target = resolve(to, subpath);
      if (!source || !target) { unknown++; continue; }
      const witness = JSON.stringify([f.path, line, pos.col ?? pos.offset]);
      const site = {witness, sourcePath: f.path, targetPath: to.path, subpath, line, ordinal};
      const from = sourceId(f, line), destId = subpath.startsWith("#^") ? to.anchors.get(subpath.slice(2)) : null;
      if (from && destId && from !== destId && claims.get(from)?.has(destId))
        witnessed.push({source: from, target: destId, kind: "proof", ...site});
      else directLinks.push({source, target, kind: "wiki", ...site});
    }
  }
  if (!live()) return null;
  return {
    snapshot: {nodes: snapshot.nodes, links: snapshot.links, bookGroups: [...groups.values()]},
    options: {owners, directLinks, witnessed, maxBundles, isCurrent, signal,
      reload: config.reload || chapterReload(app, api, snapshot, config)}, unknown, outOfScope
  };
}
module.exports = {chapterMetadata,chapterLinkResolver,chapterBlockValid};

return module.exports;})()
};

function makeIndex(notes,settings,cached=false){
  const core=MGIndex.createGraphCore({scan,settings,duplicateMessage:id=>graphText(settings,'idDuplicate',{id})});
  const docs=new Map();
  for(const note of notes){
    const parsed=cached?note.parsed:note.text&&typeof note.text==='object'?note.text:scan(note.text,note.path,settings);
    const prior=docs.get(note.path);
    if(!prior)docs.set(note.path,{path:note.path,parsed:{nodes:[...parsed.nodes],errors:[...parsed.errors]}});
    else{prior.parsed.nodes.push(...parsed.nodes);prior.parsed.errors.push(...parsed.errors);}
  }
  const result=core.apply({base:0,files:[...docs.values()]});
  if(!result.ok)throw Error('Invalid graph input: '+result.code);
  return result.index;
}
function graphHostEditorAPI(){
  try{const {editorInfoField}=require('obsidian'),{ViewPlugin}=require('@codemirror/view');return {editorInfoField,ViewPlugin};}
  catch{return null;}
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
// Canvas owns the painted scene; HTML owns readable labels and interaction.
// Use a viewport-size backing store, one invalidation frame, and no idle loop.
function createGraphCanvas(parent,readViewport,draw){
  const canvas=parent.createEl("canvas",{cls:"mg-render-canvas"});
  canvas.setAttribute("aria-hidden","true");
  canvas.width=canvas.height=1;
  const win=canvas.ownerDocument.defaultView,doc=canvas.ownerDocument;
  const context=canvas.getContext?.("2d");
  let frame=null,disposed=false,colors=null;
  function palette(){
    if(colors)return colors;
    const css=win.getComputedStyle(parent),color=(key,fallback)=>css.getPropertyValue(key).trim()||fallback;
    return colors={
      proof:color("--mg-line-proof","#2D6A58"),bridge:color("--mg-line-bridge","#155042"),
      aux:color("--mg-line-aux","#657273"),normal:color("--text-normal","#29303a"),
      dim:Number(color("--mg-dim-line",".35")),unrelated:Number(color("--mg-unrelated-opacity",".46")),
      paper:color("--background-primary","#fff")
    };
  }
  function flush(){
    frame=null;
    if(disposed||!context)return;
    const v=readViewport();
    if(!v||v.width<1||v.height<1){if(canvas.width!==1||canvas.height!==1)canvas.width=canvas.height=1;return;}
    // Bound both max dimension and area (4M RGBA pixels ~16 MiB per visible surface).
    const dpr=Math.min(win.devicePixelRatio||1,2,4096/v.width,4096/v.height,Math.sqrt(4000000/(v.width*v.height)));
    const w=Math.max(1,Math.floor(v.width*dpr)),h=Math.max(1,Math.floor(v.height*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    context.setTransform(1,0,0,1,0,0);
    context.clearRect(0,0,w,h);
    const dx=w/v.width,dy=h/v.height;
    context.setTransform(dx*v.scale,0,0,dy*v.scale,dx*v.x,dy*v.y);
    draw(context,palette(),{left:-v.x/v.scale,top:-v.y/v.scale,right:(v.width-v.x)/v.scale,bottom:(v.height-v.y)/v.scale});
  }
  function invalidate(){
    if(disposed||!context||frame!==null)return;
    if(win?.requestAnimationFrame)frame=win.requestAnimationFrame(flush);else flush();
  }
  function themeChanged(){colors=null;invalidate();}
  const theme=win?.MutationObserver&&context?new win.MutationObserver(themeChanged):null;
  if(theme){for(const target of [doc.body,doc.documentElement])if(target)theme.observe(target,{attributes:true,attributeFilter:["class","style"]});}
  win?.addEventListener?.("resize",themeChanged);
  return {canvas,invalidate,dispose(){
    if(disposed)return;
    disposed=true;if(frame!==null)win?.cancelAnimationFrame?.(frame);frame=null;
    theme?.disconnect();win?.removeEventListener?.("resize",themeChanged);
    canvas.width=canvas.height=1;
  }};
}
function graphAttrs(el,attrs){
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,String(value));
  return el;
}
function graphArrow(ctx,x,y,nx,ny,size=7){
  ctx.moveTo(x,y);
  ctx.lineTo(x-nx*size-ny*size*.48,y-ny*size+nx*size*.48);
  ctx.lineTo(x-nx*size+ny*size*.48,y-ny*size-nx*size*.48);
  ctx.closePath();
}
// Capture retargets pointerup to the stage, even over a card. Hit-test both
// ends against existing, visible Canvas geometry only on an otherwise valid tap.
function graphBlankTap(ev,press,stage,layer,canvas,scale,edges){
  if(!press||ev.button!==0||ev.target!==stage||ev.isPrimary===false||
    Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>=(ev.pointerType==="touch"?7:4))return false;
  const doc=stage.ownerDocument;
  if(doc.elementFromPoint&&doc.elementFromPoint(ev.clientX,ev.clientY)!==stage)return false;
  if(!edges.length)return true;
  const ctx=canvas.getContext?.("2d");
  if(!ctx||!scale)return true;
  const {left,top}=layer.getBoundingClientRect();
  const x=(ev.clientX-left)/scale,y=(ev.clientY-top)/scale;
  const sx=(press.x-left)/scale,sy=(press.y-top)/scale;
  const area={left:Math.min(x,sx),right:Math.max(x,sx),top:Math.min(y,sy),bottom:Math.max(y,sy)};
  const pad=Math.max(8,1.5/scale);
  let lines,tips;
  for(const e of edges){
    // Endpoints can bound a straight line and its arrow, but not a Bézier.
    if(!e.start&&!visibleSegment(e.x1,e.y1,e.x2,e.y2,area,pad))continue;
    lines??=new doc.defaultView.Path2D();
    tips??=new doc.defaultView.Path2D();
    if(e.start){
      lines.moveTo(...e.start);
      for(const c of e.curves)if(c.length===2)lines.lineTo(...c);else lines.bezierCurveTo(...c);
      if(hasRelationArrow(e.kind))graphArrow(tips,...e.end,e.nx,e.ny,8);
    }else{
      lines.moveTo(e.x1,e.y1);lines.lineTo(e.x2,e.y2);
      if(hasRelationArrow(e.e.kind))graphArrow(tips,e.x2,e.y2,e.nx,e.ny);
    }
  }
  if(!lines)return true;
  ctx.save();
  try{
    ctx.resetTransform();ctx.lineWidth=Math.max(2.8,3/scale);ctx.setLineDash([]);
    const hit=(px,py)=>ctx.isPointInStroke(lines,px,py)||ctx.isPointInPath(tips,px,py);
    return !hit(x,y)&&(x===sx&&y===sy||!hit(sx,sy));
  }finally{ctx.restore();}
}
function graphSelectionEscape(ev,stage){
  const doc=stage.ownerDocument;
  if(ev.key!=="Escape"||ev.defaultPrevented||ev.repeat||graphCompositionKey(ev)||
     ev.ctrlKey||ev.altKey||ev.metaKey||ev.shiftKey||doc.fullscreenElement||
     fullscreenGraphOwners.has(doc)||stage.closest?.(".modal, [role=dialog]"))return false;
  if(!stage.contains(ev.target)&&!ev.target?.closest?.(".mg-dependency-scope"))return false;
  ev.preventDefault();ev.stopPropagation();return true;
}
function visibleSegment(x1,y1,x2,y2,v,pad=10){
  const left=v.left-pad,right=v.right+pad,top=v.top-pad,bottom=v.bottom+pad;
  if(Math.max(x1,x2)<left||Math.min(x1,x2)>right||Math.max(y1,y2)<top||Math.min(y1,y2)>bottom)return false;
  // Clip the segment, not just its endpoints: keep genuine viewport crossings.
  if((x1>=left&&x1<=right&&y1>=top&&y1<=bottom)||(x2>=left&&x2<=right&&y2>=top&&y2<=bottom))return true;
  const dx=x2-x1,dy=y2-y1;
  let a=0,b=1;
  if(dx){
    const t=(left-x1)/dx,u=(right-x1)/dx;
    a=Math.max(a,Math.min(t,u));b=Math.min(b,Math.max(t,u));
  }
  if(dy){
    const t=(top-y1)/dy,u=(bottom-y1)/dy;
    a=Math.max(a,Math.min(t,u));b=Math.min(b,Math.max(t,u));
  }
  return a<=b;
}
// Membership changes only on filters/visibility changes, never on pan/zoom frames.
function visibleOverviewScene(positions,lines,nodeVisible,edgeVisible){
  const nodes=[],edges=[];
  for(const pair of positions)if(nodeVisible(pair[0]))nodes.push(pair);
  for(const rec of lines)if(edgeVisible(rec.e))edges.push(rec);
  return {nodes,edges};
}
const OVERVIEW_DASH={wiki:[2,5],aux:[4,4],solid:[]};
// The two renderers share a visual vocabulary, not camera or layout state.
// A hover updates only the old/new one-hop sets, never the whole graph.
function graphNeighbors(frame,items){
  let previous=new Set();
  return near=>{
    if(previous===near)return;
    if(!!previous.size!==!!near.size)frame.classList.toggle("mg-graph-focused",!!near.size);
    for(const id of previous)if(!near.has(id))items.get(id)?.classList.remove("mg-near");
    for(const id of near)if(!previous.has(id))items.get(id)?.classList.add("mg-near");
    previous=near;
  };
}
function graphLineOpacity(colors,aux,active,dim){
  if(active||colors.proof===colors.aux)return 1;
  return dim?colors.dim:aux ? .78 : .90;
}
function overviewStyleBatches(edges,ink){
  const byStyle=new Map(),base=[],raised=[];
  for(const [ordinal,rec] of edges.entries()){
    const {e}=rec;
    const top=ink.dragInk?ink.dragInk.edges.has(rec):ink.bundle?ink.bundle===e:ink.activeEdges.has(rec);
    // Cross-paper bridges and ordinary links keep their meaning while inspecting a node.
    const color=e.aux||e.kind==="wiki"?"aux":e.bridge?"bridge":"proof";
    const width=top&&!ink.bundle?(ink.dragInk?2.8:e.bridge?2.7:2.2):(rec.width??(e.bridge?2.1:1.75));
    const dash=e.kind==="wiki"?"wiki":e.aux?"aux":"solid";
    const key=color+"|"+width+"|"+dash+"|"+top;
    let batch=byStyle.get(key);
    if(!batch){
      batch={color,width,dash:OVERVIEW_DASH[dash],top,items:[],visible:[],first:-1};
      byStyle.set(key,batch);(top?raised:base).push(batch);
    }
    batch.items.push({rec,ordinal});
  }
  return base.concat(raised);
}
function paintOverview(ctx,colors,viewport,scene){
  ctx.save();
  const dim=!!(scene.selected||scene.dragInk||scene.bundle);
  const ordered=scene.orderedBatches??(scene.orderedBatches=[]);
  ordered.length=0;
  for(const batch of scene.batches){
    const visible=batch.visible;visible.length=0;batch.first=-1;
    for(const {rec,ordinal} of batch.items){
      const {x1,y1,x2,y2}=rec;
      if(!visibleSegment(x1,y1,x2,y2,viewport))continue;
      if(batch.first<0)batch.first=ordinal;
      visible.push(rec);
    }
    if(visible.length)ordered.push(batch);
  }
  // Match the original back-to-front order even if the first record in a batch moves offscreen.
  // This sorts a handful of already styled batches, not edges or nodes.
  ordered.sort((a,b)=>Number(a.top)-Number(b.top)||a.first-b.first);
  for(const batch of ordered){
    ctx.beginPath();
    for(const {x1,y1,x2,y2} of batch.visible){ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);}
    ctx.globalAlpha=graphLineOpacity(colors,batch.dash.length,batch.top,dim);
    ctx.strokeStyle=ctx.fillStyle=colors[batch.color];
    ctx.lineWidth=batch.width;
    ctx.setLineDash(batch.dash);ctx.stroke();
    ctx.beginPath();
    for(const {e,x2,y2,nx,ny} of batch.visible)if(hasRelationArrow(e.kind))graphArrow(ctx,x2,y2,nx,ny);
    ctx.fill();batch.visible.length=0;
  }
  ordered.length=0;
  ctx.setLineDash(OVERVIEW_DASH.solid);
  for(const [id,p] of scene.nodes){
    if(!visibleSegment(p.x,p.y,p.x,p.y,viewport,p.r+4))continue;
    const drag=scene.dragInk,mark=drag?.id===id,near=drag?.neighbors.has(id),hot=scene.selected===id;
    const active=mark||scene.pinned===id,match=scene.keyword?.matches.has(id);
    const unrelated=drag?!mark&&!near:dim&&!scene.nearNodes.has(id)&&!active;
    ctx.globalAlpha=unrelated?colors.unrelated:!dim&&scene.keyword&&!match&&!active ? .68 : 1;
    ctx.fillStyle=scene.inks.get(id);ctx.strokeStyle=active||match?colors.proof:hot?colors.normal:colors.paper;
    ctx.lineWidth=mark?3.8:scene.pinned===id?3.3:hot||match?3:2.5;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  ctx.restore();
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
function nodeLegend(el,kindsById,hiddenKinds,apply,settings){
  const tr=graphTranslator(settings);
  const key=el.createDiv({cls:"mg-kind-legend mg-kind-filters"});
  graphAttrs(key,{role:"group","aria-label":tr("kindFilter")});
  const actual=new Set(kindsById.values());
  function change(kind){
    if(kind==null)hiddenKinds.clear();
    else if(!hiddenKinds.delete(kind))hiddenKinds.add(kind);
    apply();sync();
  }
  const ordered=[
    ...Object.keys(GRAPH_BUILTIN_KINDS).filter(k=>k!=="unknown"&&actual.has(k)),
    ...[...actual].filter(k=>!Object.hasOwn(GRAPH_BUILTIN_KINDS,k)).sort(),
    ...(actual.has("unknown")?["unknown"]:[])
  ];
  const chips=new Map();
  for(const type of ordered){
    const info=nodeKindInfo(type,settings);
    const item=button(key,"",()=>change(type));
    item.addClass("mg-kind-label","mg-kind-"+type);
    item.style.setProperty?.("--mg-kind",info.color);
    item.createSpan({cls:"mg-kind-swatch"});
    item.createSpan({text:info.label});
    item.setAttribute("aria-label",info.label);chips.set(type,item);
  }
  const showAll=button(key,tr("showKinds"),()=>change(null));
  function sync(){
    let hidden=0;
    for(const [kind,chip] of chips){
      const visible=!hiddenKinds.has(kind);
      chip.setAttribute("aria-pressed",String(visible));
      chip.classList.toggle("is-hidden-type",!visible);
      if(!visible)hidden++;
    }
    showAll.disabled=hidden===0;
  }
  sync();return sync;
}
const RELATION_LANES={root:"laneRoot",before:"laneBefore",after:"laneAfter",related:"laneRelated"};
function hasRelationArrow(kind){return kind!=="related"&&kind!=="note";}
// The index stores result-to-prerequisite. Proof arrows are rendered in the reverse direction.
function relationDrawEndpoints(source,target,aux){return aux?[source,target]:[target,source];}
function relationLegend(parent,cross=false,settings){
  const tr=graphTranslator(settings);
  const key=parent.createDiv({cls:"mg-relation-legend"});
  key.setAttribute("aria-label",tr("lineLegend"));
  for(const [cls,caption] of [["proof",tr("lineVisualProof",{label:relationshipLabel('proof',settings)})],["aux",tr("lineAux")],...(cross?[["bridge",tr("lineCross")]]:[])]){
    const item=key.createSpan();
    item.createSpan({cls:"mg-relation-swatch "+cls});
    item.createSpan({text:caption});
  }
}
function shortGraphText(value,max){
  const chars=[...value];
  return chars.length>max?chars.slice(0,max-1).join("")+"…":value;
}
function localCardSize(available){
  const narrow=available<460;
  return {narrow,w:narrow?Math.min(240,Math.max(126,available-68)):166,h:48};
}
function localGeometry(graph,available,settings){
  const tr=graphTranslator(settings);
  const {narrow,w,h}=localCardSize(available),dy=64;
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
const diagramPainters=new WeakMap();
function disposeDiagram(holder){
  const painter=diagramPainters.get(holder);
  if(painter){painter.dispose();diagramPainters.delete(holder);}
}
function graphCompositionKey(ev){
  return !!ev?.isComposing||ev?.keyCode===229||!!ev?.target?.hasAttribute?.("data-graph-composing");
}
function normalizeGraphKeywords(value){
  return String(value??"").normalize("NFKC").toLowerCase();
}
function graphKeywordEntries(nodes){
  return new Map(nodes.map(node=>{
    const tags=node.tags||[],indexed=tags.map(t=>String(t).startsWith("#")?t:"#"+t);
    return [node.id,normalizeGraphKeywords([node.title,node.label,node.heading,node.id,node.code,...indexed].filter(Boolean).join("\n"))];
  }));
}
function graphKeywordMatches(index,value){
  const words=normalizeGraphKeywords(value).trim().split(/\s+/).filter(Boolean);
  if(!words.length)return null;
  const matched=new Set();
  for(const [id,wordsInNode] of index)if(words.every(word=>wordsInNode.includes(word)))matched.add(id);
  return matched;
}
function graphKeywordMembership(allMatches,baseVisible,neighbors,context,isFolded=()=>false){
  if(!allMatches)return null;
  const matches=new Set(),visible=new Set();
  let hidden=0,folded=0;
  for(const id of allMatches){
    if(baseVisible(id)){matches.add(id);visible.add(id);}
    else{hidden++;if(isFolded(id))folded++;}
  }
  // Expand only from the matching seeds, not from added neighbours.
  if(context)for(const id of matches)for(const other of neighbors(id))if(baseVisible(other))visible.add(other);
  return {matches,visible,hidden,folded};
}
function graphKeywordControl(parent,tr,settings,apply){
  const root=parent.createDiv({cls:"mg-keyword-tools"});
  const details=root.createEl("details",{cls:"mg-keyword-details"});details.open=!!settings.value.trim();
  const summary=details.createEl("summary",{text:tr("keywordFilter")});
  const fields=details.createDiv({cls:"mg-keyword-fields"});
  const label=fields.createEl("label",{cls:"mg-keyword-entry"});
  label.createSpan({text:tr("keywordEntryLabel")});
  const field=label.createEl("input");field.type="search";field.placeholder=tr("keywordPlaceholder");field.value=settings.value;
  const option=fields.createEl("label",{cls:"mg-keyword-context"});
  const check=option.createEl("input");check.type="checkbox";check.checked=settings.context;
  option.createSpan({text:tr("keywordContext")});
  const clear=button(root,tr("keywordClear"),()=>{reset();(details.open?field:summary).focus?.({preventScroll:true});});
  clear.hidden=!field.value;
  const status=root.createEl("span",{cls:"mg-keyword-status"});
  status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.setAttribute("aria-atomic","true");
  status.hidden=true;
  let timer=null,closed=false,composing=false;
  function cancel(){if(timer!==null)clearTimeout(timer);timer=null;}
  function flush(){
    cancel();if(closed||composing)return;
    clear.hidden=!field.value;
    if(settings.value===field.value&&settings.context===check.checked)return;
    settings.value=field.value;settings.context=check.checked;apply();
  }
  function queue(){
    cancel();clear.hidden=!field.value;
    if(!field.value.trim()){flush();return;}
    timer=setTimeout(flush,95);
  }
  function reset(){composing=false;field.removeAttribute("data-graph-composing");field.value="";flush();}
  field.addEventListener("compositionstart",()=>{composing=true;field.setAttribute("data-graph-composing","");cancel();});
  field.addEventListener("compositionend",()=>{composing=false;field.removeAttribute("data-graph-composing");queue();});
  field.addEventListener("input",ev=>{if(!composing&&!graphCompositionKey(ev))queue();});
  field.addEventListener("keydown",ev=>{
    if(composing||graphCompositionKey(ev))return;
    if(ev.key==="Enter"){ev.preventDefault();flush();}
    else if(ev.key==="Escape"&&field.value){ev.preventDefault();ev.stopPropagation();reset();}
  });
  check.addEventListener("change",flush);
  return {reset,setResult(result){
    status.hidden=!result;if(!result){status.textContent="";return;}
    const direct=result.matches.size,near=result.visible.size-direct;
    const text=direct?tr("keywordResults",{direct,near}):result.hidden?tr("keywordNoneVisible"):tr("keywordNoMatch");
    const hidden=result.hidden?" "+tr("keywordHidden",{count:result.hidden}):"";
    const folded=result.folded?" "+tr("keywordFolded",{count:result.folded}):"";
    const message=text+hidden+folded;
    if(status.textContent!==message)status.textContent=message;
  },dispose(){closed=true;cancel();field.removeAttribute("data-graph-composing");}};
}
function organicLocalGeometry(graph,available,settings){
  if(!graph.depths.size)return localGeometry(graph,available,settings);
  const nodes=[];
  let root;
  for(const [id,depth] of graph.depths){
    nodes.push({id});
    if(root===undefined&&(depth===0||(graph.lanes?.get(id)||graph.mode)==="root"))root=id;
  }
  const links=graph.edges.map(([source,target,kind])=>({source,target,kind,aux:!!kind&&kind!=="proof"}));
  const projection=overviewLayoutProjection("focus",nodes,links,directCounts(nodes,links));
  const raw=organicBookLayout(projection,{centerId:root,radius:()=>18});
  const {narrow,w:cardWidth,h}=localCardSize(available);
  const w=narrow?Math.min(cardWidth,Math.max(125,Math.round(available*.54))):cardWidth;
  const hub=raw.get(root)||raw.values().next().value,sx=(w+22)*Math.SQRT2/60,sy=(h+18)*Math.SQRT2/60;
  const pts=[...raw].map(([id,p])=>[id,{x:(p.x-hub.x)*sx,y:(p.y-hub.y)*sy}]);
  const width=Math.max(available,2*Math.ceil(Math.max(0,...pts.map(([,p])=>Math.abs(p.x))))+w+48);
  const height=2*Math.ceil(Math.max(0,...pts.map(([,p])=>Math.abs(p.y))))+h+48;
  const positions=new Map(pts.map(([id,p])=>[id,{x:p.x+(width-w)/2,y:p.y+(height-h)/2}]));
  // Keep the HTML cards at normal reading size rather than squeezing them on phones.
  return {narrow:false,w,h,width,height,positions,captions:[],root};
}
const FOCUS_ZOOM_STEPS=Object.freeze([75,90,100,125,150,175,200]);
const FOCUS_ZOOM_DEFAULT=2;
function renderDiagram(container,index,graph,selected,onSelect,onFocus,layoutMode="overview",camera=null,adjacent,neighbors=id=>adjacent.get(id)) {
  const settings=index.settings,tr=graphTranslator(settings);
  const available=Math.round(container.clientWidth||container.getBoundingClientRect().width||600);
  const organic=layoutMode==="overview";
  const {narrow,w,h,width,height,positions,captions,root}=(organic?organicLocalGeometry:localGeometry)(graph,available,settings);
  const holder=container.createDiv({cls:"mg-graph mg-graph-frame"+(narrow?" mg-graph-vertical":"")});
  holder.setAttribute("data-graph-layout",layoutMode);
  const stage=graphAttrs(holder.createDiv({cls:"mg-local-stage"}),{role:"group","aria-label":tr("diagramAria",{label:relationshipLabel("proof",settings)})});
  let zoom=Number.isInteger(camera?.zoom)&&FOCUS_ZOOM_STEPS[camera.zoom]?camera.zoom:FOCUS_ZOOM_DEFAULT;
  const worldScale=()=>stage.clientWidth/width;
  const applyZoomSize=()=>{
    const percent=FOCUS_ZOOM_STEPS[zoom];
    stage.style.width=narrow?percent+"%":(width*percent/100)+"px";
  };
  applyZoomSize();
  stage.style.aspectRatio=width+" / "+height;
  // Mouse dragging the diagram background drives the same camera as native scrolling.
  // Leave node cards, touch gestures, wheel events and actual scrollbar grabs alone.
  let pan=null;
  const canPan=()=>holder.scrollWidth>holder.clientWidth||holder.scrollHeight>holder.clientHeight;
  const updatePanReady=()=>holder.classList.toggle("mg-graph-pan-ready",canPan());
  const finishPan=(event)=>{
    if(!pan||(event&&event.pointerId!==pan.id))return;
    const old=pan,{id}=old;
    pan=null;
    holder.classList.remove("mg-graph-pan-active");
    if(stage.hasPointerCapture?.(id))stage.releasePointerCapture(id);
    if(event?.type==="pointerup"&&!old.moved&&selected!=null&&
       graphBlankTap(event,old,stage,layer,canvas.canvas,worldScale(),painter.curves))onSelect(null);
  };
  const startPan=(event)=>{
    if(pan){pan.moved=true;return;}
    if(event.button!==0||event.isPrimary===false||event.target!==stage)return;
    const scroll=event.pointerType==="mouse"&&canPan();
    if(!scroll&&selected==null)return;
    pan={id:event.pointerId,scroll,x:event.clientX,y:event.clientY,left:holder.scrollLeft,top:holder.scrollTop,moved:false};
    try{stage.setPointerCapture?.(event.pointerId);}catch{}
  };
  const movePan=(event)=>{
    if(!pan||event.pointerId!==pan.id)return;
    if(!(event.buttons&1)){finishPan(event);return;}
    const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
    if(!pan.moved){
      if(Math.hypot(dx,dy)<(event.pointerType==="touch"?7:4))return;
      pan.moved=true;
      if(!pan.scroll)return;
      holder.classList.add("mg-graph-pan-active");
    }
    if(!pan.scroll)return;
    if(event.cancelable)event.preventDefault();
    holder.scrollLeft=pan.left-dx;
    holder.scrollTop=pan.top-dy;
  };
  const stopTap=()=>finishPan();
  const escape=ev=>{if(!pan&&selected!=null&&graphSelectionEscape(ev,stage))onSelect(null);};
  const keys=stage.closest?.(".mg-focus-pane, .mg-modal")||stage;
  keys.addEventListener("keydown",escape);
  stage.addEventListener("wheel",stopTap,{passive:true});
  stage.addEventListener("pointerdown",startPan);
  stage.addEventListener("pointermove",movePan);
  stage.addEventListener("pointerup",finishPan);
  stage.addEventListener("pointercancel",finishPan);
  stage.addEventListener("lostpointercapture",finishPan);
  const layer=stage.createDiv({cls:"mg-graph-layer"});
  const curves=graph.edges.map(([source,target,relation])=>{
    const kind=relation==="proof"?undefined:relation;
    const [a,b]=relationDrawEndpoints(source,target,!!kind);
    const p=positions.get(a),q=positions.get(b),y=p.y+h/2,yy=q.y+h/2;
    let start,curves,end,previous;
    if(a===b){
      const x=p.x+w;
      start=[x,y+6];curves=[[x+24,y+30,x+24,y-30,x+3,y-6]];previous=[x+24,y-30];end=[x+3,y-6];
    }else if(organic){
      const dx=q.x-p.x,dy=yy-y,d=Math.hypot(dx,dy)||1,nx=dx/d,ny=dy/d;
      const rim=Math.min(w/2/Math.max(.0001,Math.abs(nx)),h/2/Math.max(.0001,Math.abs(ny)));
      start=[p.x+w/2+nx*rim,y+ny*rim];
      end=[q.x+w/2-nx*(rim+3),yy-ny*(rim+3)];curves=[end];previous=start;
    }else if(narrow||q.x===p.x){
      const dir=yy>y?1:-1,x=dir>0?p.x+w:p.x,rail=x+dir*(13+Math.min(12,Math.abs(yy-y)/30));
      start=[x,y];curves=[[rail,y,rail,y,rail,y+dir*12],[rail,yy-dir*12],[rail,yy,rail,yy,x+dir*3,yy]];
      previous=[rail,yy];end=[x+dir*3,yy];
    }else{
      const dir=q.x>p.x?1:-1,x=dir>0?p.x+w:p.x,target=dir>0?q.x-3:q.x+w+3,c=(x+target)/2;
      start=[x,y];curves=[[c,y,c,yy,target,yy]];previous=[c,yy];end=[target,yy];
    }
    const length=Math.hypot(end[0]-previous[0],end[1]-previous[1])||1;
    return {a,b,kind,start,curves,end,nx:(end[0]-previous[0])/length,ny:(end[1]-previous[1])/length};
  });
  const painter={curves};
  const cards=new Map(),syncNeighbors=graphNeighbors(holder,cards);
  let inspected=null,hover=null,focused=null,filter=null,scope=null,proofOnly=false;
  function inspect(refresh=false){
    const id=[hover,focused,selected].find(key=>cards.has(key)&&!cards.get(key).hidden)??null;
    if(!refresh&&inspected===id)return;
    cards.get(inspected)?.classList.remove("mg-inspected");
    inspected=id;
    cards.get(id)?.classList.add("mg-inspected");
    const near=new Set(id?[id]:[]);
    if(id)for(const key of neighbors(id)||[])if(!cards.get(key)?.hidden)near.add(key);
    syncNeighbors(near);
    canvas.invalidate();
  }
  const canvas=createGraphCanvas(stage,()=>{
    const scale=worldScale()||1;
    layer.style.transform="scale("+scale+")";
    const x=holder.scrollLeft,y=holder.scrollTop;
    const vw=Math.min(stage.clientWidth,holder.clientWidth),vh=Math.min(stage.clientHeight,holder.clientHeight);
    Object.assign(canvas.canvas.style,{width:vw+"px",height:vh+"px",transform:"translate("+x+"px,"+y+"px)"});
    return {width:vw,height:vh,x:-x,y:-y,scale};
  },(ctx,colors)=>{
    ctx.save();
    for(const active of [false,true])for(const entry of painter.curves){
      const {a,b,kind,start,curves,end,nx,ny}=entry;
      if((a===inspected||b===inspected)!==active)continue;
      ctx.strokeStyle=ctx.fillStyle=kind?colors.aux:colors.proof;
      ctx.lineWidth=active?2.2:1.75;ctx.globalAlpha=graphLineOpacity(colors,kind,active,inspected);
      ctx.setLineDash(kind?OVERVIEW_DASH.aux:OVERVIEW_DASH.solid);ctx.beginPath();ctx.moveTo(...start);
      for(const values of curves)if(values.length===2)ctx.lineTo(...values);else ctx.bezierCurveTo(...values);
      ctx.stroke();
      if(hasRelationArrow(kind)){ctx.beginPath();graphArrow(ctx,end[0],end[1],nx,ny,8);ctx.fill();}
    }
    ctx.restore();
  });
  for(const {x,y,text} of captions){
    const label=layer.createSpan({cls:"mg-lane-label",text});
    Object.assign(label.style,{left:x+"px",top:y+"px"});
  }
  for(const [id,p] of positions){
    const node=index.nodes.get(id),title=node?.title||id,missing=!node,active=id===selected;
    const type=nodeKind(node,settings),info=nodeKindInfo(type,settings);
    const card=graphAttrs(layer.createDiv({cls:"mg-node mg-graph-item mg-kind-"+type+(id===root?" mg-root":"")+(missing?" is-missing":"")}),
      {role:"button",tabindex:0,"data-node-id":id,"aria-label":title,"aria-pressed":active,title:title+" · "+info.label});
    cards.set(id,card);
    Object.assign(card.style,{left:p.x+"px",top:p.y+"px",width:w+"px",height:h+"px"});
    card.style.setProperty("--mg-kind",info.color);
    card.createSpan({cls:"mg-kind-dot","text":""});
    card.createSpan({cls:"mg-card-title",text:shortGraphText(title,Math.max(8,Math.floor((w-32)/10.6)))});
    card.createSpan({cls:"mg-id",text:shortGraphText(missing?id+tr("missingSuffix"):id,Math.max(14,Math.floor((w-24)/6.4)))});
    let pointerType="";
    card.addEventListener("pointerdown",e=>{pointerType=e.pointerType;});
    card.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch"&&!pan){hover=id;inspect();}});
    card.addEventListener("pointerleave",()=>{if(hover===id){hover=null;inspect();}});
    card.addEventListener("focus",()=>{focused=id;hover=null;inspect();});
    card.addEventListener("blur",()=>{if(focused===id){focused=null;inspect();}});
    card.addEventListener("click",e=>onSelect(id,e));
    card.addEventListener("dblclick",e=>{
      if(pointerType==="touch"||e.button!==0)return;
      e.preventDefault();onFocus(id,true);
    });
    card.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();if(e.shiftKey)onFocus(id,false);else onSelect(id);}
    });
  }
  const Resize=holder.ownerDocument.defaultView?.ResizeObserver;
  const observer=Resize?new Resize(()=>{updatePanReady();canvas.invalidate();}):null;
  observer?.observe(holder);observer?.observe(stage);
  updatePanReady();
  holder.addEventListener("scroll",canvas.invalidate,{passive:true});
  painter.select=id=>{
    if(selected===id)return;
    if(id==null)hover=focused=null;
    cards.get(selected)?.setAttribute("aria-pressed","false");
    cards.get(id)?.setAttribute("aria-pressed","true");
    selected=id;inspect();
  };
  painter.zoomLevel=()=>zoom;
  painter.zoomTo=level=>{
    const next=Math.max(0,Math.min(FOCUS_ZOOM_STEPS.length-1,level));
    if(!Number.isInteger(next)||next===zoom)return;
    const midX=()=>Math.min(holder.clientWidth,stage.clientWidth)/2;
    const midY=()=>Math.min(holder.clientHeight,stage.clientHeight)/2;
    const oldScale=worldScale(),cx=holder.scrollLeft+midX(),cy=holder.scrollTop+midY();
    finishPan();
    zoom=next;
    applyZoomSize();
    const newScale=worldScale();
    if(oldScale>0&&newScale>0){
      const ratio=newScale/oldScale;
      holder.scrollLeft=cx*ratio-midX();
      holder.scrollTop=cy*ratio-midY();
    }
    updatePanReady();canvas.invalidate();
  };
  painter.filter=(result,ids=null,onlyProof=!!ids)=>{
    if(result===filter&&scope===ids&&proofOnly===onlyProof)return;
    filter=result;scope=ids;proofOnly=onlyProof;
    const visible=id=>(!scope||scope.has(id))&&(!result||result.visible.has(id));
    painter.curves=result||scope?curves.filter(e=>(!proofOnly||!e.kind)&&visible(e.a)&&visible(e.b)):curves;
    for(const [id,card] of cards){
      const shown=visible(id);
      if(card.hidden===shown)card.hidden=!shown;
      if(result&&shown)card.setAttribute("data-graph-keyword-role",result.matches.has(id)?"match":"neighbor");
      else card.removeAttribute("data-graph-keyword-role");
    }
    if(cards.get(hover)?.hidden)hover=null;
    if(cards.get(focused)?.hidden)focused=null;
    inspect(true);
  };
  painter.dispose=()=>{
    finishPan();
    keys.removeEventListener("keydown",escape);
    stage.removeEventListener("wheel",stopTap);
    stage.removeEventListener("pointerdown",startPan);
    stage.removeEventListener("pointermove",movePan);
    stage.removeEventListener("pointerup",finishPan);
    stage.removeEventListener("pointercancel",finishPan);
    stage.removeEventListener("lostpointercapture",finishPan);
    holder.classList.remove("mg-graph-pan-ready");
    observer?.disconnect();holder.removeEventListener("scroll",canvas.invalidate);canvas.dispose();
  };
  diagramPainters.set(holder,painter);
  inspect();canvas.invalidate();
  if(camera){holder.scrollLeft=camera.left;holder.scrollTop=camera.top;}
  else if(!narrow&&holder.clientWidth&&positions.has(root)){
    const p=positions.get(root);
    holder.scrollLeft=Math.max(0,p.x+(w-holder.clientWidth)/2);
    if(organic)holder.scrollTop=Math.max(0,p.y+(h-holder.clientHeight)/2);
  }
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
function graphSourceCard(node){
  return node&&{id:node.id,title:node.title,heading:node.heading,path:node.path,remark:node.remark,kind:node.kind,
    ...(node.anchor?{anchor:node.anchor}:{})};
}
function mgNeighbors(index,id){
  const n=index.nodes.get(id);if(!n)return null;
  function take(values){const labels=[];let count=0;for(const other of values){
    const key=typeof other==="string"?other:other.id||other.source,found=index.nodes.get(key);
    if(found){count++;if(labels.length<4)labels.push(found.title||key);}
  }return {count,labels};}
  const related=take(n.related),back=take(index.relatedBy.get(id)||[]);
  return {incoming:take(n.deps),outgoing:take(index.usedBy.get(id)||[]),
    related:{count:related.count+back.count,labels:related.labels.concat(back.labels).slice(0,4)}};
}
async function resolveGraphSource(getIndex,id,isCurrent,withDetail=false){
  if(!isCurrent())return null;
  const index=await getIndex(isCurrent);
  if(!index||!isCurrent())return null;
  const node=index.nodes.get(id);
  return {node:graphSourceCard(node),duplicate:index.duplicates.has(id),
    locationSettings:index.settings,neighbors:mgNeighbors(index,id),...(withDetail&&node?{tags:node.tags}:{})};
}
const GRAPH_READER_HOVER = "math-dependency-prototype.reader";
const GRAPH_READER_LAYER = "mg-reader-modal-hover";
// Core assigns HoverParent.hoverPopover only after positioning its own surface.
// Give each reader request an identity so a late show cannot hide a newer one.
function graphReaderHoverParent(owner,renderEl,link,isCurrent) {
  const modal=renderEl.closest?.(".mg-modal")?.closest(".modal-container");
  const token=owner.graphHoverToken={};
  let assigned=null;
  return {
    get hoverPopover() {
      return assigned || (owner.graphHoverToken===token ? owner.hoverPopover : null);
    },
    set hoverPopover(next) {
      if (assigned && assigned!==next && owner.hoverPopover===assigned) {
        assigned.hoverEl?.classList.remove(GRAPH_READER_LAYER);
        owner.hoverPopover=null;
      }
      assigned=next;
      if (!next) return;
      const el=next.hoverEl, doc=link.ownerDocument;
      if (!el || el.ownerDocument!==doc || el.parentElement!==doc.body) return;
      if (owner.graphHoverToken!==token || !isCurrent() || !renderEl.contains(link) ||
          !link.isConnected || link.closest("[hidden],[inert],[aria-hidden=true]") ||
          link.checkVisibility?.({visibilityProperty:true,opacityProperty:true})===false) {
        // Do not re-enter the host's onShow while it is still attaching the child.
        queueMicrotask(()=>{if (assigned===next && owner.hoverPopover!==next) closeGraphReaderHover(this);});
        return;
      }
      owner.hoverPopover=next;
      if (!modal || doc.fullscreenElement || modal.parentElement!==doc.body ||
          !(modal.compareDocumentPosition(el)&4)) return;
      // Equal layer + later sibling puts the preview above this modal only.
      for (let n=modal.nextElementSibling;n;n=n.nextElementSibling) {
        if (n.classList.contains("modal-container") && !n.hidden) return;
      }
      el.classList.add(GRAPH_READER_LAYER);
    }
  };
}
function closeGraphReaderHover(owner) {
  owner.graphHoverToken=null;owner.graphHoverPath=null;
  const popover=owner.hoverPopover;
  if (!popover) return;
  popover.hoverEl?.classList.remove(GRAPH_READER_LAYER);
  // Native close removes the surface, pending timer, and target listeners.
  // Use it only when the host exposes it; never keep a second popover.
  if(typeof popover.hide==="function")popover.hide();
  else popover.unload?.();
  if(owner.hoverPopover===popover)owner.hoverPopover=null;
}
// Borrow the active graph's existing path entry for a native hover; never read
// a note, open a graph, or keep another per-note cache just to show a popover.
const mgReaderHosts=new WeakMap();
function mgInstallReaderHost(plugin){
  const {app}=plugin;
  mgReaderHosts.set(app,plugin);
  plugin.register(()=>{if(mgReaderHosts.get(app)===plugin)mgReaderHosts.delete(app);});
}
function mgReaderAnchorGuard(app,owner,sourcePath,linktext,isCurrent){
  if(!linktext.includes("#^"))return isCurrent;
  const hash=linktext.indexOf("#^"),id=linktext.slice(hash+2);
  if(!NATIVE_BLOCK_ID.test(id))return null;
  const destination=()=>hash?app.metadataCache?.getFirstLinkpathDest?.(linktext.slice(0,hash),sourcePath):
    app.vault?.getAbstractFileByPath?.(sourcePath);
  const file=destination();
  const plugin=mgReaderHosts.get(app);
  if(!file)return plugin?null:isCurrent;
  const path=file.path,key=id.toLowerCase();
  const parsed=plugin?.cache.get(path)?.parsed;
  const node=parsed?.nodes.find(n=>n.anchor?.toLowerCase()===key);
  if(node&&node.anchor!==id)return null;
  if(!node&&!plugin){
    // A standalone excerpt still knows whether a local native marker is absent.
    const memo=owner.locationMemo;
    if(memo?.path===path)for(const at of memo.byId.values())
      if(at.anchor?.toLowerCase()===key&&(at.anchor!==id||at.anchorFrom<0))return null;
    return isCurrent;
  }
  if(!parsed||parsed.errors.length)return null;
  const guard=()=>{
    if(!isCurrent()||mgReaderHosts.get(app)!==plugin||file.path!==path||app.vault.getAbstractFileByPath(path)!==file||
       plugin.dirty.has(path)||plugin.cache.get(path)?.parsed!==parsed)return false;
    const block=app.metadataCache?.getFileCache?.(file)?.blocks?.[id];
    if(!node)return MGChapters.chapterBlockValid(block,id);
    const dest=plugin.snapshot?.nodes.get(node.id),range=parsed.ranges?.get(node.id);
    const line=parsed.anchorLines?.get(node.id);
    return dest?.path===path&&dest.anchor===id&&!!range&&line>=0&&
      MGChapters.chapterBlockValid(block,id,range,line);
  };
  if(!guard())return null;
  owner.graphHoverPath=path;
  // A delayed host popover must still resolve to the same target. A second
  // same-named file may have appeared since mouseover.
  return hash?()=>guard()&&destination()===file:guard;
}
function bindGraphReaderHover(app,owner,renderEl,sourcePath,component,isCurrent) {
  if (typeof app.workspace?.trigger!=="function") return;
  // One delegated listener for the rendered excerpt, even if a postprocessor adds links later.
  const hover=event=>{
    if (!isCurrent()) return;
    const link=event.target?.closest?.("a.internal-link");
    if (!link||!renderEl.contains(link)||link.contains(event.relatedTarget)) return;
    const linktext=link.getAttribute("data-href")||link.getAttribute("href");
    if (!linktext) return;
    owner.graphHoverPath=null;
    const current=mgReaderAnchorGuard(app,owner,sourcePath,linktext,isCurrent);
    if(!current){closeGraphReaderHover(owner);return;}
    app.workspace.trigger("hover-link",{event,source:GRAPH_READER_HOVER,
      hoverParent:graphReaderHoverParent(owner,renderEl,link,current),targetEl:link,linktext,sourcePath});
  };
  component.registerDomEvent(renderEl,"mouseover",hover);
}

// Active readers share only an accounting/invalidation registry, never a
// location, text buffer, editor, file, vault or DOM reference. One callback in
// the existing graph refresh route covers changes even at identical mtime/size.
const MG_READER_TOTAL=4*1024*1024,mgReaderVisits=new Set();
let mgReaderBytes=0;
function mgDropVisit(t){
  if(!t||t.stale)return;
  t.stale=true;mgReaderVisits.delete(t);
  mgReaderBytes-=t.bytes;t.bytes=0;
  const owner=t.owner.deref();
  if(owner?.locationTicket===t){owner.locationMemo=null;owner.locationTicket=null;}
}
function mgInvalidateVisits(vault,paths){
  for(const t of mgReaderVisits){
    const owner=t.owner.deref();
    if(owner&&owner.app?.vault!==vault)continue;
    if(owner&&paths&&!paths.has(t.path)){
      if(owner.graphHoverPath&&paths.has(owner.graphHoverPath)){
        try{closeGraphReaderHover(owner);}catch(error){console.error("Reader preview close failed",error);}
      }
      continue;
    }
    const current=owner?.locationTicket===t;
    t.invalidated=true;
    mgDropVisit(t);
    // The previous excerpt may remain readable until a new selection; never
    // open (or keep) its preview once the source document was invalidated.
    if(current)try{closeGraphReaderHover(owner);}catch(error){console.error("Reader preview close failed",error);}
  }
}
function mgBeginVisit(reader,path){
  const old=reader.locationTicket;
  if(old?.path===path&&!old.stale)return old;
  mgDropVisit(old);
  for(const t of mgReaderVisits)if(!t.owner.deref())mgDropVisit(t);
  const t={path,owner:new WeakRef(reader),bytes:0,stale:false};
  mgReaderVisits.add(t);reader.locationTicket=t;
  return t;
}
// The reader must still await the vault on *every* visit. One verified document
// per active reader, never a parsed tree, never file metadata as proof of equality.
// This is an admission budget, not a claim about the engine's exact heap usage.
const MG_READER_BUDGET=2*1024*1024, MG_READER_POSITIONS=1024;
function mgReaderTable(text,path,settings,info){
  const limit=Math.min(MG_READER_BUDGET,MG_READER_TOTAL-mgReaderBytes);
  let bytes=2*(text.length+path.length);
  if(bytes>limit||info.parsed.errors.length||
     info.locations.size!==info.parsed.nodes.length||!info.locations.size||
     info.locations.size>MG_READER_POSITIONS)return null;
  const rows=info.outline.rows,starts=new Uint32Array(rows.length);
  for(let line=0,off=0;line<rows.length;line++){
    starts[line]=off;
    off+=rows[line].length;
    off+=text.charCodeAt(off)===13?2:1;
  }
  const byId=new Map();
  for(const [id,{node,range,span}] of info.locations){
    if(!range||node.path!==path)return null;
    const {anchor,heading}=node;
    bytes+=256+2*(id.length+(anchor?.length??0)+heading.length);
    if(bytes>limit)return null;
    byId.set(id,{anchor,heading,line:mgReaderFirst(rows,range),from:starts[range.startLine],
      to:starts[range.endLine]+rows[range.endLine].length,
      anchorFrom:span?starts[span.start]:-1,anchorTo:span?starts[span.start]+rows[span.start].length:-1});
  }
  return {text,path,byId,bytes,settings,language:settings?.language,math:settings?.inferMathHeadings};
}
function mgReaderBody(reader,text,n,settings){
  const ticket=mgBeginVisit(reader,n.path),old=reader.locationMemo;
  // Settings objects are replaced on save. Also reject an in-place change to
  // either scalar consumed by the note scanner; do not stringify user templates.
  if(old&&old.path===n.path&&old.settings===settings&&old.language===settings?.language&&
     old.math===settings?.inferMathHeadings&&old.text===text){
    const at=old.byId.get(n.id);
    if(!at||n.heading!=null&&at.heading!==n.heading){
      mgDropVisit(ticket);
      return null;
    }
    if(at.anchorFrom<0)return text.slice(at.from,at.to).replace(/\r\n/g,"\n").trim();
    const line=text.slice(at.anchorFrom,at.anchorTo).replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"");
    return (text.slice(at.from,at.anchorFrom)+line+text.slice(at.anchorTo,at.to)).replace(/\r\n/g,"\n").trim();
  }
  reader.locationMemo=null;mgReaderBytes-=ticket.bytes;ticket.bytes=0;
  const info=graphLocations(text,n.path,settings);
  const body=graphLocationBody(text,n,info);
  if(body!==null&&n.id&&!reader.panel.closest?.("[hidden]"))
    reader.locationMemo=mgReaderTable(text,n.path,settings,info);
  if(reader.locationMemo){ticket.bytes=reader.locationMemo.bytes;mgReaderBytes+=ticket.bytes;}
  return body;
}

// Serialize and validate the entire single-line declaration first, then hand
// CodeMirror only the differing interval. Do not retain an old 10 KB record
// in every undo entry. All offsets are UTF-16 and never split a pair.
function mgRecordEdit(line,old,text){
  const n=Math.min(old.length,text.length);
  let a=0,k=0;
  while(a<n&&old[a]===text[a])a++;
  if(a===n&&old.length===text.length)return null;
  const split=(s,p)=>p>0&&p<s.length&&s.charCodeAt(p-1)>=0xd800&&s.charCodeAt(p-1)<=0xdbff&&
    s.charCodeAt(p)>=0xdc00&&s.charCodeAt(p)<=0xdfff;
  if(split(old,a)||split(text,a))a--;
  while(k<n-a&&old[old.length-1-k]===text[text.length-1-k])k++;
  if(split(old,old.length-k)||split(text,text.length-k))k--;
  return {from:{line,ch:a},to:{line,ch:old.length-k},text:text.slice(a,text.length-k)};
}


// One request per reader. Changing the selection, switching tabs while the
// index/file is pending, or unloading the plugin invalidates the old intent.
async function mgReaderJump(reader,id,resolve,isCurrent,preview=null){
  const {app,tr}=reader,ws=app.workspace,origin=ws.activeLeaf,view=origin?.view;
  const plugin=mgReaderHosts.get(app),generation=plugin?.generation;
  const doc=reader.panel?.ownerDocument,focused=doc?.hasFocus?.();
  if(!isCurrent())return;
  const token=reader.navigation=Symbol();
  const current=()=>isCurrent()&&reader.navigation===token&&
    (!plugin||mgReaderHosts.get(app)===plugin&&plugin.generation===generation)&&
    (!preview||!preview.ticket?.stale&&preview.matches());
  const hasFocus=()=>!focused||doc.hasFocus();
  const ready=()=>ws.activeLeaf===origin&&origin?.view===view&&hasFocus();
  const valid=()=>current()&&ready();
  try{
    if(!valid())return;
    const result=await resolve(id,valid);
    if(!valid())return;
    if(result?.duplicate||result?.node?.id!==id||preview&&result.node.path!==preview.path)
      throw Error(tr(result?.duplicate?"nodeDuplicate":"nodeUnresolved"));
    await openOverviewSource(app,result.node,tr,current,{reader,ready,focused:hasFocus});
  }catch(e){if(valid())new Notice(tr("readerOpenFail")+(e?.message??String(e)));}
  finally{if(reader.navigation===token)reader.navigation=null;}
}
class SourceReader{
  constructor(app,parent,settings){
    this.tr=graphTranslator(settings);
    this.locationSettings=settings;this.locationMemo=null;this.locationTicket=null;
    this.app=app;this.rev=0;this.child=null;this.hoverPopover=null;this.disposed=false;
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
    try{closeGraphReaderHover(this);}
    catch(e){console.error(this.tr("readerCleanup"),e);}
    try{child?.unload();}
    catch(e){console.error(this.tr("readerCleanup"),e);}
  }
  forgetLocation(){mgDropVisit(this.locationTicket);}
  cancel(path){if(!path||path!==this.locationTicket?.path)this.forgetLocation();const gen=++this.rev;this.releaseChild();return gen;}
  dispose(){this.disposed=true;this.cancel();}
  clear(){
    if(this.disposed)return;
    const gen=this.cancel();
    if(gen!==this.rev)return;
    this.header.empty();this.body.empty();
    this.header.createEl("strong",{text:this.tr("readerTitle")});
    this.body.createEl("p",{cls:"mg-reader-hint",text:this.tr("readerHint")});
  }
  async show(n,resolve=null,isCurrent=()=>true,onResolved=null){
    if(this.disposed||!isCurrent())return;
    const gen=this.cancel(n?.neighborhoodSource?null:n?.path),
      alive=()=>!this.disposed&&gen===this.rev&&isCurrent();
    let settings=this.locationSettings,ticket=n?.path&&!n.neighborhoodSource?mgBeginVisit(this,n.path):null;
    const expired=()=>{
      if(!alive())return true;
      if(!ticket?.stale)return false;
      this.releaseChild();if(alive())this.body.empty();return true;
    };
    const titleFor=node=>node?.title||node?.label||node?.heading||this.tr("readerTitle");
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    const header=this.header.createEl("strong",{cls:"mg-reader-title",text:titleFor(n)});
    if(n?.neighborhoodSource){
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      actions.createSpan({text:n.path+n.subpath});
      button(actions,this.tr("readerOpen"),async()=>{
        try{await openOverviewSource(this.app,n,this.tr,alive);}
        catch(e){if(alive())new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
      });
      this.body.createEl("p",{text:this.tr("neighborhoodNativeSource")});
      return;
    }
    const pending=this.body.createEl("p",{text:this.tr("readerLoading")});
    const id=n?.id;
    let neighbors=null;
    try{
      if(resolve&&id){
        const current=await resolve(id,alive);
        if(!alive())return;
        if(expired())return;
        onResolved?.(current);
        if(expired())return;
        settings=current?.locationSettings??settings;
        if(!current?.node)this.forgetLocation();
        if(!current?.node){
          pending.textContent=this.tr(current?.duplicate?"nodeDuplicate":"nodeUnresolved");return;
        }
        n=current.node;
        neighbors=current.neighbors;
      }
      const title=titleFor(n);
      header.textContent=title===n?.heading?graphHeadingDisplay(title):title;
      if(!n?.path||!n.id&&!n.heading&&!n.anchor){this.forgetLocation();pending.textContent=this.tr("readerHeadingMissing");return;}
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      if(n.kind){
        const info=nodeKindInfo(n.kind,settings);
        const badge=actions.createEl("span",{cls:"mg-reader-kind",text:info.label});
        badge.style?.setProperty("--mg-kind",info.color);
        if(n.heading&&n.heading!==title)actions.createEl("span",{cls:"mg-reader-section",text:graphHeadingDisplay(n.heading)});
      }
      if(n.remark)this.header.createEl("p",{text:this.tr("remarkPrefix")+n.remark});
      const path=n.path,file=this.app.vault.getAbstractFileByPath(path);
      if(!file||!file.path?.endsWith(".md"))throw Error(this.tr("readerFileGone"));
      ticket=mgBeginVisit(this,path);
      const mtime=file.stat?.mtime,size=file.stat?.size;
      const preview={path,ticket,matches:()=>file.path===path&&file.stat?.mtime===mtime&&file.stat?.size===size&&
        this.app.vault.getAbstractFileByPath(path)===file};
      const open=button(actions,this.tr("readerOpen"),()=>
        mgReaderJump(this,id,resolve||(()=>({node:n})),alive,preview));
      open.disabled=true;
      const text=await this.app.vault.cachedRead(file);
      if(expired())return;
      if(file.path!==path||file.stat?.mtime!==mtime||file.stat?.size!==size||
         file.stat&&this.app.vault.getAbstractFileByPath(path)!==file)throw Error(this.tr("readerFileGone"));
      const body=mgReaderBody(this,text,n,settings);
      if(body===null)throw Error(this.tr("readerChanged"));
      open.disabled=false;
      pending.remove();
      const renderEl=body?this.body.createDiv({cls:"markdown-preview-view mg-rendered-excerpt"}):null;
      if(!body)this.body.createEl("p",{text:this.tr("readerEmpty")});
      if(neighbors){
        const links=this.body.createDiv({cls:"mg-reader-links"});
        for(const [key,label] of [["incoming","incomingLabel"],["outgoing","outgoingLabel"],["related","otherLabel"]]){
          const {count,labels}=neighbors[key];if(!count&&key==="related")continue;
          const line=links.createEl("p",{cls:"mg-direct-"+key});
          line.createEl("strong",{text:this.tr(label)+" ("+count+")"});
          if(count)line.createEl("span",{text:" "+labels.join(this.tr("sepList"))+(count>labels.length?" …":"")});
        }
      }
      if(!body)return;
      if(!MarkdownRenderer){renderEl.createEl("pre",{text:body});return;}
      const comp=new MarkdownRenderChild(renderEl);
      this.child=comp;comp.load();
      if(!alive())return;
      bindGraphReaderHover(this.app,this,renderEl,path,comp,()=>alive()&&!ticket?.invalidated);
      await MarkdownRenderer.render(this.app,body,renderEl,path,comp);
      expired();
    }catch(e){
      if(!alive())return;
      this.forgetLocation();this.releaseChild();
      if(!alive())return;
      this.body.empty();
      this.body.createEl("p",{text:this.tr("readerFail")+(e?.message??String(e)) ,cls:"mg-warning"});
    }
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
}
class BasesProofReader {
  constructor(app,parent,settings,sourceLabels,connections,onBundle,isCurrent,resolve){
    this.app=app;this.tr=graphTranslator(settings);this.sourceLabels=sourceLabels;this.connections=connections;this.resolve=resolve;
    this.onBundle=onBundle;this.isCurrent=isCurrent;this.rev=0;this.disposed=false;
    this.panel=parent.createEl("section",{cls:"mg-source-reader mg-bases-proof-panel"});
    this.panel.setAttribute("role","region");
    this.panel.setAttribute("aria-label",this.tr("basesProofPanel"));
    this.header=this.panel.createDiv({cls:"mg-reader-head"});
    this.body=this.panel.createDiv({cls:"mg-reader-body"});
    this.clear();
  }
  reset(title){
    this.rev++;
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    this.header.createEl("strong",{text:title});
  }
  clear(){this.reset(this.tr("basesProofPanel"));this.body.createEl("p",{text:this.tr("basesProofHint")});}
  async show(node){
    if(!node){this.clear();return;}
    this.reset(this.tr("basesGroupSummary",{name:node.label,nodes:node.memberCount,inner:node.innerCount}));
    const edges=this.connections.get(node.id)||[];
    if(!edges.length){this.body.createEl("p",{text:this.tr("basesNoCross")});return;}
    const list=this.body.createEl("ul",{cls:"mg-bases-bundles"});
    for(const edge of edges)button(list.createEl("li"),this.description(edge),()=>this.onBundle(edge));
  }
  description(edge){return this.tr("basesBundle",{from:edge.from,to:edge.to,count:edge.pairs.length});}
  showBundle(edge,showGroup,page=0){
    if(this.disposed||!this.isCurrent())return;
    this.reset(this.description(edge));
    const controls=this.body.createDiv({cls:"mg-controls"});
    button(controls,this.tr("basesShowGroup",{name:edge.from}),()=>showGroup(edge.target));
    this.body.createEl("p",{text:this.tr("basesProofDirection"),cls:"mg-overview-status"});
    const perPage=20,start=page*perPage,end=Math.min(start+perPage,edge.pairs.length),rev=this.rev;
    const list=this.body.createEl("ol",{cls:"mg-bases-pairs"});
    list.setAttribute("start",String(start+1));
    for(let i=start;i<end;i++){
      const [from,to]=edge.pairs[i];
      const row=list.createEl("li");
      const entry=row.createDiv({cls:"mg-bases-pair"});
      this.sourceButton(entry,from,rev);
      entry.createSpan({text:"→"});
      this.sourceButton(entry,to,rev);
    }
    if(edge.pairs.length<=perPage)return;
    const pageBar=this.body.createDiv({cls:"mg-controls mg-bases-pages"});
    button(pageBar,this.tr("basesPrevious"),()=>this.showBundle(edge,showGroup,page-1)).disabled=page===0;
    pageBar.createSpan({text:this.tr("basesProofRange",{start:start+1,end,count:edge.pairs.length})});
    button(pageBar,this.tr("basesNext"),()=>this.showBundle(edge,showGroup,page+1)).disabled=end>=edge.pairs.length;
  }
  sourceButton(parent,id,rev){
    const title=this.sourceLabels.get(id)||id;
    const b=button(parent,title,()=>mgReaderJump(this,id,this.resolve,
      ()=>!this.disposed&&this.rev===rev&&this.isCurrent()));
    b.setAttribute("data-proof-source-id",id);
    b.setAttribute("title",this.tr("basesSourceTip",{name:title}));
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
  dispose(){this.disposed=true;this.rev++;}
}

// A chapter is a projection, never a synthetic dependency or a selectable note.
// Inspect one file only on explicit navigation. Do not fall back to a sibling
// block, the first heading of a note, or an ambiguous title.
function mgChapterLocator(text, node, cache) {
  if (typeof text !== "string" || !node || !cache) return null;
  if (node.expectedId) {
    // A proof target is not a generic block link: resolve the declaration in
    // the masked outline. An old example can contain the same literal ^anchor.
    const anchor=node.subpath?.startsWith("#^")?node.subpath.slice(2):"";
    if (!anchor || typeof graphNodeLocation!=="function") return null;
    const loc=graphNodeLocation(text,{id:node.expectedId,path:node.path,anchor});
    return graphBlockValid(cache,loc)?node.subpath:null;
  }
  if(node.id){
    const loc=graphNodeLocation(text,node);
    if(!loc)return null;
    if(node.anchor)return (!node.subpath||node.subpath==="#^"+node.anchor)&&graphBlockValid(cache,loc)?"#^"+node.anchor:null;
    return null; // Never substitute a heading for an unanchored v1 range.
  }
  const rows = text.split(/\r?\n/), sub = node.subpath || "";
  let anchor = node.anchor || node.blockId || (sub.startsWith("#^") ? sub.slice(2) : "");
  if (anchor && sub && sub !== "#^"+anchor) return null;
  let start = -1, end = -1, marks = [], names = [];
  const heading = sub ? sub.slice(1) : node.heading;
  const a = "<!-- math-range:start "+node.id+" -->";
  for (let i = 0; i < rows.length; i++) {
    if (MGIndex.graphIndentedCode(rows[i])) continue;
    const line = rows[i].trim();
    if (node.id && line === a) { if (start >= 0 || end >= 0) return null; start = i; }
    if (node.id && MGIndex.readRangeEnd(line)?.id === node.id) { if (start < 0 || end >= 0) return null; end = i; }
    const mark = /(?:^|\s)\^([a-zA-Z0-9-]+)$/.exec(line);
    if (mark) marks.push([mark[1], i]);
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (h && h[1] === heading) names.push(i);
  }
  if (start >= 0 && end < 0) return null;
  if (!anchor && start >= 0) {
    const inside = marks.filter(([, i]) => start < i && i < end);
    if (inside.length > 1) return null;
    if (inside.length === 1) anchor = inside[0][0];
  }
  if (anchor) {
    if (!/^[a-zA-Z0-9-]+$/.test(anchor) || !Object.hasOwn(cache.blocks || {}, anchor)) return null;
    const matches = marks.filter(([s]) => s.toLowerCase() === anchor.toLowerCase());
    if (matches.length !== 1 || matches[0][0] !== anchor) return null;
    const line = matches[0][1];
    if (!MGChapters.chapterBlockValid(cache.blocks[anchor],anchor,null,line)) return null;
    if (typeof graphLocations==="function" && text.includes("math-range")) {
      const info=graphLocations(text,node.path);
      const key=anchor.toLowerCase();
      const declared=info.parsed.nodes.filter(n=>n.anchor?.toLowerCase()===key);
      if (declared.length && (declared.length!==1 || declared[0].anchor!==anchor ||
          !graphBlockValid(cache,info.locations.get(declared[0].id)))) return null;
    }
    if (start >= 0 && (line <= start || line >= end)) return null;
    if (node.anchor && node.id && typeof blockProofSection === "function" && blockProofSection(text, node) === null) return null;
    return "#^"+anchor;
  }
  if (!heading && !sub && !node.id) return "";
  if (!heading || names.length !== 1 || (sub && sub !== "#"+heading)) return null;
  const heads = (cache.headings || []).filter(h => h.heading === heading);
  if (heads.length !== 1 || heads[0].position?.start?.line !== names[0]) return null;
  if (node.id && typeof scan === "function") {
    const same = scan(text, node.path).nodes.filter(n => n.heading === heading);
    if (same.length !== 1 || same[0].id !== node.id) return null;
  }
  return "#"+heading;
}
async function mgChapterOpen(app,node,isCurrent = () => true) {
  if (!node?.path || !isCurrent()) return false;
  if(node.id&&!node.expectedId&&!node.subpath&&!Number.isInteger(node.sourceLine)){
    try{return await openOverviewSource(app,node,graphTranslator(mgReaderHosts.get(app)?.settings),isCurrent);}
    catch{return false;}
  }
  const file = app.vault.getAbstractFileByPath(node.path);
  if (!file || file.path !== node.path || !/\.md$/i.test(file.path)) return false;
  const mtime = file.stat?.mtime, size = file.stat?.size;
  const text = await (app.vault.read?.(file) ?? app.vault.cachedRead(file));
  if (!isCurrent() || app.vault.getAbstractFileByPath(node.path) !== file ||
      file.path !== node.path || file.stat?.mtime !== mtime || file.stat?.size !== size) return false;
  const meta = app.metadataCache.getFileCache(file);
  if (Number.isInteger(node.sourceLine)) {
    // An evidence row must still contain the same source reference, not merely
    // a reference on the old line. Never open the file at an outdated offset.
    const matches = meta?.links?.filter(l => {
      if (l.position?.start?.line !== node.sourceLine || !l.original?.startsWith("[[") ||
          !Number.isSafeInteger(l.position.start.offset) || !Number.isSafeInteger(l.position.end?.offset)) return false;
      const position = l.position.start;
      if (node.witness && node.witness !== JSON.stringify([node.path,position.line,position.col??position.offset])) return false;
      const target = parseLinktext(l.link);
      const dest = target.path ? app.metadataCache.getFirstLinkpathDest(target.path, node.path) : file;
      return dest?.path === node.targetPath && (target.subpath || "") === (node.subpath || "") &&
        text.slice(l.position.start.offset, l.position.end.offset) === l.original;
    });
    if (matches?.length !== 1 || !isCurrent()) return false;
    if (node.expectedSource && typeof graphLocations==="function") {
      const info=graphLocations(text,node.path),place=info.locations.get(node.expectedSource);
      if (info.parsed.errors.length || !place?.range || !place.node.deps.includes(node.expectedTarget)) return false;
      const first=place.range.startLine,last=place.range.endLine;
      if (!(first<=node.sourceLine && node.sourceLine<=last)) return false;
    }
    await app.workspace.getLeaf("tab").openFile(file,{eState:{line:node.sourceLine}});
    return true;
  }
  const sub = mgChapterLocator(text,node,meta);
  if (sub === null || !isCurrent()) return false;
  await app.workspace.openLinkText(node.path + sub, node.path, true);
  return true;
}

function mgChapterCanvas(model) {
  const nodes = model.chapters.map(c => ({id:c.key, code:c.key, kind:"unknown",
    label:c.label, title:c.label, memberCount:c.size, innerCount:c.innerCount}));
  const labels = new Map(nodes.map(n => [n.id,n.label])), lanes = new Map();
  function edge(b) {
    // The existing Canvas reverses proof edges and only proof edges.
    const aux = b.kind !== "proof";
    return {source:aux?b.from:b.to, target:aux?b.to:b.from, aux, kind:b.kind, count:b.count,
      from:labels.get(b.from), to:labels.get(b.to), bundle:b};
  }
  const links = model.bundles.map(edge), inner = new Map();
  for (const e of links) {
    const key = JSON.stringify([e.source,e.target].sort());
    if (!lanes.has(key)) lanes.set(key,[]);
    lanes.get(key).push(e);
  }
  for (const arr of lanes.values()) arr.forEach((e,i) => {
    e.lane = (i-(arr.length-1)/2) * Math.min(17,36/arr.length) * (e.bundle.from < e.bundle.to ? 1 : -1);
  });
  for (const b of model.innerBundles) {
    if (!inner.has(b.from)) inner.set(b.from,[]);
    inner.get(b.from).push(edge(b));
  }
  return {nodes,links,inner,outside:[]};
}
function mgChapterToggle(view, book, settings) {
  const en = settings.language === "en", bar = view.contentEl.createDiv({cls:"mg-controls mg-chapter-controls"});
  const toggle = button(bar, en ? "Chapter links" : "章节关系", () => {
    view.mgChapterMode = view.mgChapterMode ? "" : book ? "book" : "section";
    void view.render();
  });
  toggle.addClass("mg-chapter-toggle");
  toggle.setAttribute("aria-pressed", String(!!view.mgChapterMode));
  if (!view.mgChapterMode) return;
  if (!book) view.mgChapterMode = "section";
  if (book) {
    const select = bar.createEl("select",{cls:"mg-chapter-tier"});
    select.setAttribute("aria-label",en?"Group by":"分组依据");
    select.createEl("option",{value:"book",text:en?"Chapters (paper_id)":"按章（paper_id）"});
    select.createEl("option",{value:"section",text:en?"Sections (H1–H2)":"按小节（一级、二级标题）"});
    select.value = view.mgChapterMode;
    select.addEventListener("change",() => {view.mgChapterMode = select.value; void view.render();});
  }
  button(bar, en?"Back to blocks":"返回原图", () => {view.mgChapterMode="";void view.render();});
}

function mgChapterReader(app,parent,settings,data,connections,onBundle,isCurrent,resolve) {
  const en = settings.language === "en", model = data.model, canvas = data.canvas;
  const reader = new BasesProofReader(app,parent,settings,data.labels,connections,onBundle,isCurrent,resolve);
  reader.panel.addClass("mg-chapter-reader");
  reader.caption = en?"Chapter links":"章节关系";
  reader.help = en?"Select a chapter or a line to see its sources.":"点章节看章内关系，点连线看具体引用。";
  reader.legend = en?"Solid: premise → result · Dotted: ordinary link · Dashed: other":"实线：前提 → 结果 · 点线：普通双链 · 虚线：其他";
  reader.panel.setAttribute("aria-label",reader.caption);
  reader.summary = n => n ? n.label+(en?" · "+n.memberCount+" blocks · "+n.innerCount+" within":" · "+n.memberCount+" 个块 · "+n.innerCount+" 条章内关系") :
    (en?canvas.nodes.length+" chapters · "+canvas.links.length+" bundles":canvas.nodes.length+" 章 · "+canvas.links.length+" 组跨章关系")+
    (data.unknown?(en?" · unresolved: ":" · 未定位：")+data.unknown:"");
  const names = en?{proof:"direct dependencies",wiki:"ordinary links",related:"related",method:"methods",example:"examples",note:"notes"}:
    {proof:"直接依赖",wiki:"普通双链",related:"相关",method:"方法",example:"示例",note:"注记"};
  function count(b) {
    const label = en && b.count === 1 ? ({proof:"direct dependency",wiki:"ordinary link",method:"method",example:"example",note:"note"})[b.kind] : null;
    return b.count+(en?" ":" 条")+(label||names[b.kind]||b.kind);
  }
  const arrow = b => b.directed?" → ":" — ";
  reader.description = e => (e.bundle.from===e.bundle.to?e.from+(en?" · Within chapter":" · 章内关系"):
    e.from+arrow(e.bundle)+e.to)+" · "+count(e.bundle);
  const pageSize = 20;
  const visibleSites = new Map(), titles = new Map(), reset = reader.reset.bind(reader);
  reader.reset = title => {visibleSites.clear();titles.clear();reset(title);};
  data.refreshLabels = () => {
    for (const [b,id] of titles) {
      const text = data.labels.get(id)||id;
      if (b.textContent !== text) b.textContent = text;
    }
  };
  // Only the displayed evidence page owns line and column positions. When a
  // blank line shifts comments and references together, update these labels
  // without reprojecting edges or reloading their source files.
  const refs = meta => (meta?.links||[]).filter(l=>l.original?.startsWith("[[") && l.link);
  const witness = (path,p) => JSON.stringify([path,p.line,p.col??p.offset]);
  function relocate(entry,ref) {
    const {target,button:b} = entry, p = ref?.position?.start;
    if (!p || ref.link!==entry.link) {b.disabled=true;return;}
    target.witness = witness(target.path,p);
    target.sourceLine = p.line;
    const text = target.path+":"+(p.line+1)+(Number.isInteger(p.col)?":"+(p.col+1):"");
    if (b.textContent!==text) b.textContent=text;
  }
  data.position = (path,meta) => {
    if (!visibleSites.size) return;
    let list;
    for (const page of visibleSites.values()) for (const row of page) if (row.target.path===path) {
      list ??= refs(meta);
      relocate(row,list[row.index]);
    }
  };
  function pager(parent,total,page,show) {
    if (total <= pageSize) return;
    const bar = parent.createDiv({cls:"mg-controls mg-bases-pages"});
    button(bar,reader.tr("basesPrevious"),()=>show(page-1)).disabled = page === 0;
    bar.createSpan({text:(page*pageSize+1)+"–"+Math.min((page+1)*pageSize,total)+" / "+total});
    button(bar,reader.tr("basesNext"),()=>show(page+1)).disabled = (page+1)*pageSize >= total;
  }
  function bundles(title,edges,page,show) {
    if (!edges.length) return;
    reader.body.createEl("strong",{text:title});
    const ul = reader.body.createEl("ul",{cls:"mg-bases-bundles"});
    for (const e of edges.slice(page*pageSize,(page+1)*pageSize))
      button(ul.createEl("li"),reader.description(e),()=>onBundle(e)).addClass("mg-chapter-list-item");
    pager(reader.body,edges.length,page,show);
  }
  reader.clear = (page=0) => {
    reader.reset(reader.caption);
    reader.refresh = () => reader.clear(page);
    reader.body.createEl("p",{text:reader.help,cls:"mg-chapter-caption"});
    bundles(en?"Between chapters":"跨章关系",canvas.links,page,next=>reader.clear(next));
    if (!canvas.links.length) reader.body.createEl("p",{text:en?"No links between these chapters.":"这些章节间暂无连线。"});
  };
  reader.show = async (node,page=0) => {
    if (!node) return reader.clear();
    reader.reset(reader.summary(node));
    reader.refresh = () => reader.show(node,page);
    button(reader.body,reader.caption,()=>reader.clear());
    bundles(en?"Within chapter":"章内关系",canvas.inner.get(node.id)||[],0,()=>{});
    bundles(en?"Between chapters":"跨章关系",connections.get(node.id)||[],page,next=>reader.show(node,next));
    if (!(canvas.inner.has(node.id)||connections.has(node.id))) reader.body.createEl("p",{text:en?"No links in this selection.":"当前范围内暂无关联。"});
  };
  function jump(parent,label,id,target,rev,pageCurrent=()=>true) {
    const b = button(parent,label,async () => {
      const site = target?.witness;
      const visible = () => !reader.disposed && reader.rev===rev && pageCurrent();
      const current = () => visible() && isCurrent() && model.valid() && site===target?.witness;
      if (!current()) return;
      b.disabled = true;
      try {
        if (id) return await mgReaderJump(reader,id,resolve,current);
        if (await mgChapterOpen(app,target,current)) return;
        if (current()) new Notice(en?"Cannot locate a unique target. Nothing opened.":"找不到唯一锚点，未跳转。");
      } catch (e) {
        if (current()) new Notice(reader.tr("readerOpenFail")+(e?.message??String(e)));
      } finally { if(visible()) b.disabled = false; }
    });
    b.addClass("mg-chapter-jump");
    b.setAttribute("title",en?"Open source text":"查看原文");
    if (id) {b.setAttribute("data-proof-source-id",id); titles.set(b,id);}
    return b;
  }
  reader.showBundle = (edge,showGroup,page=0) => {
    if (reader.disposed || !isCurrent()) return;
    const b = edge.bundle, details = model.details(b,page,pageSize,{limit:pageSize});
    if (!details) {
      reader.clear();
      reader.body.createEl("p",{cls:"mg-warning",text:en?"Links changed. Refresh this graph.":"连线已改变，请刷新图谱。"});
      return;
    }
    reader.reset(reader.description(edge));
    reader.refresh = changes => {
      // Same-count replacements matter. Do not reset the current detail or
      // invalidate its pending jumps for an unrelated title or another bundle.
      if (changes && (b.origin !== "block" || !changes.some(e => {
        const from = data.owners.get(e.kind==="proof"?e.target:e.source);
        const to = data.owners.get(e.kind==="proof"?e.source:e.target);
        return e.kind===b.kind && from===b.from && to===b.to;
      }))) return;
      reader.showBundle(edge,showGroup,Math.min(page, Math.max(0,Math.ceil(b.count/pageSize)-1)));
    };
    const rev = reader.rev, controls = reader.body.createDiv({cls:"mg-controls"});
    button(controls,edge.from,()=>showGroup(b.from));
    if (b.from !== b.to) button(controls,edge.to,()=>showGroup(b.to));
    button(controls,reader.caption,()=>reader.clear());
    if (b.kind==="proof") reader.body.createEl("p",{cls:"mg-chapter-counts",text:
      en?details.fromCount+(details.fromCount===1?" premise · ":" premises · ")+details.toCount+(details.toCount===1?" result":" results"):details.fromCount+" 个前提 · "+details.toCount+" 个结果"});
    if (b.sites) reader.body.createEl("p",{cls:"mg-chapter-caption",text:en?b.sites+(b.sites===1?" citation site":" citation sites"):b.sites+" 处引用"});
    const ol = reader.body.createEl("ol",{cls:"mg-chapter-detail"});
    ol.setAttribute("start",String(page*pageSize+1));
    // Native metadata order is captured by the same adapter pass as the
    // witness. Materialize at most one filtered list per file during this
    // synchronous render. Never retain a source list between clicks.
    const initialRefs = new Map();
    for (const item of details.items) {
      const li = ol.createEl("li");
      if (b.origin === "block") {
        const pair = li.createDiv({cls:"mg-chapter-pair"});
        jump(pair,data.labels.get(item.from)||item.from,item.from,null,rev);
        pair.createSpan({text:arrow(b)});
        jump(pair,data.labels.get(item.to)||item.to,item.to,null,rev);
      }
      if (b.kind==="proof" && !item.evidence?.length)
        li.createSpan({cls:"mg-chapter-caption",text:en?"Declared · citation not located":"已声明 · 未定位引用"});
      if (item.evidence?.length) {
        const evidence = li.createDiv({cls:"mg-chapter-evidence"});
        let siteRevision=0;
        const showSites = (sitePage,lookup) => {
          if (reader.disposed || reader.rev!==rev || !isCurrent()) return;
          // A note may have shifted since the first page. Re-resolve by
          // stable pair before using any unseen line/column witness.
          const {from,to} = item;
          const rowData = lookup ? item : model.details(edge.bundle,page,pageSize,
            {from,to,start:sitePage*pageSize,limit:pageSize})?.items.find(v=>v.from===from && v.to===to);
          if (!rowData || rowData.sites!==item.sites || !rowData.evidence.length) {reader.clear();return;}
          lookup ??= new Map();
          evidence.empty();
          const pageRevision=++siteRevision, pageCurrent=()=>siteRevision===pageRevision;
          const displayed = [];
          visibleSites.set(evidence,displayed);
          for (const site of rowData.evidence) {
            if (!site.sourcePath || !Number.isInteger(site.line)) continue;
            const row = evidence.createDiv({cls:"mg-chapter-pair"});
            const target = {...site,path:site.sourcePath,sourceLine:site.line};
            if (b.kind==="proof") {target.expectedSource=item.to;target.expectedTarget=item.from;}
            const sourceButton = jump(row,site.sourcePath+":"+(site.line+1),null,target,rev,pageCurrent);
            if (!lookup.has(target.path)) lookup.set(target.path,refs(data.at(target.path)));
            const index = site.ordinal, ref = lookup.get(target.path)[index];
            if (ref?.position?.start && witness(target.path,ref.position.start)===site.witness) {
              const entry = {button:sourceButton,target,index,link:ref.link};
              displayed.push(entry);relocate(entry,ref);
            } else sourceButton.disabled = true;
            if (site.targetPath) {
              row.createSpan({text:" → "});
              jump(row,site.targetPath+(site.subpath||""),null,{path:site.targetPath,subpath:site.subpath,
                expectedId:b.kind==="proof"?item.from:undefined},rev,pageCurrent);
            }
          }
          pager(evidence,rowData.sites,sitePage,showSites);
        };
        showSites(0,initialRefs);
      }
    }
    initialRefs.clear();
    pager(reader.body,details.total,page,next=>reader.showBundle(edge,showGroup,next));
  };
  const release = reader.dispose.bind(reader);
  reader.dispose = () => {if (!reader.disposed) {release(); data.dispose();}};
  reader.clear();
  return reader;
}

const MG_CHAPTER_BOUNDS = Object.freeze({maxPaths:2000,maxLinks:12000,maxGroups:128,maxBundles:2048});
// Relative order (including ties), not absolute lines. Moving a paragraph
// above every heading or block does not invalidate a chapter scene. Moving a
// boundary past a link, changing a heading level or retargeting a link does.
function mgChapterStamp(meta,parsed,cache,path,sources,resolve,anchors) {
  if (!meta || !parsed) return "";
  resolve ??= MGChapters.chapterLinkResolver({parseLinktext},cache,path);
  const events = [], add = (line,order,...record)=>events.push([line,order,...record]);
  for (const h of meta.headings||[]) add(h.position?.start?.line,0,h.level,h.heading);
  for (const [id,r] of parsed.ranges||[]) {
    add(r.startLine,1,id);add(r.endLine,5,id);
  }
  for (const [id,b] of Object.entries(meta.blocks||{})) {
    add(b?.position?.start?.line,2,id,b?.id);add(b?.position?.end?.line,4,id);
  }
  for (const l of meta.links||[]) if (l.original?.startsWith("[[") && l.link) {
    const ref = resolve(l.link), dest = ref.dest;
    if (anchors && ref.subpath?.startsWith("#^")) anchors.add(ref.subpath);
    if (sources && ref.path) {
      const base = mgChapterBase(ref.path);
      if (!sources.has(base)) sources.set(base,new Set());
      sources.get(base).add(path);
    }
    add(l.position?.start?.line,3,l.link,dest);
  }
  events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  for (const item of events) item.shift();
  // A one-line stale block can still be between exactly the same neighbors.
  // Include validity, not absolute positions: a synchronized offset is cheap.
  return JSON.stringify([meta.frontmatter?.paper_id,parsed.nodes.map(n=>[n.id,n.anchor,n.paper,n.heading,
    n.anchor && MGChapters.chapterBlockValid(meta.blocks?.[n.anchor],n.anchor,
      parsed.ranges?.get(n.id),parsed.anchorLines?.get(n.id))]),events]);
}
function mgChapterBase(path) {return path.split("/").pop().replace(/\.md$/i,"").toLowerCase();}
function mgChapterInput(view,request,index,valid) {
  const {app,plugin} = view, book = request.scope === "book", scope = request.bookScope;
  const paths = new Set(), ids = new Set(), claims = new Set(), stamps = new Map(), sources = new Map(), labels = new Map();
  const limit = () => {throw new RangeError("chapter selection");};
  if (book && !bookScopeValid(scope)) limit();
  function matches(path, meta) {
    if (!path || !/\.md$/i.test(path)) return false;
    if (book) return scope.kind==="folder"?path.startsWith(scope.value+"/"):
      bookTagSet(app,path).has(scope.value.toLowerCase());
    return !!(meta?.frontmatter?.paper_id===request.paper ||
      plugin.cache.get(path)?.parsed.nodes.some(n=>n.paper===request.paper));
  }
  const at = path => {
    const file = app.vault.getAbstractFileByPath(path);
    return file && app.metadataCache.getFileCache(file);
  };
  const records = [];
  for (const [path,file] of plugin.cache) {
    if (!matches(path,book?null:at(path))) continue;
    paths.add(path);
    if (paths.size > MG_CHAPTER_BOUNDS.maxPaths) limit();
    for (const n of file.parsed.nodes) {
      claims.add(n.id);
      if (index.nodes.get(n.id)?.path !== path || index.duplicates.has(n.id)) continue;
      ids.add(n.id);
      if (ids.size>BOOK_LIMITS.nodes) limit();
      labels.set(n.id,n.title||n.id);
      records.push({id:n.id,path,paper:n.paper});
    }
  }
  const indexNodes = index.nodes;
  const ranges = {get(id){return plugin.cache.get(indexNodes.get(id)?.path)?.parsed.ranges?.get(id);}};
  const anchorLines = {get(id){return plugin.cache.get(indexNodes.get(id)?.path)?.parsed.anchorLines?.get(id);}};
  // Re-iterate the live scoped adjacency lists for the occasional detail page.
  // No copy of every edge or retention of the entire old index.
  function* links() {
    let seen = 0;
    for (const source of ids) {
      const node = indexNodes.get(source);
      if (!node) continue;
      for (const target of node.deps) if (ids.has(target)) {
        if (++seen>BOOK_LIMITS.edges) limit();
        yield {source,target,kind:"proof"};
      }
      for (const rel of node.related) if (ids.has(rel.id)) {
        if (++seen>BOOK_LIMITS.edges) limit();
        yield {source,target:rel.id,kind:rel.kind,aux:true};
      }
    }
  }
  let initial = true, stale = false;
  const sizes = new Map();
  let linkTotal = 0;
  function stamp(path,meta,resolve,anchors) {
    // The adapter has already checked all raw lengths. In the watcher account
    // for each changed file, including non-wiki links. Detail reads never
    // overwrite the active view's budget ledger or semantic signatures.
    if (initial || !resolve) {
      const length = meta?.links?.length || 0;
      linkTotal += length-(sizes.get(path)||0);
      sizes.set(path,length);
      if (linkTotal > MG_CHAPTER_BOUNDS.maxLinks) return null;
    }
    return mgChapterStamp(meta,plugin.cache.get(path)?.parsed,app.metadataCache,path,initial?sources:null,resolve,anchors);
  }
  function fresh(path,meta,resolve) {
    const value = stamp(path,meta,resolve);
    if (initial) {stamps.set(path,value);return !!value;}
    if (stamps.get(path)!==value) stale=true;
    return !stale;
  }
  const config = {...MG_CHAPTER_BOUNDS,paths,indexNodes,ranges,anchorLines,level:2,tier:view.mgChapterMode,isCurrent:valid,fresh};
  const adapter = MGChapters.chapterMetadata(app,{parseLinktext,resolveSubpath},{nodes:records,links},config);
  initial=false;
  if (!adapter || !valid()) return;
  const unknown = adapter.unknown, owners = adapter.options.owners, load = adapter.options.reload;
  function reload() {
    stale = false;
    let loaded;
    try {loaded = load();}
    catch(e) {if (e instanceof RangeError) return null; throw e;}
    return !stale && loaded && loaded.unknown===unknown && valid() ? loaded : null;
  }
  const model = MGChapters.projectChapters(adapter.snapshot,{...MG_CHAPTER_BOUNDS,...adapter.options,isCurrent:valid,reload,generation:plugin.graphCore?.generation||0});
  if (!model) return;
  return {model,labels,unknown:adapter.unknown,paths,stamps,matches,ids,claims,sources,stamp,at,owners,reload,indexNodes};
}
function mgChapterWatch(view,data,valid,dirty) {
  const {plugin,app} = view;
  function changed(path,meta=data.at(path),anchors) {
    const inside = data.paths.has(path);
    const member = plugin.cache.has(path) && data.matches(path,meta);
    return inside!==member || inside && data.stamp(path,meta,null,anchors)!==(data.stamps.get(path)||"");
  }
  // MetadataCache and Vault can publish the same change in either order.
  // Freeze stale jumps immediately, then compare only the touched file again
  // at the end of the coalescing window before replacing an unchanged view.
  function tentative(path) {
    dirty(path,()=>{
      if (changed(path)) return true;
      data.position?.(path,data.at(path));
      return false;
    });
  }
  let last = plugin.graphCore?.generation;
  const off = plugin.graphCore?.subscribe(delta=>{
    if (!valid()) return;
    const through = last;
    if (Number.isSafeInteger(through) && delta.generation!==through+1) return dirty();
    last = delta.generation;
    // Collect exact targets while validating each touched path, not once
    // per modified proof edge. This transient set does not survive the event.
    const anchors = (delta.addedEdges?.length || delta.removedEdges?.length) ? new Map() : null;
    for (const path of delta.paths) {
      if (anchors && data.paths.has(path)) anchors.set(path,new Set());
      if (changed(path,undefined,anchors?.get(path))) {
        if (delta.paths.length!==1 || delta.changedIds.length || delta.addedEdges?.length || delta.removedEdges?.length) return dirty();
        return tentative(path);
      }
      if (data.paths.has(path)) data.position?.(path,data.at(path));
      // A newly resolved/renamed target can change existing same-name links.
      if (!data.paths.has(path) || !plugin.cache.has(path))
        for (const source of data.sources.get(mgChapterBase(path))||[]) if (changed(source)) return dirty();
    }
    let labelsChanged = false;
    for (const id of delta.changedIds) {
      if (!data.claims.has(id)) continue;
      const n = data.indexNodes.get(id);
      if (!n || !data.paths.has(n.path) || !data.ids.has(id)) return dirty();
      if (data.labels.get(id) !== n.title) {data.labels.set(id,n.title);labelsChanged=true;}
    }
    if (labelsChanged && !data.model.valid()) return dirty();
    if (labelsChanged) data.refreshLabels?.();
    const inside = e => data.ids.has(e.source)&&data.ids.has(e.target);
    const addedEdges = (delta.addedEdges||[]).filter(inside), removedEdges = (delta.removedEdges||[]).filter(inside);
    if (!addedEdges.length && !removedEdges.length) return;
    // Changing a declared proof can convert a previously ordinary link to a
    // proof occurrence or back. Those cases need the ownership adapter again.
    const changes = [...addedEdges,...removedEdges];
    for (const e of changes) {
      if (e.kind!=="proof") continue;
      const target = data.indexNodes.get(e.target);
      if (!target?.anchor) continue;
      const refs = anchors?.get(data.indexNodes.get(e.source)?.path);
      if (!refs || refs.has("#^"+target.anchor)) return dirty();
    }
    if (data.model.applyDelta?.({generation:delta.generation,addedEdges,removedEdges},data.owners,{reload:data.reload,allowTopology:true,confirmThrough:through})) {
      data.sync?.(changes);
    } else dirty();
  });
  const onMeta = file => {
    if (!valid() || plugin.dirty?.has(file.path)) return;
    // An old notification can arrive after an undo. Event payloads carry no
    // shared revision with the Vault; use the current cache for this file only.
    const meta = data.at(file.path);
    if (changed(file.path,meta)) tentative(file.path);
    else if (data.paths.has(file.path)) data.position?.(file.path,meta);
  };
  const event = app.metadataCache.on?.("changed",onMeta);
  const resolve = app.metadataCache.on?.("resolve",file=>onMeta(file));
  return () => {off?.();if(event) app.metadataCache.offref(event);if(resolve) app.metadataCache.offref(resolve);};
}
async function mgShowChapters(view,body,ctx,request,settings) {
  const index = await view.plugin.getLatestIndex(ctx.isCurrent);
  if (!index || !ctx.isCurrent()) return;
  let closed = false, pending = null, unwatch, data, remounting = false;
  const valid = () => !closed && pending===null && ctx.isCurrent();
  function dispose() {
    if (closed || remounting) return;
    closed = true;
    if (pending!==null) clearTimeout(pending);
    unwatch?.();
    data?.model.dispose();
  }
  let forced = false;
  const recheck = new Map();
  function dirty(path,check) {
    if (closed || !ctx.isCurrent()) return;
    if (check) recheck.set(path,check); else forced = true;
    if (pending!==null) return;
    pending = setTimeout(()=>{
      if (closed || !ctx.isCurrent()) return;
      let refresh = forced;
      if (!refresh) for (const check of recheck.values()) if (check()) {refresh=true;break;}
      recheck.clear();
      pending = null;
      if (refresh) void view.render();
    },120);
  }
  const layoutState = view.layoutView(JSON.stringify(["chapters",request.scope,request.paper,request.bookScope,view.mgChapterMode]));
  function mount() {
    data.canvas = mgChapterCanvas(data.model);
    data.innerBundleCount = data.model.innerBundles.length;
    mountGraphOverview(view.app,body,ctx,{scope:"bases",chapter:data,layoutState,onRefresh:()=>view.render()},
      current=>view.plugin.getLatestIndex(current),settings,data.canvas);
  }
  try {
    data = mgChapterInput(view,request,index,valid);
    if (!data) return;
    if (!data.model.chapters.length) {
      const message = body.createEl("p",{text:settings.language==="en"?"No resolved chapters.":"没有可定位的章节。"});
      const child = new MarkdownRenderChild(message);
      child.register(dispose);ctx.addChild(child);
    } else {
      data.dispose = dispose;
      ctx.proofIsCurrent = valid;
      mount();
    }
    if (!view.renderChild) {dispose();return;}
    data.sync = changes => {
      if (data.refreshCounts?.(changes)) return;
      // The appearance/disappearance of a line changes the layout, not the
      // underlying chapter selection. Reuse the model, release only Canvas.
      remounting = true;
      try {view.clearGraphChild();body.empty();} finally {remounting = false;}
      try {mount();} catch {dirty();}
    };
    unwatch = mgChapterWatch(view,data,()=>!closed && ctx.isCurrent(),dirty);
  } catch (error) {
    dispose();
    if (!(error instanceof RangeError)) throw error;
    body.createEl("p",{cls:"mg-warning",text:settings.language==="en"?
      "Too many chapters or links. Narrow this selection.":"章节或连线过多，请缩小范围。"});
  }
}


function readerSplit(parent){
  const shell=parent.createDiv({cls:"mg-reader-shell"});
  const split=shell.createDiv({cls:"mg-reader-split"});
  const graph=split.createDiv({cls:"mg-reader-graph"});
  return {shell,graph,split};
}

const MAX_FOCUS_HISTORY=50;
function focusProjection(index,root,mode,limit){
  if(!index)return null;
  const graph=connections(index,root,mode,limit,31),ids=new Set(graph.depths.keys());
  for(const id of index.nodes.get(root)?.deps||[])ids.add(id);
  const nodes=new Map();
  for(const id of ids){const node=index.nodes.get(id);if(node)nodes.set(id,node);}
  return {nodes,graph,settings:index.settings,errors:index.errors};
}
class NodeGraphSurface {
  constructor(app,getIndex,root,contentEl,onExit=null,exitLabel,settings=null,layout="overview") {
    this.app=app;this.getIndex=getIndex;this.root=root;this.contentEl=contentEl;this.settings=settings;
    this.selected=root;this.limit=1;this.mode="all";this.previous=[];
    this.onExit=onExit;this.exitLabel=exitLabel;this.reader=null;this.holder=null;
    this.closed=false;this.revision=0;this.index=null;
    this.layoutMode=layout==="proof"?"proof":"overview";this.diagramCameras=new Map();this.diagramKey=null;
    this.diagramQueries=new Map();this.keywordControl=null;this.hiddenKinds=new Set();
  }
  rememberDiagram(){
    if(!this.diagramKey||!this.holder)return;
    this.diagramCameras.delete(this.diagramKey);
    this.diagramCameras.set(this.diagramKey,{left:this.holder.scrollLeft,top:this.holder.scrollTop,
      zoom:diagramPainters.get(this.holder)?.zoomLevel()??FOCUS_ZOOM_DEFAULT});
    if(this.diagramCameras.size>48)this.diagramCameras.delete(this.diagramCameras.keys().next().value);
  }
  isCurrent(rev){return !this.closed&&this.revision===rev;}
  async draw(restore=null,initial=null) {
    if(this.closed)return;
    const rev=++this.revision,alive=()=>this.isCurrent(rev),root=this.root,mode=this.mode,limit=this.limit;
    this.clickOrigin=null;this.keywordControl?.dispose();this.keywordControl=null;this.rememberDiagram();
    disposeDiagram(this.holder);this.holder=null;this.diagramKey=null;
    const content=this.contentEl;
    this.reader?.dispose();this.reader=null;this.index=null;content.empty();
    content.createEl("p",{text:graphText(this.settings,"readerLoading"),cls:"mg-overview-status"});
    if(this.onExit||this.previous.length)button(content,this.previous.length?graphText(this.settings,"backFocus"):this.exitLabel||graphText(this.settings,"backOverview"),()=>this.back());
    try{
      const index=initial?null:await this.getIndex(alive);
      if(!alive())return;
      const local=initial||focusProjection(index,root,mode,limit);
      if(!alive()||!local)return;
      this.index=local;this.settings=local.settings;content.empty();this.mount(local,restore,alive);
    }catch(e){
      if(!alive())return;
      content.empty();content.createEl("p",{text:graphText(this.settings,"readerFail")+(e?.message??String(e)),cls:"mg-warning"});
    }
  }
  mount(local,restore,alive){
    const content=this.contentEl,settings=local.settings,tr=graphTranslator(settings),root=local.nodes.get(this.root);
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
    const g=local.graph;
    const filters=content.createDiv({cls:"mg-overview-filters"});
    const showDeps=(this.mode==="before"||this.mode==="all")&&root?.deps.length>30;
    const kindsById=new Map();
    for(const id of g.depths.keys())kindsById.set(id,nodeKind(local.nodes.get(id),settings));
    if(showDeps)for(const id of root.deps)if(!kindsById.has(id))kindsById.set(id,nodeKind(local.nodes.get(id),settings));
    const kindVisible=id=>!this.hiddenKinds.has(kindsById.get(id));
    if(this.selected!=null&&!kindVisible(this.selected))this.selected=null;
    let refreshGraph,refreshDeps,result=null;
    nodeLegend(filters,kindsById,this.hiddenKinds,()=>{
      if(!alive())return;
      const id=this.selected,wasShown=result?.visible.has(id);
      refreshGraph();refreshDeps?.();
      if(id!=null&&(!kindVisible(id)||(wasShown&&!result.visible.has(id))))select(null);
    },settings);
    relationLegend(filters,false,settings);
    const summary=content.createEl("p");
    const summarize=(nodes,edges)=>{
      const names=[...new Set(edges.map(e=>e.kind||e[2]||"proof"))].map(kind=>relationshipLabel(kind,settings));
      summary.textContent=tr("localSummary",{nodes,edges:edges.length,relations:names.length?tr("relationsSummary",{names:names.join(tr("sepList"))}):""});
    };
    if(this.mode==="related"&&g.edges.length===0)content.createEl("p",{text:tr("noAssociated")});
    if(g.capped) content.createEl("p",{text:tr("localCap")});
    if(g.cyclic) content.createEl("p",{text:tr("cycles"),cls:"mg-warning"});
    const {graph:graphCol,split}=readerSplit(content);
    const readerSpace=split.createDiv({cls:"mg-reader-side"});
    this.reader=new SourceReader(this.app,readerSpace,settings);
    const detail=readerSpace.createDiv({cls:"mg-detail"});
    const read=()=>this.reader.scrollTo();
    const show=(readTop=0)=>{
      const id=this.selected,reader=this.reader,n=local.nodes.get(id)||{id,title:id};
      if(id==null){this.clickOrigin=null;reader.clear();detail.empty();detail.hidden=true;return;}
      detail.hidden=false;
      const current=()=>alive()&&this.reader===reader&&this.selected===id;
      detail.empty();detail.createEl("strong",{text:n.title||id});
      const selectedRev=reader.rev+1;
      void reader.show(n,(key,valid)=>resolveGraphSource(this.getIndex,key,valid,true),current,result=>{
        if(!result?.node){
          detail.createEl("p",{text:tr(result?.duplicate?"nodeDuplicate":"nodeUnresolved"),cls:"mg-warning"});return;
        }
        const {node,tags}=result;
        detail.empty();detail.createEl("strong",{text:node.title||id});
        if(tags?.length)detail.createEl("p",{text:tr("tagsPrefix")+tags.join(" · ")});
        if(id!==this.root)button(detail.createDiv({cls:"mg-controls"}),tr("focusNode"),()=>this.focusNode(id));
      }).then(()=>{if(current()&&reader.rev===selectedRev&&readTop)reader.body.scrollTop=readTop;});
    };
    const canvas=graphCol.createDiv();
    let dependencyScope=null;
    this.scopeRoot=null;
    const select=(id,event)=>{
      if(event?.type==="click"&&event.detail===1){
        this.clickOrigin={id,selected:this.selected,scopeRoot:this.scopeRoot,readTop:this.reader.body.scrollTop};
      }else if(!event||event.detail===0)this.clickOrigin=null;
      this.selected=id; show();
      diagramPainters.get(this.holder)?.select(id);
      dependencyScope?.select(g.depths.has(id)?id:null);
    };
    if(g.depths.size<=150 && g.edges.length<=400) {
      const key=JSON.stringify([this.root,this.mode,String(this.limit)]);
      const keywordSettings=this.diagramQueries.get(key)||{value:"",context:true};
      this.diagramQueries.delete(key);this.diagramQueries.set(key,keywordSettings);
      if(this.diagramQueries.size>32)this.diagramQueries.delete(this.diagramQueries.keys().next().value);
      const keywordIndex=graphKeywordEntries([...g.depths.keys()].map(id=>local.nodes.get(id)||{id}));
      const adjacent=new Map([...g.depths.keys()].map(id=>[id,new Set()]));
      for(const [a,b] of g.edges){adjacent.get(a).add(b);adjacent.get(b).add(a);}
      // Only inspect the loaded edges. A node can also have dependencies
      // outside this depth or direction; do not fetch those into the diagram.
      let proof=null,scopeIds=null,visibleIds=null;
      const prerequisites=id=>{
        if(!proof){
          proof=new Map([...g.depths.keys()].map(key=>[key,{deps:[],near:new Set()}]));
          for(const [a,b,kind] of g.edges)if(!kind||kind==="proof"){
            proof.get(a).deps.push(b);
            proof.get(a).near.add(b);proof.get(b).near.add(a);
          }
        }
        return proof.get(id).deps;
      };
      const baseVisible=id=>(scopeIds?scopeIds.has(id):g.depths.has(id))&&kindVisible(id);
      const neighbors=id=>scopeIds?proof.get(id).near:adjacent.get(id);
      const setResult=()=>{
        if(!alive())return;
        // Filtering is a mask on the existing projection. Never prune the
        // proof traversal itself or treat type masking as a proof-only scope.
        visibleIds=this.hiddenKinds.size?new Set([...g.depths.keys()].filter(baseVisible)):scopeIds;
        result=graphKeywordMembership(graphKeywordMatches(keywordIndex,keywordSettings.value),baseVisible,neighbors,keywordSettings.context);
        this.keywordControl?.setResult(result);
        const painter=diagramPainters.get(this.holder);
        if(!painter)return;
        painter.filter(result,visibleIds,!!scopeIds);
        summarize(result?.visible.size??visibleIds?.size??g.depths.size,painter.curves);
      };
      refreshGraph=setResult;
      const getPainter=()=>diagramPainters.get(this.holder);
      const adjustZoom=offset=>{
        const p=getPainter();
        if(!alive()||!p)return;
        p.zoomTo(offset?p.zoomLevel()+offset:FOCUS_ZOOM_DEFAULT);
        syncZoom();
      };
      const {bar,actions,search,scope,out:zoomOut,plus:zoomIn,reset:zoomReset}=graphToolbar(content,tr,{
        dependencies:this.mode==="related"?null:{selected:g.depths.has(this.selected)?this.selected:null,prerequisites,
          refresh:ids=>{scopeIds=ids;this.scopeRoot=scope.root;setResult();}},
        keyword:keywordSettings,onKeyword:setResult,readerLabel:tr("readText"),onRead:read,
        onStep:adjustZoom,onReset:()=>adjustZoom(0)
      });
      dependencyScope=scope;
      if(g.depths.has(restore?.scopeRoot))scope?.setRoot(restore.scopeRoot);
      content.insertBefore(bar,filters);
      this.keywordControl=search;
      const syncZoom=()=>{
        const zoom=getPainter()?.zoomLevel()??FOCUS_ZOOM_DEFAULT,percent=FOCUS_ZOOM_STEPS[zoom];
        const label=tr("focusZoomReset",{percent});
        zoomOut.disabled=zoom===0;zoomIn.disabled=zoom===FOCUS_ZOOM_STEPS.length-1;
        zoomReset.textContent=percent+"%";graphAttrs(zoomReset,{"aria-label":label,title:label});
      };
      let restoringCamera=restore;
      const mountDiagram=()=>{
        this.rememberDiagram();disposeDiagram(this.holder);canvas.empty();
        this.diagramKey=JSON.stringify([this.root,this.mode,String(this.limit),this.layoutMode]);
        const prior=restoringCamera??this.diagramCameras.get(this.diagramKey);
        restoringCamera=null;
        this.holder=renderDiagram(canvas,local,g,this.selected,select,(id,fromDouble)=>this.focusNode(id,fromDouble),this.layoutMode,prior,adjacent,neighbors);
        if(result||visibleIds)getPainter()?.filter(result,visibleIds,!!scopeIds);
        syncZoom();
      };
      layoutSelect(actions,tr,this.layoutMode,value=>{
        if(alive()&&value!==this.layoutMode&&(value==="overview"||value==="proof")){
          this.layoutMode=value;mountDiagram();
        }
        return this.layoutMode;
      },"mg-focus-layout");
      mountDiagram();setResult();
    } else {
      button(controls,tr("readText"),read).addClass("mg-scroll-to-reader");
      canvas.createEl("p",{text:tr("tooDense")});
      const list=canvas.createDiv(), nav=canvas.createDiv({cls:"mg-controls"});
      let ids,page;
      const paginate=()=>{
        list.empty(); nav.empty();
        const size=40,pages=Math.ceil(ids.length/size);
        for(const id of ids.slice(page*size,(page+1)*size)){
          const n=this.index.nodes.get(id), row=list.createDiv({cls:"mg-controls"});
          button(row,(n?.title||id)+tr("depthSuffix",{depth:g.depths.get(id)}),()=>select(id));
        }
        if(page>0) button(nav,tr("previousPage"),()=>{page--;paginate();});
        if(pages)nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextPage"),()=>{page++;paginate();});
      };
      refreshGraph=()=>{
        ids=[...g.depths.keys()].filter(kindVisible);page=0;paginate();
        summarize(ids.length,g.edges.filter(([a,b])=>kindVisible(a)&&kindVisible(b)));
      };
      refreshGraph();
    }
    show(restore?.readTop);
    if(showDeps){
      const details=graphCol.createEl("details");
      const heading=details.createEl("summary");
      const group=details.createDiv(), nav=details.createDiv({cls:"mg-controls"});
      let page,deps;
      const build=()=>{
        group.empty();nav.empty();
        const pages=Math.ceil(deps.length/20);
        for(const id of deps.slice(page*20,(page+1)*20)){
          const node=this.index.nodes.get(id);
          button(group.createDiv({cls:"mg-controls"}),node?.title||id,()=>select(id));
        }
        if(page>0) button(nav,tr("previousDependencies"),()=>{page--;build();});
        if(pages)nav.createSpan({text:`${page+1} / ${pages}`});
        if(page+1<pages) button(nav,tr("nextDependencies"),()=>{page++;build();});
      };
      refreshDeps=()=>{
        deps=this.hiddenKinds.size?root.deps.filter(kindVisible):root.deps;
        heading.textContent=tr("dependenciesTitle",{count:deps.length});
        page=0;build();
      };
      refreshDeps();
    }
    if(this.index.errors.length) {
      const details=content.createEl("details");
      details.createEl("summary",{text:tr("indexIssues",{count:this.index.errors.length})});
      const ul=details.createEl("ul");
      for(const err of this.index.errors) ul.createEl("li",{text:err});
    }
    if(restore)this.contentEl.scrollTop=restore.hostTop;
  }
  focusNode(id,fromDouble=false){
    if(this.closed||id===this.root||!this.index?.nodes.has(id))return;
    const prior=fromDouble&&this.clickOrigin?.id===id?this.clickOrigin:null;
    const prev={root:this.root,limit:this.limit,mode:this.mode,layout:this.layoutMode,selected:prior?prior.selected:this.selected,
      scopeRoot:prior?prior.scopeRoot:this.scopeRoot,
      left:this.holder?.scrollLeft??0,top:this.holder?.scrollTop??0,
      zoom:diagramPainters.get(this.holder)?.zoomLevel()??FOCUS_ZOOM_DEFAULT,hostTop:this.contentEl.scrollTop,
      readTop:prior?.readTop??this.reader?.body.scrollTop??0};
    this.previous.push(prev);
    if(this.previous.length>MAX_FOCUS_HISTORY)this.previous.shift();
    this.root=id;this.selected=id;this.contentEl.scrollTop=0;this.draw();
  }
  back(){
    const p=this.previous.pop();
    if(!p){this.onExit?.();return;}
    this.root=p.root;this.limit=p.limit;this.mode=p.mode;this.layoutMode=p.layout;this.selected=p.selected;this.draw(p);
  }
  dispose(){this.closed=true;this.revision++;this.index=null;this.keywordControl?.dispose();this.keywordControl=null;this.diagramQueries.clear();disposeDiagram(this.holder);this.holder=null;this.reader?.dispose();this.reader=null;this.contentEl.empty();this.previous.length=0;this.diagramCameras.clear();this.diagramKey=null;}
}
class GraphModal extends Modal {
  constructor(app,getIndex,root,settings){super(app);this.getIndex=getIndex;this.root=root;this.settings=settings;}
  onOpen(){
    if(this.graphWindows===null)return;
    this.modalEl.addClass("mg-modal");
    this.surface=new NodeGraphSurface(this.app,this.getIndex,this.root,this.contentEl,null,null,this.settings);
    const initial=this.initial;this.initial=null;
    if(initial)this.surface.mode=initial.graph.mode;
    void this.surface.draw(null,initial);
  }
  onClose(){this.graphWindows?.delete(this);this.graphWindows=null;const surface=this.surface;this.surface=null;surface?.dispose();}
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
const BASES_GRAPH_TYPE="math-dependency-groups";
const BASES_LIMITS=Object.freeze({files:5000,groups:40,nodes:5000,bundles:180,checks:100000});
function basesLimit(unit,settings){
  const tr=graphTranslator(settings);
  throw Error(tr("basesLimit",{limit:BASES_LIMITS[unit],unit:tr("basesUnit"+unit[0].toUpperCase()+unit.slice(1))}));
}
function basesScope(result,settings){
  // Honor the native flat result limit as well as the native grouping.
  const tr=graphTranslator(settings),flatPaths=new Set();
  for(const entry of result?.data||[]){
    const path=entry?.file?.path;
    if(typeof path!=="string"||!path.endsWith(".md"))continue;
    flatPaths.add(path);
    if(flatPaths.size>BASES_LIMITS.files)basesLimit("files",settings);
  }
  if(!flatPaths.size)return {groups:[],byPath:new Map()};
  const nativeGroups=result?.groupedData||[];
  if(nativeGroups.length===1&&nativeGroups[0].key==null)throw Error(tr("basesConfigure"));
  const groups=[],byPath=new Map();
  for(const group of nativeGroups){
    let i=-1;
    for(const entry of group.entries||[]){
      const path=entry?.file?.path;
      if(!flatPaths.has(path))continue;
      if(byPath.has(path)){
        if(byPath.get(path)!==i)throw Error(tr("basesAmbiguous"));
        continue;
      }
      if(i<0){
        i=groups.length;
        const key=group.key,name=key instanceof NullValue||key==null?tr("basesUngrouped"):key.toString();
        groups.push(name);
      }
      byPath.set(path,i);
    }
  }
  return {groups,byPath};
}
function basesProjection(index,scope,localNodes,settings=index.settings){
  const owningGroup=new Map(),groupByOrdinal=new Map();
  for(const [path,i] of scope.byPath)for(const parsed of localNodes(path)||[]){
    const n=index.nodes.get(parsed.id);
    if(!n||n.path!==path||owningGroup.has(n.id))continue; // removed, unresolved or duplicate ID
    owningGroup.set(n.id,i);
    if(owningGroup.size>BASES_LIMITS.nodes)basesLimit("nodes",settings);
    let group=groupByOrdinal.get(i);
    if(!group){
      if(groupByOrdinal.size>=BASES_LIMITS.groups)basesLimit("groups",settings);
      const name=scope.groups[i],id="@bases.group."+i;
      group={id,code:id,kind:"unknown",label:name,title:name,memberCount:0,innerCount:0};
      groupByOrdinal.set(i,group);
    }
    group.memberCount++;
  }
  const bundled=new Map();
  let checks=0,crossCount=0;
  for(const [result,rGroup] of owningGroup){
    const resultGroup=groupByOrdinal.get(rGroup);
    // The parser has already deduplicated each node's direct prerequisites.
    for(const prerequisite of index.nodes.get(result).deps){
      if(++checks>BASES_LIMITS.checks)basesLimit("checks",settings);
      const pGroup=owningGroup.get(prerequisite);
      if(pGroup===undefined||prerequisite===result)continue;
      if(pGroup===rGroup){resultGroup.innerCount++;continue;}
      const key=JSON.stringify([pGroup,rGroup]),prerequisiteGroup=groupByOrdinal.get(pGroup);
      let edge=bundled.get(key);
      if(!edge){
        if(bundled.size>=BASES_LIMITS.bundles)basesLimit("bundles",settings);
        // Existing renderer uses source=result, target=prerequisite; displayed arrow is target → source.
        edge={source:resultGroup.id,target:prerequisiteGroup.id,kind:"proof",aux:false,
          from:prerequisiteGroup.label,to:resultGroup.label,pairs:[],opposite:false};
        bundled.set(key,edge);
      }
      edge.pairs.push([prerequisite,result]);
      crossCount++;
    }
  }
  for(const [key,edge] of bundled)edge.opposite=bundled.has(JSON.stringify(JSON.parse(key).reverse()));
  const nodes=[...groupByOrdinal.entries()].sort((a,b)=>a[0]-b[0]).map(([,group])=>group);
  return {nodes,links:[...bundled.values()],outside:[],crossCount,memberCount:owningGroup.size};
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
// A scope is a visibility mask on the current projection, not a new graph.
// Iterating a growing Set visits each prerequisite once, even with cycles.
function graphDependencyControl(actions,tr,{selected,prerequisites,refresh}){
  const group=graphAttrs(actions.createDiv({cls:"mg-dependency-scope"}),{role:"group","aria-label":tr("graphScope")});
  const all=graphAttrs(button(group,tr("graphFull"),()=>setRoot(null)),{"data-scope":"all","aria-pressed":true});
  const only=graphAttrs(button(group,tr("graphDependencies"),()=>{if(selected!=null)setRoot(selected);}),
    {"data-scope":"dependencies","aria-pressed":false,title:tr("graphDependenciesHelp")});
  let root=null;
  only.disabled=selected==null;
  function setRoot(id){
    if(id===root)return;
    root=id;
    const keep=root==null?null:new Set([root]);
    if(keep)for(const node of keep)for(const dep of prerequisites(node))keep.add(dep);
    all.setAttribute("aria-pressed",String(!keep));
    only.setAttribute("aria-pressed",String(!!keep));
    only.disabled=!keep&&selected==null;
    refresh(keep);
  }
  return {get root(){return root;},setRoot,select(id){
    selected=id;
    only.disabled=root==null&&selected==null;
    // Dismissing the reader must not widen a previously chosen scope.
    if(root!=null&&selected!=null)setRoot(selected);
  }};
}

// Search, the reader shortcut and the zoom group belong to one toolbar.
// Camera actions stay with their renderer: fit a world, or reset card zoom.
function graphToolbar(parent,tr,{keyword,onKeyword,readerLabel,onRead,onFocus,onStep,onReset,fit=false,dependencies}){
  const bar=parent.createDiv({cls:"mg-overview-toolbar"});
  const search=graphKeywordControl(bar,tr,keyword,onKeyword);
  const actions=bar.createDiv({cls:"mg-controls mg-view-actions"});
  const scope=dependencies?graphDependencyControl(actions,tr,dependencies):null;
  const focus=onFocus?button(actions,tr("focusNode"),onFocus):null;
  if(focus){focus.addClass("mg-focus-current");focus.disabled=true;}
  button(actions,readerLabel,onRead).addClass("mg-scroll-to-reader");
  const zoom=graphAttrs(actions.createDiv({cls:"mg-view-zoom"}),{role:"group","aria-label":tr("focusZoom")});
  const step=(sign,delta,key)=>graphAttrs(button(zoom,sign,()=>onStep(delta)),{"aria-label":tr(key),title:tr(key)});
  const out=step("−",-1,"focusZoomOut"),plus=step("＋",1,"focusZoomIn");
  const reset=button(zoom,fit?tr("fitView"):"100%",onReset);
  if(fit)reset.setAttribute("title",tr("fitViewHelp"));
  else reset.addClass("mg-zoom-percent");
  return {bar,search,actions,scope,focus,out,plus,reset};
}
function buildBookControls(aside,filters,tr,groups,rankRows,collapsed,handlers){
  const chapters=filters.createEl("details",{cls:"mg-book-chapters"});
  chapters.createEl("summary",{text:tr("bookChapters")});
  const tools=chapters.createDiv({cls:"mg-controls"});
  const expand=button(tools,tr("bookExpand"),()=>handlers.setGroups(null,false));
  const collapse=button(tools,tr("bookCollapse"),()=>handlers.setGroups(null,true));
  const chapterList=chapters.createDiv({cls:"mg-book-chapter-list"}),chapterButtons=new Map();
  for(const group of groups){
    const b=button(chapterList,tr("bookChapLine",{name:group.label,count:group.size}),
      ()=>handlers.setGroups(group.key,!collapsed.has(group.key)));
    b.setAttribute("data-book-chapter",group.key);chapterButtons.set(group.key,b);
  }
  function syncChapters(){
    for(const [key,b] of chapterButtons)b.setAttribute("aria-pressed",String(!collapsed.has(key)));
    expand.disabled=!collapsed.size;collapse.disabled=collapsed.size===groups.length;
  }
  const panel=aside.createEl("details",{cls:"mg-book-ranking"});panel.open=true;
  panel.createEl("summary",{text:tr("bookRank")});
  const body=panel.createDiv({cls:"mg-book-rank-body"});
  const sizeRow=body.createEl("label",{cls:"mg-book-metric"});
  sizeRow.createSpan({text:tr("bookMetric")});
  const picker=sizeRow.createEl("select");
  for(const [value,key] of [["direct","bookDirect"],["total","bookTotal"]]){
    const option=picker.createEl("option",{text:tr(key)});option.value=value;
  }
  const depthRow=body.createEl("label",{cls:"mg-book-metric mg-book-depth"});
  depthRow.createSpan({text:tr("bookDepth")});
  const depthPicker=depthRow.createEl("select");
  for(const depth of [1,2,3]){
    const item=depthPicker.createEl("option",{text:depth===1?tr("bookDepthOne"):tr("bookDepthN",{depth})});item.value=String(depth);
  }
  const help=body.createEl("p",{cls:"mg-book-metric-help"});
  const search=body.createEl("input");search.type="search";search.placeholder=tr("bookSearch");search.setAttribute("aria-label",tr("bookSearch"));
  const matches=body.createEl("p",{cls:"mg-book-search-count"});
  matches.setAttribute("aria-live","polite");
  const list=body.createEl("ol",{cls:"mg-book-rank-list",attr:{role:"list"}});
  const nav=body.createDiv({cls:"mg-controls"});
  let page=0,metric="direct",eligible=[],results=[];
  const format=s=>s.normalize("NFKC").toLocaleLowerCase();
  const searchIndex=new Map(rankRows.direct.map(({node})=>[node.id,format([overviewFullTitle(node),node.id,node.paper||"",node.path].join("\n"))]));
  function syncTypes(){
    const rows=rankRows[metric];
    eligible=handlers.hasRankFilter()?[]:rows;
    if(eligible!==rows){
      let rank=0,lastScore;
      for(const row of rows){
        if(!handlers.rankNodeVisible(row.node))continue;
        if(!eligible.length||row.score!==lastScore)rank=eligible.length+1;
        eligible.push({...row,rank});
        lastScore=row.score;
      }
    }
    page=0;syncRanking();
  }
  function syncRanking(){
    const words=format(search.value).trim().split(/\s+/).filter(Boolean);
    results=words.length?eligible.filter(({node})=>words.every(word=>searchIndex.get(node.id).includes(word))):eligible;
    list.empty();nav.empty();
    matches.textContent=words.length?tr("bookMatch")+" · "+results.length+(results.length?"":" · "+tr("bookSearchNone")):results.length?tr("bookRankScope"):tr("bookSearchNone");
    const per=8,pages=Math.ceil(results.length/per);
    page=Math.max(0,Math.min(page,pages-1));
    for(const {node,score,rank} of results.slice(page*per,(page+1)*per)){
      const b=button(list.createEl("li"),"",()=>handlers.reveal(node.id));
      b.setAttribute("data-book-rank-id",node.id);
      b.setAttribute("aria-label",tr("bookNodeScore",{rank,score,name:overviewFullTitle(node)}));
      b.createSpan({cls:"mg-book-rank-number",text:"#"+rank});
      b.createSpan({cls:"mg-book-rank-score",text:String(score)});
      b.createSpan({text:overviewFullTitle(node)});
    }
    if(pages>1){
      const prev=button(nav,tr("previousPage"),()=>{page--;syncRanking();nav.querySelector("button:not(:disabled)")?.focus();});
      prev.disabled=!page;nav.createSpan({text:(page+1)+" / "+pages});
      const next=button(nav,tr("nextPage"),()=>{page++;syncRanking();nav.querySelector("button:not(:disabled)")?.focus();});
      next.disabled=page+1===pages;
    }
  }
  function syncMetric(value,depth){
    metric=value;picker.value=value;depthPicker.value=String(depth);depthPicker.disabled=value==="total";page=0;
    help.textContent=value==="total"?tr("bookTotalHelp"):depth===1?tr("bookDirectHelp"):tr("bookDepthHelp",{depth});
    syncTypes();
  }
  picker.addEventListener("change",()=>handlers.setMetric(picker.value));
  depthPicker.addEventListener("change",()=>handlers.setDepth(Number(depthPicker.value)));
  const updateSearch=()=>{page=0;syncRanking();};
  search.addEventListener("compositionstart",()=>search.setAttribute("data-graph-composing",""));
  search.addEventListener("compositionend",()=>{search.removeAttribute("data-graph-composing");updateSearch();});
  search.addEventListener("input",ev=>{if(!graphCompositionKey(ev))updateSearch();});
  search.addEventListener("keydown",ev=>{
    if(!graphCompositionKey(ev)&&ev.key==="Enter"&&results.length){ev.preventDefault();handlers.reveal(results[page*8].node.id);}
  });
  syncChapters();
  return {syncChapters,syncMetric,syncTypes};
}
async function showGraphOverview(app,el,ctx,request,getIndex,startSettings){
  const isCurrent=()=>!ctx.isCurrent||ctx.isCurrent();
  if(!isCurrent())return;
  if(request.scope==="bases"){
    mountGraphOverview(app,el,ctx,request,getIndex,startSettings,request.projection);return;
  }
  // No installed listener lives in this scope: it only constructs the graph projection.
  const data=await getIndex(isCurrent);
  if(!data||!isCurrent())return;
  const {scope,sourcePath,paper}=request,settings=data.settings??startSettings;
  const projection=scope==="book"?bookProjection(data,request.bookScope,path=>bookTagSet(app,path)):
    scope==="neighborhood"?neighborhoodProjection(app,data,request):scope==="note"?overviewFromNote(data,sourcePath):
    scope==="cross"?overviewAcrossPapers(data,paper):overviewFromIndex(data,paper);
  mountGraphOverview(app,el,ctx,request,getIndex,settings,projection);
}
// Keep the disclosure in normal flow: a narrow pane never clips a popup,
// and Tab reaches the existing native select, range and buttons in order.
function overviewOptions(bar,actions,tr){
  const label=tr("overviewOptions");
  const toggle=button(actions,label,()=>show(panel.hidden));
  toggle.addClass("mg-view-toggle");
  const panel=bar.createDiv({cls:"mg-controls mg-view-options"});
  panel.setAttribute("role","group");
  panel.setAttribute("aria-label",label);
  function show(open){
    panel.hidden=!open;
    toggle.setAttribute("aria-expanded",String(open));
  }
  function dismiss(ev){
    if(panel.hidden||ev.key!=="Escape"||graphCompositionKey(ev)||
       (ev.target!==toggle&&!panel.contains(ev.target)))return false;
    ev.preventDefault();ev.stopPropagation();
    show(false);toggle.focus({preventScroll:true});
    return true;
  }
  show(false);
  bar.addEventListener("keydown",dismiss);
  return {panel,dismiss};
}
const fullscreenGraphOwners=new WeakMap();
function createGraphFullscreen(host,tr,onResize,dismissOptions){
  const doc=host.ownerDocument,win=doc.defaultView,buttons=new Set();
  let mode=null,epoch=0,disposed=false,restoreFocus=null,listening=false;
  function sync(resize=true){
    const active=!!mode,show=mode==="native"||mode==="fallback";
    host.classList.toggle("mg-graph-is-fullscreen",show);
    host.classList.toggle("mg-graph-fullscreen-fallback",mode==="fallback");
    for(const b of buttons){
      b.textContent=tr(active?"overviewExitFullscreen":"overviewFullscreen");
      b.setAttribute("title",tr(active?"overviewExitFullscreenTip":"overviewFullscreenTip"));
      b.setAttribute("aria-pressed",String(active));
      if(active)b.setAttribute("aria-keyshortcuts","Escape");else b.removeAttribute("aria-keyshortcuts");
    }
    if(resize&&host.isConnected!==false)onResize();
  }
  function exitOwnedNative(){
    if(doc.fullscreenElement!==host||typeof doc.exitFullscreen!=="function")return;
    try{void Promise.resolve(doc.exitFullscreen()).catch(()=>{});}catch{}
  }
  function listen(state){
    if(listening===state)return;
    listening=state;
    const op=state?"addEventListener":"removeEventListener";
    doc[op]("fullscreenchange",nativeChanged);
    doc[op]("keydown",escape,true);
  }
  function close(restore=true){
    if(!mode)return;
    epoch++;mode=null;listen(false);
    if(fullscreenGraphOwners.get(doc)===controller)fullscreenGraphOwners.delete(doc);
    exitOwnedNative();sync();
    const target=restoreFocus;restoreFocus=null;
    if(restore&&target?.isConnected)target.focus?.({preventScroll:true});
  }
  function escape(ev){
    if(ev.key!=="Escape"||graphCompositionKey(ev)||fullscreenGraphOwners.get(doc)!==controller)return;
    if(dismissOptions?.(ev))return;
    ev.preventDefault();ev.stopPropagation();close();
  }
  function nativeChanged(){
    if(doc.fullscreenElement===host&&mode){mode="native";sync();}
    else if(mode==="native")close();
  }
  function toggle(event){
    if(disposed)return;
    if(mode){close();return;}
    fullscreenGraphOwners.get(doc)?.close(false);
    fullscreenGraphOwners.set(doc,controller);
    restoreFocus=doc.activeElement?.isConnected?doc.activeElement:event?.currentTarget;
    const token=++epoch;
    listen(true);
    const desktop=!win?.matchMedia?.("(pointer: coarse)")?.matches;
    const supported=desktop&&doc.fullscreenEnabled!==false&&typeof host.requestFullscreen==="function";
    if(!supported){mode="fallback";sync();return;}
    mode="pending";sync();
    const rejected=()=>{
      if(disposed||token!==epoch||mode!=="pending")return;
      mode="fallback";sync();
    };
    try{
      void Promise.resolve(host.requestFullscreen()).then(()=>{
        if(disposed||token!==epoch){
          if(!mode||fullscreenGraphOwners.get(doc)!==controller)exitOwnedNative();
          return;
        }
        if(doc.fullscreenElement===host){mode="native";sync();}
        else rejected();
      },rejected);
    }catch{rejected();}
  }
  const controller={close,addButton(parent){
    const control=button(parent,tr("overviewFullscreen"),toggle);
    control.addClass("mg-graph-fullscreen-toggle");
    buttons.add(control);sync(false);return control;
  },dispose(){
    if(disposed)return;
    disposed=true;
    close(false);listen(false);buttons.clear();restoreFocus=null;
  }};
  return controller;
}
function bookLayoutSeedCache(projection,memo){
  if(!memo)return new Map();
  // Match every layout input by value without retaining the projection, notes or index.
  const {nodes,links,bookGroups,metrics}=projection;
  const key=JSON.stringify([bookGroups.map(g=>g.key),nodes.map(n=>[n.id,n.group,metrics.direct.get(n.id)]),
    links.map(e=>[e.source,e.target,!!e.aux])]);
  if(key.length>512000){memo.key=null;memo.seeds.clear();return new Map();}
  if(memo.key!==key){memo.key=key;memo.seeds.clear();}
  return memo.seeds;
}
// Changing an inherited variable on the graph invalidates every node on zoom.
// Only the compact label roles in styles.css consume it (at most 6 + 4 IDs).
function overviewLabelSizer(labels,featured){
  const sized=new Map();
  return (size,inspected,pinned,focused,dragged)=>{
    for(const id of sized.keys()){
      if(size&&(featured.has(id)||id===inspected||id===pinned||id===focused||id===dragged))continue;
      labels.get(id).style.setProperty("--mg-readable-label","");
      sized.delete(id);
    }
    if(!size)return;
    const apply=id=>{
      if(id==null||sized.get(id)===size)return;
      const label=labels.get(id);
      if(!label)return;
      label.style.setProperty("--mg-readable-label",size);
      sized.set(id,size);
    };
    for(const id of featured)apply(id);
    apply(inspected);apply(pinned);apply(focused);apply(dragged);
  };
}

function mountGraphOverview(app,el,ctx,request,getIndex,settings,projection){
  const {scope}=request,note=scope==="note",cross=scope==="cross",hood=scope==="neighborhood",grouped=scope==="bases",book=scope==="book";
  const tr=graphTranslator(settings);
  const {nodes,links,outside,papers,dropped,capped,centerId,memberCount,crossCount,bookGroups,metrics,proof,sourceLabels}=projection;
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const recenterable=id=>hood&&id!==centerId&&byId.has(id);
  const counts=book?metrics.direct:directCounts(nodes,links);
  const groupState=request.layoutState??=(request.bookState||{});
  const keywordSettings=groupState.keyword??={value:"",context:true};
  const keywordIndex=graphKeywordEntries(nodes);
  let allKeywordMatches=graphKeywordMatches(keywordIndex,keywordSettings.value),keyword=null,keywordControl=null;
  let metric=groupState?.metric==="total"?"total":"direct",depth=[2,3].includes(groupState?.depth)?groupState.depth:1;
  const depthScores=book?new Map([[1,metrics.direct]]):null;
  function proofScores(){
    if(!depthScores.has(depth))depthScores.set(depth,bookProofReach(nodes,links,depth));
    return depthScores.get(depth);
  }
  const rankRows=book?{direct:bookRankRows(nodes,proofScores()),total:bookRankRows(nodes,metrics.total)}:null;
  const selectedScores=()=>metric==="total"?metrics.total:proofScores();
  const score=id=>(book?selectedScores():counts).get(id);
  let layoutMode=groupState?.layoutMode==="proof"?"proof":"overview";
  const layoutSeeds=book?bookLayoutSeedCache(projection,request.bookLayoutMemo):new Map(),layoutDrafts=new Map();
  groupState.layoutCameras??={};
  groupState.layoutMode=layoutMode;
  const layoutProjection=book?projection:overviewLayoutProjection(scope,nodes,links,counts);
  const layoutCenter=book||grouped?null:(byId.has(centerId)?centerId:null)||(layoutProjection.bookGroups.length===1?
    nodes.reduce((best,n)=>!best||score(n.id)>score(best.id)||score(n.id)===score(best.id)&&n.id.localeCompare(best.id)<0?n:best,null)?.id:null);
  const radius=id=>book?null:graphRadius(counts.get(id));
  function seedLayout(mode){
    if(!layoutSeeds.has(mode)){
      const options=book?{}:{centerId:layoutCenter,radius};
      const seeded=mode==="proof"?bookGraphLayout(layoutProjection.nodes,links,counts):organicBookLayout(layoutProjection,options);
      layoutSeeds.set(mode,seeded);
    }
    return layoutSeeds.get(mode);
  }
  let rawLayout=seedLayout(layoutMode);
  const collapsed=new Set(book?(groupState.collapsed||[]).filter(key=>bookGroups.some(g=>g.key===key)):[]);
  const featured=new Set();
  function refreshFeatured(){
    featured.clear();
    const ordered=book?rankRows[metric].map(r=>r.node):[...nodes].sort((a,b)=>score(b.id)-score(a.id)||a.id.localeCompare(b.id));
    for(const {id} of ordered){
      const p=rawLayout.get(id);
      if(book||[...featured].every(key=>{const q=rawLayout.get(key);return Math.hypot(p.x-q.x,p.y-q.y)>135;}))featured.add(id);
      if(featured.size>=(book?6:4))break;
    }
  }
  refreshFeatured();
  const initial=new Map(), positions=new Map(), vertices=new Map(), lines=[],incident=new Map();
  const midX=GRAPH_WIDTH/2,midY=GRAPH_HEIGHT/2;
  const defaultSpacing=100;
  let spacing=defaultSpacing;
  const initialMax=book?Math.max(1,...selectedScores().values()):1;
  for(const [id,p] of rawLayout){
    const r=book?bookNodeRadius(score(id),initialMax):radius(id);
    const v={...p,x:midX+(p.x-midX)*spacing/100,y:midY+(p.y-midY)*spacing/100,r};
    initial.set(id,v);positions.set(id,{...v});
  }
  const surface=el.createDiv({cls:"mg-overview-surface"});
  const pane=surface.createDiv({cls:book?"mg-overview mg-book-overview":grouped?"mg-overview mg-bases-overview":cross?"mg-overview mg-cross-paper-overview":"mg-overview"});
  const focusTools=surface.createDiv({cls:"mg-controls mg-fullscreen-focus-controls"});
  focusTools.hidden=true;
  const focusPane=surface.createDiv({cls:"mg-focus-pane"});
  focusPane.hidden=true;
  let focused=null,focusButton=null,arrangeButton=null,undoButton=null,arrangeUndo=null,mouseClicks=[],released=false,centerRevision=0;
  const alive=()=>!released&&pane.isConnected!==false&&(!ctx.isCurrent||ctx.isCurrent());
  const resolve=(id,current)=>resolveGraphSource(getIndex,id,current);
  const kindsById=new Map(nodes.map(n=>[n.id,n.kind])),hiddenKinds=new Set();
  const {shell,graph:graphCol,split}=readerSplit(pane);
  const display=graphCol.createDiv({cls:"mg-overview-display mg-graph-frame"});
  const syncNeighbors=graphNeighbors(display,vertices);
  // Keep the full, selectable title outside the moving scene.
  const fullTitle=graphCol.createEl("p",{cls:"mg-overview-full-title"});
  fullTitle.hidden=true;
  const status=graphCol.createEl("p",{text:tr("overviewHint"),cls:"mg-overview-status"});
  if(book)status.setAttribute("aria-live","polite");
  const bookStats=book?graphCol.createEl("p",{cls:"mg-book-node-stats"}):null;
  if(bookStats)bookStats.hidden=true;
  const groupConnections=new Map(),bundleTargets=new Map();
  if(grouped)for(const e of links)for(const id of [e.target,e.source]){
    if(!groupConnections.has(id))groupConnections.set(id,[]);
    groupConnections.get(id).push(e);
  }
  let selectedBundle=null;
  const clearBundle=()=>{
    if(selectedBundle)bundleTargets.get(selectedBundle)?.setAttribute("aria-pressed","false");
    selectedBundle=null;
  };
  const proofIsCurrent=()=>alive()&&(!ctx.proofIsCurrent||ctx.proofIsCurrent());
  const openBundle=e=>{
    if(!proofIsCurrent())return;
    clearBundle();selectedBundle=e;
    bundleTargets.get(e)?.setAttribute("aria-pressed","true");updatePaintStyle();
    reader.showBundle(e,activate);
  };
  const aside=book?split.createDiv({cls:"mg-book-aside"}):split;
  const controlsMount=book?aside.createDiv({cls:"mg-book-tools"}):null;
  const reader=request.chapter?mgChapterReader(app,split,settings,request.chapter,groupConnections,openBundle,proofIsCurrent,resolve):grouped?new BasesProofReader(app,split,settings,sourceLabels||new Map(),groupConnections,openBundle,proofIsCurrent,resolve):new SourceReader(app,aside,settings);
  const bridgeDetail=cross||hood?graphCol.createDiv({cls:"mg-bridge-detail"}):null;
  const pic=graphAttrs(display.createDiv({cls:"mg-overview-stage"}),{role:"group","aria-label":tr("overviewAria")});
  if(layoutCenter)pic.setAttribute("data-centered-node",layoutCenter);
  const layer=pic.createDiv({cls:"mg-graph-layer"});
  let x=0,y=0,z=1,minZoom=.4,drag=null,pinch=null,dragInk=null,showAux=true,selected=null,pinned=null,allLabels=false,sizeObserver=null;
  let activeEdges=new Set(),nearNodes=new Set(),bundleHover=null,bundleFocus=null;
  const inks=new Map(),paintScene={nodes:[],batches:[],inks,selected:null,pinned:null,dragInk:null,nearNodes};
  let visibleScene={nodes:[],edges:[]},paintInk=null;
  const samePaintInk=()=>paintInk&&paintInk.scene===visibleScene&&paintInk.selected===selected&&
    paintInk.pinned===pinned&&paintInk.drag===dragInk&&paintInk.layout===layoutMode&&
    paintInk.bundleHover===bundleHover&&paintInk.bundleFocus===bundleFocus&&paintInk.selectedBundle===selectedBundle;
  function updatePaintStyle(){
    if(!released&&!samePaintInk())canvas.invalidate();
  }
  function syncPaintStyle(){
    if(samePaintInk())return;
    // Hover can change several times in one frame. Style only the state Canvas will actually draw.
    paintInk={scene:visibleScene,selected,pinned,drag:dragInk,layout:layoutMode,bundleHover,bundleFocus,selectedBundle};
    const target=bundleHover?.e||bundleFocus?.e||(!selected||selected===pinned?selectedBundle:null);
    const bundle=target&&bundleTargets.has(target)&&edgeVisible(target)?target:null;
    paintScene.selected=selected;paintScene.pinned=pinned;paintScene.dragInk=dragInk;paintScene.bundle=bundle;
    paintScene.nearNodes=bundle?new Set([bundle.source,bundle.target]):nearNodes;
    if(grouped)syncNeighbors(paintScene.nearNodes);
    paintScene.batches=overviewStyleBatches(visibleScene.edges,{
      activeEdges,dragInk,bundle
    });
  }
  const canvas=createGraphCanvas(pic,()=>{
    if(pane.hidden||!alive())return null;
    const width=pic.clientWidth,height=pic.clientHeight;
    if(width<1||height<1)return null;
    const scale=Math.min(width/GRAPH_WIDTH,height/GRAPH_HEIGHT);
    return {width,height,x:(width-GRAPH_WIDTH*scale)/2+x*scale,y:(height-GRAPH_HEIGHT*scale)/2+y*scale,scale:scale*z};
  },(ctx,colors,viewport)=>{syncPaintStyle();paintOverview(ctx,colors,viewport,paintScene);});
  const fingers=new Map();
  let pixelScale=1,letterX=0,letterY=0,bookControls=null,bookTabId=null,syncKinds=null;
  const labelEls=new Map(),caption=overviewCaptionMap(nodes),widthCache=new Map(),labelGeometry=new Map();
  const sizeLabels=grouped?null:overviewLabelSizer(labelEls,featured);
  let readablePx="",labelFocus=null;
  function syncReadableLabels(){
    if(!released)sizeLabels?.(readablePx,selected,pinned,labelFocus,dragInk?.id);
  }
  let labelsPlaced=new Set();
  let labelTimer=null,labelMeasure=null,labelFont="sans-serif",labelMeasureReady=false;
  const clearLabels=()=>{if(labelTimer!==null)clearTimeout(labelTimer);labelTimer=null;};
  function labelWidth(id,fontSize){
    const text=caption.get(id),prior=widthCache.get(id);
    if(prior?.size===fontSize)return prior.width;
    if(!labelMeasureReady){
      labelMeasureReady=true;
      const doc=pic.ownerDocument;
      labelMeasure=canvas.canvas.getContext?.("2d")||null;
      labelFont=doc.defaultView?.getComputedStyle?.(display)?.fontFamily||labelFont;
    }
    if(labelMeasure)labelMeasure.font="550 "+fontSize+"px "+labelFont;
    // The fallback is used only when a host does not provide a canvas context.
    const width=labelMeasure?.measureText(text).width??[...text].reduce((sum,c)=>sum+(c===" "?.32:c.charCodeAt(0)>255?1:.58)*fontSize,0);
    widthCache.set(id,{size:fontSize,width});
    return width;
  }
  function readableSize(){return Math.min(book?720:64,12/(pixelScale*z));}
  const completeSmallGraph=()=>nodes.length>=2&&nodes.length<=8&&visibleScene.nodes.length===nodes.length&&visibleScene.edges.length===lines.length&&!keyword;
  function layoutLabels(){
    if(pane.hidden||!alive()||drag||pinch)return;
    const compact=!allLabels&&11*pixelScale*z<12,cards=[],margin=compact?36:90;
    const left=(-x-letterX)/z,top=(-y-letterY)/z,w=(GRAPH_WIDTH+2*letterX)/z,h=(GRAPH_HEIGHT+2*letterY)/z;
    const visible={left,top,right:left+w,bottom:top+h};
    for(const [id,p] of visibleScene.nodes){
      const force=id===pinned||id===centerId||(book&&(id===selected||vertices.get(id)===pic.ownerDocument.activeElement||!selected&&id===rankRows[metric][0]?.node.id));
      const priority=force?2:featured.has(id)||keyword&&keyword.matches.size<=10&&keyword.matches.has(id)?1:0;
      if(book&&(!force&&compact&&!priority||!visibleSegment(p.x,p.y,p.x,p.y,visible,p.r+margin)))continue;
      const fontSize=11+(p.r-8)*.24;
      const size=Math.ceil(compact&&priority?readableSize():fontSize);
      cards.push({id,x:p.x,y:p.y,r:p.r,size,width:labelWidth(id,size),force,count:score(id),priority});
    }
    const next=new Set();
    for(const [id,pos] of placeOverviewLabels(cards,w,h,allLabels,left,top,completeSmallGraph()?visibleScene.edges:null)){
      const label=labelEls.get(id),old=labelGeometry.get(id);
      if(!labelsPlaced.has(id))label.classList.remove("mg-label-offscreen");
      next.add(id);
      if(!old||old.hidden!==pos.hidden)label.classList.toggle("mg-overview-label-occluded",pos.hidden);
      if(!old||old.x!==pos.x||old.y!==pos.y||old.anchor!==pos.anchor){
        const anchor={start:"0%",middle:"-50%",end:"-100%"}[pos.anchor]||"-50%";
        Object.assign(label.style,{left:pos.x+"px",top:pos.y+"px",transform:"translate("+anchor+", -84%)"});
      }
      labelGeometry.set(id,pos);
    }
    for(const id of labelsPlaced)if(!next.has(id))labelEls.get(id).classList.add("mg-label-offscreen");
    labelsPlaced=next;
  }
  function scheduleLabels(){
    clearLabels();
    labelTimer=setTimeout(()=>{labelTimer=null;layoutLabels();},90);
  }
  const transform=()=>{
    const width=pic.clientWidth,height=pic.clientHeight;
    pixelScale=Math.min(width/GRAPH_WIDTH,height/GRAPH_HEIGHT)||1;
    const bx=(width-GRAPH_WIDTH*pixelScale)/2,by=(height-GRAPH_HEIGHT*pixelScale)/2;
    letterX=Math.max(0,bx/pixelScale);letterY=Math.max(0,by/pixelScale);
    layer.style.transform="translate("+(bx+x*pixelScale)+"px,"+(by+y*pixelScale)+"px) scale("+(pixelScale*z)+")";
    const compact=!allLabels&&11*pixelScale*z<12;
    display.classList.toggle("mg-overview-compact",compact);
    // Chapter edge counts also inherit this value, even outside compact mode.
    if(grouped)display.style.setProperty("--mg-readable-label",readableSize()+"px");
    else{
      const size=compact?readableSize()+"px":"";
      if(readablePx!==size){readablePx=size;syncReadableLabels();}
    }
    if(grouped)for(const target of bundleTargets.values())target.style.height=(16/(pixelScale*z))+"px";
    groupState.layoutCameras[layoutMode]={x,y,z,minZoom};
    canvas.invalidate();
  };
  function renderPositions(changed=null){
    const ids=changed||vertices.keys(),updated=changed?new Set():lines;
    for(const id of ids){
      const p=positions.get(id),g=vertices.get(id);
      g.style.transform="translate("+p.x+"px,"+p.y+"px)";
      if(changed)for(const item of incident.get(id)||[])updated.add(item);
    }
    for(const record of updated){
      const {e,target,badge}=record;
      // Proof flow is prerequisite to result; index directions stay unchanged.
      const [from,to]=relationDrawEndpoints(e.source,e.target,e.aux);
      const a=positions.get(from),b=positions.get(to);
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d,offset=e.lane??(e.opposite?7:0);
      const x1=a.x+nx*(a.r+1)-ny*offset,y1=a.y+ny*(a.r+1)+nx*offset;
      const x2=b.x-nx*(b.r+4)-ny*offset,y2=b.y-ny*(b.r+4)+nx*offset;
      Object.assign(record,{x1,y1,x2,y2,nx,ny});
      if(target){
        const theta=Math.atan2(y2-y1,x2-x1),len=Math.max(6,Math.hypot(x2-x1,y2-y1));
        Object.assign(target.style,{left:x1+"px",top:y1+"px",width:len+"px",transform:"rotate("+theta+"rad) translateY(-50%)"});
        badge.style.transform="translate(-50%,-50%) rotate("+(-theta)+"rad)";
      }
    }
    canvas.invalidate();
  }
  const foldedNode=id=>book&&collapsed.has(byId.get(id)?.bookGroup);
  let dependencyIds=null,auxButton=null;
  const inScope=id=>!dependencyIds||dependencyIds.has(id);
  const baseNodeVisible=id=>inScope(id)&&byId.has(id)&&!hiddenKinds.has(kindsById.get(id))&&!foldedNode(id);
  const nodeVisible=id=>baseNodeVisible(id)&&(!keyword||keyword.visible.has(id));
  const includeEdge=e=>!e.aux||showAux&&!dependencyIds;
  const edgeVisible=e=>includeEdge(e)&&nodeVisible(e.source)&&nodeVisible(e.target);
  function* prerequisitesOf(id){
    // Index direction is result -> prerequisite, opposite the arrows drawn.
    for(const {e} of incident.get(id)||[])if(!e.aux&&e.source===id)yield e.target;
  }
  function setDependencyScope(ids){
    if(!alive())return;
    stopOverviewMotion();
    dependencyIds=ids;
    auxButton.disabled=!!ids;
    bookControls?.syncTypes();
    updateVisibility();highlight(pinned);
  }
  function* keywordNeighbors(id){
    for(const {e} of incident.get(id)||[]){
      if(!includeEdge(e))continue;
      yield e.source===id?e.target:e.source;
    }
  }
  function applyKeyword(){
    if(!alive())return;
    stopOverviewMotion();
    allKeywordMatches=graphKeywordMatches(keywordIndex,keywordSettings.value);
    updateVisibility();highlight(pinned&&nodeVisible(pinned)?pinned:null);
  }
  const motion=createOverviewMotion({positions,incident,nodeVisible,edgeVisible,visiblePositions:()=>visibleScene.nodes,paint:renderPositions,win:pic.ownerDocument.defaultView,onSettle:scheduleLabels,
    isLive:()=>!pane.hidden&&alive()});
  function dragMark(id){
    if(dragInk||!nodeVisible(id))return;
    const neighbors=new Set(),edges=new Set();
    for(const record of incident.get(id)||[]){
      const {e}=record;if(!edgeVisible(e))continue;
      const other=e.source===id?e.target:e.source;
      if(other!==id)neighbors.add(other);
      edges.add(record);
    }
    dragInk={id,neighbors,edges};
    syncReadableLabels();
    vertices.get(id)?.classList.add("mg-drag-node");
    for(const other of neighbors)vertices.get(other)?.classList.add("mg-drag-neighbor");
    display.classList.add("mg-overview-dragging");updatePaintStyle();
  }
  function clearDragMark(){
    if(!dragInk)return;
    const {id,neighbors}=dragInk;dragInk=null;
    syncReadableLabels();
    display.classList.remove("mg-overview-dragging");
    vertices.get(id)?.classList.remove("mg-drag-node");
    for(const other of neighbors)vertices.get(other)?.classList.remove("mg-drag-neighbor");
    updatePaintStyle();
  }
  const stopOverviewMotion=()=>{clearDragMark();motion.stop();};
  const clearArrangeUndo=()=>{arrangeUndo=null;if(undoButton)undoButton.disabled=true;};
  function tidy(){
    if(drag||pinch)return;
    motion.stop();
    const visible=nodes.filter(n=>nodeVisible(n.id));
    if(visible.length<2)return;
    const next=new Map(visible.map(n=>[n.id,{...rawLayout.get(n.id)}]));
    if(spacing!==100)for(const p of next.values()){
      p.x=midX+(p.x-midX)*spacing/100;p.y=midY+(p.y-midY)*spacing/100;
    }
    const anchor=next.get(pinned),old=positions.get(pinned);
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
    arrangeUndo=previous;undoButton.disabled=false;renderPositions(previous.keys());scheduleLabels();
  }
  function undoTidy(){
    if(!arrangeUndo||drag||pinch)return;
    motion.stop();
    const previous=arrangeUndo;
    for(const [id,p] of previous)Object.assign(positions.get(id),p);
    clearArrangeUndo();renderPositions(previous.keys());scheduleLabels();
  }
  let visibleNodes=0,visibleEdges=0,lastPinned=null,inspectedScene=null,prerequisites=0;
  function updateVisibility(){
    keyword=graphKeywordMembership(allKeywordMatches,baseNodeVisible,keywordNeighbors,keywordSettings.context,foldedNode);
    paintScene.keyword=keyword;keywordControl?.setResult(keyword);
    visibleScene=visibleOverviewScene(positions,lines,nodeVisible,edgeVisible);
    // Small scenes can show all non-overlapping labels. This never switches the skin.
    display.classList.toggle("mg-label-room",completeSmallGraph());
    paintScene.nodes=visibleScene.nodes;visibleNodes=visibleScene.nodes.length;visibleEdges=visibleScene.edges.length;
    if(grouped)for(const [e,target] of bundleTargets)target.hidden=!edgeVisible(e);
    for(const [id,g] of vertices){
      const shown=nodeVisible(id);if(g.hidden===shown)g.hidden=!shown;
      const hit=shown&&keyword?.matches.has(id),priority=hit&&keyword.matches.size<=10;
      const badge=keyword&&shown?(hit?"match":"neighbor"):null;
      if(g.getAttribute("data-graph-keyword-role")!==badge){
        if(badge)g.setAttribute("data-graph-keyword-role",badge);else g.removeAttribute("data-graph-keyword-role");
      }
      const isPriority=g.classList.contains("mg-keyword-priority");
      if(isPriority!==!!priority)g.classList.toggle("mg-keyword-priority",!!priority);
    }
    if(book&&(!bookTabId||!nodeVisible(bookTabId)))setBookTab(rankRows[metric].find(r=>nodeVisible(r.node.id))?.node.id);
    // Every caller resolves its selected/hover state with highlight before a frame can run.
    scheduleLabels();
  }
  function highlight(id){
    if(id&&!nodeVisible(id))id=null;
    if(selected!==id){
      if(selected)vertices.get(selected)?.classList.remove("mg-inspected");
      if(id)vertices.get(id)?.classList.add("mg-inspected");
    }
    const changed=selected!==id||inspectedScene!==visibleScene;
    selected=id;
    if(changed){
      inspectedScene=visibleScene;prerequisites=0;
      const near=new Set(id?[id]:[]),hot=new Set();
      for(const record of id?incident.get(id)||[]:[]){
        const {e}=record;
        if(!edgeVisible(e))continue;
        hot.add(record);near.add(e.source);near.add(e.target);if(!e.aux&&e.source===id)prerequisites++;
      }
      activeEdges=hot;
      if(!grouped)syncNeighbors(near);
      nearNodes=near;
    }
    updatePaintStyle();
    if(lastPinned!==pinned){
      if(lastPinned)vertices.get(lastPinned)?.setAttribute("aria-pressed","false");
      if(pinned)vertices.get(pinned)?.setAttribute("aria-pressed","true");
      lastPinned=pinned;
    }
    syncReadableLabels();
    if(focusButton)focusButton.disabled=!pinned||!nodeVisible(pinned)||(hood&&!recenterable(pinned));
    if(arrangeButton)arrangeButton.disabled=visibleNodes<2;
    if(bridgeDetail&&changed){
      bridgeDetail.empty();
      const visibleLinks=[...activeEdges].filter(({e})=>hood||e.bridge);
      if(visibleLinks.length){
        const list=bridgeDetail.createEl("ul");
        for(const {e} of visibleLinks){
          const [fromId,toId]=relationDrawEndpoints(e.source,e.target,e.aux);
          const from=byId.get(fromId),to=byId.get(toId);
          const connector=hasRelationArrow(e.kind)?"→":"—";
          const label=e.kind==="wiki"?tr("neighborhoodWiki"):relationshipLabel(e.kind||"proof",settings);
          list.createEl("li",{text:hood?`${from?.label} ${connector} ${to?.label} · ${label}`:
            `${from?.paper} ${from?.label} ${connector} ${to?.paper} ${to?.label} · ${label}`});
        }
      }
    }
    const selectedNode=byId.get(id);
    const shownTitle=selectedNode?overviewFullTitle(selectedNode):"";
    if(fullTitle.textContent!==shownTitle)fullTitle.textContent=shownTitle;
    if(fullTitle.hidden===!!shownTitle)fullTitle.hidden=!shownTitle;
    if(book){
      bookStats.hidden=!id;
      if(id)bookStats.textContent=tr("bookNodeStats",{direct:metrics.direct.get(id),total:metrics.total.get(id)})+
        (metric==="direct"&&depth>1?" "+tr("bookReachStat",{depth,count:proofScores().get(id)}):"");
      const summary=tr("bookSummary",{shown:visibleNodes,nodes:nodes.length,visible:visibleEdges,links:links.length,proof});
      if(status.textContent!==summary)status.textContent=summary;
      scheduleLabels();
    }else status.textContent=request.chapter?reader.summary(selectedNode):grouped?(selectedNode?tr("basesGroupSummary",{name:selectedNode.label,nodes:selectedNode.memberCount,inner:selectedNode.innerCount}):
      tr("basesSummary",{groups:nodes.length,nodes:memberCount,links:links.length,cross:crossCount})):
      id?(cross&&selectedNode?.paper?selectedNode.paper+" · ":"")+tr("overviewActive",{prerequisites,inbound:counts.get(id)}):tr("overviewSummary",{visibleNodes,nodes:nodes.length,edges:visibleEdges,hint:tr(visibleNodes?"overviewMouseHelp":"overviewNothingVisible")});
  }
  function pointer(ev){
    const box=pic.getBoundingClientRect(), scale=Math.min(box.width/GRAPH_WIDTH,box.height/GRAPH_HEIGHT)||1;
    return [(ev.clientX-box.left-(box.width-GRAPH_WIDTH*scale)/2)/scale,(ev.clientY-box.top-(box.height-GRAPH_HEIGHT*scale)/2)/scale];
  }
  const zoom=(factor,px=GRAPH_WIDTH/2,py=GRAPH_HEIGHT/2)=>{
    const next=Math.min(4,Math.max(minZoom,z*factor));x=px-(px-x)*next/z;y=py-(py-y)*next/z;z=next;transform();scheduleLabels();
  };
  function fitGraph(){
    if(drag||pinch)return;
    const visible=visibleScene.nodes.map(([,p])=>p);
    if(!visible.length)return;
    stopOverviewMotion();
    const left=Math.min(...visible.map(p=>p.x-p.r)),right=Math.max(...visible.map(p=>p.x+p.r));
    const top=Math.min(...visible.map(p=>p.y-p.r)),bottom=Math.max(...visible.map(p=>p.y+p.r));
    // A single chapter/note and a selected neighbourhood have a meaningful central node.
    const center=layoutMode==="overview"&&layoutCenter&&nodeVisible(layoutCenter)?positions.get(layoutCenter):null;
    const cx=center?.x??(left+right)/2,cy=center?.y??(top+bottom)/2;
    const w=2*Math.max(cx-left,right-cx),h=2*Math.max(cy-top,bottom-cy);
    const scale=Math.min(completeSmallGraph()?2.6:1.25,(GRAPH_WIDTH-90)/Math.max(1,w),(GRAPH_HEIGHT-90)/Math.max(1,h));
    minZoom=Math.min(.4,scale);z=scale;x=midX-cx*z;y=midY-cy*z;
    transform();scheduleLabels();
  }
  function setBookTab(id){
    if(id===bookTabId)return;
    vertices.get(bookTabId)?.setAttribute("tabindex","-1");
    bookTabId=id||null;
    vertices.get(bookTabId)?.setAttribute("tabindex","0");
  }
  function centerBookFocus(id,zoomToRead){
    const p=positions.get(id);
    if(!p)return;
    const sx=x+p.x*z,sy=y+p.y*z;
    if(!zoomToRead&&sx>=25&&sx<=GRAPH_WIDTH-25&&sy>=25&&sy<=GRAPH_HEIGHT-25)return;
    if(zoomToRead)z=Math.max(z,Math.min(2.2,1/pixelScale));
    x=midX-p.x*z;y=midY-p.y*z;transform();scheduleLabels();
  }
  function nextBookFocus(id,key){
    const origin=positions.get(id),horizontal=key==="ArrowLeft"||key==="ArrowRight",sign=key==="ArrowLeft"||key==="ArrowUp"?-1:1;
    let best=null,cost=Infinity;
    for(const [other,p] of visibleScene.nodes){
      if(other===id)continue;
      const dx=p.x-origin.x,dy=p.y-origin.y,axis=sign*(horizontal?dx:dy),crossing=horizontal?dy:dx;
      if(axis<1)continue;
      const score=axis+Math.abs(crossing)*2.4;
      if(score<cost){best=other;cost=score;}
    }
    if(best){centerBookFocus(best,false);setBookTab(best);vertices.get(best)?.focus({preventScroll:true});}
  }
  function revealBook(id){
    if(!byId.has(id))return;
    stopOverviewMotion();
    const node=byId.get(id),groupChanged=collapsed.delete(node.bookGroup),kindChanged=hiddenKinds.delete(node.kind);
    if(groupChanged){groupState.collapsed=[...collapsed];bookControls.syncChapters();}
    if(kindChanged){syncKinds?.();bookControls.syncTypes();}
    if(groupChanged||kindChanged){clearArrangeUndo();updateVisibility();}
    // The existing locator still reveals its exact hit even if a different diagram keyword is active.
    if(keyword&&!nodeVisible(id))keywordControl?.reset();
    centerBookFocus(id,true);activate(id);vertices.get(id)?.focus({preventScroll:true});
  }
  function setBookGroups(key,hide){
    stopOverviewMotion();clearArrangeUndo();
    for(const group of bookGroups){
      if(key!==null&&key!==group.key)continue;
      if(hide)collapsed.add(group.key);else collapsed.delete(group.key);
    }
    groupState.collapsed=[...collapsed];bookControls.syncChapters();
    updateVisibility();
    if(pinned&&!baseNodeVisible(pinned))resetSelection();
    else highlight(selected||pinned);
  }
  function setOverviewLayout(value){
    if((value!=="overview"&&value!=="proof")||value===layoutMode||drag||pinch)return layoutMode;
    stopOverviewMotion();clearArrangeUndo();
    layoutDrafts.set(layoutMode,{spacing,points:new Map([...positions].map(([id,p])=>[id,{x:p.x,y:p.y}]))});
    layoutMode=value;groupState.layoutMode=value;rawLayout=seedLayout(value);
    const draft=layoutDrafts.get(value),max=book?Math.max(1,...selectedScores().values()):1;
    spacing=draft?.spacing??defaultSpacing;
    spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of rawLayout){
      const start={...p,r:book?bookNodeRadius(score(id),max):radius(id)};
      initial.set(id,start);
      Object.assign(positions.get(id),start,draft?.points.get(id));
    }
    const prior=groupState.layoutCameras[value];
    if(prior){({x,y,z,minZoom}=prior);transform();}
    else{
      x=0;y=0;z=1;minZoom=.4;
      fitGraph();transform();
    }
    refreshFeatured();syncReadableLabels();
    for(const [id,g] of vertices){
      g.classList.toggle("mg-featured",featured.has(id));
    }
    renderPositions();updatePaintStyle();clearLabels();layoutLabels();return layoutMode;
  }
  function setBookMetric(value){
    if((value!=="direct"&&value!=="total")||metric===value)return;
    metric=value;groupState.metric=metric;updateBookMetric();
  }
  function setBookDepth(value){
    if(![1,2,3].includes(value)||value===depth)return;
    depth=value;groupState.depth=depth;
    rankRows.direct=bookRankRows(nodes,proofScores());
    updateBookMetric();
  }
  function updateBookMetric(){
    stopOverviewMotion();refreshFeatured();
    const max=Math.max(1,...selectedScores().values());
    for(const [id,p] of positions){
      const g=vertices.get(id),r=bookNodeRadius(score(id),max);
      p.r=r;initial.get(id).r=r;
      g.classList.toggle("mg-featured",featured.has(id));
      g.setAttribute("data-book-score",String(score(id)));
      g.style.setProperty("--mg-hit-radius",Math.max(r+4,17)+"px");
      labelEls.get(id).style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    }
    renderPositions();bookControls.syncMetric(metric,depth);highlight(selected||pinned);
  }
  const pair=()=>{
    const [a,b]=[...fingers.values()];
    return a&&b?{px:(a[0]+b[0])/2,py:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1]))}:null;
  };
  const activate=(id,readTop=0)=>{
    if(!alive()||grouped&&!proofIsCurrent())return;
    centerRevision++;
    if(book)setBookTab(id);
    const shown=byId.get(id);
    clearBundle();pinned=id;dependencyScope?.select(shown.neighborhoodSource?null:id);highlight(id);
    scheduleLabels();
    const rev=reader.rev+1;
    const result=grouped?reader.show(shown):reader.show(shown,resolve,alive);
    void result.then(()=>{
      if(alive()&&readTop&&pinned===id&&reader.rev===rev)reader.body.scrollTop=readTop;
    });
  };
  const startPointer=(ev,node)=>{
    if(ev.pointerType!=="touch"&&ev.button!==0)return;
    stopOverviewMotion();
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    // Capture on the HTML hit target so native mouse double-clicks keep their target.
    (vertices.get(node)||pic).setPointerCapture?.(ev.pointerId);
    if(fingers.size>=2){mouseClicks=[];pinch={...pair(),x,y,z};drag=null;return;}
    const tap=!node&&ev.target===pic&&ev.isPrimary!==false&&(pinned||selectedBundle)?{x:ev.clientX,y:ev.clientY}:null;
    drag={node,p,tap,base:node?{...positions.get(node)}:{x,y},moved:false,id:ev.pointerId};
  };
  const resetSelection=()=>{centerRevision++;clearBundle();pinned=null;dependencyScope?.select(null);highlight(null);reader.clear();};
  const focusNode=(id,prior=null)=>{
    if(grouped||!alive())return;
    if(hood){
      if(!recenterable(id))return;
      const center=byId.get(id).center,rev=++centerRevision,current=()=>alive()&&rev===centerRevision;
      if(!center.id){request.onCenter(center);return;}
      void resolve(center.id,current).then(result=>{
        if(current()&&result?.node)request.onCenter({...center,path:result.node.path});
      }).catch(e=>{if(current())new Notice(tr("noteViewFail")+(e?.message??String(e)));});
      return;
    }
    if(!id||!byId.has(id)||focused&&(focused.index||focused.root===id))return;
    if(focused){focused.dispose();focused=null;}
    stopOverviewMotion();
    const oldSelection=prior?prior.selected:pinned;
    const exit=()=>{
      const surface=focused;focused=null;surface?.dispose();
      focusTools.hidden=true;focusPane.hidden=true;pane.hidden=false;
      if(prior?.scopeRoot!=null)dependencyScope?.setRoot(prior.scopeRoot);
      if(oldSelection!==pinned){
        if(oldSelection&&nodeVisible(oldSelection))activate(oldSelection,prior?.readTop);
        else resetSelection();
      }else highlight(pinned);
      transform();
    };
    reader.forgetLocation?.();closeGraphReaderHover(reader);
    mouseClicks=[];pane.hidden=true;focusTools.hidden=false;focusPane.hidden=false;canvas.invalidate();
    focused=new NodeGraphSurface(app,getIndex,id,focusPane,exit,tr(book?"backOverview":note?"backNote":cross?"backCross":"backPaper"),settings,layoutMode);
    void focused.draw();
  };
  const {bar:controls,actions,search,focus,scope:dependencyScope}=graphToolbar(pane,tr,{
    dependencies:grouped?null:{selected:pinned,prerequisites:prerequisitesOf,refresh:setDependencyScope},
    keyword:keywordSettings,onKeyword:applyKeyword,
    readerLabel:request.chapter?reader.caption:tr(grouped?"basesProofPanel":"readText"),
    onRead:()=>reader.scrollTo(),onFocus:grouped?null:()=>focusNode(pinned),
    onStep:delta=>zoom(delta>0?1.22:1/1.22),onReset:fitGraph,fit:true
  });
  pane.insertBefore(controls,shell);
  keywordControl=search;focusButton=focus;
  const fullSlot=actions.createDiv({cls:"mg-view-fullscreen"});
  const {panel:options,dismiss}=overviewOptions(controls,actions,tr);
  const fullscreen=createGraphFullscreen(surface,tr,()=>{transform();scheduleLabels();},dismiss);
  fullscreen.addButton(fullSlot);fullscreen.addButton(focusTools);
  layoutSelect(options,tr,layoutMode,setOverviewLayout,book?"mg-book-layout":"");
  const spacingWrap=options.createEl("label",{cls:"mg-spacing-control"});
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
    spacing=value;spacingLabel.textContent=tr("spacingLabel",{percent:spacing});renderPositions();scheduleLabels();
  });
  const arrangeTools=options.createDiv({cls:"mg-arrange-tools"});
  arrangeButton=button(arrangeTools,tr("arrange"),tidy);
  arrangeButton.addClass("mg-arrange-trigger");
  arrangeButton.setAttribute("title",tr("arrangeHelp"));
  undoButton=button(arrangeTools,tr("undoArrange"),undoTidy);
  undoButton.disabled=true;
  undoButton.setAttribute("title",tr("undoArrangeHelp"));
  if(!grouped){
    auxButton=button(options,tr("hideAux"),()=>{
      stopOverviewMotion();
      showAux=!showAux; auxButton.textContent=showAux?tr("hideAux"):tr("showAux");updateVisibility();highlight(selected);
    });
  }
  const labelButton=button(options,tr("allLabels"),()=>{
    allLabels=!allLabels; labelButton.textContent=allLabels?tr("zoomLabels"):tr("allLabels");transform();clearLabels();layoutLabels();
  });
  button(options,tr("resetView"),()=>{
    stopOverviewMotion();clearArrangeUndo();
    x=0;y=0;z=1;minZoom=.4;spacing=defaultSpacing;spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of initial)Object.assign(positions.get(id),p);renderPositions();resetSelection();
    fitGraph();transform();scheduleLabels();
  });
  button(options,tr("reread"),async()=>{
    if(grouped){request.onRefresh();return;}
    if(ctx.isCurrent&&!ctx.isCurrent())return;
    if(ctx.releaseGraph)ctx.releaseGraph();
    else release();
    el.empty();
    try { await showGraphOverview(app,el,ctx,request,getIndex,settings); }
    catch(e){if(!ctx.isCurrent||ctx.isCurrent())el.createEl("p",{text:tr(note||hood?"noteViewFail":"overviewError")+e.message,cls:"mg-warning"});}
  });
  options.createSpan({cls:"mg-view-help",text:request.chapter?reader.help:tr(grouped?"basesHelp":hood?"neighborhoodHelp":note?"noteOverviewHelp":cross?"crossHelp":"hubHelp")});
  if(hood&&request.wiki)options.createSpan({cls:"mg-view-help",text:tr("neighborhoodWikiHelp")});
  if(capped)graphCol.createEl("p",{text:tr("neighborhoodCapped"),cls:"mg-overview-status"});
  else if(hood&&!links.length)graphCol.createEl("p",{text:tr("neighborhoodEmpty"),cls:"mg-overview-status"});
  const filters=pane.createDiv({cls:"mg-overview-filters"});
  pane.insertBefore(filters,shell);
  if(!grouped){
    syncKinds=nodeLegend(filters,kindsById,hiddenKinds,()=>{
      stopOverviewMotion();clearArrangeUndo();
      const wasShown=keyword?.visible.has(pinned);
      bookControls?.syncTypes();updateVisibility();
      if(pinned&&(!baseNodeVisible(pinned)||(wasShown&&!keyword.visible.has(pinned))))resetSelection();
      else highlight(selected||pinned);
    },settings);
    relationLegend(filters,cross,settings);
  }else{
    const key=filters.createDiv({cls:"mg-relation-legend"});
    key.createSpan({text:request.chapter?reader.legend:tr("basesProofDirection")});
  }
  if(book){
    bookControls=buildBookControls(controlsMount,filters,tr,bookGroups,rankRows,collapsed,
      {setMetric:setBookMetric,setDepth:setBookDepth,setGroups:setBookGroups,reveal:revealBook,
        hasRankFilter:()=>hiddenKinds.size>0||!!dependencyIds,rankNodeVisible:n=>inScope(n.id)&&!hiddenKinds.has(n.kind)});
    bookControls.syncMetric(metric,depth);
  }
  if(cross){
    const groups=graphCol.createDiv({cls:"mg-paper-badges"});
    groups.setAttribute("aria-label",tr("paperGroupAria"));
    for(const name of papers)groups.createSpan({text:name.replace(/[-_]+/g," ")});
    graphCol.insertBefore(groups,display);
    if(dropped)pane.createEl("p",{text:tr("crossDropped",{count:dropped}),cls:"mg-overview-status"});
  }
  if(outside.length)pane.createEl("p",{text:tr("outsideTargets",{count:outside.length}),cls:"mg-overview-status"});
  for(const e of links){
    const record={e};
    if(grouped){
      const description=reader.description(e);
      const count=e.count??e.pairs.length;
      const target=graphAttrs(layer.createDiv({cls:request.chapter?"mg-bases-edge mg-chapter-bundle":"mg-bases-edge"}),
        {tabindex:0,role:"button","aria-label":description,"aria-pressed":false,...(request.chapter?{"data-bundle-count":count,"data-bundle-kind":e.kind,"data-bundle-from":e.bundle.from,"data-bundle-to":e.bundle.to,"data-bundle-origin":e.bundle.origin}:{"data-proof-count":count}),title:description});
      record.width=Math.min(3.4,1.25+Math.log2(count)*.32);
      record.target=target;bundleTargets.set(e,target);
      record.badge=graphAttrs(target.createSpan({cls:"mg-bases-edge-count",text:String(count)}),{"aria-hidden":true});
      target.addEventListener("pointerenter",()=>{bundleHover=record;updatePaintStyle();});
      target.addEventListener("pointerleave",()=>{if(bundleHover===record){bundleHover=null;updatePaintStyle();}});
      target.addEventListener("focus",()=>{bundleFocus=record;updatePaintStyle();});
      target.addEventListener("blur",()=>{if(bundleFocus===record){bundleFocus=null;updatePaintStyle();}});
      target.addEventListener("pointerdown",ev=>ev.stopPropagation());
      target.addEventListener("click",()=>openBundle(e));
      target.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();openBundle(e);}});
    }
    lines.push(record);
    for(const id of (e.source===e.target?[e.source]:[e.source,e.target])){
      if(!incident.has(id))incident.set(id,[]);
      incident.get(id).push(record);
    }
  }
  for(const records of incident.values())records.sort((a,b)=>Number(a.e.aux)-Number(b.e.aux));
  for(const n of nodes){
    const title=overviewFullTitle(n);
    const g=graphAttrs(layer.createDiv({cls:"mg-overview-node mg-graph-item mg-kind-"+n.kind+(featured.has(n.id)?" mg-featured":"")}),
      {tabindex:book?-1:0,role:"button","aria-label":title,"aria-pressed":false,"data-node-id":n.code,"data-stable-id":n.id});
    if(book){g.setAttribute("data-book-group",n.bookGroup);g.setAttribute("data-book-score",String(score(n.id)));}
    const r=positions.get(n.id).r,info=nodeKindInfo(n.kind,settings);
    inks.set(n.id,info.color);
    const tip=request.chapter?reader.summary(n):grouped?tr("basesGroupSummary",{name:n.label,nodes:n.memberCount,inner:n.innerCount}):
      tr("overviewNodeTooltip",{label:title+" · "+info.label+(cross?" · "+n.paper:hood?" · "+n.path+(n.subpath||""):""),count:counts.get(n.id)});
    g.setAttribute("title",book?title+" · "+tr("bookNodeStats",{direct:metrics.direct.get(n.id),total:metrics.total.get(n.id)}):tip);
    g.setAttribute("data-incoming",String(counts.get(n.id)));
    g.style.setProperty("--mg-hit-radius",Math.max(r+4,17)+"px");
    const label=g.createSpan({cls:"mg-overview-label"+(book?" mg-label-offscreen":""),text:caption.get(n.id)});
    labelEls.set(n.id,label);
    Object.assign(label.style,{left:"0px",top:(r+16)+"px"});
    label.style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    vertices.set(n.id,g);
    g.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(n.id);});
    g.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(pinned);});
    g.addEventListener("focus",()=>{labelFocus=n.id;if(book){setBookTab(n.id);centerBookFocus(n.id,false);}if(!dragInk)highlight(n.id);else syncReadableLabels();});
    g.addEventListener("blur",()=>{if(labelFocus===n.id)labelFocus=null;if(!drag&&!pinch)highlight(pinned);else syncReadableLabels();});
    g.addEventListener("keydown",ev=>{
      if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();if(ev.shiftKey)focusNode(n.id);else activate(n.id);}
      else if(book&&/^Arrow(Up|Down|Left|Right)$/.test(ev.key)){ev.preventDefault();nextBookFocus(n.id,ev.key);}
    });
    g.addEventListener("pointerdown",ev=>{ev.stopPropagation();startPointer(ev,n.id);});
    g.addEventListener("click",ev=>{if(ev.detail===0&&!drag&&!pinch)activate(n.id);});
  }
  pic.addEventListener("pointerdown",ev=>startPointer(ev,null));
  pic.addEventListener("pointermove",ev=>{
    if(!fingers.has(ev.pointerId))return;
    const p=pointer(ev);
    fingers.set(ev.pointerId,p);
    if(pinch){
      const now=pair();
      if(now){
        z=Math.min(4,Math.max(minZoom,pinch.z*now.d/pinch.d));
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
    if(pinch){pinch=fingers.size>=2?{...pair(),x,y,z}:null;drag=null;if(!pinch)scheduleLabels();return;}
    if(!drag||drag.id!==ev.pointerId)return;
    const old=drag;drag=null;
    clearDragMark();
    if(!commit){motion.stop();if(old.moved)scheduleLabels();}
    else if(old.moved&&(!old.node||!motion.release()))scheduleLabels();
    if(commit&&old.node&&!old.moved){
      if(ev.pointerType==="mouse"){
        mouseClicks.push({id:old.node,selected:pinned,scopeRoot:dependencyScope?.root,readTop:reader.body.scrollTop});
        if(mouseClicks.length>2)mouseClicks.shift();
      }else mouseClicks=[];
      activate(old.node);
    }else{
      mouseClicks=[];
      if(commit&&!old.moved&&old.tap&&(pinned||selectedBundle)&&alive()&&
         graphBlankTap(ev,old.tap,pic,layer,canvas.canvas,pixelScale*z,visibleScene.edges))resetSelection();
    }
  };
  pane.addEventListener("keydown",ev=>{
    if((pinned||selectedBundle)&&!drag&&!pinch&&alive()&&graphSelectionEscape(ev,pic)){
      bundleFocus=bundleHover=null;resetSelection();
    }
  });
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
  pic.addEventListener("wheel",ev=>{if(drag)drag.tap=null;ev.preventDefault();const [px,py]=pointer(ev);zoom(Math.exp(Math.max(-.3,Math.min(.3,-ev.deltaY*.002))),px,py);},{passive:false});
  renderPositions();updateVisibility();
  if(groupState.layoutCameras[layoutMode]){({x,y,z,minZoom}=groupState.layoutCameras[layoutMode]);transform();}
  else{fitGraph();transform();}
  highlight(null);clearLabels();layoutLabels();
  const Resize=pic.ownerDocument.defaultView?.ResizeObserver;
  if(Resize){sizeObserver=new Resize(()=>{transform();scheduleLabels();});sizeObserver.observe(display);}
  if(request.chapter)request.chapter.refreshCounts=changes=>{
    const m=request.chapter.model;
    if(m.bundles.length!==links.length||links.some((e,i)=>e.bundle!==m.bundles[i])||m.innerBundles.length!==request.chapter.innerBundleCount)return false;
    for(const edges of projection.inner.values())if(edges.some(e=>e.bundle.count===0))return false;
    for(const {key,innerCount} of m.chapters){const n=byId.get(key);if(n.innerCount!==innerCount){n.innerCount=innerCount;vertices.get(key).setAttribute("title",reader.summary(n));}}
    for(const row of lines){const e=row.e;if(e.count===e.bundle.count)continue;
      e.count=e.bundle.count;row.badge.textContent=String(e.count);row.width=Math.min(3.4,1.25+Math.log2(e.count)*.32);
      row.target.setAttribute("data-bundle-count",String(e.count));row.target.setAttribute("title",reader.description(e));row.target.setAttribute("aria-label",reader.description(e));paintInk=null;}
    reader.refresh(changes);
    updatePaintStyle();return true;
  };
  function release(){
    if(released)return;released=true;centerRevision++;
    sizeLabels?.("");labelFocus=null;
    keywordControl?.dispose();fullscreen.dispose();stopOverviewMotion();clearLabels();clearArrangeUndo();sizeObserver?.disconnect();canvas.dispose();
    reader.dispose();focused?.dispose();focused=null;
  }
  if(MarkdownRenderChild&&ctx.addChild){
    const child=new MarkdownRenderChild(pane);
    child.register(release);ctx.addChild(child);
  }
}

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
class PaperGraphView extends ItemView{
  constructor(leaf,plugin){
    super(leaf);this.plugin=plugin;this.paper="";this.scope="paper";this.sourcePath="";this.center=null;this.history=[];
    this.wiki=false;this.revision=0;this.renderChild=null;this.bookScope=null;this.bookState={};this.layoutViews=new Map();
    this.bookLayoutMemo={key:null,seeds:new Map()};
  }
  getViewType(){return PAPER_VIEW;}
  getDisplayText(){
    if(this.scope==="book")return graphText(this.plugin.settings,"bookGraph")+" · "+(this.bookScope?.value||"");
    if(this.scope==="note")return graphText(this.plugin.settings,"noteGraph")+" · "+this.sourcePath.split("/").at(-1);
    if(this.scope==="neighborhood")return graphText(this.plugin.settings,"neighborhoodGraph")+" · "+neighborhoodName(this.sourcePath);
    return graphText(this.plugin.settings,"paperGraph")+(this.paper?" · "+this.paper:"");
  }
  getIcon(){return "network";}
  getState(){return {...super.getState(),paper:this.paper,scope:this.scope,sourcePath:this.sourcePath,...(this.scope==="book"?{bookScope:this.bookScope}:{})};}
  async setState(state,result){
    await super.setState(state,result);
    this.scope=["note","neighborhood","cross","book"].includes(state?.scope)?state.scope:"paper";
    const next=this.scope==="book"&&bookScopeValid(state?.bookScope)?state.bookScope:null;
    if(this.bookScope?.kind!==next?.kind||this.bookScope?.value!==next?.value){this.bookState={};this.clearBookLayoutMemo();}
    this.bookScope=next;
    this.paper=(this.scope==="paper"||this.scope==="cross")&&typeof state?.paper==="string"&&ID.test(state.paper)?state.paper:"";
    this.sourcePath=typeof state?.sourcePath==="string"?state.sourcePath:"";
    this.center={path:this.sourcePath};this.history=[];this.wiki=false;
    await this.render();
  }
  async onOpen(){await this.render();}
  async onClose(){this.revision++;this.clearGraphChild();this.clearBookLayoutMemo();this.contentEl.empty();}
  clearBookLayoutMemo(){this.bookLayoutMemo.key=null;this.bookLayoutMemo.seeds.clear();}
  clearGraphChild(){
    if(this.renderChild){this.removeChild(this.renderChild);this.renderChild=null;}
  }
  layoutView(key){
    const state=this.layoutViews.get(key)||{};
    this.layoutViews.delete(key);this.layoutViews.set(key,state);
    if(this.layoutViews.size>24)this.layoutViews.delete(this.layoutViews.keys().next().value);
    return state;
  }
  async render(){
    const rev=++this.revision,settings=this.plugin.settings,tr=graphTranslator(settings);this.clearGraphChild();this.contentEl.empty();
    const note=this.scope==="note",hood=this.scope==="neighborhood",book=this.scope==="book";
    if(book?!this.bookScope:(note||hood)?!this.sourcePath:!this.paper)return;
    this.contentEl.createEl("h2",{text:book?tr("bookGraph")+" · "+this.bookScope.value:hood?tr("neighborhoodGraph")+" · "+this.center.path+(this.center.subpath||"")+(this.center.id?" · "+this.center.id:""):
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
    }else if(!note&&!book){
      const scopeToggle=this.contentEl.createDiv({cls:"mg-controls"});
      button(scopeToggle,this.scope==="cross"?tr("viewSingle"):tr("viewCross"),()=>{
        this.scope=this.scope==="cross"?"paper":"cross";void this.render();
      });
    }
    if(book||this.scope==="paper")mgChapterToggle(this,book,settings);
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
    const key=JSON.stringify([this.scope,this.paper,this.sourcePath,hood?this.center:null,hood&&this.wiki]);
    const request={scope:this.scope,paper:this.paper,sourcePath:this.sourcePath,bookScope:this.bookScope,
      bookLayoutMemo:book?this.bookLayoutMemo:null,layoutState:book?this.bookState:this.layoutView(key)};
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
    try{if(this.mgChapterMode&&(book||this.scope==="paper"))await mgShowChapters(this,body,ctx,request,settings);
      else await showGraphOverview(this.app,body,ctx,request,valid=>this.plugin.getLatestIndex(valid),settings);}
    catch(e){if(rev===this.revision)body.createEl("p",{text:tr(book?"bookScopeFail":note||hood?"noteViewFail":"paperViewFail")+e.message,cls:"mg-warning"});}
  }
}
class QuickGraphModal extends Modal{
  constructor(plugin,scope){
    // Preview starts on the verified paper, never the first vault entry.
    super(plugin.app);this.plugin=plugin;this.initialScope=scope;this.opened=false;this.rev=0;this.graphChild=null;this.scope="paper";
  }
  async onOpen(){
    const tr=graphTranslator(this.plugin.settings);
    if(this.graphWindows===null)return;
    this.opened=true;this.modalEl.addClass("mg-modal");this.contentEl.empty();
    this.contentEl.createEl("h2",{text:tr("quickHeader")});
    const loading=this.contentEl.createEl("p",{text:tr("quickLoading")});
    try{
      const scope=this.initialScope;
      this.initialScope=null;
      const [current,choices]=await Promise.all([scope||this.plugin.activePaperContext(),this.plugin.paperChoices()]);
      if(!this.opened)return;
      const choice=choices.find(v=>v.id===current?.paper);
      if(!choice||scope&&!graphPreviewFresh(this.plugin,scope)){
        loading.textContent=tr(scope?"graphEntryChanged":"noPaperIds");return;
      }
      this.choices=choices;
      this.choice=scope?{...choice,sourcePath:scope.path}:choice;
      loading.remove();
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
    try{await showPaperGraph(this.app,body,ctx,"paper: "+choice.id+(scope==="cross"?"\nscope: cross":""),valid=>this.plugin.getLatestIndex(valid),settings);}
    catch(e){if(ctx.isCurrent())body.createEl("p",{text:tr("quickDisplayFail")+e.message,cls:"mg-warning"});}
  }
  onClose(){
    this.graphWindows?.delete(this);this.graphWindows=null;
    this.opened=false;this.rev++;this.clearGraphChild();this.contentEl.empty();
    if(this.plugin.quickGraph===this)this.plugin.quickGraph=null;
  }
}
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
// The same outline owns declarations and protects editor writes.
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
function graphAuthorOutline(text,preparedMarks=null){
  const rows=text.split(/\r?\n/),headings=[],fences=[],opaque=new Set(),math=new Map(),stack=[];
  const rangeScan=preparedMarks??(text.includes("math-range")?mgMarkRanges(rows,text.length):{ranges:[]});
  let endIndex=0;
  const rawBlock=MGIndex.graphRawBlock(),comments=MGIndex.graphComments();
  let front=false,frontEnd=-1,fence=null,bracket=false,mathMode=0,lastPlain=-2,plainStart=0;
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
    if(comments.active){comments.read(row);opaque.add(i);continue;}
    if(bracket){
      bracket=!row.includes("\\]");
      math.set(i,[[-1,bracket?Infinity:row.length]]);continue;
    }
    if(rawBlock(row)){opaque.add(i);mathMode=0;continue;}
    if(MGIndex.graphIndentedCode(row)||/^ {0,3}>/.test(row)){opaque.add(i);mathMode=0;continue;}
    if(match&&(match[1][0]!=="\x60"||!match[2].includes("\x60"))){
      mathMode=0;
      const owner=stack.at(-1);
      fence={start:i,end:null,char:match[1][0],len:match[1].length,tag:match[2].trim()};
      fences.push(fence);
      // Code examples never declare nodes.
      continue;
    }
    if(row.trimStart().startsWith("\\[")){
      bracket=!row.includes("\\]");mathMode=0;
      math.set(i,[[-1,bracket?Infinity:row.length]]);continue;
    }
    if(row.trimStart().startsWith("$$")){mathMode=0;readMath(row,i);continue;}
    while(rangeScan.ranges[endIndex]?.endLine+1<i)endIndex++;
    const range=rangeScan.ranges[endIndex];
    if(range&&range.endLine+1===i){
      const block={tag:TAG,start:i,end:i,range};
      fences.push(block);stack.at(-1)?.blocks.push(block);opaque.add(i);mathMode=0;endIndex++;continue;
    }
    const commentAt=comments.read(row);
    if(commentAt>=0){
      // A trailing author comment does not erase an ATX section boundary.
      opaque.add(i);mathMode=0;
      if(!/^ {0,3}#{1,6}[ \t]+/.test(row))continue;
    }
    const h=/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(row);
    const underline=/^ {0,3}(=+|-+)[ \t]*$/.exec(row),setext=Boolean(underline&&lastPlain===i-1);
    if(h||underline||!row.trim())mathMode=0;
    if(commentAt<0)readMath(row,i);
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
  return {rows,headings,fences,opaque,math,body,rangeScan,brokenFront:front&&frontEnd<0};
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
function graphAuthorSource(text,path,cursor,settings,op){
  const outline=graphAuthorOutline(text),{rows,headings}=outline;
  const {line,ch}=cursor,row=rows[line];
  if(outline.brokenFront||!Number.isInteger(line)||line<outline.body||!Number.isInteger(ch)||
    typeof row!=="string"||ch<0||ch>row.length||/^\s*<!--\s*math-range\s*:/.test(row))
    return {error:"authorUnsafeCursor"};
  const protectedRow=outline.opaque.has(line)||graphAuthorInFence(outline,line)||
    graphAuthorUnsafeInline(row,ch)||graphAuthorUnsafeMath(outline,line,ch);
  // A link under the caret must be real. Add Relationship, by contrast,
  // can record a graph-only edge inside a confirmed statement's bounds.
  if(protectedRow&&!op?.relationship)return {error:"authorUnsafeCursor"};
  const source=graphSourceAt(text,path,settings,outline,line,op);
  if(protectedRow&&!source.range)return {error:"authorUnsafeCursor"};
  return source;
}

// Positive proof for a plain-text insertion, not a general Markdown parser.
// The source is the captured editor text, not a possibly partial syntax tree.
// Reject the whole local block on an unrecognised structure, e.g. the end
// of a table with no outer pipes, a continuation or an incomplete inline.
function graphWikiSlot(source,{line,ch}){
  const {outline,range}=source,{rows,opaque,math}=outline,row=rows[line];
  if(!row?.trim()||row.length>16384||ch<row.search(/\S/)||ch>row.trimEnd().length||
     /[\uD800-\uDBFF]/.test(row[ch-1])&&/[\uDC00-\uDFFF]/.test(row[ch])||
     /[\p{M}\u200d]/u.test(row[ch])||row[ch-1]==="\u200d"||
     /^(?: {0,3})(?:[-+*>#]|\d+[.)])$/.test(row.slice(0,ch))||
     /[*_~]/.test(row[ch])||/[*_~]/.test(row[ch-1]))return false;
  const suffix=/(?:^|[ \t])\^[^\s]*[ \t]*$/.exec(row);
  if(suffix&&(ch>suffix.index||!row.slice(0,suffix.index).trim()))return false;
  // A bare email address, including mailto:, has no bracket delimiters.
  // Protect only the token containing the caret, not its whole sentence.
  if(row.includes("@")||/mailto:/i.test(row)){
    for(const word of row.matchAll(/\S+/g)){
      if(word.index<ch&&ch<word.index+word[0].length&&/@|mailto:/i.test(word[0]))return false;
    }
  }
  const local=range&&range.startLine<=line&&line<=range.endLine;
  const lo=local?range.startLine:outline.body,hi=local?range.endLine:rows.length-1;
  let from=line,to=line,budget=16384-row.length;
  while(from>lo&&rows[from-1].trim())if(line-from>=64||(budget-=rows[--from].length)<0)return false;
  while(to<hi&&rows[to+1].trim())if(to-from>=64||(budget-=rows[++to].length)<0)return false;
  if(outline.fences.some(f=>f.start<=to&&(f.end??rows.length)>=from)||
     outline.headings.some(h=>h.line<=to&&h.endHeading>=from))return false;
  const token=/!?(?:\[\[[^\[\]\\]+\]\]|\[[^\[\]\\]*\]\([^()\\]*\))|\x60[^\x60]+\x60|\$[^$]+\$|(?:(?:https?|ftp|file|obsidian):\/\/|www\.)[^\s]+/iy;
  let prose=false;
  for(let i=from;i<=to;i++){
    const text=rows[i];
    if(opaque.has(i)||graphUnsafeParagraphRow(text)||text.includes("$$")||
       /^(?: {0,3})(?:~~~|=+\s*$)/.test(text)||/[\r\0]|%%|<!--|-->/.test(text)||
       math.get(i)?.some(([a,b])=>a<0||b>text.length))return false;
    for(let at=0;at<text.length;){
      token.lastIndex=at;
      const leaf=token.exec(text);
      if(leaf){
        if(i===line&&(ch>at&&ch<token.lastIndex||leaf[0][0]==="!"&&(ch===at||ch===token.lastIndex)))return false;
        at=token.lastIndex;continue;
      }
      const c=text[at++];
      if(/[\[\]<>\\|\x60$]/.test(c))return false;
      if(i===line&&!/\s/.test(c))prose=true;
    }
  }
  return prose;
}
function graphAuthorAnchor(app,file,{place}){
  return graphVerifiedAnchor(app,file,place);
}
function graphAuthorWiki(app,sourcePath,target){
  const alias=target.anchor&&target.title&&!/[\[\]|\\\r\n]/.test(target.title)&&!graphHasControls(target.title)?"|"+target.title:"";
  const heading="#"+target.heading+alias;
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
    if(dest?.path===target.path&&app.vault.getAbstractFileByPath(target.path)===dest)return "[["+name+heading+"]]";
  }
  return "";
}
function graphAuthorField(source,kind,targetId){
  const {block,node}=source,line=block.start,record=block.range.data;
  const field=kind==="proof"?"depends_on":"related_to";
  const token=kind==="proof"?targetId:targetId+"@note";
  const text=MGIndex.packRangeEnd(node.id,{...record,[field]:[...(record[field]??[]),token]});
  return text?mgRecordEdit(line,source.outline.rows[line],text):null;
}
function graphAuthorChange(source,cursor,kind,targetId,wiki,app,sourceFile,targetFile){
  const proof=source.node.deps.includes(targetId),reference=source.node.related.some(r=>r.id===targetId);
  if(proof&&kind!=="proof"||reference&&kind==="proof")return {error:"authorOpposing"};
  if(proof||reference)return {error:"authorDuplicate"};
  const edit=graphAuthorField(source,kind,targetId);
  if(!edit)return {error:"markLimit"};
  const edits=[edit];
  if(wiki===null)return {edits};
  const {rows,opaque}=source.outline;
  const inner=wiki.slice(2,-2).split("|",1)[0],wanted=inner.slice(inner.indexOf("#"));
  const sameLink=raw=>{
    const key=raw.split("|",1)[0].trim();
    if(key===inner)return true;
    if(!app||!key.endsWith(wanted))return false;
    const ref=graphAuthorWikiDestination(app,sourceFile,key);
    return ref?.dest===targetFile&&ref.subpath===wanted;
  };
  let existing=false;
  // An existing link in a different result must not suppress this citation.
  const own=source.range&&source.range.startLine<=cursor.line&&cursor.line<=source.range.endLine;
  const first=own?source.range.startLine:cursor.line;
  const stop=own?source.range.endLine+1:cursor.line+1;
  for(let i=first;i<stop&&!existing;i++){
    if(opaque.has(i)||graphAuthorInFence(source.outline,i))continue;
    for(const m of rows[i].matchAll(/\[\[([^\]\n]+)\]\]/g)){
      if(sameLink(m[1])&&m.index> -1&&rows[i][m.index-1]!=="\\"&&rows[i][m.index-1]!=="!"&&
        !graphAuthorUnsafeInline(rows[i].slice(0,m.index),m.index)&&
        !graphAuthorUnsafeMath(source.outline,i,m.index)){existing=true;break;}
    }
  }
  if(!existing){
    const row=rows[cursor.line],suffix=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(suffix&&cursor.ch>suffix.index)return {error:"authorUnsafeCursor"};
    const prior=row[cursor.ch-1],next=row[cursor.ch];
    edits.push({from:cursor,text:(prior&&!/\s|[(（【「]/u.test(prior)?" ":"")+wiki+
      (next&&!/[\s.,!?;:）)\]】」。，！？；：]/u.test(next)?" ":"")});
  }
  edits.sort((a,b)=>a.from.line-b.from.line||a.from.ch-b.from.ch);
  return {edits,existing};
}
class GraphAuthorPicker extends GraphScopedPicker{
  constructor(plugin,key,items,label,choose){
    super(plugin);this.items=items;this.label=label;this.choose=choose;
    this.setPlaceholder(graphText(plugin.settings,key));
  }
  getItems(){return this.items;}
  getItemText(item){return this.label(item);}
  commitGraphChoice(item){const fn=this.choose;this.choose=null;fn?.(item);}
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
  if(capture.revision){
    const {file,revision,editor,path}=capture;
    const rows=capture.review.outline.rows;
    if(file.path!==path||app.vault.getAbstractFileByPath(path)!==file||leaf?.view?.file&&leaf.view.file!==file||
       file.stat?.mtime!==revision.mtime||file.stat?.size!==revision.size||file.stat?.ctime!==revision.ctime)return false;
    try{
      if(editor.getLine&&editor.getLine(capture.caret.line)!==rows[capture.caret.line]||
         editor.lineCount&&editor.lineCount()!==rows.length)return false;
    }catch{return false;}
  }
  return !plugin.graphCore?.disposed&&(capture.generation===undefined||plugin.generation===capture.generation)&&
    plugin.authorRequest===capture.request&&plugin.authorEpoch===capture.epoch&&leaf===capture.leaf&&leaf?.view?.editor===capture.editor&&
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
// An explicit cross-note link may require appending one native block ID. We
// never rewrite a second editor or rely on a cached disk image for that edit.
function graphTargetEditor(plugin,file,expected){
  const {workspace}=plugin.app;
  const tracked=plugin.graphRefresh?.witnesses?.has(file.path);
  if(typeof workspace.getLeavesOfType!=="function")return tracked?"busy":"unknown";
  // Leaf order is not meaningful. A deferred pane or unavailable editor can
  // prohibit an anchor write, but cannot hide a conflict in a different pane.
  let same=false,busy=false;
  try{
    for(const leaf of workspace.getLeavesOfType("markdown")){
      try{
        const view=leaf.view;
        const path=view?.file?.path??leaf.getViewState?.()?.state?.file;
        if(path!==file.path||view?.getMode?.()==="preview")continue;
        if(view?.file&&view.file!==file)return "changed";
        const value=view?.editor?.getValue?.();
        if(typeof value!=="string"){busy=true;continue;}
        if(value!==expected)return "changed";
        same=true;
      }catch{busy=true;}
    }
  }catch{return "busy";}
  return busy||tracked&&!same?"busy":same?"same":"closed";
}
function graphApplyLineEdits(text,changes){
  const rows=text.split(/\r?\n/),eol=text.includes("\r\n")?"\r\n":"\n";
  if(eol.length===2&&/(?:^|[^\r])\n/.test(text)||/\r(?!\n)/.test(text))return null;
  for(const {from,to=from,text:insert} of changes.slice().reverse()){
    if(from.line!==to.line||from.ch>to.ch||from.ch<0||to.ch>rows[from.line]?.length||/[\r\n]/.test(insert))return null;
    const row=rows[from.line];
    rows[from.line]=row.slice(0,from.ch)+insert+row.slice(to.ch);
  }
  return rows.join(eol);
}
// Use an ordinary, closed paragraph, never a display equation, block quote,
// list, heading, raw HTML, code or a range with a conflicting/damaged marker.
function graphPrepareNative(place,text,settings){
  const {range,outline,block,node}=place;
  if(!range||node.anchor||block.range.data.anchor||text.length>4000000||outline.rows.length>100000)return null;
  const {rows}=outline;
  let end=-1,closed=false;
  for(let i=range.startLine;i<=range.endLine;i++){
    const row=rows[i];
    if(/(?:^|[ \t])\^[^\s]*[ \t]*$/.test(row)&&!graphAuthorUnsafeMath(outline,i,row.lastIndexOf("^")))return null;
    if(!row.trim()){if(end!==-1)closed=true;continue;}
    if(closed)continue;
    if(graphUnsafeParagraphRow(row)||outline.opaque.has(i)||graphAuthorInFence(outline,i)||
       /^ {0,3}(?:\$\$|\\\[|\x60{3}|~{3}|[=-]+\s*$)/.test(row)||/<!--|%%/.test(row)||
       graphAuthorUnsafeInline(row,row.length)||graphAuthorUnsafeMath(outline,i,row.length))return null;
    end=i;
  }
  if(end===-1||!closed)return null;
  const ch=rows[end].trimEnd().length;
  if(!ch||rows[end][ch-1]==="\\"||graphAuthorUnsafeInline(rows[end],ch)||graphAuthorUnsafeMath(outline,end,ch))return null;
  // An independent nonce avoids making an existing, unresolved #^node-id
  // suddenly point at a different paragraph.
  const nonce=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
  let anchor="mg-"+nonce;
  if(!NATIVE_BLOCK_ID.test(anchor))return null;
  const taken=text.toLowerCase();
  if(taken.includes(anchor)){
    anchor+="-block";
    if(!NATIVE_BLOCK_ID.test(anchor)||taken.includes(anchor))return null;
  }
  const ending=MGIndex.packRangeEnd(node.id,{...block.range.data,anchor});
  if(!ending)return null;
  const edits=[{from:{line:end,ch},text:" ^"+anchor},mgRecordEdit(block.start,rows[block.start],ending)];
  if(text.length+anchor.length+2+ending.length-rows[block.start].length>4000000)return null;
  // The full note has already passed the authoring scan. Verify just the new
  // block with the same parser; no metadata-cache hit is possible before save.
  const start=range.startLine-1;
  const local=rows.slice(start,block.start+1);
  local[end-start]=rows[end].slice(0,ch)+" ^"+anchor+rows[end].slice(ch);
  local[local.length-1]=ending;
  const found=graphNodeLocation(local.join("\n"),{...node,anchor,heading:""},settings);
  if(!found?.range||found.span?.start!==end-start||found.range.startLine!==1||
     found.range.endLine!==range.endLine-start||found.node.title!==node.title)return null;
  return {anchor,edits};
}
function graphConfirmAuthoring(plugin,capture,target,file,old,graphOnly,external=null){
  const {proposal,planned,wiki}=external??{};
  const {app,settings}=plugin,{vault}=app,path=target.path,read=()=>vault.read(file);
  const notice=key=>graphAuthorNotice(plugin,key,{path});
  const valid=()=>graphAuthorStillCurrent(plugin,capture)&&plugin.settings===settings&&!plugin.settingsWrite&&
    settings.insertRelationshipWiki!==false&&file.path===path&&vault.getAbstractFileByPath(path)===file&&
    vault.getAbstractFileByPath(capture.path)===capture.file;
  const stamp=()=>({generation:plugin.generation,mtime:file.stat?.mtime,size:file.stat?.size,ctime:file.stat?.ctime});
  const steady=s=>plugin.generation===s.generation&&file.stat?.mtime===s.mtime&&
    file.stat?.size===s.size&&file.stat?.ctime===s.ctime;
  const before=stamp(),unchanged=()=>steady(before)&&valid();
  const closed=()=>graphTargetEditor(plugin,file,old)==="closed";
  const resolves=()=>graphAuthorWiki(app,capture.path,{...target,anchor:proposal.anchor,heading:"^"+proposal.anchor})===wiki;
  const only=async()=>{
    if(!unchanged())return notice("authorChanged");
    if(file!==capture.file){
      if(typeof vault.read!=="function"||await read()!==old||!unchanged())return notice("authorChanged");
      if(graphTargetEditor(plugin,file,old)==="changed")return notice("authorTargetDirty");
    }
    graphAuthorWrite(plugin,capture.editor,graphOnly.edits);
    notice("authorMetadataOnly");
  };
  async function choose(mode){
    if(!unchanged())return notice("authorChanged");
    if(mode==="relation")return only();
    if(mode!=="anchor"||!external)return;
    if(!closed()||!resolves())return only();
    const ticket={file,generation:capture.generation,approved:false};
    plugin.nativeTargetWrite=ticket;
    let written=false;
    try{
      await vault.process(file,data=>{
        // Throwing is intentional: returning even the same string could write
        // over a concurrent edit. This callback must remain synchronous.
        if(data!==old||!unchanged()||!closed()||!resolves()||plugin.nativeTargetWrite!==ticket||ticket.approved)
          throw Error("Native block precondition changed");
        ticket.approved=true;
        return proposal.next;
      });
      written=true;
      // A notification while read() is pending can concern a *later* edit,
      // not necessarily this write. Discard that read even for the same file.
      let reading=stamp(),current=await read();
      if(!steady(reading)&&plugin.generation===ticket.generation){
        reading=stamp();current=await read();
      }
      if(!ticket.approved||!steady(reading)||current!==proposal.next||!closed()||!resolves())
        return notice("authorPartial");
      // Only the exact target modify notification may advance the ticket.
      if(ticket.generation!==capture.generation)capture.generation=ticket.generation;
      if(!valid())return notice("authorPartial");
      graphAuthorWrite(plugin,capture.editor,planned.edits);
      notice("authorAcrossDone");
    }catch{
      // No blind rollback: another note may already use this target, or it
      // may have changed since process(). Never remove a user's new content.
      if(written||ticket.approved)return notice("authorPartial");
      let safe=false;
      try{safe=unchanged()&&await read()===old&&unchanged();}catch{}
      if(!safe)return notice("authorChanged");
      if(graphTargetEditor(plugin,file,old)==="changed")return notice("authorTargetDirty");
      graphAuthorWrite(plugin,capture.editor,graphOnly.edits);
      notice("authorUnlinked");
    }finally{if(plugin.nativeTargetWrite===ticket)plugin.nativeTargetWrite=null;}
  }
  const picker=new GraphAuthorPicker(plugin,external?"authorAcrossTitle":"authorProtectedSlot",
    external?["relation","anchor"]:["cancel","relation"],
    mode=>graphText(settings,external?(mode==="anchor"?"authorAcrossAdd":"authorAcrossOnly"):
      (mode==="cancel"?"templateCancel":"authorGraphOnlyChoice"),{path}),
    mode=>{if(mode!=="cancel")void choose(mode).catch(()=>notice("authorFailedSafe"));});
  if(external)picker.setPlaceholder(graphText(settings,"authorAcrossWarning",{path}));
  picker.open();
}
async function finishGraphAuthoring(plugin,capture,kind,chosen){
  const {app}=plugin,{vault}=app;
  const notice=key=>graphAuthorNotice(plugin,key);
  if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
  const index=await plugin.getIndex(),sourceNode=index.nodes.get(capture.source.node.id),target=index.nodes.get(chosen.id);
  if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
  if(index.duplicates.has(capture.source.node.id)||sourceNode&&sourceNode.path!==capture.path)return notice("authorAmbiguous");
  if(!target||target.id===capture.source.node.id||target.path!==chosen.path||
     target.heading!==chosen.heading||target.anchor!==chosen.anchor)return notice("authorTargetChanged");
  const file=vault.getAbstractFileByPath(target.path),same=target.path===capture.path;
  if(!file||file.extension!=="md")return notice("authorTargetChanged");
  const mtime=file.stat?.mtime,size=file.stat?.size,generation=plugin.generation;
  const targetText=same?capture.text:await (vault.read?.(file)??vault.cachedRead(file));
  const sourceFile=vault.getAbstractFileByPath(capture.path);
  if(!graphAuthorStillCurrent(plugin,capture)||!sourceFile||sourceFile!==capture.file||generation!==plugin.generation||
    !graphSourceEligible(plugin,sourceFile,index,capture.source)||!["proof","note"].includes(kind))return notice('authorChanged');
  const matched=vault.getAbstractFileByPath(target.path)===file&&file.path===target.path&&file.stat?.mtime===mtime&&
    file.stat?.size===size&&graphAuthorTarget(targetText,target.path,target,plugin.settings,same?capture.review:null);
  if(!matched?.place?.range)return notice("authorTargetChanged");
  const live=matched.place.node;
  if(live.related.some(r=>r.id===capture.source.node.id))return notice(kind==="proof"?"authorOpposing":"authorDuplicate");
  if(kind==="note"&&live.deps.includes(capture.source.node.id))return notice("authorOpposing");
  if(plugin.settingsWrite)return notice("authorSettingsBusy");
  const change=wiki=>graphAuthorChange(capture.source,capture.caret,kind,target.id,wiki,app,sourceFile,file);
  const graphOnly=change(null);
  if(graphOnly.error)return notice(graphOnly.error);
  const commit=(plan,key)=>{
    if(!graphAuthorStillCurrent(plugin,capture))return notice("authorChanged");
    graphAuthorWrite(plugin,capture.editor,plan.edits);
    notice(key);
  };
  // Even a graph-only edge cannot name a result that a live editor removed.
  const state=same?"local":graphTargetEditor(plugin,file,targetText);
  if(state==="changed")return notice("authorTargetDirty");
  if(plugin.settings.insertRelationshipWiki===false)return commit(graphOnly,"authorMetadataOnly");
  // Check before even proposing an anchor. Confirmation can only record
  // the edge, never reinterpret a protected position or move the cursor.
  if(!graphWikiSlot(capture.source,capture.caret))
    return graphConfirmAuthoring(plugin,capture,target,file,targetText,graphOnly);
  if(state==="busy"||!same&&!target.anchor&&state!=="closed")return commit(graphOnly,"authorUnlinked");
  const native=graphAuthorAnchor(app,file,matched);
  const proposal=!target.anchor&&graphPrepareNative(matched.place,targetText,plugin.settings);
  const anchor=native||(proposal?"^"+proposal.anchor:"");
  if(!anchor)return commit(graphOnly,"authorUnlinked");
  const wiki=graphAuthorWiki(app,capture.path,{...live,anchor:anchor.slice(1),heading:anchor});
  if(!wiki)return commit(graphOnly,"authorUnlinked");
  const planned=change(wiki);
  if(planned.error)return notice(planned.error);
  if(!proposal)return commit(planned,planned.existing?"authorEdgeOnly":"authorDone");
  if(planned.existing)return commit(graphOnly,"authorUnlinked");
  if(same){
    planned.edits.push(...proposal.edits);
    planned.edits.sort((a,b)=>a.from.line-b.from.line||a.from.ch-b.from.ch);
    return commit(planned,"authorDone");
  }
  if(typeof vault.process!=="function"||typeof vault.read!=="function"||state!=="closed")
    return commit(graphOnly,"authorUnlinked");
  proposal.next=graphApplyLineEdits(targetText,proposal.edits);
  if(!proposal.next)return commit(graphOnly,"authorUnlinked");
  graphConfirmAuthoring(plugin,capture,target,file,targetText,graphOnly,{proposal,planned,wiki});
}
// Strict authoring and navigation, invoked by an explicit action, never on keypress.
// All coordinates are ephemeral, zero-based and derived from the exact same note.
// The saved graph still has one ID and one set of depends_on edges per result.
function graphLocations(text,path,settings,outline=graphAuthorOutline(text)){
  const anchors=new Map(),declared=new Map(),parsed=scan(text,path,settings,anchors,outline,declared);
  const marked=new Set(),present=new Map(),conflict=new Set(),byBlock=new Map();
  const {rows,headings}=outline,markers=[];
  const review={rows,rangeScan:outline.rangeScan,lookupOnly:true,onMarker(id,line){marked.add(id);markers.push(line);}};
  const {ranges}=MGIndex.graphFileContext(text,path,parsed,review);
  for(const n of parsed.nodes)present.set(n.id,n);
  const seen=new Set();
  for(const n of declared.values()){
    if(seen.has(n.id))conflict.add(n.id);
    seen.add(n.id);
  }
  // Bind each metadata fence to the same ID returned by the original scanner.
  // Do not infer ownership by order. A heading only supplies a picker scope.
  let h=0,section=null,barrier=outline.body-1,broken=outline.brokenFront||review.limited;
  const locations=new Map();
  for(const block of outline.fences){
    if(block.tag!==TAG)continue;
    while(h<headings.length&&headings[h].line<block.start){
      section=headings[h++];barrier=Math.max(barrier,section.endHeading);
    }
    const lower=barrier;barrier=block.end??rows.length;
    if(block.end===null){broken=true;break;}
    const node=declared.get(block.start);
    if(!node||conflict.has(node.id)||present.get(node.id)!==node)continue;
    const id=node.id,range=ranges.get(id),span=anchors.get(id);
    if(marked.has(id)&&!range)continue;
    if(!range||span&&span.end!==block.start)continue;
    if(range&&(range.startLine<=lower||range.endLine>=block.start||
        span&&(span.start<range.startLine||span.start>range.endLine)))continue;
    const place={node,outline,section,block,range,span,lower};
    locations.set(id,place);byBlock.set(block,place);
  }
  if(broken){locations.clear();byBlock.clear();}
  return {outline,parsed,locations,byBlock,markers,ranges};
}
function graphRangeLocation(info,n){
  if(info.parsed.errors.length)return null;
  const loc=info.locations.get(n.id);
  if(!loc||n.path!==loc.node.path||
      n.heading!=null&&n.heading!==loc.node.heading)return null;
  return loc.range?loc:null;
}
function graphLocationFor(info,n){
  const place=graphRangeLocation(info,n);
  return place&&n.anchor===place.node.anchor?place:null;
}
function graphBlockValid(meta,place,block=meta?.blocks?.[place?.node.anchor]){
  const id=place?.node.anchor;
  if(!id||!place.span||!Object.hasOwn(meta?.blocks||{},id)||block?.id!==id)return false;
  const start=block.position?.start?.line,end=block.position?.end?.line;
  return Number.isSafeInteger(start)&&start>place.lower&&start<=place.span.start&&end===place.span.start&&
    (!place.range||start>=place.range.startLine&&end<=place.range.endLine);
}
function graphNodeLocation(text,n,settings){
  return graphLocationFor(graphLocations(text,n.path,settings),n);
}
function graphLocationBody(text,n,prepared=null){
  const place=graphRangeLocation(prepared||graphLocations(text,n.path),n);
  if(!place)return null;
  const {span,range,outline}=place;
  const start=range?.startLine??span.start,stop=range?range.endLine+1:span.end;
  const body=outline.rows.slice(start,stop);
  if(span)body[span.start-start]=body[span.start-start].replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"");
  return body.join("\n").trim();
}
function graphSourceAt(text,path,settings,outline,line,op){
  const info=graphLocations(text,path,settings,outline);
  if(info.parsed.errors.length)return {error:"authorMalformed"};
  if(op)op.review=info;
  const active=[...info.ranges].find(([,v])=>v.startLine<=line&&line<=v.endLine);
  if(active){
    const exact=info.locations.get(active[0]);
    return exact?.range?exact:{error:"authorRangeInvalid"};
  }
  let section=null;
  for(const heading of outline.headings){if(heading.line>line)break;section=heading;}
  if(section&&line<=section.endHeading)return {error:"authorUnsafeCursor"};
  while(section&&!section.setext&&!section.blocks.length)section=section.parent;
  const blocks=section?.blocks??outline.fences.filter(f=>f.tag===TAG&&f.start<(outline.headings[0]?.line??outline.rows.length));
  if(!blocks.length)return {error:"authorNoNode"};
  const choices=blocks.map(b=>info.byBlock.get(b)).filter(Boolean);
  if(!choices.length)return {error:"authorRangeInvalid"};
  // Outside all boxes the text may be a separate proof, an example or unrelated
  // discussion. No silent fallback even if the list contains just one result.
  const eligible=choices.filter(c=>c.range);
  return eligible.length?{error:"authorChooseSource",choices:eligible}:{error:"authorAmbiguous"};
}
function graphAuthorTarget(text,path,target,settings,review){
  if(path!==target.path)return null;
  // Matching a previous picker snapshot is not a native locator check.
  // A changed declaration requires a fresh selection, even for a graph-only edit.
  const place=review?graphLocationFor(review,target):graphNodeLocation(text,target,settings);
  if(!place)return null;
  return {heading:place.section,headings:place.outline.headings,place};
}
function graphAuthorWikiNode(app,file,text,subpath,settings,review){
  const info=review||graphLocations(text,file.path,settings),{parsed,outline}=info;
  const meta=app.metadataCache?.getFileCache?.(file);
  if(parsed.errors.length)return null;
  const checked=loc=>graphBlockValid(meta,loc)?loc.node:null;
  if(!subpath){
    if(parsed.nodes.length!==1)return null;
    const only=parsed.nodes[0];
    return graphRangeLocation(info,only)?.node??null;
  }
  if(!meta||typeof resolveSubpath!=="function")return null;
  if(subpath.startsWith("#^")){
    const id=subpath.slice(2);
    if(!NATIVE_BLOCK_ID.test(id)||!MGChapters.chapterBlockValid(meta.blocks?.[id],id))return null;
  }
  const result=resolveSubpath(meta,subpath);
  if(result?.type==="block"){
    const id=result.block?.id;
    if(!NATIVE_BLOCK_ID.test(id||"")||subpath!=="#^"+id)return null;
    const node=parsed.nodes.find(n=>n.anchor===id);
    const loc=node&&graphLocationFor(info,node);
    return graphBlockValid(meta,loc,result.block)?checked(loc):null;
  }
  if(result?.type!=="heading"||subpath.startsWith("#^"))return null;
  const h=result.current,head=outline.headings.find(v=>v.line===h?.position?.start?.line);
  if(!head||head.setext||head.blocks.length!==1||typeof h.heading!=="string"||
     graphAuthorHeadingMatches(outline,head.name).length!==1||
     graphLauncherHeadingKey(head.name)!==graphLauncherHeadingKey(h.heading)||
     graphLauncherHeadingKey(subpath.slice(1).split("#").at(-1))!==graphLauncherHeadingKey(h.heading))return null;
  // A heading link includes its subsections. Do not silently promote a
  // heading with multiple results, even when only one is directly below it.
  if(outline.fences.some(f=>f.tag===TAG&&f!==head.blocks[0]&&f.start>head.line&&f.start<head.stop))return null;
  const loc=info.byBlock.get(head.blocks[0]);
  return loc?.range&&loc.node.heading===head.name?loc.node:null;
}
function graphSourceEligible(plugin,file,index,loc){
  const n=loc?.node;
  if(!n||index.duplicates.has(n.id)||plugin.snapshotGeneration!=null&&plugin.snapshotGeneration!==plugin.generation)return false;
  const old=index.nodes.get(n.id);
  if(old&&(old.path!==file.path||old.heading!==n.heading))return false;
  return !!old&&!!loc.range;
}
function graphSourcePicker(plugin,capture,index,source,exclude,proceed){
  const file=capture.file;
  // A source is the verified range around the citation (or the user's
  // explicit choice), never a native locator on an unrelated paragraph.
  const eligible=loc=>loc.node.id!==exclude&&graphSourceEligible(plugin,file,index,loc);
  const valid=()=>graphAuthorStillCurrent(plugin,capture)&&
    plugin.app.vault.getAbstractFileByPath(capture.path)===file;
  const select=loc=>{
    if(!valid())return graphAuthorNotice(plugin,"authorChanged");
    if(!eligible(loc))return graphAuthorNotice(plugin,"authorRangeInvalid");
    capture.source=loc;return proceed(loc);
  };
  if(!source.choices)return select(source);
  const choices=source.choices.filter(eligible);
  if(!choices.length)return graphAuthorNotice(plugin,"authorRangeInvalid");
  new GraphAuthorPicker(plugin,"authorChooseSource",choices,
    loc=>loc.node.title+" · "+loc.node.id,
    loc=>{if(choices.includes(loc))select(loc);}).open();
}
function graphVerifiedAnchor(app,file,place){
  const meta=app.metadataCache?.getFileCache?.(file);
  return graphBlockValid(meta,place)?"^"+place.node.anchor:"";
}
// Only a native link uses a native anchor. A graph action opens a verified
// TFile and then scrolls to the selected canonical range in the existing mode.
function mgReaderFirst(rows,range){
  let line=range.startLine;
  while(line<=range.endLine&&!rows[line].trim())line++;
  return line<=range.endLine?line:null;
}
async function openOverviewSource(app,n,tr,isCurrent,request=null){
  if(!isCurrent())return false;
  const {vault,workspace:ws}=app;
  if(n.neighborhoodSource||!n.id&&!n.anchor&&!n.heading){
    await ws.openLinkText(n.path+(n.subpath||""),n.path,true);return true;
  }
  const {path,id}=n, file=vault.getAbstractFileByPath(path);
  if(file?.extension?.toLowerCase()!=="md"||file.path!==path)throw Error(tr("readerFileGone"));
  const mtime=file.stat?.mtime,size=file.stat?.size,origin=ws.activeLeaf;
  const live=()=>isCurrent()&&file.path===path&&file.stat?.mtime===mtime&&file.stat?.size===size&&
    vault.getAbstractFileByPath(path)===file;
  const ready=()=>live()&&ws.activeLeaf===origin&&(!request||request.ready());
  if(!ready())return false;
  const text=await (vault.read?.(file)??vault.cachedRead(file));
  if(!ready())return false;
  let line;
  const memo=request?.reader.locationMemo;
  if(memo){
    if(memo.path!==path||memo.text!==text)throw Error(tr("readerChanged"));
    line=memo.byId.get(id)?.line;
  }else{
    const info=graphLocations(text,path),place=graphRangeLocation(info,n);
    if(place)line=mgReaderFirst(info.outline.rows,place.range);
  }
  if(!Number.isInteger(line))throw Error(tr("readerChanged"));
  // Do not scroll a dirty editor according to the older on-disk layout.
  // CM normalizes Windows line endings. Accept that equivalence only here:
  // the authoring guards still compare exact bytes before any write.
  let lf;
  const normalized=()=>lf??=text.replace(/\r\n/g,"\n");
  if(graphTargetEditor({app},file,text)==="changed"&&
     (!text.includes("\r\n")||graphTargetEditor({app},file,normalized())!=="same"))throw Error(tr("readerChanged"));
  if(!ready())return false;
  const reused=origin?.view?.file===file&&origin.view?.getMode&&!origin.isDeferred?origin:
    ws.getLeavesOfType?.("markdown")?.find(l=>l.view?.file===file&&!l.isDeferred);
  if(!ready())return false;
  const leaf=reused||ws.getLeaf("tab");
  if(!live()||!leaf||!reused&&leaf===origin)return false;
  if(!reused)await leaf.openFile(file,{active:true});
  else if(leaf!==origin){
    if(ws.revealLeaf)await ws.revealLeaf(leaf);
    else ws.setActiveLeaf(leaf,{focus:true});
  }
  if(!live())return false;
  if(request&&!request.focused())return false;
  if(ws.activeLeaf===origin&&origin!==leaf)ws.setActiveLeaf?.(leaf,{focus:true});
  if(!live()||ws.activeLeaf&&ws.activeLeaf!==leaf)return false;
  const view=leaf.view;
  if(view?.file&&view.file!==file)return false;
  if(view?.file===file){
    const mode=view.getMode?.();
    const value=mode==="source"?view.editor?.getValue?.():null;
    if(mode==="source"&&view.editor?.scrollIntoView&&(value===text||value===normalized())){
      const pos={line,ch:0};
      view.editor.scrollIntoView({from:pos,to:pos},true);
      return true;
    }
    if(mode==="preview"&&mgReaderHosts.get(app)?.rangeFrames?.reveal?.(view.containerEl,path,id,text,line))return true;
  }
  if(live())new Notice(tr("readerFileOnly"));
  return true;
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
  const op={},source=graphAuthorSource(text,file.path,{line:caret.line,ch:ref.from},plugin.settings,op);
  if(source.error&&!source.choices)return notice(source.error==="authorUnsafeCursor"?"authorWikiUnsafe":source.error);
  const target=graphAuthorWikiDestination(app,file,ref.link);
  if(!target)return notice("authorWikiTarget");
  const {dest,subpath}=target,path=dest.path,mtime=dest.stat?.mtime,size=dest.stat?.size,generation=plugin.generation;
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,file,path:file.path,text,caret,source,generation};
  plugin.authorRequest=capture.request;
  const current=()=>graphAuthorStillCurrent(plugin,capture)&&dest.path===path&&dest.stat?.mtime===mtime&&
    dest.stat?.size===size&&app.vault.getAbstractFileByPath(path)===dest;
  const index=await plugin.getIndex();
  if(!current())return notice("authorChanged");
  const targetText=path===file.path?text:await (app.vault.read?.(dest)??app.vault.cachedRead(dest));
  if(!current())return notice("authorChanged");
  const changed=()=>path!==file.path&&graphTargetEditor(plugin,dest,targetText)==="changed";
  if(changed())return notice("authorTargetDirty");
  const review=path===file.path?op.review:graphLocations(targetText,path,plugin.settings);
  function verify(){
    const now=graphAuthorCachedWiki(app,file,text,caret);
    const resolved=now&&graphAuthorWikiDestination(app,file,now.link);
    if(!now||now.raw!==ref.raw||now.from!==ref.from||resolved?.dest!==dest||resolved.subpath!==subpath)return null;
    const chosen=graphAuthorWikiNode(app,dest,targetText,subpath,plugin.settings,review),indexed=chosen&&index.nodes.get(chosen.id);
    return indexed&&!index.duplicates.has(chosen.id)&&indexed.path===path&&indexed.heading===chosen.heading&&
      (!subpath.startsWith("#^")||indexed.anchor===chosen.anchor)?chosen:null;
  }
  const chosen=verify();
  if(!chosen||chosen.id===source.node?.id)return notice("authorWikiTarget");
  return graphSourcePicker(plugin,capture,index,source,chosen.id,loc=>{
    if(!current()||source.choices&&(changed()||verify()?.id!==chosen.id))return notice("authorChanged");
    if(loc.node.related.some(r=>r.id===chosen.id)||chosen.related.some(r=>r.id===loc.node.id))return notice("authorOpposing");
    if(loc.node.deps.includes(chosen.id))return notice("authorDuplicate");
    const edit=graphAuthorField(loc,"proof",chosen.id);
    if(!edit)return notice("markLimit");
    graphAuthorWrite(plugin,editor,[edit]);
    notice("authorEdgeOnly");
  });
}
async function openGraphAuthoring(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||typeof editor.transaction!=="function"){
    graphAuthorNotice(plugin,"authorEditNote");return;
  }
  const caret=graphAuthorCaret(editor);
  if(!caret){graphAuthorNotice(plugin,"authorSelection");return;}
  const op={relationship:true},text=editor.getValue(),source=graphAuthorSource(text,file.path,caret,plugin.settings,op);
  if(source.error&&!source.choices)return graphAuthorNotice(plugin,source.error);
  const revision={mtime:file.stat?.mtime,ctime:file.stat?.ctime,size:file.stat?.size};
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,file,path:file.path,text,caret,source,review:op.review,revision,generation:plugin.generation};
  plugin.authorRequest=capture.request;
  const index=await plugin.getIndex();
  if(!graphAuthorStillCurrent(plugin,capture))return graphAuthorNotice(plugin,"authorChanged");
  return graphSourcePicker(plugin,capture,index,source,null,loc=>{
    const targets=[...index.nodes.values()].filter(n=>n.id!==loc.node.id);
    if(!targets.length)return graphAuthorNotice(plugin,"authorNoTargets");
    const failure=e=>graphAuthorNotice(plugin,"authorFailed",{message:e?.message??String(e)});
    new GraphAuthorPicker(plugin,"authorChooseKind",["proof","note"],kind=>graphText(plugin.settings,kind==="proof"?"authorDependency":"authorReference"),kind=>{
      if(!graphAuthorStillCurrent(plugin,capture))return graphAuthorNotice(plugin,"authorChanged");
      new GraphAuthorPicker(plugin,"authorChooseTarget",targets,n=>
        (n.title===n.heading?graphHeadingDisplay(n.title):n.title)+" · "+n.id+" · "+n.path,target=>{
        void finishGraphAuthoring(plugin,capture,kind,target).catch(failure);
      }).open();
    }).open();
  });
}
function graphAuthorWrite(plugin,editor,changes){
  const origin="math-dependency-relationship";
  if(plugin.mgGraphTransaction)return plugin.mgGraphTransaction(editor,{changes},origin);
  editor.transaction({changes},origin);
}
// Capture scalar identities only. A menu or picker must not keep an editor,
// leaf or full index alive; a same-path replacement is a different document.
const graphEntryTokens=new WeakMap();
function graphEntryToken(object){
  if(!object)return null;
  if(!graphEntryTokens.has(object))graphEntryTokens.set(object,Symbol());
  return graphEntryTokens.get(object);
}
function graphEntryScope(plugin,file){
  const ws=plugin.app.workspace;
  return {path:file.path,fileKey:graphEntryToken(file),leafKey:graphEntryToken(ws.activeLeaf),
    viewKey:graphEntryToken(ws.activeLeaf?.view),activeKey:graphEntryToken(ws.activeEditor?.editor),
    leafEditorKey:graphEntryToken(ws.activeLeaf?.view?.editor),
    windowKey:graphEntryToken(plugin.graphWindows),epoch:plugin.authorEpoch,generation:plugin.generation,
    mtime:file.stat?.mtime,size:file.stat?.size};
}
function graphEntryCurrent(plugin,scope){
  const ws=plugin.app.workspace,file=ws.getActiveFile();
  return !!file&&file.path===scope.path&&file===plugin.app.vault.getAbstractFileByPath(scope.path)&&
    graphEntryToken(file)===scope.fileKey&&graphEntryToken(ws.activeLeaf)===scope.leafKey&&
    graphEntryToken(ws.activeLeaf?.view)===scope.viewKey&&graphEntryToken(ws.activeEditor?.editor)===scope.activeKey&&
    graphEntryToken(ws.activeLeaf?.view?.editor)===scope.leafEditorKey&&
    graphEntryToken(plugin.graphWindows)===scope.windowKey&&scope.epoch===plugin.authorEpoch&&
    scope.generation===plugin.generation&&scope.mtime===file.stat?.mtime&&scope.size===file.stat?.size;
}
function graphEntryCaret(editor){
  if(!editor)return null;
  const list=editor.listSelections?.();
  if(list&&(list.length!==1||list[0].anchor.line!==list[0].head.line||
      list[0].anchor.ch!==list[0].head.ch))return null;
  if(!list&&editor.somethingSelected?.())return null;
  const pos=editor.getCursor?.()??list?.[0]?.head;
  if(!Number.isSafeInteger(pos?.line)||pos.line<0||!Number.isSafeInteger(pos.ch)||pos.ch<0)return null;
  if(list&&(list[0].head.line!==pos.line||list[0].head.ch!==pos.ch))return null;
  return {line:pos.line,ch:pos.ch,editorKey:graphEntryToken(editor)};
}
function graphLaunchSpot(local,ranges,line){
  if(!local||!ranges?.size||!Number.isSafeInteger(line))return null;
  let found=null;
  for(const node of local){
    const r=ranges.get(node.id);
    if(!r||line<r.startLine||line>r.endLine)continue;
    if(found)return null;
    found=node;
  }
  return found;
}
function graphEntryEditor(plugin,scope){
  if(!graphEntryCurrent(plugin,scope))return null;
  const ws=plugin.app.workspace,view=ws.activeLeaf?.view,owner=ws.activeEditor||view;
  if(owner?.file!==ws.getActiveFile()||view?.getMode?.()==="preview"||
     view?.editor&&view.editor!==owner.editor)return null;
  const caret=graphEntryCaret(owner.editor);
  return caret&&caret.editorKey===scope.editorKey&&caret.line===scope.line&&caret.ch===scope.ch?owner.editor:null;
}
// Compare the local declarations, not only the selected result. A change in B
// can alter A's incoming/outgoing graph even if A's own record is identical.
function graphEntryMatches(plugin,path,parsed){
  const saved=plugin.cache.get(path)?.parsed;
  return !!saved&&parsed.nodes.length===saved.nodes.length&&
    parsed.nodes.every((node,i)=>plugin.graphCore.sameNode(saved.nodes[i],node));
}
function graphLaunchVerify(plugin,file,index,action){
  const editor=graphEntryEditor(plugin,action);
  if(!editor?.getValue||action.path!==file.path)return null;
  // The only full-text read is on explicit invocation. Require a unique live
  // v1 range and a matching canonical node. A heading is never a fallback.
  const info=graphLocations(editor.getValue(),file.path,plugin.settings);
  if(!graphEntryMatches(plugin,file.path,info.parsed))return null;
  const here=graphLaunchSpot(info.parsed.nodes,info.ranges,action.line);
  if(!here||action.id&&action.id!==here.id)return null;
  const node=index.nodes.get(here.id);
  if(!node||node.path!==file.path||index.duplicates.has(here.id)||!plugin.graphCore.sameNode(node,here))return null;
  const place=graphLocationFor(info,node);
  return place?.range?node:null;
}
function graphPreviewFresh(plugin,scope){
  if(!graphEntryCurrent(plugin,scope)||plugin.snapshotGeneration!==plugin.generation)return false;
  const entry=plugin.cache.get(scope.path);
  return entry?.mtime===scope.mtime&&entry?.size===scope.size;
}
// Only a deliberate click can consult the index. A hot Reading mirror can
// already contain new edges while the saved node still has the same ID.
async function graphDependencyIndex(plugin,scope,current,hotSource=null){
  const index=current()?await plugin.getLatestIndex(current):null;
  if(!index||index!==plugin.snapshot||!current()||!graphPreviewFresh(plugin,scope))return null;
  const {path}=scope,witnesses=plugin.graphRefresh.witnesses;
  if(witnesses.sourceConfirmed(path,plugin.cache.get(path),hotSource))return index;
  const saved=await plugin.app.vault.cachedRead(plugin.app.workspace.getActiveFile());
  if(!current()||index!==plugin.snapshot||!graphPreviewFresh(plugin,scope))return null;
  if(typeof saved!=="string"||hotSource!==null&&saved!==hotSource||!witnesses.matchesSaved(path,saved))
    throw Error(graphText(plugin.settings,"dependencySaveFirst"));
  return index;
}
function graphPreviewPick(plugin,scope,n){
  if(!plugin.graphWindows)return;
  const current=plugin.snapshot?.nodes.get(n.id);
  if(!graphPreviewFresh(plugin,scope)||!current||current.path!==scope.path||plugin.snapshot.duplicates.has(n.id)||
     current.anchor!==n.anchor||current.title!==n.title){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  plugin.graphWindows.node(n.id,scope.dependencies?"before":"all");
}
async function graphPreviewHere(plugin,dependencyScope=null){
  const {workspace}=plugin.app,file=workspace.getActiveFile();
  if(file?.extension!=="md"){new Notice(graphText(plugin.settings,"openNoteFirst"));return;}
  const scope=dependencyScope?{...dependencyScope,dependencies:true}:graphEntryScope(plugin,file);
  const valid=()=>graphEntryCurrent(plugin,scope);
  const index=dependencyScope?await graphDependencyIndex(plugin,scope,valid):await plugin.getLatestIndex(valid);
  if(!plugin.graphWindows||graphEntryToken(plugin.graphWindows)!==scope.windowKey)return;
  if(!index||index!==plugin.snapshot||!valid()||plugin.snapshotGeneration!==plugin.generation){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  const view=workspace.activeLeaf?.view,owner=workspace.activeEditor||view;
  // Preview is explicit. Inspect only the current editor once; a pending edit
  // or an unsaved whole-note replacement must not preview a stale graph.
  if(owner?.file===file&&view?.getMode?.()!=="preview"&&owner.editor?.getValue&&
     !graphEntryMatches(plugin,scope.path,scan(owner.editor.getValue(),scope.path,plugin.settings))){
    new Notice(graphText(plugin.settings,"graphEntryChanged"));return;
  }
  const here=[];
  for(const n of plugin.cache.get(scope.path)?.parsed?.nodes||[]){
    const current=index.nodes.get(n.id);
    if(current?.path===scope.path&&!index.duplicates.has(n.id))here.push(current);
  }
  if(!here.length){new Notice(graphText(plugin.settings,"graphPreviewEmpty"));return;}
  if(!graphPreviewFresh(plugin,scope)){new Notice(graphText(plugin.settings,"graphEntryChanged"));return;}
  if(!scope.dependencies&&here[0].paper){plugin.openQuickGraph({...scope,paper:here[0].paper});return;}
  if(here.length===1){graphPreviewPick(plugin,scope,here[0]);return;}
  new GraphNodePreviewPicker(plugin,here,scope).open();
}

function graphLaunchStable(plugin,editor,path,entry,hint){
  // While unconfirmed structural edits are in flight a stale line can still
  // belong to a valid sibling in the saved note. Do not label it as that ID.
  if(plugin.graphRefresh?.witnesses?.stable?.(path,entry))return true;
  const r=entry?.parsed?.ranges?.get(hint.id);
  if(!r||!editor?.getLine)return false;
  try{
    return editor.getLine(r.startLine-1)?.trim()==="<!-- math-range:start "+hint.id+" -->"&&
           MGIndex.readRangeEnd(editor.getLine(r.endLine+1))?.id===hint.id;
  }catch{return false;}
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
  return new Map([...custom,...builtIn].map(key=>[key,{...nodeKindInfo(key,settings)}]));
}
// Named snippets are ordinary Markdown, not a scripting language. Keep only
// bounded, named user records on disk. Never cache a parsed document or snippet
// on the typing path. Validate content on explicit save and insertion.
function graphTemplateRecords(values){
  const out=[],seen=new Set();
  if(!Array.isArray(values))return out;
  for(const v of values){
    const name=graphLabel(v?.name),key=name.toLowerCase();
    if(!name||seen.has(key)||typeof v.kind!=="string"||!GRAPH_KIND_KEY.test(v.kind)||
        typeof v.body!=="string"||!v.body.trim()||v.body.length>4096||
        v.after!=null&&(typeof v.after!=="string"||v.after.length>2048))continue;
    out.push({name,kind:v.kind,body:v.body,after:v.after??""});seen.add(key);
    if(out.length===64)break;
  }
  return out;
}
function graphNamedTemplates(settings){
  const types=graphTemplateKinds(settings),tr=graphTranslator(settings),items=[];
  for(const [kind,{label}] of types){
    // A display name is not template source. Never interpret user-chosen
    // markup, placeholder tokens or a proof heading as snippet syntax.
    const title=/[$\[\]{}\\*<>\x60^#%|~]|^(?:proof|证明)[.。:：]?$/i.test(label)||graphHasControls(label,true)?
      tr("templateSafeLabel"):label;
    const body=tr(kind==="definition"?"templateDefinition":"templateDefault",{label:title});
    items.push({kind,name:label,label,body,after:""});
    if(kind==="lemma"||kind==="theorem")
      items.push({kind,name:tr("templateWithProof",{label}),label,body,after:tr("templateProof")});
  }
  for(const entry of settings.nodeTemplates??[]){
    const label=types.get(entry.kind)?.label;
    if(label)items.push({...entry,label,custom:true});
  }
  return items;
}

function graphTemplateCompile(entry,settings,path=""){
  const {body,after=""}=entry;
  if(!body.trim()||body.length>4096||after.length>2048)return {error:"templateSize"};
  const parts={},zero={line:0,ch:0};
  for(const [key,raw] of Object.entries({body,after})){
    if(key==="after"&&!raw.trim()){parts.after="";continue;}
    const src=raw.replace(/\r\n/g,"\n").replace(/\n[ \t\n]*$/,"");
    // Only two explicit literal tokens. Substitution is non-recursive and
    // does not interpret TeX dollar signs, slashes, replacement strings etc.
    let bad=false;
    const text=src.replace(/\{\{cursor\}\}|\$\{1:([^{}\n]+)\}/g,(m,v,at)=>{
      if(parts.slot)bad=true;
      const prefix=src.slice(0,at).split("\n");
      parts.slot={part:key,line:prefix.length-1,ch:prefix.at(-1).length,length:v?.length??0};
      return v??"";
    });
    if(bad||/\{\{cursor|\$\{\d+[:}]/.test(text))return {error:"templateSlot"};
    const rows=text.split("\n"),end={line:rows.length-1,ch:rows.at(-1).length};
    if(!rows[0].trim()||!rows.at(-1).trim()||/<!--|%%|[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/.test(text)||
       rows.some(r=>NATIVE_ANY_BLOCK_MARK.test(r)||/^ {0,3}(?:\x60{3,}|~{3,})/.test(r)))
      return {error:"templateBlocked"};
    const plan=mgMarkPrepare(text,{anchor:zero,head:end},{path,settings});
    if(!plan.ok||plan.existing||key==="body"&&/^\s*(?:(\*{1,2}|_{1,2})(?:Proof|证明)[.。:：]?\1[.。:：]?|(?:Proof|证明)[.。:：])(?=\s|$|[\u3400-\u9fff])/i.test(text))
      return {error:"templateBlocked"};
    if(parts.slot?.part===key){
      const {line,ch,length}=parts.slot,outline=graphAuthorOutline(text);
      if(graphAuthorUnsafeInline(rows[line],ch)||graphAuthorUnsafeInline(rows[line],ch+length)||
        outline.math.get(line)?.some(([a,b])=>ch<b&&ch+length>a))return {error:"templateSlot"};
    }
    parts[key]=text;
    if(key==="body"){
      parts.plan=plan;
      // A template ending in display math should never focus a delimiter.
      const firstBoundary=rows.findIndex(r=>!r.trim()||/^ {0,3}(?:\$\$|\\\[)/.test(r));
      const line=firstBoundary<0?end.line:firstBoundary-1;
      parts.defaultCaret={part:key,line,ch:rows[line].length,length:0};
    }
  }
  return parts;
}

// Validate the current note once on invocation, then again in its *resulting*
// form before committing. Neither pass is registered as an editor listener.
function graphTemplateSource(text,caret,path,settings){
  if(text.length>4000000||caret.line>=100000)return {error:"markLimit"};
  const eol=text.includes("\r\n")?"\r\n":"\n";
  if(/\r(?!\n)/.test(text)||eol.length>1&&/(?:^|[^\r])\n/.test(text))return {error:"templateUnsafe"};
  const outline=graphAuthorOutline(text),{line,ch}=caret,{rows,headings}=outline,row=rows[line];
  if(rows.length>100000)return {error:"markLimit"};
  if(outline.brokenFront||line<outline.body||typeof row!=="string"||!Number.isInteger(ch)||
    ch<0||ch>row.length||outline.opaque.has(line)||graphAuthorInFence(outline,line)||
    graphAuthorUnsafeInline(row,ch)||graphAuthorUnsafeMath(outline,line,ch)||
    /^ {0,3}(?:[>|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|\$\$|\\\[|\\\]|\[[^\]]+\]:)/.test(row)||
    NATIVE_ANY_BLOCK_MARK.test(row))return {error:"templateUnsafe"};
  const heading=headings.find(h=>line>=h.line&&line<=h.endHeading);
  const boundary=i=>!rows[i]?.trim()||i<outline.body||headings.some(h=>i===h.line||i===h.endHeading)||
    outline.fences.some(f=>i===f.start||i===f.end)||/^<!-- math-range:/.test(rows[i]);
  if(heading?heading.setext||ch!==row.length:row.trim()&&!(
      ch===0&&boundary(line-1)||ch===row.length&&boundary(line+1)))return {error:"templateUnsafe"};
  if(outline.rangeScan?.unsupported&&!outline.rangeScan.broken)return {error:"markUnsupported"};
  const report=graphLocations(text,path,settings,outline);
  if(report.parsed.errors.length)return {error:"authorMalformed"};
  if(report.markers.length!==2*report.ranges.size||report.locations.size!==report.parsed.nodes.length)
    return {error:"markBroken"};
  const known=new Set(report.markers);
  for(const i of outline.opaque)if(/^\s*<!--\s*math-range\s*:/.test(rows[i])&&!MGIndex.graphIndentedCode(rows[i])&&!known.has(i))return {error:"markBroken"};
  for(const [id,range] of report.ranges)if(report.locations.get(id)?.range!==range)return {error:"markBroken"};
  for(const loc of report.locations.values()){
    const lower=loc.range?loc.range.startLine-1:loc.span?.start;
    if(lower!=null&&line>=lower&&line<=loc.block.end)return {error:"templateInside"};
  }
  const from=rows.slice(0,line).reduce((n,r)=>n+r.length+eol.length,0)+ch;
  const before=ch&&row.trim()?"\n\n":ch||rows[line-1]?.trim()?"\n":"";
  const after=ch<row.length||line===rows.length-1||rows[line+1].trim()?"\n\n":"\n";
  return {from,before,after,eol,report};
}
function graphTemplateEdit(capture,entry,index,settings){
  const {caret,text,path,source}=capture,{from,before,after,eol,report}=source;
  const plan=graphTemplateCompile(entry,settings,path);
  if(plan.error)return plan;
  const marked=plan.plan.finish(index,entry.kind);
  if(!marked.ok)return {error:marked.reason};
  const {id,anchor}=marked;
  // Keep the heading-independent title recognizable and distinguish repetitions.
  const caption=/\{\{cursor|\$\{\d+[:}]|<!--|\x60{3}|~{3}/.test(entry.name)?graphText(settings,"templateSafeLabel"):entry.name;
  const title=caption+" · "+id.slice(-6);
  const lines=marked.change.text.split("\n"),last=lines.length-1;
  lines[last]=MGIndex.packRangeEnd(id,{v:1,kind:entry.kind,anchor,title});
  if(!lines[last])return {error:"templateBlocked"};
  const chunk=lines.join("\n");
  const body=chunk+(plan.after?"\n\n"+plan.after:"");
  const insert=(before+body+after).replace(/\n/g,eol);
  const candidate=text.slice(0,from)+insert+text.slice(from);
  if(candidate.length>4000000)return {error:"markLimit"};
  const checked=graphLocations(candidate,path,settings),node=checked.locations.get(id);
  if(!node?.range||node.node.anchor!==anchor||node.node.kind!==entry.kind||node.node.title!==title||
    node.node.deps.length||node.node.related.length||checked.parsed.errors.length||
    checked.locations.size!==report.locations.size+1||checked.ranges.size!==report.ranges.size+1)
    return {error:"markConflict"};
  for(const [key,prior] of report.locations){
    const now=checked.locations.get(key);
    if(!now||prior.node.heading!==now.node.heading||prior.node.anchor!==now.node.anchor||
      !!prior.range!==!!now.range)return {error:"markConflict"};
  }
  const slot=plan.slot??plan.defaultCaret;
  const line=caret.line+before.length+(slot.part==="body"?2:chunk.split("\n").length+1)+slot.line;
  const selection={from:{line,ch:slot.ch},to:{line,ch:slot.ch+slot.length}};
  return {changes:[{from:caret,to:caret,text:insert}],selection};
}

async function openGraphNodeTemplate(plugin,editor,ctx){
  const {workspace}=plugin.app,leaf=graphAuthorLeaf(workspace),view=leaf?.view,file=ctx?.file||workspace.getActiveFile();
  const notify=(key,values)=>{if(plugin.mgGraphTransaction)graphAuthorNotice(plugin,key,values);};
  if(!file||file.extension!=="md"||view?.editor!==editor||view.getMode?.()==="preview"||
    ctx?.getMode?.()==="preview"||typeof editor.transaction!=="function")
    return notify("authorEditNote");
  const caret=graphAuthorCaret(editor);
  if(!caret)return notify("templateSelection");
  const text=editor.getValue(),source=graphTemplateSource(text,caret,file.path,plugin.settings);
  if(source.error)return notify(source.error);
  const capture={request:{},epoch:plugin.authorEpoch,leaf,editor,path:file.path,text,caret,source};
  plugin.authorRequest=capture.request;
  plugin.templatePicker?.close?.();
  const items=graphNamedTemplates(plugin.settings),tr=graphTranslator(plugin.settings);
  async function commit(entry){
    if(!items.includes(entry))return;
    const {index,error}=await graphTemplateFreshIndex(plugin,capture);
    if(error)return notify(error);
    if(plugin.snapshotGeneration!==plugin.generation)return notify("templateIndex");
    if(plugin.settingsWrite)return notify("templateChanged");
    if(!graphAuthorStillCurrent(plugin,capture)||ctx?.getMode?.()==="preview"||
        workspace.getActiveFile()!==file||ctx?.file&&ctx.file!==file||
        workspace.activeEditor&&workspace.activeEditor.editor!==editor)return notify("authorChanged");
    const current=graphNamedTemplates(plugin.settings);
    if(!current.some(t=>t.name===entry.name&&t.kind===entry.kind&&t.label===entry.label&&
      t.body===entry.body&&t.after===entry.after&&t.custom===entry.custom))return notify("templateChanged");
    const edit=graphTemplateEdit(capture,entry,index,plugin.settings);
    if(edit.error)return notify(edit.error);
    plugin.mgGraphTransaction(editor,edit,"math-dependency-template");
    notify("templateDone",{name:entry.name});
  }
  const modal=plugin.templatePicker=new GraphAuthorPicker(plugin,"templateChoose",items,
    t=>t.name+" · "+t.kind+(t.custom?" · "+tr("templateCustom"):""),t=>{void commit(t).catch(()=>notify("templateSavedErrorInsert"));});
  const close=modal.onClose?.bind(modal);
  modal.onClose=()=>{if(plugin.templatePicker===modal)plugin.templatePicker=null;close?.();};
  modal.open();
}

class GraphTemplateList extends Modal{
  constructor(plugin){super(plugin.app);this.plugin=plugin;}
  onOpen(){this.opened=true;this.draw();}
  onClose(){this.opened=false;this.contentEl.empty();}
  draw(){
    if(!this.opened)return;
    const {settings}=this.plugin,tr=graphTranslator(settings),el=this.contentEl;
    const owner=this.plugin.graphWindows;
    const open=(entry,seed)=>owner===this.plugin.graphWindows&&new GraphTemplateEditor(this.plugin,entry,()=>this.draw(),seed).open();
    const duplicate=(row,item)=>row.addButton(b=>b.setButtonText(tr("templateCopy")).onClick(()=>open(null,item)));
    el.empty();
    el.createEl("h2",{text:tr("templatePresets")});
    new Setting(el).setDesc(tr("templatePresetsHelp"))
      .addButton(b=>b.setButtonText(tr("templateAdd")).onClick(()=>open(null)));
    const types=graphTemplateKinds(settings);
    for(const item of settings.nodeTemplates??[]){
      const row=new Setting(el).setName(item.name).setDesc((types.get(item.kind)?.label??tr("templateMissingKind"))+" · "+item.kind);
      row.addButton(b=>b.setButtonText(tr("templateEdit")).onClick(()=>open(item)));
      duplicate(row,item);
    }
    el.createEl("h3",{text:tr("templateBuiltin")});
    for(const item of graphNamedTemplates(settings))if(!item.custom)
      duplicate(new Setting(el).setName(item.name).setDesc(item.kind),item);
  }
}
class GraphTemplateEditor extends Modal{
  constructor(plugin,entry,updated,seed){super(plugin.app);this.plugin=plugin;this.entry=entry;this.updated=updated;this.seed=seed;}
  onClose(){this.contentEl.empty();}
  onOpen(){
    const {plugin,entry,contentEl:el}=this,owner=plugin.graphWindows,settings=plugin.settings,tr=graphTranslator(settings);
    const types=graphTemplateKinds(settings);
    const seed=entry??this.seed;
    let kind=seed?.kind??"lemma",name=entry?.name??"",body=seed?.body??"",after=seed?.after??"";
    if(this.seed)name=tr("templateCopyName",{name:[...this.seed.name].slice(0,30).join("")});
    el.createEl("h2",{text:tr(entry?"templateEdit":"templateAdd")});
    new Setting(el).setName(tr("templateName")).addText(t=>t.setValue(name).onChange(v=>{name=v;}));
    new Setting(el).setName(tr("templateKind")).addDropdown(t=>{
      if(!types.has(kind))t.addOption(kind,tr("templateMissingKind"));
      for(const [key,type] of types)t.addOption(key,type.label+" · "+key);
      t.setValue(kind).onChange(v=>{kind=v;});
    });
    new Setting(el).setName(tr("templateBody")).setDesc(tr("templateHelp"))
      .addTextArea(t=>t.setValue(body).onChange(v=>{body=v;}));
    new Setting(el).setName(tr("templateAfter")).setDesc(tr("templateAfterHelp"))
      .addTextArea(t=>t.setValue(after).onChange(v=>{after=v;}));
    const message=el.createEl("p",{cls:"mg-warning"});message.setAttribute("aria-live","polite");
    const commit=async remove=>{
      if(this.saving)return;
      const record={name:graphLabel(name),kind,body,after};
      if(!remove){
        const p=graphTemplateCompile(record,settings);
        if(p.error){message.textContent=tr(p.error);return;}
      }
      let error="templateSavedError";this.saving=true;
      try{
        if(await plugin.updateGraphSettings(s=>{
          const list=[...(s.nodeTemplates??[])],at=entry?list.findIndex(t=>t.name===entry.name):list.length;
          if(entry&&(at<0||JSON.stringify(list[at])!==JSON.stringify(entry))){
            error="templateChanged";throw Error(error);
          }
          if(remove)list.splice(at,1);
          else{
            if(!mgMarkSameType(s,kind,types.get(kind)?.label)){error="templateMissingKind";throw Error(error);}
            if(!record.name||graphHasControls(record.name,true)||graphNamedTemplates(s).some(t=>
                !(t.custom&&t.name===entry?.name)&&t.name.toLowerCase()===record.name.toLowerCase())){
              error="templateNameInvalid";throw Error(error);
            }
            if(at>=64){error="templateSize";throw Error(error);}
            list[at]=record;
          }
          return {...s,nodeTemplates:list};
        },owner)){this.updated();this.close();}
      }catch{message.textContent=tr(error);}
      finally{this.saving=false;}
    };
    const actions=new Setting(el);
    actions.addButton(b=>b.setButtonText(tr("save")).onClick(()=>commit(false)));
    actions.addButton(b=>b.setButtonText(tr("templateCancel")).onClick(()=>this.close()));
    if(entry)actions.addButton(b=>b.setButtonText(tr("templateRemove")).onClick(()=>commit(true)));
  }
}

class BookScopePicker extends GraphScopedPicker{
  constructor(plugin,items){
    super(plugin);this.items=items;this.tr=graphTranslator(plugin.settings);
    this.setPlaceholder(this.tr("bookChoose"));
  }
  getItems(){return this.items;}
  getItemText(item){return this.tr(item.kind==="folder"?"bookFolder":"bookTag",{name:item.value});}
  commitGraphChoice(item){
    void this.plugin.openBookView(item).catch(e=>this.isCurrentGraph()&&new Notice(this.tr("bookScopeFail")+e.message));
  }
}
class PaperPicker extends GraphScopedPicker{
  constructor(plugin,items,scope){super(plugin);this.items=items;this.scope=scope;this.setPlaceholder(graphText(plugin.settings,"choosePaper"));}
  getItems(){return this.items;}
  getItemText(item){return item.id+graphTranslator(this.plugin.settings)("nodeCountSuffix",{count:item.count});}
  commitGraphChoice(item){void this.plugin.openPaperView(item.id,item.sourcePath,this.scope).catch(e=>this.isCurrentGraph()&&new Notice(graphText(this.plugin.settings,"paperOpenFail")+e.message));}
}
function sameBasesScope(a,b){
  if(!a||a.groups.length!==b.groups.length||a.byPath.size!==b.byPath.size||
    a.groups.some((name,i)=>name!==b.groups[i]))return false;
  const previous=a.byPath.entries();
  for(const [path,group] of b.byPath){
    const [oldPath,oldGroup]=previous.next().value;
    if(path!==oldPath||group!==oldGroup)return false;
  }
  return true;
}
function registerMathBasesView(plugin){
  if(typeof BasesView!=="function"||typeof plugin.registerBasesView!=="function")return null;
  const mounted=new Set();
  class MathBasesView extends BasesView{
    constructor(controller,parent){
      super(controller);
      this.root=parent.createDiv({cls:"mg-bases-root"});
      this.requestRevision=0;this.paintRevision=0;this.readyRevision=-1;this.closed=false;this.timer=null;
      this.graphChild=null;this.rendered=null;this.force=false;this.layoutState={};
    }
    get type(){return BASES_GRAPH_TYPE;}
    onload(){this.closed=false;mounted.add(this);}
    onunload(){
      mounted.delete(this);this.closed=true;this.requestRevision++;this.force=false;
      clearTimeout(this.timer);this.timer=null;this.clearSurface();
    }
    onDataUpdated(){this.schedule();}
    schedule(force=false){
      if(this.closed)return;
      const rev=++this.requestRevision;
      this.force=this.force||force;
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>{this.timer=null;void this.draw(rev);},45);
    }
    clearGraph(){
      if(this.graphChild){this.removeChild(this.graphChild);this.graphChild=null;}
    }
    clearSurface(){
      this.paintRevision++;
      this.clearGraph();this.root.empty();this.rendered=null;
    }
    drawMessage(text,warning=false){
      this.clearSurface();
      this.root.createEl("p",{text,cls:warning?"mg-warning":"mg-overview-status"});
    }
    mountProjection(rev,scope,projection,settings,identity){
      this.clearSurface();
      const paint=this.paintRevision;
      const isCurrent=()=>!this.closed&&this.paintRevision===paint;
      this.readyRevision=rev;
      const ctx={isCurrent,proofIsCurrent:()=>isCurrent()&&this.readyRevision===this.requestRevision,
        addChild:child=>{if(isCurrent())this.graphChild=this.addChild(child);}};
      mountGraphOverview(this.app,this.root,ctx,{scope:"bases",layoutState:this.layoutState,onRefresh:()=>this.schedule(true)},valid=>plugin.getLatestIndex(valid),settings,projection);
      if(isCurrent())this.rendered={scope,identity,settings};
    }
    async draw(rev){
      const current=()=>!this.closed&&rev===this.requestRevision;
      if(!current())return;
      const settings=plugin.settings,tr=graphTranslator(settings);
      try{
        // Do not retain BasesEntry objects; only their current paths and group labels.
        const scope=basesScope(this.data,settings);
        if(!scope.byPath.size){this.drawMessage(tr("basesEmpty"));return;}
        const generation=plugin.generation;
        const index=await plugin.getIndex();
        if(!current())return;
        if(generation!==plugin.generation||
            (plugin.snapshotGeneration>=0&&plugin.snapshotGeneration!==generation)){
          if(!this.rendered)this.drawMessage(tr("basesChanged"));
          this.schedule();return;
        }
        if(plugin.snapshotGeneration<0)throw Error(index.errors[0]||tr("quickReadFail"));
        const force=this.force;this.force=false;
        const identity=index.nodeRevision;
        if(!force&&this.rendered?.identity===identity&&this.rendered?.settings===index.settings&&
          sameBasesScope(this.rendered.scope,scope)){this.readyRevision=rev;return;}
        const projection=basesProjection(index,scope,path=>plugin.cache.get(path)?.parsed.nodes,settings);
        if(!projection.nodes.length){this.drawMessage(tr("basesEmpty"));return;}
        const sourceLabels=new Map();
        for(const edge of projection.links)for(const pair of edge.pairs)for(const id of pair)
          if(!sourceLabels.has(id))sourceLabels.set(id,index.nodes.get(id)?.title||id);
        this.mountProjection(rev,scope,{...projection,sourceLabels},settings,identity);
      }catch(e){
        if(current()){
          this.force=false;
          this.drawMessage(tr("basesReadFail")+(e?.message??String(e)),true);
        }
      }
    }
  }
  try{
    const registered=plugin.registerBasesView(BASES_GRAPH_TYPE,{
      name:graphText(plugin.settings,"basesGraph"),icon:"network",
      factory:(controller,containerEl)=>new MathBasesView(controller,containerEl)
    });
    if(registered)return ()=>{for(const view of mounted)view.schedule();};
  }catch(e){console.warn("Could not register the optional Math Graph Bases view.",e);}
  return null;
}

function proofAffectedPaths(file,oldPath,event,known){
  const touched=new Set(),isMarkdown=path=>typeof path==="string"&&/\.md$/i.test(path);
  if(!Array.isArray(file?.children)){
    if(typeof file?.path==="string"&&(file.extension?.toLowerCase()==="md"||isMarkdown(file.path)))touched.add(file.path);
    if(event==="rename"&&isMarkdown(oldPath))touched.add(oldPath);
    return touched;
  }
  if(event==="modify")return touched;
  const prefixes=[file.path,event==="rename"?oldPath:null].filter(p=>p&&typeof p==="string").map(p=>p+"/");
  if(event==="rename"||event==="delete")for(const path of known.keys()){
    if(prefixes.some(prefix=>path.startsWith(prefix)))touched.add(path);
  }
  // Real Obsidian TFolder delete events may have an emptied children list, so use the known-cache
  // prefix above as the authoritative fallback. For creates/renames, also include new paths.
  const stack=[...file.children];
  while(stack.length){
    const item=stack.pop();
    if(Array.isArray(item.children)){for(const child of item.children)stack.push(child);}
    else if(isMarkdown(item.path)||item.extension?.toLowerCase()==="md")touched.add(item.path);
  }
  return touched;
}
// Fast launcher: only the current file, metadata, cursor and already available index state.
function graphLauncherHeadingKey(value){return graphAuthorHeadingKey(graphHeadingDisplay(value||""));}
function graphLauncherContext(plugin,options={}){
  const ws=plugin.app.workspace,explicit=Object.hasOwn(options,"file");
  // File-menu contexts never fall back to whichever note happens to be active.
  const file=explicit?options.file:options.source==="file"?null:ws.getActiveFile();
  if(file?.extension!=="md"||typeof file.path!=="string"||!file.path)return null;
  const path=file.path,meta=plugin.app.metadataCache.getFileCache(file)||null;
  const owner=options.source==="file"?null:options.view||ws.activeEditor||ws.activeLeaf?.view;
  const editor=owner?.file===file&&ws.activeLeaf?.view?.getMode?.()!=="preview"?(options.editor||owner.editor):null;
  const cursor=graphEntryCaret(editor);
  const entry=plugin.cache?.get(path),freshMemo=entry&&file.stat&&entry.mtime===file.stat.mtime&&entry.size===file.stat.size&&!plugin.dirty?.has(path);
  const snapshot=plugin.snapshotGeneration===plugin.generation?plugin.snapshot:null;
  const local=freshMemo?(entry.parsed?.nodes||[]).filter(n=>!snapshot||snapshot.nodes.get(n.id)?.path===path):null;
  const paperId=[meta?.frontmatter?.paper_id,...(local||[]).map(n=>n.paper)].find(v=>typeof v==="string"&&ID.test(v));
  const book=bookScopeItems(plugin.app,file,meta);
  const line=cursor?.line;
  const hint=graphLaunchSpot(local,entry?.parsed?.ranges,line);
  const spot=hint&&graphLaunchStable(plugin,editor,path,entry,hint)?hint:null;
  const inspect=cursor&&(!local||!!hint||!plugin.graphRefresh?.witnesses?.stable?.(path,entry));
  const current=ws.activeLeaf?.view?.file===file&&ws.getActiveFile()===file;
  const scope=current?graphEntryScope(plugin,file):null;
  const route=inspect?{...cursor,...(scope||graphEntryScope(plugin,file))}:null;
  const readScope=!editor&&options.source!=="file"&&local?.length===1?(scope||graphEntryScope(plugin,file)):null;
  return {file,path,cursor,local,paperId,book,snapshot,line,spot,route,readScope,editing:!!editor,scope};
}
function graphLauncherActions(context){
  if(!context)return [];
  const {local,paperId,book,snapshot,spot,route,readScope,editing}=context,actions=[];
  const focus=spot||(!editing&&local?.length===1?local[0]:null);
  if(focus)actions.push({...route,readScope,kind:"node",id:focus.id,precise:!!spot,
    title:shortGraphText(focus.title||focus.id,75),label:"graphLauncherNode",icon:"circle-dot"});
  else if(route)actions.push({...route,kind:"node",label:"graphLauncherCursor",icon:"circle-dot"});
  if(context.scope)actions.push({kind:"dependencies",scope:context.scope,label:"graphLauncherDependencies",icon:"list-tree"});
  if(!local||local.length)actions.push({kind:"note",label:"graphLauncherNote",icon:"file-text"});
  actions.push({kind:"neighborhood",label:"graphLauncherNeighborhood",icon:"waypoints"});
  if(paperId){
    const size=snapshot?.papers.get(paperId)?.size;
    if(!snapshot||size&&size<=150)actions.push({kind:"paper",paper:paperId,label:"graphLauncherPaper",icon:"network"});
    if(!snapshot||snapshot.crossByPaper.get(paperId)?.length)actions.push({kind:"cross",paper:paperId,label:"graphLauncherCross",icon:"git-branch"});
  }
  if(book.length)actions.push({kind:"book",label:"graphLauncherBook",icon:"layers"});
  return actions;
}
function graphLauncherPosition(event,ribbon){
  const touch=event?.changedTouches?.[0]||event?.touches?.[0];
  const target=event?.target?.ownerDocument?event.target:event?.currentTarget||ribbon;
  const doc=target?.ownerDocument||ribbon?.ownerDocument;
  const point=touch||event;
  if(Number.isFinite(point?.clientX)&&Number.isFinite(point?.clientY)&&(point.clientX||point.clientY||point.detail>0||touch))
    return {position:{x:point.clientX,y:point.clientY},doc};
  const rect=target?.getBoundingClientRect?.()||ribbon?.getBoundingClientRect?.();
  return {position:{x:rect?rect.left+rect.width/2:12,y:rect?rect.bottom:12},doc};
}
function installGraphFileMenu(plugin, TFile, title) {
  const workspace = plugin.app.workspace;
  if (typeof workspace?.on !== "function" || typeof TFile !== "function") return;
  const isMarkdownFile = file =>
    file instanceof TFile && file.extension === "md" && typeof file.path === "string" && file.path !== "";
  let live = true;
  // Event cleanup prevents future app events; this also disables menu items
  // already drawn at the time the plugin is unloaded.
  plugin.register(() => { live = false; });
  plugin.registerEvent(workspace.on("file-menu", (menu, file) => {
    if (!live || !isMarkdownFile(file) || typeof menu?.addItem !== "function") return;
    menu.addItem(item => item.setTitle(title()).setIcon("network").onClick(event => {
      if (!live || !isMarkdownFile(file)) return;
      void plugin.openGraphLauncher({ file, event: event ?? null, source: "file" });
    }));
  }));
}
// Authoring is explicit: a menu opening reads only a cursor snapshot. No second
// document mirror, scanner on changes, or dependency on another plugin.
function mgMarkProblem(reason){return {ok:false,reason};}
// Labels are part of what the user picked, never a source of special privileges.
// Compare only the chosen key and its frozen label; a colour change is harmless.
function mgMarkSameType(settings,key,label){
  return typeof label==="string"&&graphTemplateKinds(settings).get(key)?.label===label;
}
function mgMarkSpan(rows,selection){
  let from=selection?.anchor,to=selection?.head;
  if(![from,to].every(p=>Number.isInteger(p?.line)&&Number.isInteger(p?.ch)&&
      typeof rows[p.line]==="string"&&p.ch>=0&&p.ch<=rows[p.line].length))return null;
  if(from.line>to.line||from.line===to.line&&from.ch>to.ch)[from,to]=[to,from];
  if(from.line===to.line&&from.ch===to.ch)return null;
  if(rows[from.line].slice(0,from.ch).trim()||to.ch&&rows[to.line].slice(to.ch).trim())return null;
  let first=from.line,last=to.line-(to.ch===0?1:0);
  while(first<=last&&!rows[first].trim())first++;
  while(first<=last&&!rows[last].trim())last--;
  return first<=last?{first,last}:null;
}
function mgMarkRanges(rows,length){
  return MGIndex.scanMathRanges({length,lines:rows.length,iterLines:()=>rows.values()});
}
function mgMarkPrepare(text,selection,{path,settings}){
  if(typeof text!=="string"||text.length>4000000)return mgMarkProblem("markLimit");
  const rows=text.split(/\r?\n/),eol=text.includes("\r\n")?"\r\n":"\n";
  if(rows.length>100000)return mgMarkProblem("markLimit");
  if(/\r(?!\n)/.test(text)||eol.length>1&&/(?:^|[^\r])\n/.test(text))return mgMarkProblem("markFormat");
  const span=mgMarkSpan(rows,selection);
  if(!span)return mgMarkProblem("markSelect");
  const {first,last}=span;
  const before=mgMarkRanges(rows,text.length);
  if(before.limited)return mgMarkProblem("markLimit");
  if(before.broken)return mgMarkProblem("markBroken");
  if(before.unsupported)return mgMarkProblem("markUnsupported");
  const old=before.ranges.filter(r=>r.startLine-1<=last&&r.endLine+1>=first);
  if(old.length>1)return mgMarkProblem("markOverlap");
  const range=old[0],outline=graphAuthorOutline(text,before);
  if(first<outline.body||outline.headings.some(h=>h.line<=last&&h.endHeading>=first))
    return mgMarkProblem("markFormat");
  const marked=new Set(),seenAnchors=new Set();
  for(const r of before.ranges){marked.add(r.startLine-1);marked.add(r.endLine+1);}
  const fences=outline.fences;
  for(let i=outline.body,j=0;i<rows.length;i++){
    if(fences[j]?.start===i){i=fences[j++].end??rows.length;continue;}
    const row=rows[i];
    // Never guess the owner of an incomplete, nested or duplicated range.
    if(/^\s*<!--\s*math-range\s*:/.test(row)&&!MGIndex.graphIndentedCode(row)&&!marked.has(i))return mgMarkProblem("markBroken");
    if(outline.opaque.has(i))continue;
    const m=NATIVE_ANY_BLOCK_MARK.exec(row);
    if(m&&!graphAuthorUnsafeMath(outline,i,row.lastIndexOf('^')))seenAnchors.add(m[1].toLowerCase());
  }
  const parsed=scan(text,path,settings,null,outline);
  if(parsed.errors.length)return mgMarkProblem("authorMalformed");
  const claims=new Set();
  for(const n of parsed.nodes){
    if(claims.has(n.id))return mgMarkProblem("markConflict");
    claims.add(n.id);
  }
  // Only a range can own this selection. A paragraph marker outside the
  // selection (or several of them inside it) is not an overlapping node.
  const node=range&&parsed.nodes.find(n=>n.id===range.id);
  if(range&&!node)return mgMarkProblem("markBroken");
  const meta=node&&fences.find(f=>f.tag===TAG&&f.range===range);
  if(node&&!meta)return mgMarkProblem("authorMalformed");
  const stripped=new Set();
  let lo=first,hi=last;
  if(range){
    const left=range.startLine-1,right=range.endLine+1;
    if(meta.start!==right)return mgMarkProblem("markBroken");
    lo=Math.min(lo,left);hi=Math.max(hi,right);
    stripped.add(left);stripped.add(right);
    if(!rows[left+1].trim())stripped.add(left+1);
    if(!rows[right-1].trim())stripped.add(right-1);
  }
  if(fences.some(f=>f!==meta&&f.start<=last&&(f.end??rows.length)>=first))return mgMarkProblem("markFormat");
  const remain=[];
  for(let i=lo;i<=hi;i++)if(!stripped.has(i))remain.push(i);
  let a=remain.findIndex(i=>i>=first&&i<=last&&rows[i].trim()),b=remain.length-1;
  while(b>=0&&(remain[b]>last||!rows[remain[b]].trim()))b--;
  if(a<0||b<a)return mgMarkProblem("markSelect");
  const start=remain[a],end=remain[b],selected=remain.slice(a,b+1);
  const boundary=i=>i==null||i<0||i>=rows.length||!rows[i].trim()||
    /^ {0,3}#{1,6}(?:[ \t]|$)/.test(rows[i])||i===outline.body-1||
    fences.some(f=>f.start===i||f.end===i)||marked.has(i);
  const display=row=>/^ {0,3}(?:\$\$|\\\[)/.test(row);
  if(!boundary(a?remain[a-1]:lo-1)||
    !boundary(b+1<remain.length?remain[b+1]:hi+1)&&!display(rows[b+1<remain.length?remain[b+1]:hi+1]))
    return mgMarkProblem("markSelect");
  if(display(rows[start]))return mgMarkProblem("markFirst");
  let bracket=false,hasProof=false;
  for(const i of selected){
    const row=rows[i];
    if(/^\s*\\\[/.test(row))bracket=true;
    if(bracket){if(row.includes("\\]"))bracket=false;continue;}
    const math=outline.math.get(i);
    if(math?.some(([x,y])=>x<0||x===row.search(/\S/)&&row.startsWith("$$",x)))continue;
    if(outline.opaque.has(i)||/^ {0,3}(?:[>#|]|(?:[-*+]|\d+[.)])\s|<\/?[A-Za-z]|(?:---+|\*\*\*+|___+)\s*$|\[[^\]]+\]:)/.test(row)||
      graphAuthorUnsafeInline(row,row.length))return mgMarkProblem("markFormat");
    if(math?.some(([,y])=>y===Infinity))return mgMarkProblem("markMath");
    if(i!==start&&/^\s*(?:(\*{1,2}|_{1,2})(?:Proof|证明)[.。:：]?\1[.。:：]?|(?:Proof|证明)[.。:：])(?=\s|$|[\u3400-\u9fff])/i.test(row))hasProof=true;
  }
  if(bracket||graphAuthorUnsafeMath(outline,end,rows[end].length))return mgMarkProblem("markMath");
  const unchanged=range&&rows.slice(range.startLine,start).every(r=>!r.trim())&&
    rows.slice(end+1,range.endLine+1).every(r=>!r.trim())&&start>=range.startLine&&end<=range.endLine;
  // A proof selected on its own starts at 'start'. A second explicit proof
  // heading inside a statement must never be swallowed, regardless of type.
  if(hasProof&&!unchanged)return mgMarkProblem("markProof");
  const changeFrom={line:lo,ch:0},changeTo={line:hi,ch:rows[hi].length};
  const contents=selected.map(i=>rows[i]);
  const title=mgDerivedTitle(contents[0]);
  if(!node&&(!title||graphHasControls(title,true)))return mgMarkProblem("markFormat");
  return {ok:true,existing:!!node,finish(index,kind){
    if(!index?.nodes||!index?.duplicates)return mgMarkProblem("templateIndex");
    let id=node?.id;
    if(node){
      const indexed=index.nodes.get(id);
      if(index.duplicates.has(id)||indexed&&indexed.path!==path)
        return mgMarkProblem("markConflict");
      if(unchanged)return {ok:true,id,anchor:node.anchor,change:null};
      kind=node.kind;
    }else{
      if(!graphTemplateKinds(settings).has(kind))return mgMarkProblem("markKind");
      const nonce=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
      const stem="mg-"+nonce;
      id=stem;
      let n=2;
      while(claims.has(id)||seenAnchors.has(id.toLowerCase())||index.nodes.has(id)||index.duplicates.has(id)||
        index.usedBy?.has(id)||index.relatedBy?.has(id))id=stem+"-"+n++;
    }
    const body=contents;
    const closing=range?rows[meta.start]:MGIndex.packRangeEnd(id,{v:1,kind});
    if(!closing)return mgMarkProblem("markBroken");
    const chunk=[...remain.slice(0,a).map(i=>rows[i]),"<!-- math-range:start "+id+" -->","",
      ...body,"",closing,...remain.slice(b+1).map(i=>rows[i])];
    const candidate=[...rows.slice(0,lo),...chunk,...rows.slice(hi+1)];
    // Verify both parsers *before* any edit. This catches multiline formula,
    // raw HTML and paragraph ambiguities, including those outside the selection.
    const encoded=candidate.join(eol),out=mgMarkRanges(candidate,encoded.length);
    if(out.limited)return mgMarkProblem("markLimit");
    const correct=out.ranges.find(r=>r.id===id);
    if(!correct||out.ranges.length!==before.ranges.length+(range?0:1))return mgMarkProblem("markMath");
    const check=scan(encoded,path,settings,null,graphAuthorOutline(encoded,out));
    const result=check.nodes.find(n=>n.id===id);
    if(check.errors.length||check.nodes.length!==parsed.nodes.length+(node?0:1)||!result||
       result.kind!==kind)return mgMarkProblem("markConflict");
    const formerly=new Map(parsed.nodes.map(n=>[n.id,n]));
    if(check.nodes.some(n=>n.id!==id&&(!formerly.has(n.id)||formerly.get(n.id).anchor!==n.anchor||formerly.get(n.id).heading!==n.heading)))
      return mgMarkProblem("markConflict");
    const caret={line:lo+a+1+body.length,ch:rows[end].replace(/[ \t]+\^[A-Za-z0-9-]+[ \t]*$/,"").length};
    return {ok:true,id,anchor:result.anchor,caret,change:{from:changeFrom,to:changeTo,text:chunk.join(eol)}};
  }};
}
function mgMarkSelection(text,selection,options){
  const plan=mgMarkPrepare(text,selection,options);
  return plan.ok?plan.finish(options.index,options.kind):plan;
}

function installLocalTheoremWrapper(plugin){
  const ws=plugin.app.workspace, command="wrap-theorem-selection";
  const notify=(key)=>{if(live)graphAuthorNotice(plugin,key);};
  let live=true,picker=null,writing=null;
  // The Obsidian command API exposes a single transaction but not history
  // annotations. On CM6, isolate this synchronous edit on both sides.
  if(plugin.registerEditorExtension){
    try{
      const {EditorState}=require("@codemirror/state"),{isolateHistory}=require("@codemirror/commands"),
        {editorInfoField}=require("obsidian");
      if(EditorState?.transactionExtender?.of&&isolateHistory?.of&&editorInfoField)
        plugin.registerEditorExtension(EditorState.transactionExtender.of(tr=>
          writing&&tr.docChanged&&tr.startState.field(editorInfoField,false)?.editor===writing?
            {annotations:isolateHistory.of("full")}:null));
    }catch{/* Older hosts fall back to a single public Editor.transaction. */}
  }
  plugin.mgGraphTransaction=(editor,spec,origin)=>{
    if(!live||writing)throw Error("Graph editor is no longer current.");
    try{writing=editor;editor.transaction(spec,origin);}finally{writing=null;}
  };
  function capture(editor,info,allowCaret=false){
    if(!live||info?.file?.extension!=="md"||typeof editor?.transaction!=="function"||
       typeof editor?.listSelections!=="function")return null;
    const ss=editor.listSelections(),s=ss[0];
    if(ss.length!==1||!s?.anchor||!s.head||(!allowCaret&&same(s.anchor,s.head)))return null;
    return {editor,info,file:info.file,leaf:graphAuthorLeaf(ws),path:info.file.path,epoch:plugin.authorEpoch,
      selection:{anchor:{...s.anchor},head:{...s.head}}};
  }
  const same=(a,b)=>a.line===b.line&&a.ch===b.ch;
  function current(c){
    if(!live||c.epoch!==plugin.authorEpoch||c.request&&plugin.authorRequest!==c.request||
      !c.leaf||graphAuthorLeaf(ws)!==c.leaf||c.leaf.view?.editor!==c.editor||
      c.leaf.view?.getMode&&c.leaf.view.getMode()!=="source"||c.info.getMode&&c.info.getMode()!=="source"||
      ws.getActiveFile()?.path!==c.path||c.info.file!==c.file||c.file.path!==c.path||
      ws.activeEditor&&ws.activeEditor.editor!==c.editor)return false;
    const s=c.editor.listSelections();
    return s.length===1&&same(c.selection.anchor,s[0].anchor)&&same(c.selection.head,s[0].head);
  }
  async function commit(c,text,plan,kind,label){
    if(!current(c))return notify("authorChanged");
    const index=await plugin.getIndex();
    if(!current(c)||c.editor.getValue()!==text)return notify("authorChanged");
    if(plugin.snapshotGeneration!==plugin.generation)return notify("templateIndex");
    if(!plan.existing&&!mgMarkSameType(plugin.settings,kind,label))return notify("markKind");
    const result=plan.finish(index,kind);
    if(!result.ok)return notify(result.reason);
    if(!result.change)return notify("markSame");
    if(!current(c))return notify("authorChanged");
    plugin.mgGraphTransaction(c.editor,{changes:[result.change],selection:{from:result.caret}},"math-graph-mark-selection");
    notify(plan.existing?"markAdjusted":"markDone");
  }
  function run(c){
    if(!c)return notify("markSelect");
    if(!current(c))return notify("authorChanged");
    // No implicit insertion: a single caret only opens the template picker.
    // Invalid/nonempty and multi-selections must not take the caret path.
    if(same(c.selection.anchor,c.selection.head))
      return openGraphNodeTemplate(plugin,c.editor,c.info).catch(()=>notify("markFailed"));
    c.request=plugin.authorRequest={};
    const text=c.editor.getValue(),plan=mgMarkPrepare(text,c.selection,{path:c.path,settings:plugin.settings});
    if(!plan.ok)return notify(plan.reason);
    const apply=(kind,label)=>commit(c,text,plan,kind,label).catch(()=>notify("markFailed"));
    if(plan.existing)return apply();
    const types=graphTemplateKinds(plugin.settings);
    picker?.close?.();
    const modal=picker=new GraphAuthorPicker(plugin,"markChoose",[...types.keys()],
      key=>types.get(key).label+" · "+key,key=>{void apply(key,types.get(key)?.label);});
    const close=modal.onClose?.bind(modal);
    modal.onClose=()=>{if(picker===modal)picker=null;close?.();};
    modal.open();
  }
  function activate(c){try{return run(c);}catch{return notify("markFailed");}}
  const label=()=>graphText(plugin.settings,"markCommand");
  plugin.registerMarkCommand=()=>plugin.addCommand({id:command,name:label(),
    editorCallback:(editor,info)=>activate(capture(editor,info,true))});
  plugin.registerMarkCommand();
  if(ws.on)plugin.registerEvent(ws.on("editor-menu",(menu,editor,info)=>{
    const c=capture(editor,info);
    if(c)menu.addItem(item=>item.setTitle(label()).setIcon("brackets").onClick(()=>activate(c)));
  }));
  plugin.register(()=>{live=false;picker?.close?.();picker=null;delete plugin.registerMarkCommand;delete plugin.mgGraphTransaction;});
}


"use strict";

// Editor and Reading projections share one range grammar.
// Syntax is injected once by this bundle, never by another plugin instance.
function installRangeFrames(plugin,syntax){
const {MAX_DOC_LINES,MAX_DOC_CHARS,KNOWN_RAW_BLOCK_TAG,HTML_TAG_LINE,MATH_RANGE_MARKER,scanMathRanges}=syntax;
const HOT_LINES=1024, HOT_CHARS=262144;

function isStructuralLine(text) {
  const html = HTML_TAG_LINE.exec(text);
  return /(?:<!--|-->|%%|\$\$|\\[\[\]])/.test(text) ||
    /^[ \t]*(?:\x60{3,}|~{3,}|---[ \t]*$|\.\.\.[ \t]*$)/.test(text) ||
    (html && KNOWN_RAW_BLOCK_TAG.test(html[1])) || /<\/(?:pre|script|style|textarea|div|table|section|article|aside|figure|blockquote|details|summary|ul|ol|li|dl|h[1-6])>/i.test(text);
}

// A complete display on one line has the same scanner effect before and
// after a body-only edit. Never assume this for comments, raw tags, an
// alternate math boundary, an inner dollar, or an escaped closing dollar.
function mgDisplayBodyEdit(row,from,to) {
  const s=row.text, opening=/^ {0,3}\$\$/.exec(s);
  if(!opening)return false;
  const a=opening[0].length, b=s.lastIndexOf("$$");
  if(b<=a||from<row.from+a||to>row.from+b||s[b-1]==="\\"||
     !/^[ \t]*$/.test(s.slice(b+2))||/(?:<|-->|%%|\\[\[\]])/.test(s))return false;
  return s.indexOf("$",a)===b;
}

function inspectMathRangeChanges(before, after, changes) {
  let examined = 0, chars = 0, unsafe = false;
  // Adjacent inclusive lines catch joining/splitting a directive, delimiters
  // introduced by replacement, and removal of a newline immediately before it.
  function check(doc, from, to) {
    from = Math.max(0, from);
    to = Math.min(doc.length, to);
    let row = doc.lineAt(from);
    const end = doc.lineAt(to).number;
    while (true) {
      examined++;
      chars += row.length;
      if (examined > HOT_LINES || chars > HOT_CHARS) { unsafe = true; return; }
      // The closing '>' of a multiline raw HTML opener may be on
      // a continuation line. Preserve the single-line fast path for
      // unchanged comparisons, but not changed terminators or '/>'.
      const closes=row.text.includes(">");
      if (closes && (row.text.includes("/>")||row.number!==end||from<row.from)) { unsafe=true; return; }
      if (isStructuralLine(row.text)) {
        if (row.number === end && from >= row.from && mgDisplayBodyEdit(row,from,to)) return closes?3:2;
        unsafe = true;
        return;
      }
      if (row.number >= end) return closes?1:0;
      row = doc.line(row.number + 1);
    }
  }
  changes.iterChangedRanges((a0, a1, b0, b1) => {
    if (unsafe) return;
    const display = check(before, a0, a1);
    if (!unsafe && check(after, b0, b1) !== display) unsafe = true;
  });
  return { unsafe, examined };
}

function createMathRangeExtension({ RangeSet, RangeValue, StateField, StateEffect }) {
  const rebuildEffect = StateEffect.define();
  class MathRangeValue extends RangeValue {
    constructor(id,kind) { super(); this.id = id; this.kind = kind; }
    eq(other) { return this.id === other.id && this.kind === other.kind; }
  }
  // Paragraph insertion at the first body's first position belongs to it.
  MathRangeValue.prototype.startSide = -1;
  MathRangeValue.prototype.endSide = 1;
  function built(doc) {
    const parsed = scanMathRanges(doc);
    return {
      phase: parsed.limited ? "limited" : "ready",
      set: RangeSet.of(parsed.ranges.map(r => new MathRangeValue(r.id,r.data.kind).range(r.from, r.to)), true),
      fullScannedLines: parsed.examined, inspectedLines: 0
    };
  }
  const indexField = StateField.define({
    create(state) { return built(state.doc); },
    update(value, tr) {
      if (tr.effects.some(effect => effect.is(rebuildEffect))) return built(tr.newDoc);
      if (!tr.docChanged) return value;
      if (value.phase !== "ready") return value;
      const { unsafe, examined } = inspectMathRangeChanges(tr.startState.doc, tr.newDoc, tr.changes);
      if (unsafe || tr.newDoc.lines > MAX_DOC_LINES || tr.newDoc.length > MAX_DOC_CHARS) {
        return { phase: "stale", set: RangeSet.empty, fullScannedLines: 0, inspectedLines: examined };
      }
      return { phase: "ready", set: value.set.map(tr.changes), fullScannedLines: 0, inspectedLines: examined };
    }
  });
  function rangesBetween(state, from, to) {
    const result = [];
    if (from >= to) return result;
    state.field(indexField, false)?.set.between(from, to, (start, end, value) => {
      if (start < to && end > from && start < end) result.push({id: value.id, from: start, to: end});
    });
    return result;
  }
  return {
    extension: indexField, indexField, rebuildEffect, rangesBetween,
    revision: state => state.field(indexField, false),
    status(state) {
      const current = state.field(indexField, false);
      return current && { phase: current.phase, fullScannedLines: current.fullScannedLines, inspectedLines: current.inspectedLines };
    }
  };
}


// A passive frame in the host's CodeMirror editor.
// Pure geometry input: sorted actual viewport blocks, half-open and document-relative.
// Index range IDs are not DOM selectors, and get no markup or CSS interpolations.
const MATH_RANGE_FRAME_CLASS = "mg-math-range-frame";
const MATH_RANGE_LAYER_CLASS = "mg-math-range-layer";
function mgMathRangeLowerBound(blocks,pos) {
  let l=0,r=blocks.length;
  while(l<r){const m=(l+r)>>>1;if(blocks[m].to<=pos)l=m+1;else r=m;}
  return l;
}
function mgMathRangeCuts(folds) {
  const sorted=Array.from(folds??[]).filter(f=>Number.isSafeInteger(f?.from)&&Number.isSafeInteger(f?.to)&&f.to>f.from).sort((a,b)=>a.from-b.from||a.to-b.to);
  const out=[];
  for(const {from,to} of sorted){
    const last=out[out.length-1];
    if(last&&from<=last.to)last.to=Math.max(last.to,to);else out.push({from,to});
  }
  return out;
}
function mgPlanMathRangeFrames(ranges,blocks,folds) {
  const frames=[],cuts=mgMathRangeCuts(folds);
  for(const range of ranges??[]){
    if(!Number.isSafeInteger(range?.from)||!Number.isSafeInteger(range?.to)||range.to<=range.from)continue;
    let cursor=range.from,k=mgMathRangeLowerBound(cuts,cursor);
    const walk=(start,end)=>{
      let i=mgMathRangeLowerBound(blocks,start),first=null,last=null;
      const finish=()=>{
        if(first&&last&&last.bottom>first.top)frames.push({id:range.id,top:first.top,bottom:last.bottom,
          topEdge:first.from===range.from,bottomEdge:last.to===range.to});
        first=last=null;
      };
      for(;i<blocks.length&&blocks[i].from<end;i++){
        const block=blocks[i];
        // Never wrap part of a composite line/fold placeholder that crosses a boundary.
        if(block.from<start||block.to>end||block.to<=block.from||block.bottom<=block.top){finish();continue;}
        if(last&&block.from>last.to)finish();
        if(!first)first=block;
        last=block;
      }
      finish();
    };
    while(k<cuts.length&&cuts[k].from<range.to){
      const fold=cuts[k++];
      if(fold.from>cursor)walk(cursor,Math.min(fold.from,range.to));
      cursor=Math.max(cursor,fold.to);
      if(cursor>=range.to)break;
    }
    if(cursor<range.to)walk(cursor,range.to);
  }
  return frames;
}
function mgMathRangeIsOn(view,livePreviewField,mode) {
  // Both Source and Live Preview use this same CM extension; Reading has no CM editor.
  if(mode==="both")return true;
  const live=livePreviewField?view.state.field(livePreviewField,false):undefined;
  // A missing field is not proof of either mode; fail closed for mode-specific setting.
  return mode==="live-preview"?live===true:mode==="source"?live===false:false;
}
function mgMathRangeReadBlocks(view) {
  const doc=view.state.doc,out=[];
  // Do not use visibleRanges: many fully native MathJax widgets are range replacements.
  // Each BlockInfo can be composite, but its total height includes the text+widgets.
  for(const b of view.viewportLineBlocks??[]){
    // CodeMirror text line ends exclude the line break; include it for exact half-open ties.
    const end=b.to<doc.length&&doc.sliceString(b.to,b.to+1)==="\n"?b.to+1:b.to;
    if(Number.isSafeInteger(b.from)&&Number.isSafeInteger(end)&&end>b.from&&Number.isFinite(b.top)&&Number.isFinite(b.bottom)&&b.bottom>b.top)out.push({from:b.from,to:end,top:b.top,bottom:b.bottom});
  }
  return out;
}
function mgMathRangeLayerOrigin(view,scrollRect) {
  // Mirrors the coordinate system used by CM's RectangleMarker.forRange.
  // CM scales its own layer back by the editor transform; rects/block heights are visual px.
  const sx=view.scaleX||1,sy=view.scaleY||1,scroll=view.scrollDOM;
  return {left:(view.textDirection===1?scrollRect.right-scroll.clientWidth*sx:scrollRect.left)-scroll.scrollLeft*sx,
    top:scrollRect.top-scroll.scrollTop*sy};
}
function mgCreateMathRangeBoxLayer({
  layer, RectangleMarker, rangesBetween, revision, foldedRanges, livePreviewField, editorInfoField,
  mode="both", inset=1
}={}) {
  // Pass the running Obsidian module exports; do not import/bundle a second CM runtime.
  if(typeof layer!=="function"||typeof RectangleMarker!=="function"||typeof rangesBetween!=="function")return null;
  const insets=Number.isFinite(inset)&&inset>=0?inset:1;
  return layer({
    above:true,class:MATH_RANGE_LAYER_CLASS,
    // CM separately schedules geometry changes and (by default) changes to its doc view;
    // do not install external scroll watchers, polling, or ResizeObservers.
    update(update){
      return update.docChanged||update.viewportChanged||
        (revision?revision(update.startState)!==revision(update.state):update.transactions.length>0)||
        (foldedRanges&&foldedRanges(update.startState)!==foldedRanges(update.state))||
        (livePreviewField&&update.startState.field(livePreviewField,false)!==update.state.field(livePreviewField,false));
    },
    markers(view){
      if(!mgMathRangeIsOn(view,livePreviewField,mode))return [];
      if(editorInfoField&&view.state.field(editorInfoField,false)?.file?.extension!=="md")return [];
      const docLength=view.state.doc.length,viewport=view.viewport;
      if(!docLength||!viewport||viewport.to<viewport.from)return [];
      const limit=Math.min(docLength,viewport.to+1);
      const hits=Array.from(rangesBetween(view.state,viewport.from,limit)??[]);
      if(!hits.length)return []; // no layout reads for this common case
      const blocks=mgMathRangeReadBlocks(view);
      if(!blocks.length)return [];
      // Query only viewport folds. Each returned fold retains its true original endpoints.
      const folds=[];
      foldedRanges?.(view.state)?.between(viewport.from,limit,(from,to)=>{folds.push({from,to});});
      const frames=mgPlanMathRangeFrames(hits,blocks,folds);
      if(!frames.length)return [];
      const content=view.contentDOM.getBoundingClientRect(), scroll=view.scrollDOM.getBoundingClientRect();
      const origin=mgMathRangeLayerOrigin(view,scroll);
      // Keep the frame at the actual editor column (or its horizontal visible slice);
      // a wide native formula must not send the right border outside a narrow pane.
      const scaleX=view.scaleX||1;
      const visibleLeft=scroll.left+(view.scrollDOM.clientLeft||0)*scaleX;
      const visibleRight=visibleLeft+view.scrollDOM.clientWidth*scaleX;
      const left=Math.max(content.left,visibleLeft);
      const right=Math.min(content.right??(content.left+content.width),visibleRight);
      const columnX=left-origin.left+insets,width=right-left-insets*2;
      const paddingTop=view.documentPadding?.top;
      const y=(Number.isFinite(paddingTop)?content.top+paddingTop:view.documentTop)-origin.top;
      if(!Number.isFinite(columnX)||!Number.isFinite(width)||width<=0||!Number.isFinite(y))return [];
      // Natural scroll clipping: no marker is cut to a stale physical scrollTop.
      // Only at actual body ends do we add a cap; the other edges stay open.
      return frames.map(f=>new RectangleMarker(
        MATH_RANGE_FRAME_CLASS+(f.topEdge?" mg-range-top":"")+(f.bottomEdge?" mg-range-bottom":""),
        columnX,y+f.top,width,f.bottom-f.top
      ));
    }
    // No view-specific listeners or ownership beyond the CM layer. CM's destroy removes
    // the decorative DOM, not any editor content; no custom teardown needed.
  });
}



// Reading only. The native Markdown renderer owns every content node and the formula layout.

function mgStringSpanEquals(text,offset,basis,from,to) {
  // Bounded temporary slices, never manufacture the prospective entire note.
  while(from<to){
    const end=Math.min(to,from+16384);
    if(!text.startsWith(basis.slice(from,end),offset))return false;
    offset+=end-from;from=end;
  }
  return true;
}
function mgTextEqualsString(doc,text,offset=0){
  if(offset+doc.length>text.length)return false;
  const it=doc.iter();let n=offset;
  for(let cur=it.next();!cur.done;cur=it.next()){
    if(!text.startsWith(cur.value,n))return false;
    n+=cur.value.length;
  }
  return n===offset+doc.length;
}
function mgPatchedTextEquals(basis,changes,text){
  if(changes.length!==basis.length||changes.newLength!==text.length)return false;
  let oldEnd=0,newEnd=0,match=true;
  changes.iterChanges((a,b,c,d,insert)=>{
    if(!match)return;
    match=mgStringSpanEquals(text,newEnd,basis,oldEnd,a)&&mgTextEqualsString(insert,text,c);
    oldEnd=b;newEnd=d;
  });
  return match&&mgStringSpanEquals(text,newEnd,basis,oldEnd,basis.length);
}
function mgReadingMirror(editorIndex,editorInfoField) {
  const files=new Map();
  let revision=0;
  function pool(path){
    let p=files.get(path);
    if(!p){p={path,editors:new Set(),readers:0,source:null,version:++revision};files.set(path,p);}
    return p;
  }
  function releasePool(p){
    if(!p.readers&&!p.editors.size)files.delete(p.path);
  }
  function clear(item){
    item.basis=null;item.pending=null;item.prior=null;item.changes=null;
  }
  function attach(editor){
    const item={editor,group:null};clear(item);
    function detach(){
      if(!item.group)return;
      const p=item.group;item.group=null;p.editors.delete(item);p.version=++revision;
      clear(item);releasePool(p);
    }
    function accept(state,update){
      const f=state.field(editorInfoField,false)?.file;
      const path=f?.extension==="md"?f.path:null;
      const swapped=path!==(item.group?.path??null);
      if(swapped){
        detach();
        if(path){
          const p=pool(path);p.editors.add(item);item.group=p;p.version=++revision;
          if(p.readers&&typeof p.source==="string"&&state.doc.length===p.source.length&&mgTextEqualsString(state.doc,p.source))item.basis=p.source;
        }
      }
      const g=item.group;
      if(!g || swapped || !update)return;
      if(!update.docChanged&&editorIndex.revision(update.startState)===editorIndex.revision(state))return;
      g.version=++revision;
      if(!g.readers||!update.docChanged)return;
      if(state.doc.length>MAX_DOC_CHARS||state.doc.lines>MAX_DOC_LINES){clear(item);return;}
      if(item.basis!==null)item.pending=item.pending?item.pending.compose(update.changes):update.changes;
      if(editorIndex.revision(state)?.phase==="stale")return item;
    }
    accept(editor.state,null);
    return {update:u=>accept(u.state,u),destroy:detach};
  }
  function retain(path,source,ticket){
    const g=pool(path);
    const confirmed=ticket?.group===g&&ticket.stamp===g.version&&ticket.source===source;
    if(!g.readers++){
      g.version=++revision;g.source=source;
      for(const item of g.editors){
        const doc=item.editor.state.doc;
        if(confirmed||(typeof source==="string"&&doc.length===source.length&&mgTextEqualsString(doc,source)))item.basis=source;
      }
    }
    let subscribed=true;
    return ()=>{
      if(!subscribed)return;
      subscribed=false;
      if(!--g.readers){
        for(const item of g.editors)clear(item);
        g.version=++revision;g.source=null;releasePool(g);
      }
    };
  }
  function find(path,text,previous){
    const g=files.get(path);
    if(!g?.editors.size||typeof text!=="string"||text.length>MAX_DOC_CHARS)return null;
    let primary=null, preferred=null, prior=null, updates=null;
    for(const item of g.editors){
      const current=item.editor.state.doc;
      if(current.length!==text.length||current.lines>MAX_DOC_LINES||
        (primary&&current!==primary.editor.state.doc&&!current.eq(primary.editor.state.doc)))return null;
      if(!primary)primary=item;
      if(item.basis===previous&&item.pending)preferred=item;
      else if(item.prior===previous&&item.changes&&!preferred)preferred=item;
    }
    const item=preferred||primary,state=item.editor.state;
    // This renderer API presents a string, not the editor transaction/revision
    // token. One exact check per new snapshot is indispensable when split panes
    // may disagree; compare spans without composing a second full string.
    if(item.pending){
      if(!mgPatchedTextEquals(item.basis,item.pending,text))return null;
    }else if(item.basis!==null ? item.basis!==text : !mgTextEqualsString(state.doc,text))return null;
    // An exact source can arrive before CM's structural reconciliation.
    // Do not advance the confirmed basis until its interval set is ready:
    // the accumulated ChangeSet maps unchanged fragments across the wait.
    if(state.field(editorIndex.indexField,false)?.phase==="stale")return {state,stale:true};
    if(g.readers){
      g.source=text;
      for(const slot of g.editors){
        if(slot.pending&&slot.basis!==null){slot.prior=slot.basis;slot.changes=slot.pending;}
        else if(slot.basis!==text){slot.prior=null;slot.changes=null;}
        slot.basis=text;slot.pending=null;
      }
      prior=item.prior;updates=item.changes;
    }
    return {state,field:state.field(editorIndex.indexField,false),prior,changes:updates,ticket:{group:g,stamp:g.version,source:text}};
  }
  return {attach,retain,find,editing:path=>!!files.get(path)?.editors.size,stamp:path=>files.get(path)?.version??0};
}
function mgReadingHotIndex(mirror){
  const {state,field}=mirror, doc=state.doc;
  if(field?.phase!=="ready")return null;
  const ranges=new Map();
  return {
    doc, count:doc.lines,
    line(n){return doc.line(n+1).text;},
    from(n){return doc.line(n+1).from;},
    end(n){const p=doc.line(n+1);return p.to+(p.number<doc.lines?1:0);},
    range(s,e){
      const from=this.from(s),to=this.end(e);
      let result=null;
      field.set.between(from,to,(a,b,id)=>{
        if(a>from||b<to)return;
        let known=ranges.get(id.id);
        if(!known){
          let l=doc.lineAt(a).number-1, h=doc.lineAt(b-1).number-1;
          const open=l-1,close=h+1;
          let k=0;
          for(;l<=h&&k<64&&!this.line(l).trim();l++,k++);
          for(;h>=l&&k<64&&!this.line(h).trim();h--,k++);
          if(k>=64)return;
          known={id:id.id,kind:id.kind,a:l,b:h,open,close};ranges.set(id.id,known);
        }
        if(known.a<=s&&known.b>=e)result=known;
      });
      return result;
    },
    empty(s,e){
      if(e-s>128)return false;
      for(let i=s;i<e;i++)if(this.line(i).trim())return false;
      return true;
    }
  };
}

const MGR_MAX_PARTS = 2048;
const MGR_FRAME = "mg-reading-range-frame";

function mgReadingIndex(text) {
  if(typeof text!=="string" || text.length>MAX_DOC_CHARS) return null;
  const lines=text.split(/\r\n?|\n/);
  if(lines.length>MAX_DOC_LINES) return null;
  const offsets=new Uint32Array(lines.length+1), prefix=new Uint32Array(lines.length+1);
  for(let i=0;i<lines.length;i++){
    offsets[i+1]=offsets[i]+lines[i].length+1;
    prefix[i+1]=prefix[i]+(/\S/.test(lines[i])?1:0);
  }
  const range=scanMathRanges({lines:lines.length,length:offsets[lines.length],iterLines:()=>lines});
  const ranges=[];
  for(const p of range.ranges){
    let a=p.startLine, b=p.endLine;
    while(a<=b&&!lines[a].trim())a++;
    while(b>=a&&!lines[b].trim())b--;
    // The nonblank content position excludes preceding boundary pairs.
    // It's already available from this pass; never scan prose to find matches.
    if(a<=b)ranges.push({id:p.id,kind:p.data.kind,a,b,open:p.startLine-1,close:p.endLine+1,order:prefix[a]-2*ranges.length});
  }
  return {
    ranges,count:lines.length,line:n=>lines[n],from:n=>offsets[n],end:n=>offsets[n+1],
    empty:(s,e)=>prefix[e]===prefix[s],
    range(s,e){
      let l=0,r=ranges.length;
      while(l<r){const m=(l+r)>>>1;if(ranges[m].b<s)l=m+1;else r=m;}
      const q=ranges[l];
      return q&&s>=q.a&&e<=q.b?q:null;
    }
  };
}

function mgReadingBounds(index,s,e) {
  if(!Number.isSafeInteger(s)||!Number.isSafeInteger(e)||s<0||e<s||e>=index.count)return null;
  // A native section may include either or both boundary comments. Use a
  // cheap prefix check only as a candidate: the verified interval must own
  // that exact boundary. Never parse the v1 payload a second time here.
  let i=0,open=null,close=null;
  while(s<=e&&i<64){
    const row=index.line(s);
    if(row.trim()){if(open!==null||!MATH_RANGE_MARKER.test(row))break;open=s;}
    s++;i++;
  }
  while(e>=s&&i<64){
    const row=index.line(e);
    if(row.trim()){if(close!==null||!row.startsWith("<!-- math-range:end "))break;close=e;}
    e--;i++;
  }
  if(s>e||i>=64)return null;
  const range=index.range(s,e);
  if(!range||open!==null&&open!==range.open||close!==null&&close!==range.close)return null;
  return {s,e,start:index.from(s),end:index.end(e),range};
}

// A fragment rendered by our SourceReader may have the same sourcePath
// as an open note, but it does not share that note's coordinates.
const MG_EXCERPT=".markdown-embed, .markdown-source-view, .popover, .hover-popover, .cm-editor, .mg-reader-modal-hover, .mg-rendered-excerpt, .mg-reader-shell, .mg-source-reader, .mg-modal";
function mgReadingPreviewRoot(el) {
  // These CSS scoping classes only opt into the existing Reading DOM; no private runtime objects.
  if(el.closest(MG_EXCERPT))return null;
  const root=el.closest(".markdown-preview-sizer");
  return root&&root.closest(".markdown-preview-view")?root:null;
}

function mgReadingMappedParts(el,info,ctx,index) {
  const result=[];
  function visit(node,s,e,depth){
    const match=mgReadingBounds(index,s,e);
    if(match){result.push({node,...match});return;}
    if(!depth||node.children.length>24)return;
    // Obsidian often returns an ancestor's interval for a descendant. Only a
    // strict, separately-mapped subinterval can justify splitting an unsafe section.
    const seen=new Set(), sub=[];
    for(const child of node.children){
      if(child.matches(".markdown-embed, .cm-editor"))continue;
      const c=ctx.getSectionInfo(child), a=c?.lineStart, b=c?.lineEnd;
      if(c?.text!==info.text||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||
         a<s||b>e||a>b||(a===s&&b===e))continue;
      if(seen.has(a+":"+b))return; // identical ranges on siblings: unknown association
      seen.add(a+":"+b);sub.push({child,a,b});
    }
    sub.sort((l,r)=>l.a-r.a||l.b-r.b);
    if(sub.some((p,i)=>i&&sub[i-1].b>=p.a))return;
    for(const p of sub)visit(p.child,p.a,p.b,depth-1);
  }
  visit(el,info.lineStart,info.lineEnd,2);
  return result;
}

function mgReadingRuns(parts,index) {
  const sorted=parts.sort((a,b)=>a.s-b.s||b.e-a.e);
  const runs=[];
  for(const part of sorted){
    const last=runs[runs.length-1];
    if(last&&part.range.id===last.range.id&&part.s<=last.e){
      // A contained interval is redundant. A partial overlap contributes a new tail.
      if(part.e>last.e){last.e=part.e;last.nodes.push(part.node);}
      continue;
    }
    if(last&&part.range.id===last.range.id&&index.empty(last.e+1,part.s)){
      last.e=part.e;last.nodes.push(part.node);
    }else runs.push({range:part.range,s:part.s,e:part.e,nodes:[part.node]});
  }
  return runs;
}

// Share the usual one-box layout read that distinguishes a hidden
// fragment from a zero-area native box. For a rare fragmented element,
// preserve engine-native containment (including transformed/empty boxes).
function mgReadingMeasurePart(node) {
  const rects=node.getClientRects();
  return rects.length===0?null:rects.length===1?rects[0]:node.getBoundingClientRect();
}

function newReadingSession(shared){
  // One source authority per open file, regardless of how many preview panes
  // share it. A page owns section coordinates, never a separate disk clock.
  const sources=new Map();
  // The bounded palette belongs to our overlay, never the note or editor.
  // A saved override (or reset) repaints via inheritance, even across windows.
  let palette="";
  function refreshPalette(){
    let next="";
    for(const [key,{color}] of Object.entries({...GRAPH_BUILTIN_KINDS,...plugin.settings.nodeKinds})){
      if(GRAPH_KIND_KEY.test(key)&&GRAPH_COLOR.test(color))next+="--mg-reading-kind-"+key+":"+color+";";
    }
    if(next===palette)return;
    palette=next;
    for(const channel of sources.values())for(const page of channel.pages)
      if(page.anchor)page.anchor.style.cssText=palette;
  }
  refreshPalette();
  function join(page){
    if(page.channel)return page.channel;
    const path=page.path;
    let channel=sources.get(path);
    if(!channel){
      channel={path,pages:new Set(),file:plugin.app.vault.getAbstractFileByPath(path),
        read:null,snapshot:null,structural:false};
      sources.set(path,channel);
    }
    channel.pages.add(page);
    return page.channel=channel;
  }
  function leave(page){
    const channel=page.channel;
    if(!channel||page.observer||page.proposal)return;
    channel.pages.delete(page);page.channel=null;
    // A dormant DOM root with no child is not proof of a source version.
    page.source=null;page.priorSource=null;page.index=null;page.checkedStamp=null;page.rejectedText=null;
    releaseSource(channel);
  }
  function revoke(channel){
    if(!channel.read)return;
    channel.read.release(null);
    channel.read=null;
  }
  function releaseSource(channel){
    if(!channel.pages.size){
      revoke(channel);channel.snapshot=null;
      if(sources.get(channel.path)===channel)sources.delete(channel.path);
    }
  }
  const parents=new WeakMap(), pending=new Map(), mountJobs=new Map();
  // A section may be rendered offscreen long before the host mounts it.
  // Detached elements must not be retained by the plugin or polled each frame.
  const deferred=new WeakMap();
  let live=true;
  // One optional control in the active note's gutter, not a control per
  // range. Never listen on the document, edit the Markdown or intercept text.
  let activeAction=null;
  function syncAction(page){
    const {root}=page;
    const host=plugin.settings.readingDependencyButton===true&&page.layer?.isConnected&&
      root.closest(".markdown-preview-view");
    if(page.action?.host===host)return;
    page.action?.dispose();
    if(!host)return;
    const doc=root.ownerDocument;
    let holder,button,hit=null;
    function hide(){
      if(!hit)return;
      // Removing a focused button can dispatch focusout synchronously.
      hit=null;if(activeAction===action)activeAction=null;
      holder.remove();
    }
    function ready(){
      const view=plugin.app.workspace.activeLeaf?.view,snapshot=page.channel?.snapshot;
      return live&&page.action===action&&parents.get(root)===page&&page.index&&page.channel&&page.layer?.isConnected&&
        !page.quarantine&&!page.proposal&&!page.channel?.read&&!page.channel?.structural&&
        (!snapshot||snapshot.file===page.file&&!changed(snapshot)&&snapshot.text===page.source)&&
        view?.getMode?.()==="preview"&&view.file===page.file&&view.containerEl?.contains(root);
    }
    function open(event){
      if(!hit||event.defaultPrevented||event.button!==0)return;
      const {el,part,epoch}=hit,snapshot=page.channel?.snapshot;
      const current=()=>ready()&&page.epoch===epoch&&page.channel?.snapshot===snapshot&&
        part.node.isConnected&&!part.withdrawn&&
        mgReadingPreviewRoot(part.node)===root&&page.owners.get(el)?.parts.includes(part)&&stillOwned(page,el);
      hide();
      if(current())void plugin.openReadingNodeDependencies(part.range.id,page.path,current,snapshot?null:page.source);
    }
    function enter(event){
      const target=event.target;
      if(event.buttons||event.pointerType==="touch"||doc.getSelection()?.isCollapsed===false||
         !ready()||mgReadingPreviewRoot(target)!==root||target.closest(".mg-overview-surface, .mg-reader-side"))return hide();
      // Between a narrow paragraph and its gutter the pointer can cross
      // bare sizer padding. Only an actual different passage may retarget it.
      if(target===root)return;
      let el=target;
      while(el&&el!==root&&!page.owners.has(el))el=el.parentElement;
      const owner=page.owners.get(el);
      if(!owner?.valid||owner.child?.dead)return hide();
      const part=owner.parts.find(p=>!p.withdrawn&&p.node.contains(target));
      if(!part||!part.node.isConnected)return hide();
      if(hit?.part===part&&hit.epoch===page.epoch)return;
      // Reuse the last paint's measurements in scroll-relative coordinates.
      // Only this fragment needs to have a verified, visible box.
      const g=page.lastPaint?.bounds,b=page.lastPaint?.boxes.get(part.node);
      if(!g||!b||b.width<1||b.height<1)return hide();
      const {rootBox,anchorBox,left,right,sx,sy}=g;
      const end=Math.max(rootBox.right,b.right),start=Math.min(rootBox.left,b.left);
      const x=end+33*sx<=right?end+9*sx:start-33*sx;
      if(x<left||x+24*sx>right)return hide();
      if(!holder){
        holder=doc.createElement("div");holder.className="mg-reading-action";
        button=doc.createElement("button");button.type="button";button.className="mg-reading-dependencies";
        if(typeof setIcon==="function")setIcon(button,"network");else button.textContent="⑂";
        button.onclick=open;holder.appendChild(button);
      }
      if(activeAction!==action)activeAction?.hide();
      activeAction=action;hit={el,part,epoch:page.epoch};
      button.title=graphText(plugin.settings,"readingDependencyOpen");button.setAttribute("aria-label",button.title);
      button.style.left=(x-anchorBox.left)/sx+"px";
      button.style.top=(b.top-anchorBox.top)/sy+"px";
      if(!holder.isConnected)page.anchor.after(holder);
    }
    function exit(event){
      if(event.type==="focusout"?host.contains(event.relatedTarget):button&&doc.activeElement===button)return;
      hide();
    }
    const events=[[root,"pointerover",enter],[root,"focusin",enter],[root,"pointerdown",hide],
      [host,"pointerleave",exit],[host,"focusout",exit]];
    const action=page.action={host,hide,dispose(){
      hide();if(button)button.onclick=null;
      for(const [el,name,fn] of events)el.removeEventListener(name,fn);
      page.action=null;
    }};
    for(const [el,name,fn] of events)el.addEventListener(name,fn);
  }
  // Old and new sizers can briefly share a preview. Only count the
  // anchors owned by this session, not matching elements from the theme.
  const fillClass="mg-reading-fill-active",fills=new WeakMap();
  function syncFill(page){
    const {anchor,fillHost:old,mountHost}=page;
    const fill=plugin.settings.readingRangeFill===false?"off":"on";
    if(anchor&&anchor.dataset.mgFill!==fill)anchor.dataset.mgFill=fill;
    const host=fill==="on"&&mountHost&&mountHost===page.root.parentElement&&
      anchor?.parentElement===mountHost?mountHost:null;
    if(old!==host){
      if(old){
        const count=fills.get(old)-1;
        if(count)fills.set(old,count);
        else{fills.delete(old);old.classList.remove(fillClass);}
      }
      page.fillHost=host;
      if(host)fills.set(host,(fills.get(host)||0)+1);
    }
    if(host&&!host.classList.contains(fillClass))host.classList.add(fillClass);
  }
  function removeInkLayer(page){
    page.anchor?.remove();page.anchor=null;page.layer=null;
    syncFill(page);
  }
  function refreshSettings(){
    refreshPalette();
    for(const channel of sources.values())for(const page of channel.pages){
      if(page.anchor)syncFill(page);
      syncAction(page);
    }
  }
  function resetInk(page) {
    page.action?.dispose();
    const {root,win}=page;
    if(page.raf!==null)win.cancelAnimationFrame(page.raf);
    page.raf=null;page.probes=null;page.lastPaint=null;
    page.observer?.disconnect();page.observer=null;
    page.mounts?.disconnect();page.mounts=null;page.mountHost=null;page.mountCtx=null;
    removeInkLayer(page);
    page.releaseMirror?.();page.releaseMirror=null;
    leave(page);
  }
  function resetEpoch(page) {
    clearProposal(page);resetInk(page);
    for(const owner of page.owners.values())if(owner.child)owner.child.releaseRange=null;
    page.owners.clear();page.tracked.clear();page.totalParts=0;
  }
  function retire(page){
    resetEpoch(page);
    page.negative=null;
    parents.delete(page.root);
  }
  function schedule(page,node=null){
    if(!live||!page.observer||parents.get(page.root)!==page)return;
    // Structural changes, removals and resize notifications win over local probes.
    if(!node)page.probes=null;
    else if(page.lastPaint?.canProbe){
      if(page.raf===null)page.probes=new Set();
      page.probes?.add(node);
    }
    if(page.raf!==null)return;
    page.raf=page.win.requestAnimationFrame(()=>{
      page.raf=null;
      if(!live)return;
      if(!page.root.isConnected){retire(page);return;}
      if(!page.owners.size){if(page.proposal)resetInk(page);else retire(page);return;}
      paint(page);
    });
  }
  function geometry(page){
    const {root,anchor}=page,preview=root.closest(".markdown-preview-view");
    if(!preview||!anchor?.isConnected)return null;
    const rootBox=root.getBoundingClientRect(),anchorBox=anchor.getBoundingClientRect(),viewBox=preview.getBoundingClientRect();
    const sx=anchorBox.width/anchor.offsetWidth,sy=rootBox.height/root.offsetHeight;
    if(!(sx>0&&sy>0&&Number.isFinite(sx)&&Number.isFinite(sy)&&rootBox.height>1))return null;
    const left=viewBox.left+(preview.clientLeft||0)*sx,right=left+preview.clientWidth*sx;
    const leftEdge=Math.max(rootBox.left-8*sx,left);
    const rightEdge=Math.min(rootBox.right+8*sx,right);
    if(rightEdge-leftEdge<2)return null;
    const stamp=[rootBox.left,rootBox.top,rootBox.width,rootBox.height,anchorBox.left,anchorBox.top,
      sx,sy,leftEdge,rightEdge,preview.clientWidth,viewBox.height].join(":");
    return {rootBox,anchorBox,left,right,sx,sy,leftEdge,rightEdge,stamp};
  }
  function paint(page){
    const {root,probes,lastPaint}=page;
    page.probes=null;page.lastPaint=null;
    const parts=[],measurements=new WeakMap();
    if(!page.index||page.proposal?.hot){page.action?.hide();page.layer?.replaceChildren();return;}
    // An intervening wrapper is not a preview. Reacquire only on a
    // regular paint when the sizer has become a direct child again.
    if(page.anchor&&page.mounts&&page.mountHost!==root.parentElement){
      watchHost(page);syncFill(page);
    }
    // The native host may preserve the sizer but replace its siblings.
    if(page.layer&&(!page.layer.isConnected||page.anchor?.parentNode!==root.parentNode)){
      removeInkLayer(page);
    }else if(page.fillHost&&!page.fillHost.classList.contains(fillClass))syncFill(page);
    const layout=probes&&lastPaint?.canProbe?geometry(page):null;
    if(layout&&layout.stamp===lastPaint.bounds.stamp&&root.ownerDocument.fonts?.status!=="loading"){
      let same=true;
      for(const node of page.tracked.keys())if(!root.contains(node)){same=false;break;}
      for(const node of probes){
        if(!same)break;
        const b=mgReadingMeasurePart(node),a=lastPaint.boxes.get(node);
        measurements.set(node,b);
        same=!!(a&&b&&a.left===b.left&&a.top===b.top&&a.right===b.right&&a.bottom===b.bottom);
      }
      if(same){page.lastPaint=lastPaint;return;}
    }
    page.action?.hide();
    for(const entry of page.owners.values())for(const p of entry.parts){
      if(!entry.valid||p.withdrawn||!root.contains(p.node))continue;
      let box=measurements.get(p.node);
      if(box===undefined){box=mgReadingMeasurePart(p.node);measurements.set(p.node,box);}
      if(box)parts.push(p);
    }
    if(!parts.length){page.layer?.replaceChildren();return;}
    if(!page.layer){
      // The decoration's own zero-height sibling supplies positioning. The
      // native sizer and its descendants don't gain a new containing block.
      page.anchor=root.ownerDocument.createElement("div");
      page.anchor.className="mg-reading-range-anchor";
      page.anchor.style.cssText=palette;
      page.anchor.setAttribute("aria-hidden","true");
      page.layer=root.ownerDocument.createElement("div");
      page.layer.className="mg-reading-range-layer";
      page.anchor.appendChild(page.layer);
      root.after(page.anchor);
      // Start after our own insertion; no extra delivery on first paint.
      if(page.mounts&&!page.mountHost)watchHost(page);
      syncFill(page);
    }
    if(plugin.settings.readingDependencyButton===true)syncAction(page);
    const bounds=layout||geometry(page);
    if(!bounds){page.layer.replaceChildren();return;}
    const {rootBox,anchorBox,sx,sy,leftEdge,rightEdge}=bounds;
    const base={left:leftEdge, right:rightEdge, top:rootBox.top};
    const x0=(base.left-anchorBox.left)/sx,y0=(base.top-anchorBox.top)/sy;
    const outlines=[];
    // Source runs don't bridge unmounted or unmapped non-empty source blocks.
    for(const r of mgReadingRuns(parts,page.index)){
      let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;
      for(const node of r.nodes){
        const b=measurements.get(node);
        if(b.width<1||b.height<1)continue;
        top=Math.min(top,b.top);bottom=Math.max(bottom,b.bottom);
        left=Math.min(left,b.left);right=Math.max(right,b.right);
      }
      if(right<=left||bottom<=top)continue;
      left=Math.max(base.left+1*sx,left-7*sx);right=Math.min(base.right-1*sx,right+7*sx);
      if(right<=left)continue;
      outlines.push({
        kind:r.range.kind,
        cls:MGR_FRAME+(r.s===r.range.a?" mg-reading-range-top":"")+
          (r.e===r.range.b?" mg-reading-range-bottom":""),
        x:(left-base.left)/sx,y:(top-base.top)/sy,w:(right-left)/sx,h:(bottom-top)/sy
      });
    }
    // Reuse overlay boxes; never move, clone, or set content of original math/text nodes.
    const layer=page.layer;
    const lBox=[x0,y0,(rightEdge-leftEdge)/sx,rootBox.height/sy].join(":");
    if(page.layer.dataset.mgRect!==lBox){
      page.layer.dataset.mgRect=lBox;
      page.layer.style.cssText="left:"+x0+"px;top:"+y0+"px;width:"+((rightEdge-leftEdge)/sx)+"px;height:"+(rootBox.height/sy)+"px";
    }
    for(let i=0;i<outlines.length;i++){
      const b=outlines[i];
      let el=layer.children[i];
      if(!el){el=root.ownerDocument.createElement("div");layer.appendChild(el);}
      if(el.className!==b.cls)el.className=b.cls;
      const value=b.x+":"+b.y+":"+b.w+":"+b.h;
      if(el.dataset.mgRect!==value||el.dataset.mgKind!==b.kind){
        el.dataset.mgRect=value;
        // Only the canonical, validated kind key may enter a variable name.
        const kind=el.dataset.mgKind=GRAPH_KIND_KEY.test(b.kind)?b.kind:"unknown";
        el.style.cssText="left:"+b.x+"px;top:"+b.y+"px;width:"+b.w+"px;height:"+b.h+"px;"+
          "--mg-reading-range-ink:var(--mg-reading-kind-"+kind+",var(--mg-reading-kind-unknown));";
      }
    }
    while(layer.childElementCount>outlines.length)layer.lastElementChild.remove();
    // Mixed pages still have useful fragment geometry. Only a complete,
    // one-to-one paint may qualify for a local layout probe on the next edit.
    const canProbe=parts.length===page.totalParts&&parts.length===page.owners.size&&
      parts.every(p=>{const b=measurements.get(p.node);return b.width>=1&&b.height>=1;});
    page.lastPaint={bounds,boxes:measurements,canProbe};
  }
  function syncParts(page,oldParts,newParts){
    if(oldParts.length===newParts.length&&oldParts.every((p,i)=>p.node===newParts[i].node))return;
    page.totalParts+=newParts.length-oldParts.length;
    const delta=new Map();
    for(const p of oldParts)delta.set(p.node,(delta.get(p.node)||0)-1);
    for(const p of newParts)delta.set(p.node,(delta.get(p.node)||0)+1);
    for(const [node,change] of delta){
      if(!change)continue;
      const before=page.tracked.get(node)||0,after=before+change;
      if(after>0){
        page.tracked.set(node,after);
        if(!before)page.observer?.observe(node);
      }else if(before){
        page.tracked.delete(node);page.observer?.unobserve(node);
      }
    }
  }
  function remove(page,el,owner){
    if(page.owners.get(el)!==owner)return;
    // Native reuse: an older child may unload after a replacement renderer
    // has already submitted this very same element.
    const proposal=page.proposal;
    if(proposal?.entries.get(el)?.ctx===owner.ctx&&proposal.id===owner.child?.renderer)
      dropSection(page,el);
    if(owner.child)owner.child.releaseRange=null;
    page.owners.delete(el);syncParts(page,owner.parts,[]);
    if(!page.owners.size){
      if(!page.proposal){retire(page);return;}
      const [candidate,entry]=page.proposal.entries.entries().next().value;
      entry.guard=true;hold(page,page.proposal,candidate,entry);
    }
    schedule(page); // batch replacement, no transient rebuild on native redraw
  }

  function refreshOwners(page,next,mirror,el){
    const change=mirror?.prior===page.source&&mirror?.changes;
    // An equal-length inline edit wholly inside this one verified fragment
    // can preserve geometry. Never infer that from string length alone.
    const ownerHere=page.owners.get(el),p=ownerHere?.parts[0];
    let local=false;
    if(page.lastPaint?.canProbe&&ownerHere?.valid&&ownerHere.parts.length===1&&p.node===el&&
       next?.doc&&change&&change.length===change.newLength&&change.iterChangedRanges){
      let n=0;
      change.iterChangedRanges((a,b,c,d)=>{
        local=++n===1&&a===c&&b===d&&b-a<=1024&&p.start<=a&&b<p.end&&
          !/[\r\n]/.test(page.source.slice(a,b))&&next.doc.lineAt(c).number===next.doc.lineAt(d).number;
      });
    }
    for(const owner of page.owners.values()){
      let valid=!!(change&&next?.doc&&owner.valid);
      if(valid){
        for(const part of owner.parts){
          if(change.touchesRange(part.start,part.end-1)){
            valid=false;break; // await a fresh exact host mapping for a changed fragment
          }
        }
      }
      if(valid){
        for(const part of owner.parts){
          const lo=change.mapPos(part.start,1), hi=change.mapPos(part.end,-1);
          const a=next.doc.lineAt(lo).number-1,b=next.doc.lineAt(Math.max(lo,hi-1)).number-1;
          const map=mgReadingBounds(next,a,b);
          if(!map||map.range.id!==part.range.id){valid=false;break;}
          Object.assign(part,map);part.withdrawn=false;
        }
      }
      if(!valid&&owner!==ownerHere)local=false;
      owner.valid=valid;
    }
    return local?ownerHere:null;
  }

  // Keep a bounded proposal while the CM set settles or a disk version
  // catches up. It owns no coordinates: the host must reproduce them.
  function clearProposal(page,keep=false){
    const task=page.proposal;
    if(!task)return;
    page.proposal=null;
    for(const entry of task.entries.values())if(entry.hook)entry.hook.releaseRange=null;
    task.entries.clear();task.previous=null;
    if(!keep)leave(page);
  }
  function dropSection(page,el){
    const task=page.proposal,entry=task?.entries.get(el);
    if(!entry)return;
    if(entry.hook)entry.hook.releaseRange=null;
    task.entries.delete(el);
    if(!task.entries.size||entry.guard)clearProposal(page);
  }
  function hold(page,task,el,entry){
    const owner=page.owners.get(el);
    if(entry.hook||owner&&owner.ctx===entry.ctx&&owner.child?.renderer===task.id)return;
    entry.hook=attachHook(el,entry.ctx,task.id,()=>{
      if(page.proposal===task&&task.entries.get(el)===entry)dropSection(page,el);
    });
  }
  function stage(page,el,ctx,id,info,hot,stamp){
    const channel=join(page);
    let task=page.proposal;
    const replacement=!task||task.id!==id||task.hot!==hot||(!hot&&task.text!==info.text);
    if(replacement){
      // Two proposals can arrive before a single read finishes. Retain at
      // most one alternate renderer until the source proves which is live.
      const previous=task&&!hot&&channel.read?
        {id:task.id,text:task.text,entries:[...task.entries]}:null;
      if(task)clearProposal(page,true);
      task=page.proposal={text:info.text,id,stamp,hot,entries:new Map(),previous,misses:0};
      if(hot)schedule(page);
    }
    task.text=info.text;task.stamp=stamp;
    const owner=page.owners.get(el);
    if(!hot&&owner?.valid&&!stillOwned(page,el)){
      owner.valid=false;schedule(page);
    }
    const prior=task.entries.get(el);
    if(prior?.guard){prior.ctx=ctx;return;}
    if(prior?.ctx!==ctx&&(prior||task.entries.size<MGR_MAX_PARTS)){
      if(prior?.hook)prior.hook.releaseRange=null;
      // One provisional render child covers the initial cold read.
      // Losing its host cancels the batch; no inactive paragraph hook per row.
      const guard=!hot&&!page.owners.size&&!task.entries.size;
      const entry={ctx,hook:null,guard};
      task.entries.set(el,entry);
      if(guard||hot||task.misses||owner&&owner.ctx!==ctx)hold(page,task,el,entry);
    }
    if(!hot&&!channel.read&&(changed(channel.snapshot)||replacement&&page.source!==info.text))verify(channel);
  }
  // An old host callback may target an element which is now owned by a
  // newer renderer. Only preserve it when that owner can still reproduce the
  // exact source AND every mapped part on this same mounted element.
  function stillOwned(page,el){
    const owner=page.owners.get(el);
    if(!owner?.valid||!page.index||page.quarantine||page.proposal?.hot||
       owner.child?.dead||owner.ctx.sourcePath!==page.path||
       (owner.ctx.docId??null)!==owner.child?.renderer)return false;
    try{
      const info=owner.ctx.getSectionInfo(el);
      if(!info||info.text!==page.source)return false;
      const parts=mgReadingMappedParts(el,info,owner.ctx,page.index);
      return parts.length===owner.parts.length&&parts.every((p,i)=>{
        const old=owner.parts[i];
        return p.node===old.node&&p.s===old.s&&p.e===old.e&&p.range.id===old.range.id;
      });
    }catch{return false;}
  }
  function section(page,el,ctx,id){
    if(!live||parents.get(page.root)!==page||!el.isConnected||mgReadingPreviewRoot(el)!==page.root||
       ctx?.sourcePath!==page.path||(ctx.docId??null)!==id)return null;
    try{return ctx.getSectionInfo(el);}catch{return null;}
  }
  function replay(page,proof){
    const task=page.proposal;
    const match=task?.text===proof.text?task:task?.previous?.text===proof.text?task.previous:null;
    const entries=new Map(match?.entries);
    if(task){
      task.previous=null;
      if(match||task.hot)clearProposal(page,true);
      else if(++task.misses>=3){
        clearProposal(page,true);
        if(!visible(page)){retire(page);return;}
      }else for(const [el,e] of task.entries){
        if(!el.isConnected||mgReadingPreviewRoot(el)!==page.root||e.hook?.dead)dropSection(page,el);
        else hold(page,task,el,e);
      }
    }
    // An existing section may be reused without any new callback at all.
    // Only its own live context can supply current section coordinates.
    for(const [el,owner] of page.owners){
      if(entries.has(el)||owner.child?.dead)continue;
      if(page.source!==proof.text||!page.index||!owner.valid||owner.parts.some(p=>p.withdrawn))
        entries.set(el,owner);
    }
    for(const [el,{ctx,hook,child}] of entries){
      if(hook?.dead||child?.dead)continue;
      const info=section(page,el,ctx,child?child.renderer:match?.id);
      if(info?.text===proof.text)process(el,ctx,info,proof);
    }
    leave(page);
  }
  function visible(page){
    for(const owner of page.owners.values())if(owner.valid&&owner.parts.some(p=>!p.withdrawn))return true;
    return false;
  }
  function changed(snapshot){
    const stat=snapshot?.file?.stat;
    return !snapshot||stat?.mtime!==snapshot.mtime||stat?.size!==snapshot.size;
  }
  // One file read and at most one parse across all matching panes. A new
  // save supersedes any in-flight response, including same-stat replacements.
  function verify(channel,expected=null){
    const {path,file}=channel,vault=plugin.app.vault;
    for(const page of channel.pages)if(!page.root.isConnected)retire(page);
    if(!channel.pages.size)return;
    if(!file||file.path!==path||file.extension!=="md"||typeof vault.cachedRead!=="function"||
       vault.getAbstractFileByPath(path)!==file){
      for(const page of channel.pages)retire(page);
      return;
    }
    const ticket={file,mtime:file.stat?.mtime,size:file.stat?.size};
    revoke(channel);
    // Stop waiting when the page closes or a revision supersedes it. Native
    // I/O cannot be cancelled; a settled race breaks its link to our session.
    const delivery=channel.read={};
    const detached=new Promise(resolve=>{delivery.release=resolve;});
    const accept=text=>{
      if(!live||channel.read!==delivery)return;
      revoke(channel);
      if(file.path!==path||vault.getAbstractFileByPath(path)!==file){
        for(const page of channel.pages)retire(page);
        return;
      }
      if(typeof text!=="string"||changed(ticket)||shared.mirror?.editing(path)){
        channel.snapshot=null;
        for(const page of channel.pages)if(!page.proposal?.hot)clearProposal(page);
        return;
      }
      // A closing editor can be ahead of disk. Never revive a withdrawn
      // section from the old file while the actual save is still pending.
      if(expected&&(expected.length!==text.length||!mgTextEqualsString(expected,text))){
        for(const page of channel.pages)if(page.proposal)
          for(const [el,entry] of page.proposal.entries)hold(page,page.proposal,el,entry);
        return;
      }
      const pages=[...channel.pages];
      if(!pages.length)return;
      const prior=channel.snapshot;
      const index=prior?.text===text?prior.index:text.includes("<!-- math-range:start ")?mgReadingIndex(text):null;
      channel.snapshot={...ticket,text,index};
      channel.structural=false;
      let present;
      for(const page of pages){
        if(!page.root.isConnected){retire(page);continue;}
        page.file=file;
        if(page.index&&page.source!==text){
          present??=new Map(index?.ranges.map(r=>[r.id,r]));
          // A range can be moved to a different paragraph without changing
          // its ID or its line count. Do not leave the old paragraph framed.
          const decided=new Map();
          suppress(page,r=>{
            if(decided.has(r.id))return decided.get(r.id);
            const n=present.get(r.id);
            // Keep the original paragraph when only the boundaries of a
            // preceding sibling were removed. Identical repeated sentences
            // at a different position are not a valid mapping.
            let differs=!n||r.b-r.a!==n.b-n.a||
              (r.order!==undefined?r.order!==n.order:r.a!==n.a&&page.index.count-r.b!==index.count-n.b);
            for(let i=0;!differs&&i<=r.b-r.a;i++)
              differs=page.index.line(r.a+i)!==index.line(n.a+i);
            decided.set(r.id,differs);
            return differs;
          });
        }
        replay(page,channel.snapshot);
      }
    };
    Promise.resolve().then(()=>channel.read===delivery
      ?Promise.race([vault.cachedRead(file),detached]):null
    ).then(accept,()=>accept(null));
  }
  function vaultChanged(paths){
    if(!live||!paths||!sources.size)return;
    for(const path of paths){
      const channel=sources.get(path);
      if(!channel)continue;
      if(shared.mirror?.editing(path)){channel.snapshot=null;continue;}
      if([...channel.pages].some(p=>p.proposal||p.owners.size))verify(channel);
    }
  }
  function settled(path,closing=false,field=null,doc=null){
    if(!live)return;
    const channel=sources.get(path);
    if(!channel)return;
    const affected=channel.structural||[...channel.pages].some(page=>page.proposal?.hot);
    if(!affected)return;
    if(closing&&!shared.mirror?.editing(path)){
      verify(channel,doc);
      return;
    }
    if(field?.phase!=="ready")return;
    const present=new Set();
    field.set.between(0,MAX_DOC_CHARS,(_a,_b,v)=>{present.add(v.id);});
    let proof;
    for(const page of [...channel.pages]){
      if(!page.root.isConnected){retire(page);continue;}
      if(page.index)suppress(page,r=>!present.has(r.id));
      if(!proof){
        const texts=new Set([page.proposal?.text,page.source]);
        for(const [el,owner] of page.owners){
          if(owner.child?.dead)continue;
          const info=section(page,el,owner.ctx,owner.child?.renderer);
          if(info){texts.add(info.text);break;}
        }
        for(const text of texts){
          if(typeof text!=="string")continue;
          const mirror=shared.mirror?.find(path,text,page.source);
          if(mirror?.field?.phase==="ready"){proof={text,mirror,index:mgReadingHotIndex(mirror)};break;}
        }
      }
      if(proof)replay(page,proof);
      else if(page.proposal?.hot)clearProposal(page);
    }
    // If the renderer had no current section when CM settled, retain
    // the transition through teardown so that disk can authorize it.
    channel.structural=!proof;
  }
  // Undoing a mark removes only comments. Native Reading may reuse the
  // whole rendered paragraph without sending any replacement callback.
  // Retire that ink from the editor's accumulated map, not from docId or
  // line count. Other frame IDs keep their verified geometry and owners.
  function suppress(page,missing){
    let changed=false;
    for(const owner of page.owners.values()){
      if(!owner.valid)continue;
      for(const p of owner.parts){
        if(p.withdrawn||!missing(p.range))continue;
        changed=p.withdrawn=true;
      }
    }
    if(changed)schedule(page);
  }
  function structural(item,update){
    const channel=sources.get(item.group.path);
    if(!live||!channel)return;
    channel.structural=true;revoke(channel);channel.snapshot=null;
    const {startState,state,changes}=update,before=index.revision(startState);
    const doc=startState.doc,next=state.doc;
    const missing=new Set();
    // Different reading panes can be several versions apart. Locate the
    // actual old boundary in CM, not by looking up a line in the slower
    // pane. Only IDs already validated by the editor can retire other ink.
    function cut(row,id,open,map){
      if(!map.touchesRange(row.from,row.to))return;
      const current=next.lineAt(map.mapPos(row.to,-1)).text;
      if(open?MATH_RANGE_MARKER.exec(current)?.[1]!==id:!current.startsWith("<!-- math-range:end "+id+" "))missing.add(id);
    }
    if(before?.phase==="ready"){
      changes.iterChangedRanges((a,b)=>{
        const lo=Math.max(0,doc.lineAt(a).from-1),hi=Math.min(doc.length,doc.lineAt(b).to+2);
        before.set.between(lo,hi,(start,end,value)=>{
          cut(doc.lineAt(start-1),value.id,true,changes);
          cut(doc.lineAt(end),value.id,false,changes);
        });
      });
    }else if(item.pending){
      // More than one structural edit before settle: the live RangeSet
      // may already be stale. Use only an owner with a proven change map.
      let marker=false;
      changes.iterChangedRanges((a,b)=>{
        const row=doc.lineAt(a);
        if(b>row.to||row.text.startsWith("<!-- math-range:"))marker=true;
      });
      if(!marker)return;
      const seen=new Set();
      for(const page of channel.pages){
        if(!page.index||page.source!==item.basis)continue;
        for(const owner of page.owners.values())for(const {range:r} of owner.parts){
          if(seen.has(r.id))continue;
          seen.add(r.id);
          for(const n of [r.open,r.close]){
            const from=page.index.from(n);
            cut({from,to:from+page.index.line(n).length},r.id,n===r.open,item.pending);
          }
        }
      }
    }
    if(missing.size)for(const page of channel.pages)
      if(page.index)suppress(page,r=>missing.has(r.id));
  }
  function watchHost(page){
    const {root,mounts}=page;
    const host=root.parentElement;
    // Rebind the same observer if the live sizer moves to a new preview.
    if(page.mountHost){
      mounts.disconnect();
      mounts.observe(root,{childList:true});
      // An unchanged geometry probe may skip the normal paint-time binding.
      if(page.action){
        if(page.anchor?.parentElement===host)syncAction(page);
        else page.action.dispose();
      }
    }
    page.mountHost=host?.classList.contains("markdown-preview-view")?host:null;
    if(page.mountHost)mounts.observe(page.mountHost,{childList:true});
  }
  function watchMounts(page){
    if(page.mounts||typeof page.win.MutationObserver!=="function")return;
    const {root}=page;
    const observer=new page.win.MutationObserver(records=>{
      if(!live||page.mounts!==observer||parents.get(root)!==page)return;
      // The host may temporarily park the sizer in a fragment. A sibling
      // change alone must not retire its section owners or cancel a remount.
      if(!root.isConnected&&records.some(r=>r.target===root)){retire(page);return;}
      if(page.mountHost&&root.isConnected&&page.mountHost!==root.parentElement){
        watchHost(page);
        if(page.anchor&&page.anchor.parentElement!==root.parentElement)removeInkLayer(page);
        else syncFill(page);
      }
      // A host may remove only the ink sibling, without reprocessing a
      // single section. Release isolation before paint, without repainting.
      for(const record of records){
        if(record.target!==root){
          const {anchor}=page;
          if(record.target===page.mountHost&&anchor&&
             (Array.prototype.includes.call(record.removedNodes,anchor)||Array.prototype.includes.call(record.addedNodes,anchor)||
              Array.prototype.includes.call(record.removedNodes,root)||Array.prototype.includes.call(record.addedNodes,root))){
            if(!anchor.isConnected||!root.isConnected)page.action?.hide();
            syncFill(page);
          }
          continue;
        }
        for(const node of record.addedNodes){
          if(node.nodeType!==1||node.parentNode!==root||page.owners.has(node))continue;
          const ctx=deferred.get(node)||page.mountCtx;
          if(!ctx||ctx.sourcePath!==page.path||(typeof ctx.docId==="string"?ctx.docId:null)!==page.docId)continue;
          // A recycled native element is not evidence of a valid mapping.
          // Resolve it against the same verified source before admitting it.
          let info;
          try{info=ctx.getSectionInfo(node);}catch{continue;}
          if(!info||info.text!==page.source||page.quarantine)continue;
          pending.delete(node);deferred.delete(node);
          process(node,ctx,info);
        }
      }
    });
    observer.observe(root,{childList:true});
    page.mounts=observer;
  }
  function process(el,ctx,mapped,proof=null){
    if(!live||!el||typeof ctx?.getSectionInfo!=="function"||typeof ctx.addChild!=="function")return;
    const root=mgReadingPreviewRoot(el);
    if(!root||!el.isConnected)return false;
    const win=root.ownerDocument.defaultView;
    if(!win?.requestAnimationFrame||typeof win.ResizeObserver!=="function")return;
    let page=parents.get(root);
    const abandon=()=>{
      if(!page)return;
      // A null callback from a different renderer has no authority over
      // another child's still-pending, independently verified proposal.
      const waiting=page.proposal?.entries.get(el);
      if(waiting&&waiting.ctx!==ctx)return;
      dropSection(page,el);
      const owner=page.owners.get(el);
      if(owner&&!stillOwned(page,el))remove(page,el,owner);
    };
    let info=mapped;
    if(!info)try{info=ctx.getSectionInfo(el);}catch{info=null;}
    if(!info&&page){
      if(stillOwned(page,el))return;
      const owner=page.owners.get(el);
      if(owner&&owner.ctx===ctx&&page.path===ctx.sourcePath&&!owner.child?.dead){
        // Section data can be temporarily unavailable. Withdraw its ink,
        // but let the native child supply a fresh mapping on the next proof.
        owner.valid=false;schedule(page);return;
      }
    }
    if(!info||typeof info.text!=="string"||!Number.isSafeInteger(info.lineStart)||!Number.isSafeInteger(info.lineEnd)
       ||info.lineStart<0||info.lineEnd<info.lineStart){abandon();return;}
    if(!page){
      page={root,win,path:null,docId:null,epoch:0,retired:[],source:null,priorSource:null,channel:null,proposal:null,index:null,owners:new Map(),tracked:new Map(),totalParts:0,observer:null,raf:null,anchor:null,layer:null,releaseMirror:null,checkedStamp:null,rejectedText:null,quarantine:false,negative:null};
      parents.set(root,page);
    }
    const path=ctx.sourcePath;
    if(typeof path!=="string"||!path.endsWith(".md")){abandon();return;}
    const id=typeof ctx.docId==="string"?ctx.docId:null;
    if(!proof&&page.file&&page.path===path&&
       !shared.mirror?.editing(path)&&plugin.app.vault.getAbstractFileByPath(path)!==page.file){
      retire(page);return process(el,ctx,info);
    }
    if(page.path!==path){
      resetEpoch(page);page.path=path;page.docId=id;page.file=null;page.retired.length=0;
      page.source=null;page.priorSource=null;page.index=null;page.checkedStamp=null;
      page.negative=null;page.rejectedText=null;page.quarantine=false;
    } else if(page.docId!==id){
      // An old ID alone cannot rule out a fresh, byte-verified Undo.
      if(id&&page.retired.includes(id)&&info.text===page.source&&stillOwned(page,el))return;
      if(page.source===null)page.docId=id;
      // A different docId on live content is only a proposal. It cannot retire
      // the current verified renderer until a differing raw source is proved.
    }
    const channel=page.channel??sources.get(path),proposal=page.proposal,editing=shared.mirror?.editing(path);
    // A later pane of the same active file can use this exact checked version.
    if(!proof&&!editing&&(!page.channel||page.source!==info.text)&&!channel?.read&&!channel?.structural&&channel?.snapshot?.text===info.text&&
       !changed(channel.snapshot)&&plugin.app.vault.getAbstractFileByPath(path)===channel.file)
      proof=channel.snapshot;
    if(page.negative===info.text&&!page.index&&!proposal)return;
    if(page.source===null&&!page.index&&proposal?.text!==info.text&&!proof){
      if(info.text.length>MAX_DOC_CHARS||!info.text.includes("<!-- math-range:start ")||!info.text.includes("<!-- math-range:end ")){
        page.negative=info.text;
        return; // normal Markdown: no extra I/O, parse or editor subscription
      }
    }
    let ticket=null,edited=null;
    const stamp=shared.mirror?.stamp(path)??0;
    const unchecked=!proof&&(editing?channel?.structural||page.checkedStamp!==stamp:
      channel?.read||channel?.structural||channel?.snapshot&&channel.snapshot.text!==info.text);
    if(info.text!==page.source||!page.index||page.quarantine||proposal?.hot||unchecked){
      if(!proof&&proposal?.hot&&proposal.text===info.text&&proposal.id===id&&proposal.stamp===stamp){
        stage(page,el,ctx,id,info,true,stamp);return;
      }
      if(!proof&&editing&&page.checkedStamp===stamp&&page.rejectedText===info.text)return;
      const mirror=proof?.mirror??(editing?shared.mirror.find(path,info.text,page.source):null);
      if(mirror?.stale){stage(page,el,ctx,id,info,true,stamp);return;}
      if(!mirror&&!proof&&(!editing||page.source===null)){
        if(info.text.length<=MAX_DOC_CHARS)stage(page,el,ctx,id,info,false,stamp);
        return;
      }
      if(!mirror&&editing){
        if(page.proposal?.hot||info.text===page.priorSource||info.text===page.source)return;
        if(stillOwned(page,el)&&shared.mirror.find(path,page.source,page.source)?.field?.phase==="ready")return;
      }
      if(mirror&&channel)channel.snapshot=null;
      if(mirror&&page.proposal)clearProposal(page);
      ticket=mirror?.ticket;
      page.checkedStamp=stamp;
      const cold=proof&&!editing;
      const next=proof?.index??(mirror?mgReadingHotIndex(mirror):null);
      if(!mirror&&!cold){
        if(page.source!==null){
          if(page.docId!==id){
            // An unproven foreign renderer must not invalidate a live verified
            // epoch. Its own reused fragment, if any, is the only thing we can drop.
            abandon();if(page.owners.size)schedule(page);return;
          }
          // Unknown external edits invalidate existing ink, but unknown/late
          // callbacks cannot replace the last verified source or renderer ID.
          page.rejectedText=info.text;page.quarantine=true;
          for(const owner of page.owners.values())owner.valid=false;
          if(page.owners.size)schedule(page);
        }
        return;
      }
      if(next&&info.lineEnd>=next.count){abandon();return;}
      if(info.text!==page.source){
        edited=refreshOwners(page,next,mirror,page.docId===id&&!page.quarantine?el:null);
        page.priorSource=page.source;page.epoch++;
        if(page.docId!==id){
          if(page.docId){page.retired.push(page.docId);if(page.retired.length>4)page.retired.shift();}
          page.docId=id;
        }
      }
      page.source=info.text;page.index=next;page.negative=next?null:info.text;
      page.quarantine=false;page.rejectedText=null;
      if(page.owners.size&&!edited)schedule(page);
    }
    if(!page.index)return;
    if(id!==page.docId&&proof)page.docId=id;
    if(id===page.docId)page.mountCtx=ctx;
    const parts=mgReadingMappedParts(el,info,ctx,page.index);
    const prev=page.owners.get(el);
    // A formerly marked native paragraph can remain mounted through Undo.
    // Keep only its live child/ctx (no obsolete coordinates) for Redo.
    if(!parts.length&&!prev)return;
    if(!prev&&page.owners.size>=MGR_MAX_PARTS||page.totalParts-(prev?.parts.length||0)+parts.length>MGR_MAX_PARTS){
      if(prev)remove(page,el,prev);
      return;
    }
    const owner=prev||{parts:[],valid:true};
    join(page);
    page.file=page.channel.file;
    if(!page.releaseMirror&&shared.mirror)page.releaseMirror=shared.mirror.retain(path,page.source,ticket);
    page.checkedStamp=shared.mirror?.stamp(path)??0;
    if(!page.observer){
      page.observer=new win.ResizeObserver(()=>schedule(page));
      page.observer.observe(root);
      watchMounts(page);
    }
    const a=owner.parts[0],b=parts[0];
    const probe=prev&&(prev.valid||edited===prev)&&page.docId===id&&parts.length===1&&
      owner.parts.length===1&&a.node===el&&b.node===el&&a.start===b.start&&a.end===b.end&&
      a.s===b.s&&a.e===b.e&&a.range.id===b.range.id&&a.range.kind===b.range.kind&&a.range.a===b.range.a&&a.range.b===b.range.b;
    syncParts(page,owner.parts,parts);
    owner.parts=parts;owner.valid=parts.length>0;
    page.owners.set(el,owner);
    // Repeated calls may provide a new context wrapper for the same live
    // section. Don't add an inert render child on each identical replay.
    const replaced=owner.epoch!==page.epoch&&owner.ctx!==ctx;
    owner.epoch=page.epoch;owner.ctx=ctx;
    if(replaced||owner.child?.renderer!==id){
      if(owner.child)owner.child.releaseRange=null;
      owner.child=attachHook(el,ctx,id,()=>remove(page,el,owner));
    }
    schedule(page,probe?el:null);
    return true;
  }
  function attachHook(el,ctx,id,release){
    // Reuse the otherwise empty lifecycle hook only in the same host renderer.
    let byElement=hooks.get(ctx);
    if(!byElement){byElement=new WeakMap();hooks.set(ctx,byElement);}
    let hook=byElement.get(el);
    const attach=!hook||hook.dead||hook.releaseRange||hook.renderer!==id;
    if(attach)hook=new ReadingOwner(el);
    hook.renderer=id;hook.releaseRange=release;
    if(attach){
      try{ctx.addChild(hook);byElement.set(el,hook);}
      catch{hook.releaseRange=null;release();return null;}
    }
    return hook;
  }
  function accept(el,ctx){
    if(!live||!el?.closest||el.closest(MG_EXCERPT))return;
    // A postprocessor can outlive its child and the whole native page. An
    // actually remounted element may enter again, but don't queue detached
    // work for an already unloaded section.
    if(!el.isConnected&&unloaded.has(el))return;
    if(el.isConnected){unloaded.delete(el);pending.delete(el);deferred.delete(el);}
    if(process(el,ctx)!==false||el?.isConnected||!live)return;
    deferred.set(el,ctx);
    if(pending.size>=MGR_MAX_PARTS)return;
    // One deferred batch per host window for sections inserted after processing.
    const win=el.ownerDocument.defaultView;
    if(!win?.requestAnimationFrame)return;
    pending.set(el,{win,ctx});
    if(!mountJobs.has(win)){
      mountJobs.set(win,win.requestAnimationFrame(()=>{
        mountJobs.delete(win);
        for(const [node,item] of pending){
          if(item.win!==win)continue;
          pending.delete(node);
          if(live&&node.isConnected){deferred.delete(node);process(node,item.ctx);}
        }
      }));
    }
  }
  function dispose(){
    if(!live)return;
    live=false;
    for(const [win,key] of mountJobs)win.cancelAnimationFrame(key);
    mountJobs.clear();pending.clear();
    for(const channel of sources.values())for(const page of channel.pages)retire(page);
  }
  // Reuse only an already verified and mounted first fragment of this frame
  // in this MarkdownView. Never seek by visible text or poll a virtual page.
  function reveal(container,path,id,text,line){
    if(!live||!container)return false;
    for(const page of sources.get(path)?.pages??[]){
      if(page.path!==path||!container.contains(page.root)||!page.index||
         page.proposal?.hot||page.quarantine||page.channel?.read||page.source!==text||parents.get(page.root)!==page)continue;
      for(const owner of page.owners.values())if(owner.valid){
        for(const part of owner.parts){
          const el=part.node;
          if(part.withdrawn||part.range.id!==id||part.s!==line||part.range.a!==line)continue;
          const snapshot=page.channel?.snapshot;
          if(snapshot&&snapshot.text!==text&&snapshot.index?.range(line,line)?.id!==id)continue;
          if(el.isConnected&&
             mgReadingPreviewRoot(el)===page.root&&el.getClientRects().length&&el.scrollIntoView){
            el.scrollIntoView({block:"center",inline:"nearest"});
            return true;
          }
        }
      }
    }
    return false;
  }
  return {accept,settled,structural,vaultChanged,reveal,refreshSettings,dispose};
}

const {MarkdownRenderChild,editorInfoField,editorLivePreviewField,setIcon}=require("obsidian");
const canRead=typeof MarkdownRenderChild==="function"&&typeof plugin.registerMarkdownPostProcessor==="function";
// The host owns each render child. A detached hook must not hold a prior
// session, source, owner, context or observer; never retarget it across hosts.
const hooks=new WeakMap(),unloaded=new WeakSet();
const ReadingOwner=canRead?class extends MarkdownRenderChild{
  onunload(){
    this.dead=true;
    if(this.containerEl)unloaded.add(this.containerEl);
    const release=this.releaseRange;this.releaseRange=null;release?.();
  }
}:null;
const shared={mirror:null};
const editors=new Set();
let session=null,index=null,disposed=false;
function reading(enabled){
  if(disposed||!canRead)return;
  if(!!session===enabled){session?.refreshSettings();return;}
  if(enabled){
    if(index){
      shared.mirror=mgReadingMirror(index,editorInfoField);
      for(const item of editors)item.mirror=shared.mirror.attach(item.editor);
    }
    session=newReadingSession(shared);
  }else{
    const old=session;session=null;
    old.dispose();
    for(const item of editors){item.mirror?.destroy();item.mirror=null;}
    shared.mirror=null;
  }
}
function attachEditor(){
  if(typeof plugin.registerEditorExtension!=="function"||!editorInfoField)return;
  let state,view,language;
  try{state=require("@codemirror/state");view=require("@codemirror/view");}
  catch{return;}
  try{language=require("@codemirror/language");}catch{language=null;}
  if(!state.StateField?.define||!state.StateEffect?.define||!state.RangeValue||
     !state.RangeSet?.of||!view.ViewPlugin?.fromClass||
     typeof view.layer!=="function"||typeof view.RectangleMarker!=="function")return;
  index=createMathRangeExtension(state);
  const outline=mgCreateMathRangeBoxLayer({
    layer:view.layer,RectangleMarker:view.RectangleMarker,
    rangesBetween:index.rangesBetween,revision:index.revision,
    foldedRanges:language?.foldedRanges,editorInfoField,livePreviewField:editorLivePreviewField
  });
  if(!outline){index=null;return;}
  const settle=view.ViewPlugin.fromClass(class{
    constructor(editor){
      if(disposed)return;
      this.editor=editor;this.pending=null;this.mirror=shared.mirror?.attach(editor);
      editors.add(this);this.schedule();
    }
    schedule(){
      if(this.pending!=null){clearTimeout(this.pending);this.pending=null;}
      if(disposed||!this.editor||index.status(this.editor.state)?.phase!=="stale")return;
      this.pending=setTimeout(()=>{
        this.pending=null;
        if(!disposed&&this.editor&&index.status(this.editor.state)?.phase==="stale"){
          const path=this.editor.state.field(editorInfoField,false)?.file?.path;
          this.editor.dispatch({effects:index.rebuildEffect.of(null)});
          if(path)session?.settled(path,false,index.revision(this.editor.state));
        }
      },350);
    }
    update(update){
      const changed=this.mirror?.update(update);
      if(changed)session?.structural(changed,update);
      if(update.docChanged)this.schedule();
    }
    destroy(){
      if(this.pending!=null)clearTimeout(this.pending);
      const path=this.editor?.state.field(editorInfoField,false)?.file?.path;
      const doc=this.editor?.state.doc;
      this.pending=null;this.editor=null;this.mirror?.destroy();this.mirror=null;
      if(path)session?.settled(path,true,null,doc);
      editors.delete(this);
    }
  });
  plugin.registerEditorExtension([index.extension,settle,outline]);
}
function dispose(){
  if(disposed)return;
  reading(false);disposed=true;
  for(const editor of editors)editor.destroy();
  if(plugin.rangeFrames===controller)plugin.rangeFrames=null;
}
const controller={get enabled(){return !!session;},get index(){return index;},reading,
  vaultChanged(paths){session?.vaultChanged(paths);},
  reveal(...args){return session?.reveal(...args)??false;}};
plugin.register(dispose);
try{
  attachEditor();
  // Exactly one host registration. A stopped session no longer owns a single
  // page, mirror, deferred mount, observer, or in-flight verification ticket.
  if(canRead)plugin.registerMarkdownPostProcessor((el,ctx)=>session?.accept(el,ctx),1000);
  reading(plugin.settings.readingFrames!==false);
  return controller;
}catch(error){dispose();throw error;}
}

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

class MathGraphPrototype extends Plugin {
  async onload() {
    const windows=this.graphWindows=installGraphWindows(this);
    let settings;
    try{settings=normalizeGraphSettings(await this.loadData());}
    catch{
      if(this.graphWindows!==windows)return;
      settings=normalizeGraphSettings();new Notice(graphText(settings,"settingsReadFail"));
    }
    if(this.graphWindows!==windows)return;
    this.settings=settings;
    this.graphRefresh=MGIndex.installGraphRefresh(this,{...MGIndex,scan,proofAffectedPaths,graphText,invalidateReaders:(vault,paths)=>{
      mgInvalidateVisits(vault,paths);this.rangeFrames?.vaultChanged(paths);
    },editorAPI:graphHostEditorAPI()});
    try{registerQueryApi(this,window);}
    catch(e){new Notice(graphText(this.settings,"apiFail")+e.message);}
    this.wikiBacklinks=null;
    if(this.app.metadataCache?.on)this.registerEvent(this.app.metadataCache.on("resolved",()=>{this.wikiBacklinks=null;}));
    this.register(()=>{this.wikiBacklinks=null;});
    mgInstallReaderHost(this);
    this.registerHoverLinkSource?.(GRAPH_READER_HOVER,{display:this.manifest?.name||"Math Dependency Prototype",defaultMod:false});
    this.registerView(PAPER_VIEW,leaf=>new PaperGraphView(leaf,this));
    this.notifyBasesGraph=registerMathBasesView(this);
    this.register(()=>{this.notifyBasesGraph=null;});
    this.addSettingTab(new MathGraphSettingsTab(this));
    try{this.rangeFrames=installRangeFrames(this,MGIndex.rangeGrammar);}
    catch(e){console.error(e);new Notice(graphText(this.settings,"framesUnavailable"));}
    this.authorEpoch=0;
    if(this.app.workspace.on){
      const invalidateAuthor=()=>{this.authorEpoch++;};
      this.registerEvent(this.app.workspace.on("active-leaf-change",invalidateAuthor));
      this.registerEvent(this.app.workspace.on("editor-change",invalidateAuthor));
    }
    this.register(()=>{this.authorRequest=null;this.templatePicker?.close?.();this.templatePicker=null;});
    this.localeCommandsRegistered=false;
    this.installLocaleCommands();
    installLocalTheoremWrapper(this);
    this.graphLauncherLive=true;this.graphLauncherMenu=null;
    this.register(()=>{this.graphLauncherLive=false;this.graphLauncherMenu?.hide();this.graphLauncherMenu=null;});
    this.localeRibbon=this.addRibbonIcon("network",graphText(this.settings,"ribbon"),event=>this.graphWindows===windows&&this.openGraphLauncher({event,source:"ribbon"}));
    this.localeRibbon.setAttribute("aria-haspopup","menu");
    if(!this.localeRibbon.hasAttribute("tabindex"))this.localeRibbon.setAttribute("tabindex","0");
    if(!this.localeRibbon.hasAttribute("role"))this.localeRibbon.setAttribute("role","button");
    this.registerDomEvent(this.localeRibbon,"keydown",event=>{
      if(this.graphWindows!==windows||event.defaultPrevented||event.repeat||graphCompositionKey(event)||(event.key!=="Enter"&&event.key!==" "))return;
      event.preventDefault();event.stopImmediatePropagation();
      this.openGraphLauncher({event,source:"ribbon"});
    },true);
    installGraphFileMenu(this,TFile,()=>graphText(this.settings,"graphFileMenu"));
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
      try { await showPaperGraph(this.app,el,renderCtx,src,valid=>this.getLatestIndex(valid),this.settings); }
      catch(e){if(live)el.createEl("p",{text:graphText(this.settings,"overviewError")+e.message,cls:"mg-warning"});}
    });
  }
  openGraphLauncher(options={}){
    if(!this.graphLauncherLive)return false;
    const context=graphLauncherContext(this,options);
    if(!context){
      if(options.source!=="file")new Notice(graphText(this.settings,"graphLauncherNeedNote"));
      return false;
    }
    const tr=graphTranslator(this.settings),actions=graphLauncherActions(context);
    // Menu closures keep only the chosen file path, scalar routing hints and folder/tag choices.
    const owner=this.graphWindows,captured={file:context.file,path:context.path,book:context.book};
    const {position,doc}=graphLauncherPosition(options.event,this.localeRibbon);
    this.graphLauncherMenu?.hide();
    const menu=new Menu();
    if(Platform?.isDesktopApp)menu.setUseNativeMenu?.(true);
    this.graphLauncherMenu=menu;
    menu.onHide?.(()=>{if(this.graphLauncherMenu===menu)this.graphLauncherMenu=null;});
    for(const action of actions)menu.addItem(item=>item.setTitle(tr(action.label,{title:action.title||""})).setIcon(action.icon)
      .onClick(()=>{if(owner===this.graphWindows)void this.runGraphLauncherAction(captured,action);}));
    const show=()=>{
      if(this.graphLauncherLive&&this.graphLauncherMenu===menu)menu.showAtPosition(position,doc);
    };
    // Let the enclosing file menu finish dismissing before opening a second host menu.
    if(options.source==="file")queueMicrotask(show);else show();
    return true;
  }
  async runGraphLauncherAction(context,action){
    const {file,path,book}=context;
    const owner=this.graphWindows;
    const valid=()=>owner===this.graphWindows&&this.graphLauncherLive&&file.extension==="md"&&file.path===path&&this.app.vault.getAbstractFileByPath(path)===file;
    if(!valid()){
      if(this.graphLauncherLive)new Notice(graphText(this.settings,"graphLauncherMissingFile"));
      return;
    }
    try{
      if(action.kind==="dependencies"){await graphPreviewHere(this,action.scope);return;}
      if(action.kind==="note"||action.kind==="neighborhood"){await this.launchNoteGraph(action.kind,file);return;}
      if(action.kind==="paper"||action.kind==="cross"){await this.openPaperView(action.paper,path,action.kind);return;}
      if(action.kind==="book"){this.chooseBookScope(file,book);return;}
      if(action.kind!=="node")return;
      const fromEditor=Number.isSafeInteger(action.line);
      const current=()=>valid()&&(!action.readScope||graphEntryCurrent(this,action.readScope))&&
        (!fromEditor||!!graphEntryEditor(this,action));
      const index=current()?await this.getLatestIndex(current):null;
      if(!this.graphLauncherLive||owner!==this.graphWindows)return;
      if(!index||!current()||this.snapshotGeneration!==this.generation){
        new Notice(graphText(this.settings,"graphEntryChanged"));return;
      }
      let node=fromEditor?graphLaunchVerify(this,file,index,action):index.nodes.get(action.id);
      if(node?.path!==path)node=null;
      if(!node){
        new Notice(graphText(this.settings,"graphLauncherNoNode"));return;
      }
      this.graphWindows?.node(node.id);
    }catch(e){if(valid())new Notice(graphText(this.settings,"nodeOpenFail")+(e?.message??String(e)));}
  }
  async openReadingNodeDependencies(id,path,isSourceCurrent,hotSource=null){
    const owner=this.graphWindows,ws=this.app.workspace,file=ws.getActiveFile();
    if(!owner||file?.extension!=="md"||file.path!==path||typeof isSourceCurrent!=="function")return;
    const scope={...graphEntryScope(this,file),dependencies:true};
    const current=()=>graphEntryCurrent(this,scope)&&ws.activeLeaf?.view?.file===file&&
      ws.activeLeaf.view.getMode?.()==="preview"&&isSourceCurrent();
    try{
      if(!current())return;
      const index=await graphDependencyIndex(this,scope,current,hotSource);
      if(owner!==this.graphWindows)return;
      if(!index||index!==this.snapshot||!current()||!graphPreviewFresh(this,scope)){
        new Notice(graphText(this.settings,"graphEntryChanged"));return;
      }
      const node=index.nodes.get(id);
      if(!node||node.path!==path||index.duplicates.has(id)){
        new Notice(graphText(this.settings,index.duplicates.has(id)?"nodeDuplicate":"graphEntryChanged"));return;
      }
      owner.node(id,"before");
    }catch(e){if(owner===this.graphWindows)new Notice(graphText(this.settings,"nodeOpenFail")+(e?.message??String(e)));}
  }
  launchPaper(scope){
    const owner=this.graphWindows;
    return this.openFromActiveNote(scope).catch(e=>{
      if(owner===this.graphWindows)new Notice(graphText(this.settings,scope==="cross"?"openCrossFail":"paperOpenFail")+e.message);
    });
  }
  installLocaleCommands(){
    const owner=this.graphWindows,current=()=>owner!==null&&this.graphWindows===owner;
    const entries=[["open-paper-graph","openPaper","paper"],["open-paper-bridge","openCross","cross"],["open-note-graph","openNote","note"],["open-note-neighborhood","openNeighborhood","neighborhood"],["open-whole-group-graph","openBook","book"]];
    if(this.localeCommandsRegistered){
      if(typeof this.removeCommand!=="function")return;
      for(const [id] of entries)this.removeCommand(id);
      this.removeCommand("add-graph-relationship");
      this.removeCommand("register-wikilink-dependency");
      this.removeCommand("insert-graph-node-template");
      if(this.registerMarkCommand){this.removeCommand("wrap-theorem-selection");this.registerMarkCommand();}
    }
    for(const [id,key,scope] of entries)this.addCommand({id,name:graphText(this.settings,key),callback:()=>current()&&void
      (scope==="book"?this.chooseBookScope():scope==="note"||scope==="neighborhood"?this.launchNoteGraph(scope):this.launchPaper(scope))});
    this.addCommand({id:"add-graph-relationship",name:graphText(this.settings,"addRelationship"),
      editorCallback:(editor,ctx)=>current()&&void openGraphAuthoring(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"register-wikilink-dependency",name:graphText(this.settings,"registerWikiDependency"),
      hotkeys:[{modifiers:["Mod","Alt","Shift"],key:"D"}],
      editorCallback:(editor,ctx)=>current()&&void registerGraphWikiDependency(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"authorFailed",{message:e?.message??String(e)}))});
    this.addCommand({id:"insert-graph-node-template",name:graphText(this.settings,"insertNodeTemplate"),
      editorCallback:(editor,ctx)=>current()&&void openGraphNodeTemplate(this,editor,ctx).catch(e=>
        graphAuthorNotice(this,"templateSavedErrorInsert"))});
    this.localeCommandsRegistered=true;
  }
  openQuickGraph(scope){
    this.graphWindows?.quick(scope);
  }
  openSettingsPreview(){return graphPreviewHere(this);}
  updateGraphSettings(change,owner=this.graphWindows){
    // A write already handed to the host cannot be cancelled. Drop queued
    // changes and late UI work from its original load, not the next load.
    const current=()=>owner!==null&&owner===this.graphWindows;
    if(!current())return Promise.resolve(null);
    const previous=this.settingsWrite||Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      if(!current())return null;
      const next=normalizeGraphSettings(change(this.settings));
      if(JSON.stringify(this.settings)===JSON.stringify(next))return this.settings;
      try{await this.saveData(next);}catch(e){if(!current())return null;throw e;}
      if(!current())return null;
      const languageChanged=this.settings.language!==next.language;
      this.settings=next;
      this.rangeFrames?.reading(next.readingFrames);
      if(this.snapshot)this.snapshot.settings=next;
      if(languageChanged){
        this.indexInventoryDirty=true;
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
  async launchNoteGraph(scope="note",file=this.app.workspace.getActiveFile()){
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    if(file?.extension!=="md"){new Notice(graphText(this.settings,"openNoteFirst"));return;}
    const sourcePath=file.path;
    try{
      let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
        const state=l.getViewState()?.state;
        return state?.scope===scope&&state.sourcePath===sourcePath;
      });
      if(!leaf)leaf=ws.getLeaf("tab");
      await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope,sourcePath}});
      if(this.graphWindows===owner)await ws.revealLeaf(leaf);
    }catch(e){if(this.graphWindows===owner)new Notice(graphText(this.settings,"noteViewFail")+(e?.message??String(e)));}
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
    const owner=this.graphWindows;
    if(owner===null)return;
    const current=await this.activePaperContext();
    if(owner!==this.graphWindows)return;
    if(current){await this.openPaperView(current.paper,current.sourcePath,scope);return;}
    const choices=await this.paperChoices();
    if(owner!==this.graphWindows)return;
    if(!choices.length){new Notice(graphText(this.settings,"noPaperIdsPicker"));return;}
    new PaperPicker(this,choices,scope).open();
  }
  chooseBookScope(file=this.app.workspace.getActiveFile(),items=bookScopeItems(this.app,file)){
    if(this.graphWindows===null)return;
    if(!items.length){new Notice(graphText(this.settings,"bookNeedNote"));return;}
    new BookScopePicker(this,items).open();
  }
  async openBookView(bookScope){
    if(!bookScopeValid(bookScope))return;
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
      const state=l.getViewState()?.state;
      return state?.scope==="book"&&state.bookScope?.kind===bookScope.kind&&state.bookScope?.value===bookScope.value;
    });
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope:"book",bookScope}});
    if(this.graphWindows===owner)await ws.revealLeaf(leaf);
  }
  async openPaperView(paper,sourcePath,scope="paper"){
    const ws=this.app.workspace,owner=this.graphWindows;
    if(owner===null)return;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>l.getViewState()?.state?.paper===paper);
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{paper,sourcePath,scope}});
    if(this.graphWindows===owner)await ws.revealLeaf(leaf);
  }
  async getIndex(){return this.graphRefresh.getIndex();}
  async getLatestIndex(isCurrent=()=>true){
    // A read begun before a vault change can finish last; never resolve navigation from that snapshot.
    for(let count=0;count<5&&isCurrent();count++){
      const index=await this.getIndex();
      if(!isCurrent())return null;
      if(this.snapshot===index&&this.snapshotAttemptGeneration===this.generation)return index;
    }
    if(!isCurrent())return null;
    throw Error(graphText(this.settings,"quickReadFail"));
  }
  async refresh(){return this.graphRefresh.refresh();}
}
module.exports=MathGraphPrototype;
module.exports.logic={...MGIndex,...MGChapters,mgNeighbors,scan,makeIndex,subgraph,mgMarkSelection,readPaperId,overviewFromIndex,overviewAcrossPapers,connections,proofSection,queryGraph,registerQueryApi,nodeKind,directCounts,graphRadius,graphLayout,normalizeGraphSettings,applyMathPreset,relationshipLabel,basesScope,basesProjection,registerMathBasesView,bookProjection,bookRankRows,bookGraphLayout,bookScopeItems,bookProofReach,proofAffectedPaths,organicBookLayout,overviewLayoutProjection,organicLocalGeometry,graphKeywordEntries,graphKeywordMatches,graphKeywordMembership,graphLauncherContext,graphLauncherActions,graphLauncherPosition,installGraphFileMenu};


/* nosourcemap */
