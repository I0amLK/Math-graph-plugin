# Changelog

## 0.8.5

- In theorem and result graphs, click a node type to hide or show its nodes and connecting lines, just as in the overview graphs.
- Remove the `:has()` selector from Reading view range fills while keeping decoration state scoped to each view. Note markers, graph data, and user settings are unchanged.

## 0.8.4

- Reading view now uses each node type’s color for the outline and a subtle fill. The fill is on by default. Turn off **Show range fill in Reading view** for outlines only, or **Show range frames in Reading view** to hide both. Editor frames stay gray.
- Open a result’s direct prerequisites from **Graph → Node dependencies in this note…** or the optional Reading view margin button. The button is off by default.
- Choose **Dependencies only** to follow proof prerequisites in the current graph without moving nodes or changing the zoom. Click blank space to clear the selection without leaving the filtered view.
- Keep Reading view switches in sync when you change them quickly or reopen settings while a save is pending. If the latest save fails, the switch returns to its last saved value.
- Use CSS feature checks for graph clipping and full-screen height. Include a lockfile for the build, which requires no third-party npm packages.

## 0.8.3

- Use one graph appearance and toolbar across note, paper, cross-paper, whole-group, chapter, neighborhood, focused-node, and Bases views.
- Highlight the hovered node and its direct connections while keeping relation colors and node types distinct. Large graphs still show all in-scope nodes; label visibility adapts to available space.
- Keep existing graph layouts, zoom, filtering, folding, and the note format unchanged.

## 0.8.2

- Reduce repeated label styling while zooming large relationship graphs. Selected, hovered, keyboard-focused and dragged labels keep their existing behavior.
- Skip unused layout work when opening a focused result, and remove unused layout helpers.
- The note format, graph relationships and settings are unchanged.

## 0.8.1

- Use moss-green solid arrows for proof dependencies and muted gray dashed lines for auxiliary relationships in light and dark themes. Node-type colors are unchanged.
- Keep the hovered node and its connections in focus while dimming unrelated graph elements.
- Improve label placement and fit for small graphs, and simplify graph controls and source-reader styling.

## 0.8.0

### Before upgrading

Version 0.8.0 reads **v1 range markers**. It does not index legacy `math-dependency` fences or bare marker pairs as nodes. Opening a graph does not convert or delete those notes. If you depend on the previous format, keep the previous plugin and test on a copy first. Reinstalling an older build **does not convert v1 notes back**. See [compatibility and rollback](docs/compatibility.md).

### Added

- Select a statement to create a node or adjust its range. Several results can share one heading. Use a template to start a new statement and keep the proof outside the frame.
- View statement boundaries in the editor and Reading view with one plugin. **Show range frames in Reading view** controls only Reading view.
- Record a dependency or reference once. Inspect prerequisites, direct users, and other connections separately. Solid arrows point from prerequisite to result.
- Inspect chapter connections in paper and whole-group graphs. Use the source reader to review text, including tables, and preview ordinary links with Obsidian’s Page Preview.

### Changed

- A native block anchor is optional. Marking a statement does not add one. Graph source navigation uses the verified node ID and range. Reading view can open the note without scrolling if the first fragment is not available.
- **Add graph relationship** can also insert a wiki link. Disable that option to change only the relationship. Adding a new anchor in a different file requires a separate choice; undoing the source edit will not remove that anchor.
- **Register wiki link at cursor as direct dependency** keeps the existing link. The default Mac shortcut remains `⌘⌥⇧D`; the command now registers an uppercase letter for keyboard-layout compatibility.

### Fixed

- Do not insert links into protected Markdown such as a table or image. Cancel or record just the relationship when prompted.
- Keep valid nodes and their relationships when a native anchor is absent or ambiguous. Require a verified block for precise `#^…` references.
- Keep settings previews scoped to the current note or paper. Inspect the node at the cursor before the graph index has warmed up.
- Remove obsolete Reading view frames after Undo. Reject late rendering callbacks when their source can no longer be verified.

### Known limitation

After Redo, the marker lines and gray editor frame can return while the Reading view frame stays hidden. Close and reopen the note. Check the existing markers before marking anything again.

## 0.7.23

### Added

- Zoom the focused node graph from 75% to 200% using the on-screen controls. Select the percentage to reset to 100%. Returning from another node restores its zoom and scroll position.

### Performance

- Style overview edges at most once per animation frame, rather than for every hover event. Identical highlight states reuse the current styling.
- Read known, modified Markdown files directly. Creates, renames, deletes, uncertain changes, and periodic reconciliation still check the file inventory.
- Reuse the whole-group view’s initial layout when rereading the same graph. Membership or proof changes invalidate the cached layout, and closing the view releases it.

## 0.7.22

### Fixed

- Pan the focused node graph by dragging its empty background with the mouse. Node clicks, touch gestures, and scrollbars are unchanged.

## 0.7.21

### Added

- Open the same contextual graph chooser from the Obsidian ribbon or a Markdown file’s menu. The chooser uses available context; it waits for a view selection before reading notes or building a graph.
- Open a whole-group graph by explicitly choosing a folder or an existing Obsidian tag. Collapse groups without changing proof counts. Compare direct proof uses, distinct uses within two or three steps, and total connections.
- Switch between Overview and Proof tiers. Full-screen overviews keep the current view and reader. Filter the graph by title, ID, or annotation tag; optionally show immediate connections.

### Changed

- Use a dependency-free Canvas 2D renderer with keyboard-accessible nodes and source links. Cache visible nodes and edges so collapsed or filtered items are not revisited on every draw.

### Fixed

- Show solid arrows from prerequisite to result in both focused graphs and overviews. Note annotations and the read-only API keep their existing direction.
- Resolve the latest annotated source when opening a node from an older graph, and discard pending work when its view closes. If a source heading is repeated, open the note without jumping to an ambiguous section.
- Do not refresh the proof index for changes that only affect non-Markdown attachments.

## 0.7.20 · 2026-12-10

- Added the current-note graph and one-hop note neighbourhood, with optional ordinary wiki links.
- [Release assets and previous releases](https://github.com/I0amLK/Math-graph-plugin/releases/tag/0.7.20).
