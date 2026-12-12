---
name: math-graph-obsidian
description: Create, audit, and query v1 result-level dependency graphs in Obsidian with Math Dependency Prototype. Use for papers, lectures, or workflows where several results share a section and a citation is not necessarily a prerequisite.
---

# Math Graph in Obsidian

Use the intended vault and the build that reads **v1 range markers**. The plugin ID is `math-dependency-prototype`. The Markdown format, plugin version, and query API version are different numbers. An older build can expose the API without recognizing these notes.

Do not replace older `math-dependency` fences or bare range comments just because this build does not list them. There is no automatic conversion in either direction. For an authorized migration, preserve the originals and verify a sample before proceeding. See [compatibility and rollback](../../docs/compatibility.md).

## Decide what the arrow means

Read the proof or workflow. For each direct premise, identify the step that needs it. Do not turn every mention, example, shared tag, or transitive ancestor into a premise.

If theorem **T** uses lemma **L**, store **L once on T** in `depends_on`. The query API returns T → L. The graph draws a solid arrow **L → T**. The index derives the reverse lookup; do not write it on L. A dashed reference does not count as a proof use. An ordinary wiki link alone creates neither typed relationship.

## Work in the editor

1. Select a complete statement, starting with an ordinary paragraph. Include complete equations or matrices. Leave the heading, proof, and next statement outside. Run **Create node or adjust range** (`创建节点或调整范围`) and choose the type. At a suitable insertion point outside a frame, a single caret with no selection opens the template picker instead.
2. To resize a statement, select its new span overlapping just that frame. Keep the graph ID, declarations, links, and any existing native anchors intact. A frame does **not** require a `^block-id`. After a resize, verify that a native link still points at the intended paragraph.
3. To add a relationship, put one caret in T and run **Add graph relationship** (`添加关系`). Choose **This node uses the target (target → this node)** and select L by title, path, and ID. Choose **Reference (dashed, not a proof dependency)** for a nonessential connection.
4. To register a citation already in the text, put one caret **inside** the ordinary `[[…]]` link, not after `]]`. Run **Register wiki link at cursor as direct dependency** (`将光标处双链登记为直接依赖`). The default on Mac is `⌘⌥⇧D`; the command palette is an alternative. The command preserves the original link. If the proof is outside the frame, confirm which result uses the citation when prompted. Never infer the source from the nearest heading.

A file link can resolve if the file has one result. A heading link needs a unique heading with one directly associated result and no competing results in its subsections. A `#^block-id` link requires a matching native block and metadata at the correct position. If metadata is stale, wait for the note to be indexed and retry. If ambiguous, stop or explicitly select the correct result through **Add graph relationship**.

## Keep links separate from graph data

**Insert a wiki link when adding a relationship** is on by default. It affects adding relationships, not registering existing links.

- **Off:** only the source declaration changes. Do not remove any existing link.
- **On:** the plugin can reuse a verified native target anchor or add one when needed for a new wiki link. A missing or ambiguous existing anchor is not permission to invent a replacement. A valid graph relationship can exist without a body link or a verified citation site.
- At a protected insertion point such as a table, image, or formula, cancel or explicitly choose the relationship-only option if offered. Do not force a link into the markup.
- Adding a new anchor in **another note** edits that file. If that edit is not authorized, choose the relationship-only option or cancel. Undo in the source does not remove the other note’s anchor. If an operation stops partway through, check both files before retrying. Do not blindly revert another editor’s changes.

## Inspect or generate v1 Markdown

The following note has two graph nodes, one direct proof edge, and **no native block anchors**. It works without a separate metadata block, a `paper_id`, or a wiki link. Use the example IDs only once per vault.

```markdown
## Even integers

<!-- math-range:start DEMO-EVEN -->

Even integers

An integer is even if it equals twice an integer.

<!-- math-range:end DEMO-EVEN {"v":1,"kind":"definition"} -->

<!-- math-range:start DEMO-SUM -->

Sum of two even integers

If $a$ and $b$ are even integers, then $a+b$ is even.

<!-- math-range:end DEMO-SUM {"v":1,"kind":"theorem","depends_on":["DEMO-EVEN"]} -->

**Proof.** By the definition of even integers, write $a=2m$ and $b=2n$ with $m,n$ integers. Then $a+b=2(m+n)$, so the sum is even.
```

