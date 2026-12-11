"use strict";
const { Plugin, TFile, Menu, Platform, BasesView, NullValue, Modal, MarkdownRenderChild, ItemView, FuzzySuggestModal, Notice, PluginSettingTab, Setting, MarkdownRenderer, getAllTags, parseLinktext, resolveSubpath, stripHeading, stripHeadingForLink } = require("obsidian");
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
  lineVisualProof:["实线 · {label}（前置 → 结果）","Solid · {label} (prerequisite → result)"],
  diagramAria:["节点关系图。{label}用实线，箭头从前置指向结果；辅助关系用虚线。","Node graph. Solid {label} arrows go from prerequisite to result. Dashed edges are auxiliary connections."],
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
  focusZoom:["图谱缩放","Graph zoom"],
  focusZoomOut:["缩小图谱","Zoom graph out"],
  focusZoomIn:["放大图谱","Zoom graph in"],
  focusZoomReset:["恢复原始大小（当前 {percent}%）","Reset graph zoom (currently {percent}%)"],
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
  bookRankScope:["排名统计整个范围，不随折叠或筛选改变。","Ranks use the full scope and do not change when groups are collapsed or filtered."],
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
  graphLauncherCursor:["当前节点关系图","Current node graph"],
  graphLauncherNoNode:["此处没有可确认的唯一标注节点。请将光标移到节点标题下再试。","No unique annotated node could be confirmed here. Put the cursor under the node heading and try again."],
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
  if(!replacements.length)return previous;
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
      muted:color("--text-muted","#697381"),normal:color("--text-normal","#29303a"),
      accent:color("--interactive-accent","#7053bf"),textAccent:color("--text-accent","#7053bf"),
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
function overviewStyleBatches(edges,ink){
  const byStyle=new Map(),base=[],raised=[];
  for(const [ordinal,rec] of edges.entries()){
    const {e}=rec;
    const active=ink.activeEdges.has(rec),dragEdge=ink.dragInk?.edges.has(rec),bundle=ink.bundleHot(rec);
    let color=e.bridge?"accent":"muted",opacity=e.bridge ? .95 : e.aux ? .44 : .63;
    let width=rec.width??(e.bridge?2.1:1.3);
    if(ink.dragInk){opacity=dragEdge?1:.11;if(dragEdge){color="accent";width=2.8;}}
    else if(bundle){color="accent";opacity=1;}
    else if(active){color=e.bridge?"accent":ink.hoverLocalInk?"normal":"textAccent";opacity=1;width=e.bridge?2.7:2.2;}
    else if(ink.selected)opacity=e.bridge ? .16 : .14;
    else if(ink.soft){opacity=e.bridge ? .55 : e.aux ? .21 : .32;width*=.85;}
    const dash=e.kind==="wiki"?"wiki":e.aux?"aux":"solid",top=!!(dragEdge||bundle||active);
    const key=color+"|"+opacity+"|"+width+"|"+dash+"|"+top;
    let batch=byStyle.get(key);
    if(!batch){
      batch={color,opacity,width,dash:OVERVIEW_DASH[dash],top,items:[],visible:[],first:-1};
      byStyle.set(key,batch);(top?raised:base).push(batch);
    }
    batch.items.push({rec,ordinal});
  }
  return base.concat(raised);
}
function paintOverview(ctx,colors,viewport,scene){
  ctx.save();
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
    ctx.globalAlpha=batch.opacity;ctx.strokeStyle=ctx.fillStyle=colors[batch.color];ctx.lineWidth=batch.width;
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
    const alpha=drag?mark||near?1:.36:scene.selected&&!scene.nearNodes.has(id)&&scene.pinned!==id ? .14 : 1;
    ctx.globalAlpha=alpha*(scene.keyword&&!match&&!active&&!hot ? .58 : 1);
    ctx.fillStyle=scene.inks.get(id);ctx.strokeStyle=active?colors.accent:hot?colors.normal:match?colors.accent:colors.paper;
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
const diagramPainters=new WeakMap();
function selectDiagram(holder,id){
  for(const node of holder.querySelectorAll("[data-node-id]")){
    const active=node.getAttribute("data-node-id")===id;
    node.classList.toggle("is-selected",active);
    node.setAttribute("aria-pressed",String(active));
  }
  const painter=diagramPainters.get(holder);
  if(painter){painter.selected=id;painter.invalidate();}
}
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
function graphKeywordControl(parent,tr,settings,apply,compact=false){
  const root=parent.createDiv({cls:"mg-keyword-tools"+(compact?" mg-keyword-compact":"")});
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
  const base=localGeometry(graph,available,settings);
  const nodes=[...graph.depths.keys()].map(id=>({id}));
  if(!nodes.length)return base;
  const links=graph.edges.map(([source,target,kind])=>({source,target,kind,aux:!!kind&&kind!=="proof"}));
  const projection=overviewLayoutProjection("focus",nodes,links,directCounts(nodes,links));
  const raw=organicBookLayout(projection,{centerId:base.root,radius:()=>18});
  const {h,root}=base,w=base.narrow?Math.min(base.w,Math.max(125,Math.round(available*.54))):base.w;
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
function renderDiagram(container,index,graph,selected,onSelect,onFocus,layoutMode="overview",camera=null) {
  const settings=index.settings,tr=graphTranslator(settings);
  const available=Math.round(container.clientWidth||container.getBoundingClientRect().width||600);
  const organic=layoutMode==="overview";
  const {narrow,w,h,width,height,positions,captions,root}=(organic?organicLocalGeometry:localGeometry)(graph,available,settings);
  const holder=container.createDiv({cls:"mg-graph"+(narrow?" mg-graph-vertical":"")});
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
    const {id}=pan;
    pan=null;
    holder.classList.remove("mg-graph-pan-active");
    if(stage.hasPointerCapture?.(id))stage.releasePointerCapture(id);
  };
  const startPan=(event)=>{
    if(pan||event.pointerType!=="mouse"||event.button!==0||event.isPrimary===false||
       event.target?.closest?.(".mg-node")||!canPan())return;
    pan={id:event.pointerId,x:event.clientX,y:event.clientY,left:holder.scrollLeft,top:holder.scrollTop,moved:false};
    try{stage.setPointerCapture?.(event.pointerId);}catch{}
  };
  const movePan=(event)=>{
    if(!pan||event.pointerId!==pan.id)return;
    if(!(event.buttons&1)){finishPan(event);return;}
    const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
    if(!pan.moved){
      if(Math.hypot(dx,dy)<4)return;
      pan.moved=true;
      holder.classList.add("mg-graph-pan-active");
    }
    if(event.cancelable)event.preventDefault();
    holder.scrollLeft=pan.left-dx;
    holder.scrollTop=pan.top-dy;
  };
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
  const painter={selected,dispose:null,invalidate:null,curves};
  const cards=new Map();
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
      if((a===painter.selected||b===painter.selected)!==active)continue;
      ctx.strokeStyle=ctx.fillStyle=active?colors.accent:kind?colors.textAccent:colors.muted;
      ctx.lineWidth=active?2.15:1.6;ctx.globalAlpha=kind&&!active ? .78 : 1;
      ctx.setLineDash(kind?[5,4]:[]);ctx.beginPath();ctx.moveTo(...start);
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
    const card=graphAttrs(layer.createDiv({cls:"mg-node mg-kind-"+type+(id===root?" mg-root":"")+(active?" is-selected":"")+(missing?" is-missing":"")}),
      {role:"button",tabindex:0,"data-node-id":id,"aria-label":title,"aria-pressed":active,title:title+" · "+info.label});
    cards.set(id,card);
    Object.assign(card.style,{left:p.x+"px",top:p.y+"px",width:w+"px",height:h+"px"});
    card.style.setProperty("--mg-kind",info.color);
    card.createSpan({cls:"mg-kind-dot","text":""});
    card.createSpan({cls:"mg-card-title",text:shortGraphText(title,Math.max(8,Math.floor((w-32)/10.6)))});
    card.createSpan({cls:"mg-id",text:shortGraphText(missing?id+tr("missingSuffix"):id,Math.max(14,Math.floor((w-24)/6.4)))});
    let pointerType="";
    card.addEventListener("pointerdown",e=>{pointerType=e.pointerType;});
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
  painter.invalidate=canvas.invalidate;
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
  painter.filter=result=>{
    painter.curves=result?curves.filter(e=>result.visible.has(e.a)&&result.visible.has(e.b)):curves;
    for(const [id,card] of cards){
      const shown=!result||result.visible.has(id);
      if(card.hidden===shown)card.hidden=!shown;
      if(result&&shown)card.setAttribute("data-graph-keyword-role",result.matches.has(id)?"match":"neighbor");
      else card.removeAttribute("data-graph-keyword-role");
    }
    canvas.invalidate();
  };
  painter.dispose=()=>{
    finishPan();
    stage.removeEventListener("pointerdown",startPan);
    stage.removeEventListener("pointermove",movePan);
    stage.removeEventListener("pointerup",finishPan);
    stage.removeEventListener("pointercancel",finishPan);
    stage.removeEventListener("lostpointercapture",finishPan);
    holder.classList.remove("mg-graph-pan-ready");
    observer?.disconnect();holder.removeEventListener("scroll",canvas.invalidate);canvas.dispose();
  };
  diagramPainters.set(holder,painter);
  selectDiagram(holder,selected);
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
async function openOverviewSource(app,n,tr,isCurrent){
  if(!isCurrent())return;
  if(n.neighborhoodSource||!n.heading){
    await app.workspace.openLinkText(n.path+(n.subpath||""),n.path,true);
    return;
  }
  let heading=n.heading;
  const file=app.vault.getAbstractFileByPath(n.path);
  if(file?.extension!=="md"||file.path!==n.path)throw Error(tr("readerFileGone"));
  const key=graphLauncherHeadingKey(heading),cache=app.metadataCache?.getFileCache?.(file);
  const nativeMatches=Array.isArray(cache?.headings)?
    cache.headings.filter(h=>typeof h.heading==="string"&&graphLauncherHeadingKey(h.heading)===key).length:0;
  const ambiguous=async()=>{
    if(!isCurrent())return;
    await app.workspace.openLinkText(n.path,n.path,true);
    if(isCurrent())new Notice(tr("readerAnchorAmbiguous"));
  };
  if(nativeMatches>1){await ambiguous();return;}
  const rich=graphHeadingDisplay(heading)!==heading||graphHeadingHasMath(heading);
  // A plain heading with a unique cached match can use the native link immediately.
  // Otherwise verify the heading in the already selected file, only after the explicit click.
  if(nativeMatches!==1||rich){
    const mtime=file.stat?.mtime,text=await app.vault.cachedRead(file);
    if(!isCurrent())return;
    if(file.path!==n.path||file.stat?.mtime!==mtime)throw Error(tr("readerFileGone"));
    const headings=graphAuthorOutline(text).headings.filter(h=>graphLauncherHeadingKey(h.name)===key);
    if(headings.length>1){await ambiguous();return;}
    if(headings.length!==1)throw Error(tr("readerHeadingGone")+heading);
    if(rich){
      const match=graphAuthorTarget(text,n.path,n);
      heading=match&&graphAuthorAnchor(app,file,match);
      if(!heading)throw Error(tr("readerHeadingGone")+n.heading);
    }
  }
  if(!isCurrent())return;
  const current=app.vault.getAbstractFileByPath(n.path);
  if(current!==file||current.path!==n.path||current.extension!=="md")throw Error(tr("readerFileGone"));
  await app.workspace.openLinkText(n.path+"#"+heading,n.path,true);
}
function graphSourceCard(node){
  return node&&{id:node.id,title:node.title,heading:node.heading,path:node.path,remark:node.remark};
}
async function resolveGraphSource(getIndex,id,isCurrent,withDetail=false){
  if(!isCurrent())return null;
  const index=await getIndex(isCurrent);
  if(!index||!isCurrent())return null;
  const node=index.nodes.get(id);
  return {node:graphSourceCard(node),duplicate:index.duplicates.has(id),
    ...(withDetail&&node?{tags:node.tags,usedBy:[...(index.usedBy.get(id)||[])]}:{})};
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
  async show(n,resolve=null,isCurrent=()=>true,onResolved=null){
    if(this.disposed||!isCurrent())return;
    const gen=this.cancel(),alive=()=>!this.disposed&&gen===this.rev&&isCurrent();
    const titleFor=node=>node?.title||node?.label||node?.heading||this.tr("readerTitle");
    this.header.empty();this.body.empty();this.body.scrollTop=0;
    const header=this.header.createEl("strong",{text:titleFor(n)});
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
    try{
      if(resolve&&id){
        const current=await resolve(id,alive);
        if(!alive())return;
        onResolved?.(current);
        if(!current?.node){
          pending.textContent=this.tr(current?.duplicate?"nodeDuplicate":"nodeUnresolved");return;
        }
        n=current.node;
      }
      const title=titleFor(n);
      header.textContent=title===n?.heading?graphHeadingDisplay(title):title;
      if(!n?.path||!n.heading){pending.textContent=this.tr("readerHeadingMissing");return;}
      const actions=this.header.createDiv({cls:"mg-controls mg-reader-actions"});
      if(n.remark)this.header.createEl("p",{text:this.tr("remarkPrefix")+n.remark});
      let navigation=0;
      button(actions,this.tr("readerOpen"),async()=>{
        const seq=++navigation,valid=()=>alive()&&seq===navigation;
        try{
          const current=resolve&&id?await resolve(id,valid):{node:n};
          if(!valid())return;
          if(!current?.node)throw Error(this.tr(current?.duplicate?"nodeDuplicate":"nodeUnresolved"));
          await openOverviewSource(this.app,current.node,this.tr,valid);
        }catch(e){if(valid())new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
      });
      const path=n.path,file=this.app.vault.getAbstractFileByPath(path);
      if(!file||!file.path?.endsWith(".md"))throw Error(this.tr("readerFileGone"));
      const text=await this.app.vault.cachedRead(file);
      if(!alive())return;
      if(file.path!==path)throw Error(this.tr("readerFileGone"));
      const body=proofSection(text,n.heading);
      if(body===null)throw Error(this.tr("readerHeadingGone")+n.heading);
      pending.remove();
      if(!body){this.body.createEl("p",{text:this.tr("readerEmpty")});return;}
      const renderEl=this.body.createDiv({cls:"markdown-preview-view mg-rendered-excerpt"});
      if(!MarkdownRenderer){renderEl.createEl("pre",{text:body});return;}
      const comp=new MarkdownRenderChild(renderEl);
      this.child=comp;comp.load();
      if(!alive())return;
      await MarkdownRenderer.render(this.app,body,renderEl,path,comp);
    }catch(e){
      if(!alive())return;
      this.releaseChild();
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
    const b=button(parent,title,async()=>{
      const valid=()=>!this.disposed&&this.rev===rev&&this.isCurrent();
      try{
        const current=await this.resolve(id,valid);
        if(!valid())return;
        if(!current?.node)throw Error(this.tr(current?.duplicate?"nodeDuplicate":"nodeUnresolved"));
        await openOverviewSource(this.app,current.node,this.tr,valid);
      }catch(e){if(valid())new Notice(this.tr("readerOpenFail")+(e?.message??String(e)));}
    });
    b.setAttribute("data-proof-source-id",id);
    b.setAttribute("title",this.tr("basesSourceTip",{name:title}));
  }
  scrollTo(){this.panel.scrollIntoView?.({block:"nearest",behavior:"smooth"});}
  dispose(){this.disposed=true;this.rev++;}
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
    this.selected=root;this.limit=Infinity;this.mode="before";this.previous=[];
    this.onExit=onExit;this.exitLabel=exitLabel;this.reader=null;this.holder=null;
    this.closed=false;this.revision=0;this.index=null;
    this.layoutMode=layout==="proof"?"proof":"overview";this.diagramCameras=new Map();this.diagramKey=null;
    this.diagramQueries=new Map();this.keywordControl=null;
  }
  rememberDiagram(){
    if(!this.diagramKey||!this.holder)return;
    this.diagramCameras.delete(this.diagramKey);
    this.diagramCameras.set(this.diagramKey,{left:this.holder.scrollLeft,top:this.holder.scrollTop,
      zoom:diagramPainters.get(this.holder)?.zoomLevel()??FOCUS_ZOOM_DEFAULT});
    if(this.diagramCameras.size>48)this.diagramCameras.delete(this.diagramCameras.keys().next().value);
  }
  isCurrent(rev){return !this.closed&&this.revision===rev;}
  async draw(restore=null) {
    if(this.closed)return;
    const rev=++this.revision,alive=()=>this.isCurrent(rev),root=this.root,mode=this.mode,limit=this.limit;
    this.clickOrigin=null;this.keywordControl?.dispose();this.keywordControl=null;this.rememberDiagram();
    disposeDiagram(this.holder);this.holder=null;this.diagramKey=null;
    const content=this.contentEl;
    this.reader?.dispose();this.reader=null;this.index=null;content.empty();
    content.createEl("p",{text:graphText(this.settings,"readerLoading"),cls:"mg-overview-status"});
    if(this.onExit||this.previous.length)button(content,this.previous.length?graphText(this.settings,"backFocus"):this.exitLabel||graphText(this.settings,"backOverview"),()=>this.back());
    try{
      const local=focusProjection(await this.getIndex(alive),root,mode,limit);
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
      const id=this.selected,reader=this.reader,n=local.nodes.get(id)||{id,title:id};
      const current=()=>alive()&&this.reader===reader&&this.selected===id;
      detail.empty();detail.createEl("strong",{text:n.title||id});
      const selectedRev=reader.rev+1;
      void reader.show(n,(key,valid)=>resolveGraphSource(this.getIndex,key,valid,true),current,result=>{
        if(!result?.node){
          detail.createEl("p",{text:tr(result?.duplicate?"nodeDuplicate":"nodeUnresolved"),cls:"mg-warning"});return;
        }
        const {node,tags,usedBy}=result;
        detail.empty();detail.createEl("strong",{text:node.title||id});
        if(tags?.length)detail.createEl("p",{text:tr("tagsPrefix")+tags.join(" · ")});
        if(usedBy?.length)detail.createEl("p",{text:tr("usedByPrefix")+usedBy.join(tr("sepList"))});
        if(id!==this.root)button(detail.createDiv({cls:"mg-controls"}),tr("focusNode"),()=>this.focusNode(id));
      }).then(()=>{if(current()&&reader.rev===selectedRev&&readTop)reader.body.scrollTop=readTop;});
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
      const key=JSON.stringify([this.root,this.mode,String(this.limit)]);
      const keywordSettings=this.diagramQueries.get(key)||{value:"",context:true};
      this.diagramQueries.delete(key);this.diagramQueries.set(key,keywordSettings);
      if(this.diagramQueries.size>32)this.diagramQueries.delete(this.diagramQueries.keys().next().value);
      const keywordIndex=graphKeywordEntries([...g.depths.keys()].map(id=>local.nodes.get(id)||{id}));
      const adjacent=new Map([...g.depths.keys()].map(id=>[id,new Set()]));
      for(const [a,b] of g.edges){adjacent.get(a).add(b);adjacent.get(b).add(a);}
      let result=null;
      const setResult=()=>{
        if(!alive())return;
        result=graphKeywordMembership(graphKeywordMatches(keywordIndex,keywordSettings.value),id=>g.depths.has(id),id=>adjacent.get(id),keywordSettings.context);
        this.keywordControl?.setResult(result);diagramPainters.get(this.holder)?.filter(result);
      };
      const zoomTools=graphAttrs(graphCol.createDiv({cls:"mg-controls mg-focus-zoom"}),{role:"group","aria-label":tr("focusZoom")});
      graphCol.insertBefore(zoomTools,canvas);
      const getPainter=()=>diagramPainters.get(this.holder);
      const adjustZoom=offset=>{
        const p=getPainter();
        if(!alive()||!p)return;
        p.zoomTo(offset?p.zoomLevel()+offset:FOCUS_ZOOM_DEFAULT);
        syncZoom();
      };
      const zoomOut=graphAttrs(button(zoomTools,"−",()=>adjustZoom(-1)),{"aria-label":tr("focusZoomOut"),title:tr("focusZoomOut")});
      const zoomReset=button(zoomTools,"100%",()=>adjustZoom(0));
      const zoomIn=graphAttrs(button(zoomTools,"+",()=>adjustZoom(1)),{"aria-label":tr("focusZoomIn"),title:tr("focusZoomIn")});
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
        this.holder=renderDiagram(canvas,local,g,this.selected,select,(id,fromDouble)=>this.focusNode(id,fromDouble),this.layoutMode,prior);
        if(result)getPainter()?.filter(result);
        syncZoom();
      };
      layoutSelect(controls,tr,this.layoutMode,value=>{
        if(alive()&&value!==this.layoutMode&&(value==="overview"||value==="proof")){
          this.layoutMode=value;mountDiagram();
        }
        return this.layoutMode;
      },"mg-focus-layout");
      this.keywordControl=graphKeywordControl(controls,tr,keywordSettings,setResult,true);
      mountDiagram();setResult();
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
    if(restore)this.contentEl.scrollTop=restore.hostTop;
  }
  focusNode(id,fromDouble=false){
    if(this.closed||id===this.root||!this.index?.nodes.has(id))return;
    const prior=fromDouble&&this.clickOrigin?.id===id?this.clickOrigin:null;
    const prev={root:this.root,limit:this.limit,mode:this.mode,layout:this.layoutMode,selected:prior?.selected??this.selected,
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
    this.modalEl.addClass("mg-modal");
    this.surface=new NodeGraphSurface(this.app,this.getIndex,this.root,this.contentEl,null,null,this.settings);void this.surface.draw();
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
function placeOverviewLabels(cards,width,height,showAll,leftEdge=0,topEdge=0){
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
    let best=null,score=Infinity;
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
      if(cost<score){score=cost;best={x,y,anchor,box};}
      if(cost===0)break;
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
  let page=0,metric="direct",results=[];
  const format=s=>s.normalize("NFKC").toLocaleLowerCase();
  const searchIndex=new Map(rankRows.direct.map(({node})=>[node.id,format([overviewFullTitle(node),node.id,node.paper||"",node.path].join("\n"))]));
  function syncRanking(){
    const words=format(search.value).trim().split(/\s+/).filter(Boolean);
    results=words.length?rankRows[metric].filter(({node})=>words.every(word=>searchIndex.get(node.id).includes(word))):rankRows[metric];
    list.empty();nav.empty();
    matches.textContent=words.length?tr("bookMatch")+" · "+results.length+(results.length?"":" · "+tr("bookSearchNone")):tr("bookRankScope");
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
    syncRanking();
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
  return {syncChapters,syncMetric};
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
const fullscreenGraphOwners=new WeakMap();
function createGraphFullscreen(host,tr,onResize){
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
  const controls=pane.createDiv({cls:"mg-controls"});
  const focusTools=surface.createDiv({cls:"mg-controls mg-fullscreen-focus-controls"});
  focusTools.hidden=true;
  const focusPane=surface.createDiv({cls:"mg-focus-pane"});
  focusPane.hidden=true;
  let focused=null,focusButton=null,arrangeButton=null,undoButton=null,arrangeUndo=null,mouseClicks=[],released=false,centerRevision=0;
  const alive=()=>!released&&pane.isConnected!==false&&(!ctx.isCurrent||ctx.isCurrent());
  const resolve=(id,current)=>resolveGraphSource(getIndex,id,current);
  const kindsById=new Map(nodes.map(n=>[n.id,n.kind])),hiddenKinds=new Set();
  const {shell,graph:graphCol,split}=readerSplit(pane);
  const display=graphCol.createDiv({cls:"mg-overview-display"});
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
  const reader=grouped?new BasesProofReader(app,split,settings,sourceLabels||new Map(),groupConnections,openBundle,proofIsCurrent,resolve):new SourceReader(app,aside,settings);
  const bridgeDetail=cross||hood?graphCol.createDiv({cls:"mg-bridge-detail"}):null;
  const pic=graphAttrs(display.createDiv({cls:"mg-overview-stage"}),{role:"group","aria-label":tr("overviewAria")});
  if(layoutCenter)pic.setAttribute("data-centered-node",layoutCenter);
  const layer=pic.createDiv({cls:"mg-graph-layer"});
  let x=0,y=0,z=1,minZoom=.4,drag=null,pinch=null,dragInk=null,showAux=true,selected=null,pinned=null,allLabels=false,sizeObserver=null;
  let activeEdges=new Set(),nearNodes=new Set(),hoverLocalInk=false,bundleHover=null,bundleFocus=null;
  const inks=new Map(),paintScene={nodes:[],batches:[],inks,selected:null,pinned:null,dragInk:null,nearNodes};
  let visibleScene={nodes:[],edges:[]},paintInk=null;
  const samePaintInk=()=>paintInk&&paintInk.scene===visibleScene&&paintInk.selected===selected&&
    paintInk.pinned===pinned&&paintInk.drag===dragInk&&paintInk.hover===hoverLocalInk&&paintInk.layout===layoutMode&&
    paintInk.bundleHover===bundleHover&&paintInk.bundleFocus===bundleFocus&&paintInk.selectedBundle===selectedBundle;
  function updatePaintStyle(){
    if(!released&&!samePaintInk())canvas.invalidate();
  }
  function syncPaintStyle(){
    if(samePaintInk())return;
    // Hover can change several times in one frame. Style only the state Canvas will actually draw.
    paintInk={scene:visibleScene,selected,pinned,drag:dragInk,hover:hoverLocalInk,layout:layoutMode,bundleHover,bundleFocus,selectedBundle};
    paintScene.selected=selected;paintScene.pinned=pinned;paintScene.dragInk=dragInk;paintScene.nearNodes=nearNodes;
    paintScene.batches=overviewStyleBatches(visibleScene.edges,{
      selected,activeEdges,hoverLocalInk,dragInk,soft:layoutMode==="overview",bundleHot:rec=>rec===bundleHover||rec===bundleFocus||rec.e===selectedBundle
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
    for(const [id,pos] of placeOverviewLabels(cards,w,h,allLabels,left,top)){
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
    display.classList.toggle("mg-overview-compact",!allLabels&&11*pixelScale*z<12);
    display.style.setProperty("--mg-readable-label",readableSize()+"px");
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
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d,offset=e.opposite?7:0;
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
  const baseNodeVisible=id=>byId.has(id)&&!hiddenKinds.has(kindsById.get(id))&&!foldedNode(id);
  const nodeVisible=id=>baseNodeVisible(id)&&(!keyword||keyword.visible.has(id));
  const edgeVisible=e=>(showAux||!e.aux)&&nodeVisible(e.source)&&nodeVisible(e.target);
  function* keywordNeighbors(id){
    for(const {e} of incident.get(id)||[]){
      if(!showAux&&e.aux)continue;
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
    vertices.get(id)?.classList.add("mg-drag-node");
    for(const other of neighbors)vertices.get(other)?.classList.add("mg-drag-neighbor");
    display.classList.add("mg-overview-dragging");updatePaintStyle();
  }
  function clearDragMark(){
    if(!dragInk)return;
    const {id,neighbors}=dragInk;dragInk=null;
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
  function highlight(id,pointerHover=false){
    if(id&&!nodeVisible(id))id=null;
    const nextHover=!!(cross&&id&&pointerHover);
    if(hoverLocalInk!==nextHover){
      hoverLocalInk=nextHover;
      display.classList.toggle("mg-overview-hovering",hoverLocalInk);
    }
    if(selected!==id){
      if(!!selected!==!!id)display.classList.toggle("mg-overview-focused",!!id);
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
      for(const node of nearNodes)if(!near.has(node))vertices.get(node)?.classList.remove("mg-near");
      for(const node of near)if(!nearNodes.has(node))vertices.get(node)?.classList.add("mg-near");
      nearNodes=near;
    }
    updatePaintStyle();
    if(lastPinned!==pinned){
      if(lastPinned)vertices.get(lastPinned)?.setAttribute("aria-pressed","false");
      if(pinned)vertices.get(pinned)?.setAttribute("aria-pressed","true");
      lastPinned=pinned;
    }
    if(focusButton)focusButton.disabled=!pinned||!nodeVisible(pinned)||(hood&&!recenterable(pinned));
    if(arrangeButton)arrangeButton.disabled=visibleNodes<2;
    if(bridgeDetail&&changed){
      bridgeDetail.empty();
      const visibleLinks=[...activeEdges].filter(({e})=>hood||e.bridge);
      if(visibleLinks.length){
        const list=bridgeDetail.createEl("ul");
        for(const {e} of visibleLinks){
          const [fromId,toId]=relationDrawEndpoints(e.source,e.target,e.aux);
          const from=hood?byId.get(fromId):nodes.find(n=>n.id===fromId),to=hood?byId.get(toId):nodes.find(n=>n.id===toId);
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
    }else status.textContent=grouped?(selectedNode?tr("basesGroupSummary",{name:selectedNode.label,nodes:selectedNode.memberCount,inner:selectedNode.innerCount}):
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
    const scale=Math.min(1.25,(GRAPH_WIDTH-90)/Math.max(1,w),(GRAPH_HEIGHT-90)/Math.max(1,h));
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
    if(kindChanged)syncKinds?.();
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
    refreshFeatured();
    for(const [id,g] of vertices){
      g.classList.toggle("mg-hub",featured.has(id));g.classList.toggle("mg-featured",featured.has(id));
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
      g.classList.toggle("mg-hub",featured.has(id));g.classList.toggle("mg-featured",featured.has(id));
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
    clearBundle();pinned=id;highlight(id);
    scheduleLabels();
    const rev=reader.rev+1;
    const shown=byId.get(id);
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
    drag={node,p,base:node?{...positions.get(node)}:{x,y},moved:false,id:ev.pointerId};
  };
  const resetSelection=()=>{centerRevision++;clearBundle();pinned=null;highlight(null);reader.clear();};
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
      if(oldSelection!==pinned){
        if(oldSelection&&nodeVisible(oldSelection))activate(oldSelection,prior?.readTop);
        else resetSelection();
      }else highlight(pinned);
      transform();
    };
    mouseClicks=[];pane.hidden=true;focusTools.hidden=false;focusPane.hidden=false;canvas.invalidate();
    focused=new NodeGraphSurface(app,getIndex,id,focusPane,exit,tr(book?"backOverview":note?"backNote":cross?"backCross":"backPaper"),settings,layoutMode);
    void focused.draw();
  };
  const fullscreen=createGraphFullscreen(surface,tr,()=>{transform();scheduleLabels();});
  fullscreen.addButton(controls);fullscreen.addButton(focusTools);
  if(!grouped){
    focusButton=button(controls,tr("focusNode"),()=>focusNode(pinned));
    focusButton.disabled=true;
  }
  button(controls,"＋",()=>zoom(1.22));button(controls,"−",()=>zoom(1/1.22));
  layoutSelect(controls,tr,layoutMode,setOverviewLayout,book?"mg-book-layout":"");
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
    spacing=value;spacingLabel.textContent=tr("spacingLabel",{percent:spacing});renderPositions();scheduleLabels();
  });
  const arrangeTools=controls.createSpan({cls:"mg-arrange-tools"});
  arrangeButton=button(arrangeTools,tr("arrange"),tidy);
  arrangeButton.addClass("mg-arrange-trigger");
  arrangeButton.setAttribute("title",tr("arrangeHelp"));
  undoButton=button(arrangeTools,tr("undoArrange"),undoTidy);
  undoButton.disabled=true;
  undoButton.setAttribute("title",tr("undoArrangeHelp"));
  button(arrangeTools,tr("fitView"),fitGraph).setAttribute("title",tr("fitViewHelp"));
  button(controls,tr(grouped?"basesProofPanel":"readText"),()=>reader.scrollTo()).addClass("mg-scroll-to-reader");
  button(controls,tr("resetView"),()=>{
    stopOverviewMotion();clearArrangeUndo();
    x=0;y=0;z=1;minZoom=.4;spacing=defaultSpacing;spacingInput.value=String(spacing);spacingLabel.textContent=tr("spacingLabel",{percent:spacing});
    for(const [id,p] of initial)Object.assign(positions.get(id),p);renderPositions();resetSelection();
    fitGraph();transform();scheduleLabels();
  });
  if(!grouped){
    const auxButton=button(controls,tr("hideAux"),()=>{
      stopOverviewMotion();
      showAux=!showAux; auxButton.textContent=showAux?tr("hideAux"):tr("showAux");updateVisibility();highlight(selected);
    });
  }
  button(controls,tr("reread"),async()=>{
    if(grouped){request.onRefresh();return;}
    if(ctx.isCurrent&&!ctx.isCurrent())return;
    if(ctx.releaseGraph)ctx.releaseGraph();
    else release();
    el.empty();
    try { await showGraphOverview(app,el,ctx,request,getIndex,settings); }
    catch(e){if(!ctx.isCurrent||ctx.isCurrent())el.createEl("p",{text:tr(note||hood?"noteViewFail":"overviewError")+e.message,cls:"mg-warning"});}
  });
  const labelButton=button(controls,tr("allLabels"),()=>{
    allLabels=!allLabels; labelButton.textContent=allLabels?tr("zoomLabels"):tr("allLabels");transform();clearLabels();layoutLabels();
  });
  controls.createSpan({text:tr(grouped?"basesHelp":hood?"neighborhoodHelp":note?"noteOverviewHelp":cross?"crossHelp":"hubHelp")});
  if(hood&&request.wiki)controls.createSpan({text:tr("neighborhoodWikiHelp")});
  if(capped)graphCol.createEl("p",{text:tr("neighborhoodCapped"),cls:"mg-overview-status"});
  else if(hood&&!links.length)graphCol.createEl("p",{text:tr("neighborhoodEmpty"),cls:"mg-overview-status"});
  const filters=pane.createDiv({cls:"mg-overview-filters"});
  pane.insertBefore(filters,shell);
  keywordControl=graphKeywordControl(filters,tr,keywordSettings,applyKeyword);
  if(!grouped){
    syncKinds=nodeLegend(filters,{
      available:new Set(kindsById.values()),
      visible:kind=>!hiddenKinds.has(kind),
      toggle:kind=>{
        stopOverviewMotion();clearArrangeUndo();
        if(hiddenKinds.has(kind))hiddenKinds.delete(kind);else hiddenKinds.add(kind);
        updateVisibility();
        if(pinned&&!baseNodeVisible(pinned))resetSelection();
        else highlight(selected||pinned);
      },
      clear:()=>{stopOverviewMotion();if(hiddenKinds.size)clearArrangeUndo();hiddenKinds.clear();updateVisibility();highlight(selected||pinned);}
    },settings);
    relationLegend(filters,cross,settings);
  }else{
    const key=filters.createDiv({cls:"mg-relation-legend"});
    key.createSpan({text:tr("basesProofDirection")});
  }
  if(book){
    bookControls=buildBookControls(controlsMount,filters,tr,bookGroups,rankRows,collapsed,
      {setMetric:setBookMetric,setDepth:setBookDepth,setGroups:setBookGroups,reveal:revealBook});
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
      const target=graphAttrs(layer.createDiv({cls:"mg-bases-edge"}),
        {tabindex:0,role:"button","aria-label":description,"aria-pressed":false,"data-proof-count":e.pairs.length,title:description});
      record.width=Math.min(3.4,1.25+Math.log2(e.pairs.length)*.32);
      record.target=target;bundleTargets.set(e,target);
      record.badge=graphAttrs(target.createSpan({cls:"mg-bases-edge-count",text:String(e.pairs.length)}),{"aria-hidden":true});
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
    const g=graphAttrs(layer.createDiv({cls:"mg-overview-node mg-kind-"+n.kind+(featured.has(n.id)?" mg-hub mg-featured":"")}),
      {tabindex:book?-1:0,role:"button","aria-label":title,"aria-pressed":false,"data-node-id":n.code,"data-stable-id":n.id});
    if(book){g.setAttribute("data-book-group",n.bookGroup);g.setAttribute("data-book-score",String(score(n.id)));}
    const r=positions.get(n.id).r,info=nodeKindInfo(n.kind,settings);
    inks.set(n.id,info.color);
    const tip=grouped?tr("basesGroupSummary",{name:n.label,nodes:n.memberCount,inner:n.innerCount}):
      tr("overviewNodeTooltip",{label:title+" · "+info.label+(cross?" · "+n.paper:hood?" · "+n.path+(n.subpath||""):""),count:counts.get(n.id)});
    g.setAttribute("title",book?title+" · "+tr("bookNodeStats",{direct:metrics.direct.get(n.id),total:metrics.total.get(n.id)}):tip);
    g.setAttribute("data-incoming",String(counts.get(n.id)));
    g.style.setProperty("--mg-hit-radius",Math.max(r+4,17)+"px");
    const label=g.createSpan({cls:"mg-overview-label"+(book?" mg-label-offscreen":""),text:caption.get(n.id)});
    labelEls.set(n.id,label);
    Object.assign(label.style,{left:"0px",top:(r+16)+"px"});
    label.style.setProperty("--mg-base-label-size",(11+(r-8)*.24)+"px");
    vertices.set(n.id,g);
    g.addEventListener("pointerenter",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(n.id,true);});
    g.addEventListener("pointerleave",ev=>{if(ev.pointerType!=="touch"&&!drag&&!pinch)highlight(pinned);});
    g.addEventListener("focus",()=>{if(book){setBookTab(n.id);centerBookFocus(n.id,false);}if(!dragInk)highlight(n.id);});
    g.addEventListener("blur",()=>{if(!drag&&!pinch)highlight(pinned);});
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
  renderPositions();updateVisibility();
  if(groupState.layoutCameras[layoutMode]){({x,y,z,minZoom}=groupState.layoutCameras[layoutMode]);transform();}
  else{fitGraph();transform();}
  highlight(null);clearLabels();layoutLabels();
  const Resize=pic.ownerDocument.defaultView?.ResizeObserver;
  if(Resize){sizeObserver=new Resize(()=>{transform();scheduleLabels();});sizeObserver.observe(display);}
  function release(){
    if(released)return;released=true;centerRevision++;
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
    try{await showGraphOverview(this.app,body,ctx,request,valid=>this.plugin.getLatestIndex(valid),settings);}
    catch(e){if(rev===this.revision)body.createEl("p",{text:tr(book?"bookScopeFail":note||hood?"noteViewFail":"paperViewFail")+e.message,cls:"mg-warning"});}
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
    try{await showPaperGraph(this.app,body,ctx,"paper: "+choice.id+(scope==="cross"?"\nscope: cross":""),valid=>this.plugin.getLatestIndex(valid),settings);}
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
  constructor(plugin,nodes){super(plugin.app);this.plugin=plugin;this.nodes=nodes.map(graphSourceCard);this.setPlaceholder(graphText(plugin.settings,"chooseNode"));}
  getItems(){return this.nodes;}
  getItemText(n){return n.title+" · "+n.id;}
  onChooseItem(n){new GraphModal(this.app,valid=>this.plugin.getLatestIndex(valid),n.id,this.plugin.settings).open();}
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
class BookScopePicker extends FuzzySuggestModal{
  constructor(plugin,items){
    super(plugin.app);this.plugin=plugin;this.items=items;this.tr=graphTranslator(plugin.settings);
    this.setPlaceholder(this.tr("bookChoose"));
  }
  getItems(){return this.items;}
  getItemText(item){return this.tr(item.kind==="folder"?"bookFolder":"bookTag",{name:item.value});}
  onChooseItem(item){
    void this.plugin.openBookView(item).catch(e=>new Notice(this.tr("bookScopeFail")+e.message));
  }
}
class PaperPicker extends FuzzySuggestModal{
  constructor(plugin,items,scope){super(plugin.app);this.plugin=plugin;this.items=items;this.scope=scope;this.setPlaceholder(graphText(plugin.settings,"choosePaper"));}
  getItems(){return this.items;}
  getItemText(item){return item.id+graphTranslator(this.plugin.settings)("nodeCountSuffix",{count:item.count});}
  onChooseItem(item){void this.plugin.openPaperView(item.id,item.sourcePath,this.scope).catch(e=>new Notice(graphText(this.plugin.settings,"paperOpenFail")+e.message));}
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
const graphNodeMapIdentities=new WeakMap();
function graphNodeMapIdentity(nodes){
  if(!graphNodeMapIdentities.has(nodes))graphNodeMapIdentities.set(nodes,{});
  return graphNodeMapIdentities.get(nodes);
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
        const identity=graphNodeMapIdentity(index.nodes);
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
function graphLauncherHeading(cache,editor){
  const line=editor?.getCursor?.()?.line;
  if(!Number.isInteger(line)||line<0)return null;
  const headings=cache?.headings||[];
  let chosen=null,end=Infinity;
  for(const h of headings){
    const pos=h.position?.start?.line;
    if(!Number.isInteger(pos)||typeof h.heading!=="string")continue;
    if(pos<=line&&(!chosen||pos>chosen.position.start.line))chosen=h;
    else if(pos>line)end=Math.min(end,pos);
  }
  if(!chosen)return null;
  const key=graphLauncherHeadingKey(chosen.heading);
  if(!key||headings.filter(h=>typeof h.heading==="string"&&graphLauncherHeadingKey(h.heading)===key).length!==1)return null;
  const start=chosen.position.start.line;
  const hasCode=(cache.sections||[]).some(section=>section.type==="code"&&
    section.position?.start?.line>start&&section.position.start.line<end);
  return {key,hasCode};
}
function graphLauncherContext(plugin,options={}){
  const ws=plugin.app.workspace,explicit=Object.hasOwn(options,"file");
  // File-menu contexts never fall back to whichever note happens to be active.
  const file=explicit?options.file:options.source==="file"?null:ws.getActiveFile();
  if(file?.extension!=="md"||typeof file.path!=="string"||!file.path)return null;
  const path=file.path,meta=plugin.app.metadataCache.getFileCache(file)||null;
  const owner=options.view||(options.source==="file"?null:ws.activeEditor);
  const editor=owner?.file?.path===path?(options.editor||owner.editor):null;
  const cursor=graphLauncherHeading(meta,editor);
  const entry=plugin.cache?.get(path),freshMemo=entry&&file.stat&&entry.mtime===file.stat.mtime&&entry.size===file.stat.size&&!plugin.dirty?.has(path);
  const snapshot=plugin.snapshotGeneration===plugin.generation?plugin.snapshot:null;
  const local=freshMemo?(entry.parsed?.nodes||[]).filter(n=>!snapshot||snapshot.nodes.get(n.id)?.path===path):null;
  const paperId=[meta?.frontmatter?.paper_id,...(local||[]).map(n=>n.paper)].find(v=>typeof v==="string"&&ID.test(v));
  const book=bookScopeItems(plugin.app,file,meta);
  return {file,path,cursor,local,paperId,book,snapshot};
}
function graphLauncherActions(context){
  if(!context)return [];
  const {cursor,local,paperId,book,snapshot}=context,actions=[];
  let focus=null;
  if(cursor&&local){
    const matches=local.filter(n=>graphLauncherHeadingKey(n.heading)===cursor.key);
    if(matches.length===1)focus=matches[0];
  }else if(!cursor&&local?.length===1)focus=local[0];
  if(focus)actions.push({kind:"node",id:focus.id,heading:cursor?.key,
    title:shortGraphText(focus.title||focus.id,75),label:"graphLauncherNode",icon:"circle-dot"});
  else if(!local&&cursor?.hasCode)actions.push({kind:"node",heading:cursor.key,label:"graphLauncherCursor",icon:"circle-dot"});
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
class MathGraphPrototype extends Plugin {
  async onload() {
    try{this.settings=normalizeGraphSettings(await this.loadData());}
    catch{this.settings=normalizeGraphSettings();new Notice(graphText(this.settings,"settingsReadFail"));}
    this.cache=new Map();
    this.dirty=new Set();
    this.indexInventoryDirty=true;
    this.indexInventoryAt=0;
    this.generation=0;
    this.snapshotGeneration=-1;
    try{registerQueryApi(this,window);}
    catch(e){new Notice(graphText(this.settings,"apiFail")+e.message);}
    this.wikiBacklinks=null;
    for(const event of ["create","modify","delete","rename"]){
      this.registerEvent(this.app.vault.on(event,(file,oldPath)=>{
        const paths=proofAffectedPaths(file,oldPath,event,this.cache);
        if(!paths.size)return;
        for(const path of paths)this.dirty.add(path);
        if(event!=="modify")this.indexInventoryDirty=true;
        if(event==="rename"||event==="delete")this.wikiBacklinks=null;
        this.generation++;this.notifyBasesGraph?.();
      }));
    }
    if(this.app.metadataCache?.on)this.registerEvent(this.app.metadataCache.on("resolved",()=>{this.wikiBacklinks=null;}));
    this.register(()=>{this.wikiBacklinks=null;});
    this.registerView(PAPER_VIEW,leaf=>new PaperGraphView(leaf,this));
    this.notifyBasesGraph=registerMathBasesView(this);
    this.register(()=>{this.notifyBasesGraph=null;});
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
    this.graphLauncherLive=true;this.graphLauncherMenu=null;
    this.register(()=>{this.graphLauncherLive=false;this.graphLauncherMenu?.hide();this.graphLauncherMenu=null;});
    this.localeRibbon=this.addRibbonIcon("network",graphText(this.settings,"ribbon"),event=>this.openGraphLauncher({event,source:"ribbon"}));
    this.localeRibbon.setAttribute("aria-haspopup","menu");
    if(!this.localeRibbon.hasAttribute("tabindex"))this.localeRibbon.setAttribute("tabindex","0");
    if(!this.localeRibbon.hasAttribute("role"))this.localeRibbon.setAttribute("role","button");
    this.registerDomEvent(this.localeRibbon,"keydown",event=>{
      if(event.defaultPrevented||event.repeat||graphCompositionKey(event)||(event.key!=="Enter"&&event.key!==" "))return;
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
    this.registerMarkdownCodeBlockProcessor(TAG,(src,el)=>{
      let node;
      try { node=parseFields(src,this.settings); }
      catch(e){ el.createEl("p",{text:e.message,cls:"mg-warning"});return; }
      const b=button(el,graphText(this.settings,"nodeEntry",{id:node.id}),async()=>{
        b.disabled=true;
        try {
          if(!el.isConnected)return;
          new GraphModal(this.app,valid=>this.getLatestIndex(valid),node.id,this.settings).open();
        } catch(e) { el.createEl("p",{text:graphText(this.settings,"nodeOpenFail")+e.message,cls:"mg-warning"}); }
        finally { b.disabled=false; }
      });
      b.addClass("mg-entry");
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
    const captured={file:context.file,path:context.path,book:context.book};
    const {position,doc}=graphLauncherPosition(options.event,this.localeRibbon);
    this.graphLauncherMenu?.hide();
    const menu=new Menu();
    if(Platform?.isDesktopApp)menu.setUseNativeMenu?.(true);
    this.graphLauncherMenu=menu;
    menu.onHide?.(()=>{if(this.graphLauncherMenu===menu)this.graphLauncherMenu=null;});
    for(const action of actions)menu.addItem(item=>item.setTitle(tr(action.label,{title:action.title||""})).setIcon(action.icon)
      .onClick(()=>{void this.runGraphLauncherAction(captured,action);}));
    const show=()=>{
      if(this.graphLauncherLive&&this.graphLauncherMenu===menu)menu.showAtPosition(position,doc);
    };
    // Let the enclosing file menu finish dismissing before opening a second host menu.
    if(options.source==="file")queueMicrotask(show);else show();
    return true;
  }
  async runGraphLauncherAction(context,action){
    const {file,path,book}=context;
    const valid=()=>this.graphLauncherLive&&file.extension==="md"&&file.path===path&&this.app.vault.getAbstractFileByPath(path)===file;
    if(!valid()){
      if(this.graphLauncherLive)new Notice(graphText(this.settings,"graphLauncherMissingFile"));
      return;
    }
    try{
      if(action.kind==="note"||action.kind==="neighborhood"){await this.launchNoteGraph(action.kind,file);return;}
      if(action.kind==="paper"||action.kind==="cross"){await this.openPaperView(action.paper,path,action.kind);return;}
      if(action.kind==="book"){this.chooseBookScope(file,book);return;}
      if(action.kind!=="node")return;
      const index=await this.getLatestIndex(valid);
      if(!index||!valid())return;
      let node=action.id?index.nodes.get(action.id):null;
      if(node?.path!==path||action.heading&&graphLauncherHeadingKey(node?.heading)!==action.heading)node=null;
      if(!node&&action.heading){
        const candidates=(this.cache.get(path)?.parsed.nodes||[]).map(n=>index.nodes.get(n.id)).filter(n=>
          n?.path===path&&graphLauncherHeadingKey(n.heading)===action.heading);
        if(candidates.length===1)node=candidates[0];
      }
      if(!node){
        new Notice(graphText(this.settings,"graphLauncherNoNode"));return;
      }
      new GraphModal(this.app,current=>this.getLatestIndex(current),node.id,this.settings).open();
    }catch(e){if(valid())new Notice(graphText(this.settings,"nodeOpenFail")+(e?.message??String(e)));}
  }
  launchPaper(scope){
    return this.openFromActiveNote(scope).catch(e=>new Notice(graphText(this.settings,scope==="cross"?"openCrossFail":"paperOpenFail")+e.message));
  }
  installLocaleCommands(){
    const entries=[["open-paper-graph","openPaper","paper"],["open-paper-bridge","openCross","cross"],["open-note-graph","openNote","note"],["open-note-neighborhood","openNeighborhood","neighborhood"],["open-whole-group-graph","openBook","book"]];
    if(this.localeCommandsRegistered){
      if(typeof this.removeCommand!=="function")return;
      for(const [id] of entries)this.removeCommand(id);
      this.removeCommand("add-graph-relationship");
      this.removeCommand("register-wikilink-dependency");
      this.removeCommand("insert-graph-node-template");
    }
    for(const [id,key,scope] of entries)this.addCommand({id,name:graphText(this.settings,key),callback:()=>void
      (scope==="book"?this.chooseBookScope():scope==="note"||scope==="neighborhood"?this.launchNoteGraph(scope):this.launchPaper(scope))});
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
    if(choices.length===1){new GraphModal(this.app,valid=>this.getLatestIndex(valid),choices[0].id,this.settings).open();return;}
    new GraphNodePreviewPicker(this,choices).open();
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
    const ws=this.app.workspace;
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
  chooseBookScope(file=this.app.workspace.getActiveFile(),items=bookScopeItems(this.app,file)){
    if(!items.length){new Notice(graphText(this.settings,"bookNeedNote"));return;}
    new BookScopePicker(this,items).open();
  }
  async openBookView(bookScope){
    if(!bookScopeValid(bookScope))return;
    const ws=this.app.workspace;
    let leaf=ws.getLeavesOfType(PAPER_VIEW).find(l=>{
      const state=l.getViewState()?.state;
      return state?.scope==="book"&&state.bookScope?.kind===bookScope.kind&&state.bookScope?.value===bookScope.value;
    });
    if(!leaf)leaf=ws.getLeaf("tab");
    await leaf.setViewState({type:PAPER_VIEW,active:true,state:{scope:"book",bookScope}});
    await ws.revealLeaf(leaf);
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
  async refresh(){
    const generation=this.generation, dirty=this.dirty, settings=this.settings;
    const needsInventory=this.indexInventoryDirty!==false;
    // Changes arriving while readers await belong to the next generation.
    this.dirty=new Set();this.indexInventoryDirty=false;
    const vault=this.app.vault,previous=this.snapshot,errors=[];
    const clean=!!previous&&this.snapshotGeneration>=0&&!previous.errors.length&&!previous.duplicates.size;
    const now=Date.now(),inventoryAge=now-this.indexInventoryAt;
    let removed=false,unique=true,changed=null;
    // Reconcile on the next invalidated query after the grace period, not via an idle timer.
    if(!needsInventory&&clean&&dirty.size>0&&dirty.size<=32&&inventoryAge>=0&&inventoryAge<60000&&
      typeof vault.getAbstractFileByPath==="function"){
      const known=[];
      for(const path of dirty){
        const file=vault.getAbstractFileByPath(path);
        if(!this.cache.has(path)||file?.path!==path||file.extension?.toLowerCase()!=="md"||!file.stat)break;
        known.push(file);
      }
      if(known.length===dirty.size)changed=known;
    }
    if(!changed){
      const files=vault.getMarkdownFiles(),active=new Set(files.map(f=>f.path));
      this.indexInventoryAt=now;unique=active.size===files.length;
      for(const path of this.cache.keys())if(!active.has(path)){this.cache.delete(path);removed=true;}
      changed=files.filter(f=>{
        const old=this.cache.get(f.path);
        return !old||dirty.has(f.path)||old.mtime!==f.stat?.mtime||old.size!==f.stat?.size
          ||(old.parsed.errors.length>0&&old.errorLanguage!==settings.language);
      });
    }
    const updates=clean&&!removed&&unique&&changed.length>0&&changed.length<=32 ? [] : null;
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
    const same=previous&&!previous.errors.length&&this.snapshotGeneration>=0&&!removed&&!changed.length;
    const index=updated??(same?previous:makeIndex(this.cache.values(),settings,true));
    if(errors.length)index.errors.push(...errors);
    index.settings=this.settings;
    this.snapshot=index;this.snapshotAttemptGeneration=generation;
    this.snapshotGeneration=errors.length ? -1 : generation;
    return index;
  }
}
module.exports=MathGraphPrototype;
module.exports.logic={parseFields,scan,makeIndex,subgraph,readPaperId,overviewFromIndex,overviewAcrossPapers,connections,proofSection,queryGraph,registerQueryApi,nodeKind,directCounts,graphRadius,graphLayout,normalizeGraphSettings,applyMathPreset,relationshipLabel,basesScope,basesProjection,registerMathBasesView,bookProjection,bookRankRows,bookGraphLayout,bookScopeItems,bookProofReach,proofAffectedPaths,organicBookLayout,overviewLayoutProjection,organicLocalGeometry,graphKeywordEntries,graphKeywordMatches,graphKeywordMembership,graphLauncherContext,graphLauncherActions,graphLauncherPosition,installGraphFileMenu};

