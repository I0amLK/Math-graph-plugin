# Changelog

## Unreleased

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