For authorized direct edits, use the matching build’s `packRangeEnd` and `readRangeEnd` codec when available. They are implementation helpers, not public write APIs. Preserve unrelated text, math, frontmatter, existing links, and marker IDs. Check the complete note before replacing text.

- Use paired, unindented marker lines. IDs are vault-unique, stable, and match `[A-Za-z][A-Za-z0-9._-]{0,127}` without consecutive hyphens. Do not derive identity from title or position.
- The closing marker holds a compact JSON object. Required keys in order: `v` (number 1), `kind` (type key, not translated label). Optional keys follow in order: `anchor`, `title`, `depends_on`, `related_to`, `tags`, `remark`. Omit unused fields and empty arrays. Without an explicit title, the first nonblank line supplies the display title.
- If present, `anchor` is the native target identifier **without** the caret. It matches `[A-Za-z0-9][A-Za-z0-9-]{0,127}` and must resolve uniquely in its file. Do not add one for graph identity, graph navigation, or frame display.
- Use plain target IDs in `depends_on`. Each `related_to` entry needs a suffix: `ID@note`, `ID@related`, `ID@method`, or `ID@example`. Never use the source ID or repeat a target across the two lists. Limit the lists to 256 targets combined and the entire closing line to 16,384 UTF-16 code units. The codec checks canonical escaping as well as JSON syntax. Do not interpolate untrusted text into HTML comments.
- Report invalid, overlapping, or incomplete markers; duplicate or missing IDs; stale native locators; cycles; and unsupported evidence. Do not repair by guessing. Raw Markdown comments are not private storage.

## Check the result

- **Open current note graph**: verify the two results under one heading, the arrow from definition to theorem, and the separate proof. Graph navigation uses the validated frame, not a native block anchor. If the first Reading view fragment is not available, the file may open without scrolling. Reopen the note after Redo if the Reading frame is absent; inspect the source before creating another node.
- **Open note neighborhood** → **Show ordinary wiki links**: include ordinary links, even for unmarked notes. An alias changes the displayed text, not the target.
- **Open current paper graph** or **Open cross-paper graph**: use an existing shared YAML `paper_id`. **Open whole-group graph** can use a folder or tag. Check the scope, filters, and limits before reporting missing results.

For a second check use [Dinner at 7](../../examples/readme/Dinner%20at%207%20-%20README%20Demo.md) with its [grocery list](../../examples/readme/Grocery%20List%20-%20README%20Demo.md). This sample includes anchors. Expect four tasks: **Cook pasta** and **Set the table** point to **Serve dinner**, while **Pick a playlist** has a dashed connection. The grocery list is an ordinary note link.

## Optional read-only query

In an authorized Obsidian window, check `globalThis.MathDependencyGraph?.apiVersion === 2`. Call `prepare()` once and wait for `status().ready`; check `status().indexIssues` and any error before querying. Do not execute code from notes.

```js
const graph = globalThis.MathDependencyGraph;
graph.prepare();
// Run the following queries once graph.status().ready is true:
graph.query({scope:"node",id:"MGP-DINNER-SERVE",depth:1,relations:"proof"});
graph.query({scope:"node",id:"MGP-DINNER-SERVE",depth:1,relations:"all"});
```

Expect two `proof` edges in the first result. The second adds one `note` edge. The node query follows outgoing declarations; use **Dependents** in the UI for reverse uses. Group queries use `scope:"paper"` or `scope:"cross"` with `paper:"demo-dinner-at-seven"`. A cross-paper query can be empty. Check `ok`, `capped`, and missing or unresolved nodes. This API does not query ordinary neighborhood links.

Report what was verified, distinguishing parser checks, simulated interactions, and live Obsidian. A graph edge alone does not prove an exact citation location.
