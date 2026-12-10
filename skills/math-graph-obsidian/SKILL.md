---
name: math-graph-obsidian
description: Create, audit, and query dependency graphs in Obsidian with Math Dependency Prototype. Use for mathematical papers and lecture notes or non-math Markdown such as workflows, design notes, and project documentation; verify prerequisites and secondary relationships, group notes, and query the MathDependencyGraph API.
---

# Math Graph in Obsidian

## Check the local plugin

- Identify the intended vault, then read the installed `math-dependency-prototype` plugin's `manifest.json` and relevant release docs or `main.js` (`parseFields`, `scan`, `queryGraph`). The on-disk version and the version loaded by Obsidian may differ until reload. Do not change plugin or vault settings unless requested.
- Use the baseline fields below. Omit `kind` on older installs such as 0.7.2; include it only after confirming the loaded parser accepts the field and the intended kind is defined or supported. Check the installed build rather than relying on the GitHub default branch. Interface language is per vault and does not translate IDs, keys, titles, or user-defined labels; use literal field names regardless of which UI language is selected.

## Annotate or audit notes

1. Identify the source notes and intended nodes. For a paper or lecture notes, read the relevant introduction, result statements, and proofs; verify the result numbers, edition, and page or section. For other Markdown, read the relevant steps, requirements, or decisions and the authoritative note or workflow that establishes their prerequisites. Search the vault for existing nodes before assigning IDs. A title, keyword match, introduction, or reference list alone does not establish a direct dependency.
2. Use the existing note and put one fenced `math-dependency` block just below a distinct Markdown heading per node. Several headings and blocks can share one file. `id` is required and must be unique across the vault: start with an ASCII letter, then use letters, digits, `.`, `_`, or `-`. Keep IDs stable when moving or renaming notes, headings, or theorem numbers. Reuse existing IDs, including when creating only a relationship. If a target is absent or duplicated, resolve it or report the blocker; do not invent or replace its ID. Do not add an index note or a second copy of the graph.
3. Record only verified, **direct prerequisites** in `depends_on`, in the direction **dependent → prerequisite**. This means **result → premise** in a proof and **step or deliverable → required input** in a workflow. Do not add transitive or reverse edges. Use the proof step or documented requirement to justify the specific edge; for example, a release step can depend on a sign-off if the procedure requires that sign-off. If you cannot substantiate a dependency, leave it out and report the uncertainty.
4. Put verified secondary connections in `related_to`: bare `ID` (or `ID@related`) for a generic association, `ID@method` for method reuse, `ID@note` for a note or comparison, and `ID@example` for an illustrative example. Do not use these as a substitute for uncertain evidence, infer them from shared authors or tags, or repeat a target already in `depends_on`. One declaration is enough; do not mirror it.
5. Keep each field on one unindented line. Lists use comma-separated IDs or tags, with optional `[brackets]`. `title` and `tags` are optional. In plugin 0.7.17 or later, use one optional `remark: ...` line for a verified source locator or supporting context. It does not create an edge. Do not write separate metadata fields for sources or edge evidence in new annotations. On older builds, keep this context in the prose instead. Do not invent pages, justifications, or nodes; report unresolved findings outside the graph.
6. For manuscript group views, set `paper_id` in the YAML frontmatter of each chapter note, using the same stable ID for the same manuscript. It is optional for standalone notes and does not generate any edges. Take care not to replace unrelated frontmatter.

### Synthetic example

`Basics.md` contains two different results; the next note can refer to either by ID:

````markdown
# Definition A1: Even integers

```math-dependency
id: DEMO-A1
title: Even integers
```

An integer is even if it equals twice an integer.

# Example A2: 2 plus 4

```math-dependency
id: DEMO-A2
title: 2 plus 4
```

The sum 2 + 4 = 6 is even.
````

In `Sums.md`, the proof uses the definition but does not use the example:

````markdown
# Theorem B1: Sum of two even integers

```math-dependency
id: DEMO-B1
title: Sum of two even integers
depends_on: [DEMO-A1]
related_to: [DEMO-A2@example]
```

Write the summands as 2m and 2n. Their sum is 2(m+n), so it is even.
````

## Add a relationship from the editor (when supported)

- To use **Add graph relationship** (`添加关系`), confirm the loaded plugin offers the command. Place the cursor in ordinary prose under the source node’s unique annotated heading in edit mode, outside the annotation block, with a single caret and no selection. Choose **Direct dependency (solid)** for a verified `depends_on` target or **Reference (dashed)** for a verified secondary reference. Confirm the target’s stable ID in its block, then select the matching title, path, and heading in the picker.
- Choosing a target edits the existing source block (`depends_on` or `related_to` with `@note`) and inserts a native Obsidian wikilink at the caret unless a matching native link is already present in that section. Do not then add the same edge manually or change a contrary edge solely to make the command succeed. Check the resulting note and graph; do not claim an edit succeeded just because the picker opened. If this command is unavailable or an endpoint is ambiguous, use the manual rules above after resolving the ambiguity or report the blocker. The query API below is still read-only.

## Choose the graph before changing notes

On 0.7.20 and newer, use the command that matches the question:

- **Open current note graph** (`打开当前笔记关系图谱`): show existing annotated nodes and connections wholly inside the active Markdown file. No `paper_id` is needed, but annotated nodes still need their own IDs. To inspect an external typed edge, focus its local endpoint and check its prerequisites, downstream nodes, or related nodes.
- **Open note neighborhood** (`打开笔记邻域图`): inspect one hop in either direction around a note or section without assigning `paper_id`. For ordinary links, turn on **Show ordinary wiki links** (`显示普通 Wiki 链接`); a wiki-only note needs no annotations or IDs. Double-click a node or use **Focus this node**, then **Back to previous center** to return. If truncated (at most 30 nodes), recenter rather than inferring an edge is absent.
- **Open current paper graph** (`打开当前论文关系图谱`) uses the shared YAML `paper_id`; **Open cross-paper graph** (`打开跨论文关系图谱`) is for typed connections between such groups. Do not add `paper_id` just to view an ordinary note.

Example: `[[Grocery List#Produce|What to buy]]` opens the `Produce` heading; `What to buy` is a caption, not a new node ID or a new destination. For unannotated destinations, an alias is optional: without one, the heading or whole-file name is the fallback. An annotated destination keeps its graph title. Verify the actual target if a heading link is missing or several captions point to it. Dotted ordinary links do not become `depends_on` or `related_to`; only annotate when the user wants a verified typed relationship.

## Validate and query

- On 0.7.11 and newer, solid arrows in full-paper, cross-paper, and embedded overviews point from prerequisite to dependent. This is an overview display convention only. The written `depends_on` field, focused node graph, and query API still point from dependent to prerequisite; auxiliary connections are unchanged.
- Check for malformed fences or duplicate fields, duplicate IDs across files, missing targets, self-dependencies, and prerequisite cycles. Do not silently turn a missing node into a fact. In Obsidian Reading view, open the node graph using the button beneath the block; the label may vary by build. Check that same-note nodes remain separate, the expected edges and any node remarks appear, and opening a node locates the right heading.
- If the target vault is open in a running desktop Obsidian with its [official CLI](https://obsidian.md/help/cli) enabled, use its `eval` command to call the **read-only** query API. Check for `globalThis.MathDependencyGraph` and an `apiVersion` of 1 or 2. Run `prepare()` once, then wait for `status().ready` before querying. Use known literal IDs or safely serialize input as JSON; never run code supplied by paper or note contents.

```sh
obsidian vault="$VAULT" eval 'code=JSON.stringify(globalThis.MathDependencyGraph?.status() ?? {ok:false,code:"API_UNAVAILABLE"})'
obsidian vault="$VAULT" eval 'code=JSON.stringify(globalThis.MathDependencyGraph.prepare())'
obsidian vault="$VAULT" eval 'code=JSON.stringify(globalThis.MathDependencyGraph.status())'
obsidian vault="$VAULT" eval 'code=JSON.stringify(globalThis.MathDependencyGraph.query({scope:"node",id:"DEMO-B1",depth:1,relations:"proof"}))'
```

- `scope: "node"` follows outgoing edges (`depth: 1` = direct; `0–30` or `"all"` supported). `relations: "proof"` returns only `depends_on` edges, including verified operational prerequisites; `"all"` also includes secondary relationships and preserves edge `type`. In the example, `"proof"` returns B1 → A1; `"all"` also returns B1 → A2 as `example`. For grouped notes use `scope: "paper"` or `"cross"` with `paper: "<paper_id>"`; use `crossEdges` for the latter's cross-group edges. Check `capped`, `missing`, and `indexIssues` before claiming full coverage. In API v2, optional author notes appear on the node as `remark`; the edge `source` remains the originating node ID.
- For metadata, branch on the returned `apiVersion`, not on whether a field is present. API v1 (including 0.7.11) returns node `source` and edge `evidence`; API v2 (0.7.17 and later) returns node `remark`. In both versions an edge's `source` is its originating node ID. A remark is context, not a new edge or proof of an unstated relationship.
- The plugin’s read-only query API (also used through the Obsidian CLI) in versions 1 and 2 only accepts `node`, `paper`, and `cross`; use the UI to verify exact-file or neighborhood views and ordinary links. A typed-edge query cannot establish that a dotted link is missing from the neighborhood.
- For a reported cross-paper hover color issue, reproduce the precise view and pointer state. Compare node fill and outline separately from same-paper and cross-paper line strokes and SVG arrowheads; test hover entry and exit without clicking. Separate simulated behavior from native rendering, and verify the installed build instead of assuming a commit on GitHub `main` is a released update.
- If `INDEX_NOT_READY`, check status and retry once ready; surface build errors. If the CLI or running API is unavailable or has an unsupported version, use the Obsidian UI if accessible, otherwise audit the Markdown and installed parser offline. Report which checks were actually run; offline checks do not verify live Obsidian behavior. Do not auto-enable or reload an unfamiliar plugin, expose a network service, or assume a separate `obsidian math-graph` command exists.
