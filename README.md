# Math Graph Plugin for Obsidian

English · [简体中文](README.zh-CN.md)

Open a graph for one result, follow its dependencies, and click any node to read the section it came from. The graph can distinguish direct prerequisites from related material even when several nodes live in the same Markdown note. You do not need a separate index note.

This walkthrough uses a fictional family tree. Start with Xiaohe: one level shows Dad and Mom; two levels reach Dad’s parents, Grandpa and Grandma. All five people live in a single Obsidian note. You will give each generation a color, then record the relationships explicitly.

## 1. Install manually

1. Download and extract the code from the [GitHub repository](https://github.com/I0amLK/Math-graph-plugin). Use `main.js`, `manifest.json`, and `styles.css` from the same version. No Node.js or build step is required.
2. Copy these three files into `.obsidian/plugins/math-dependency-prototype/` in your vault. If you use a custom configuration folder, substitute it for `.obsidian`.
3. In Obsidian, open **Settings → Community plugins** and enable **Math Dependency Prototype**. To update a manual installation, replace all three files together and restart Obsidian if needed. See [Obsidian’s plugin setup guide](https://docs.obsidian.md/plugins/build).

The plugin manifest declares **Obsidian 1.5.0** as its minimum version. This guide describes **plugin version 0.7.11** and manual installation.

> **Older builds:** Custom node types and connection names require 0.7.5 or later. For the [0.7.2 repository snapshot](https://github.com/I0amLK/Math-graph-plugin/tree/128dce654171a7b328d2cdddc8ea6d7dc181db67), skip custom types and settings below and remove all five `kind:` lines from the example. The old settings page only has a graph preview.

## 2. Set up node types

In **Settings → Math Dependency Prototype**, set **Interface language** (**界面语言**) to **English**. Choose **General (no inference from headings)** under **Display preset**. Then select **Node types → Manage types → Custom types → Add type** and save these three entries:

| Nodes | Type key | Display name | Color |
| --- | --- | --- | --- |
| Xiaohe | `child` | Child | `#2563EB` |
| Dad and Mom | `parent` | Parent | `#0F766E` |
| Grandpa and Grandma | `grandparent` | Grandparent | `#B45309` |

A type key is the value you put in `kind`. For example, `kind: parent` gives both Dad and Mom the **Parent** label and color. Types affect appearance and filtering. They do not create relationships or require renaming note headings.

## 3. Trace two generations from Xiaohe

Create a note called `Xiaohe Family Tree` and copy the following Markdown. If your vault already contains the Chinese version of this example, use only one copy: both versions use the same node IDs. Here, `depends_on` means **child → direct parent**. This is a convention for the fictional data, not an inference about family relationships.

````markdown
## Xiaohe

Xiaohe's parents are Dad and Mom.

```math-dependency
id: FAM-HE
title: Xiaohe
kind: child
tags: [Xiaohe family, child]
depends_on: [FAM-DAD, FAM-MOM]
source: Xiaohe Family Tree, Xiaohe section
evidence: FAM-DAD@In this example Dad is Xiaohe's father; FAM-MOM@In this example Mom is Xiaohe's mother
```

## Dad

Dad is Xiaohe's father. His parents are Grandpa and Grandma.

```math-dependency
id: FAM-DAD
title: Dad
kind: parent
tags: [Xiaohe family, parents, Dad's side]
depends_on: [FAM-GRANDPA, FAM-GRANDMA]
```

## Mom

Mom is Xiaohe's mother. Her parents are not included in this example.

```math-dependency
id: FAM-MOM
title: Mom
kind: parent
tags: [Xiaohe family, parents]
```

## Grandpa

Grandpa is Dad's father.

```math-dependency
id: FAM-GRANDPA
title: Grandpa
kind: grandparent
tags: [Xiaohe family, grandparents, Dad's side]
```

## Grandma

Grandma is Dad's mother.

```math-dependency
id: FAM-GRANDMA
title: Grandma
kind: grandparent
tags: [Xiaohe family, grandparents, Dad's side]
```
````

Switch to **Reading view** and select **View node graph · FAM-HE** under Xiaohe.

| In the node graph | What you should see |
| --- | --- |
| **Prerequisites → 1 level** | Two solid arrows point from Xiaohe to Dad and Mom. |
| **Prerequisites → 2 levels** | Dad now points to Grandpa and Grandma. Xiaohe has no direct edge to either grandparent; Mom’s parents are not inferred. |
| **Dependents** with Xiaohe in focus | Only Xiaohe. The example records no children of Xiaohe. |
| **Related** | No additional edges. The five-person example has no `related_to` fields. |
| **All connections** at two levels | Five nodes and four solid edges before adding any additional relationships. |

Click Dad to read his section without changing the graph’s focus. Double-click him on desktop, or select him and choose **Focus this node**. Then open **Dependents** to see Xiaohe. There is no need to add a reverse edge. Use **Back to previous focus** to return, or **Open note in a tab** in the source reader to jump back to the note.

`source` identifies the source of a node. Attach evidence to an existing edge as `targetID@evidence`, separating multiple entries with `;`. Select Xiaohe to see the reasons for the two parent relationships. When working with real material, record evidence from the original source and leave unverified edges out.

## 4. Add tags or refine an annotation

- `id` identifies a node across the vault. Make it unique and stable. Start with an ASCII letter; subsequent characters can be letters, digits, `.`, `_`, or `-`.
- Put each fenced `math-dependency` block below a distinct Markdown heading. The heading locates the text; `title` is the graph’s display name. A file can contain many nodes, but avoid duplicate headings.
- A node has at most one `kind` and can have several comma-separated `tags`. Tags do not need to be registered. They appear in node details, but they do not create edges or Obsidian-native `#tags`.
- Keep only direct, verified inputs in `depends_on`. The graph follows those edges to find indirect prerequisites. Use `related_to` for citations, examples, or other connections that are not prerequisites.

## 5. Add a connection that is not a dependency

Append this section to the same note. Aunt is Dad’s sister, not one of his parents.

````markdown
## Aunt

Aunt is Dad's sister.

```math-dependency
id: FAM-AUNT
title: Aunt
tags: [Xiaohe family, extended family, Dad's side]
```
````

### Option A: Edit the annotation

In Dad’s existing block, add `related_to: [FAM-AUNT@related]`. You can also add `evidence: FAM-AUNT@Aunt is Dad's sister in this example`. Open Dad’s graph and choose **Related** to see Aunt on a dashed edge. She does not appear in Xiaohe’s two-level prerequisite graph.

A bare ID in `related_to` is equivalent to `@related`. Other modifiers are listed under **Connection names** below. Do not list one target in both `depends_on` and `related_to`. Custom labels cannot introduce new edge types such as `@sibling`.

### Option B: Use Add graph relationship (0.7.11 or later)

Use this option **instead of** writing Dad’s `related_to` line by hand:

1. Switch to **Editing view**. Place a single caret in ordinary prose under Dad’s heading. Do not select text, or place the caret in a heading, frontmatter, a formula, a code block, or an existing link. The source must belong to a section with an existing node annotation; the command does not create nodes.
2. In the command palette, choose **Add graph relationship**, then **Reference (dashed)**. Search for `FAM-AUNT` or Aunt. Confirm the note and heading in the picker before selecting the existing node.
3. The command inserts `[[#Aunt]]` in Dad’s prose and adds `FAM-AUNT@note` to his `related_to`. If the section already has a link with that destination spelling, it leaves the link as it is and adds only the annotation. The two edits are submitted as one editor transaction, with no separate save button.
4. Return to **Reading view** and open Dad’s **Related** view. This route uses the **Note / comparison** connection type rather than **Related**, but Aunt is still outside the prerequisite graph.

Choose **Direct dependency (solid)** only when the target is a direct prerequisite; it updates `depends_on` instead. The command leaves duplicate or conflicting connection types unchanged. It also stops without writing if the source note, editing tab, selection, or caret has changed, or if the target has moved, is ambiguous, or cannot be linked safely. A heading underlined with `===` or `---` is not an authorable source heading; use a `#` heading with a node annotation.

Targets can be in the same note or another note. Use the native link the command writes, not a prefix such as `[[in#Heading]]`. Obsidian’s ordinary links do not automatically become graph relationships. If the command is unavailable, edit the annotation as in Option A.

## 6. Settings reference

Open **Settings → Math Dependency Prototype**. Changes are stored for the current vault. Reopen any graphs or rendered notes that are already open to apply display changes. Settings do not rewrite node annotations.

### Interface language

Choose **简体中文** (the default) or **English**. This changes the plugin’s interface and its built-in labels. Note titles, text, tags, and your custom labels are not translated.

### Display preset

- **Mathematics (legacy styles)** is the default. Without an explicit `kind`, the plugin tries to recognize types such as Theorem or Lemma from the start of a heading or title.
- **General (no inference from headings)** puts nodes without `kind` into **Other**, regardless of their titles. Both presets honor explicit kinds and offer the default connection names listed below.

### Node types

Use **Manage types → Add type** to add a custom type, or **Edit** to change an existing type’s appearance. A vault can have up to 64 custom types.

| Field | Rules |
| --- | --- |
| **Type key** | 1–32 characters. Start with a lowercase ASCII letter and use only lowercase ASCII letters, digits, or hyphens. Keys are unique and cannot be renamed. `unknown` is reserved. |
| **Display name** | 1–40 characters. This is the label used in the graph legend, not a note heading. |
| **Color** | Choose a color or enter `#` followed by six hexadecimal digits. New types start with `#3B82F6`. Select **Save** to apply it. |

| Built-in key | English label | Default color |
| --- | --- | --- |
| `theorem` | Theorem | `#3B82F6` |
| `lemma` | Lemma | `#8B5CF6` |
| `proposition` | Proposition | `#0891B2` |
| `corollary` | Corollary | `#21A166` |
| `definition` | Definition | `#C88A14` |
| `example` | Example | `#EB6934` |
| `remark` | Remark | `#788396` |

**Restore default** is available for built-in types with an override. **Remove display override** is available for saved custom types. For example, removing the Parent override leaves `kind: parent` in the notes; the graph displays the key `parent` in gray until you add or restore its display rule. The unclassified **Other** color (`#9AA3AD`) is not editable.

### Connection names

Select **Edit names** to change how connections are labeled. For the family tree, rename **Direct dependency** to **Direct parent**, or **Related** to **Family connection**.

| Annotation | Mathematics default | General default | Meaning |
| --- | --- | --- | --- |
| `depends_on` | Proof dependency | Direct dependency | A direct prerequisite. This example uses it for direct parents. |
| Bare ID or `@related` in `related_to` | Related | Related | A general association, such as Dad and Aunt being siblings. |
| `@method` in `related_to` | Method reuse | Method reuse | A reused method, not a prerequisite. |
| `@note` in `related_to` | Note / comparison | Note / comparison | A reference, note, or comparison. |
| `@example` in `related_to` | Worked example | Example | Illustrative material. |

Names can be 1–40 characters long. Leave a name blank and select **Save** to restore that preset’s label. Renaming changes labels in the interface, not note fields, arrow direction, traversal, or API types. Dashed edges still share the **Auxiliary connections** legend.

### Graph preview

Select **Preview graph** and the plugin uses the following scope:

| Current context | Preview result |
| --- | --- |
| Current note has valid nodes in a `paper_id` group | A paper graph preview, with that group selected if available. Choose another group under **Paper**, select **Show cross-paper graph** or **Back to single paper**, or use **Open in tab**. |
| Current note has one valid, ungrouped node | That node’s local graph. |
| Current note has several valid, ungrouped nodes | A node picker for that note. Choose Xiaohe in the example. |
| No current note, or no valid nodes in it | The whole vault is used as a fallback: one node opens directly; multiple nodes open a picker. If the vault has none, the plugin reports that no valid nodes have been indexed. |

## 7. View the whole group

The plugin uses **paper** as the name for a group of notes. To group this family tree, add the following YAML at the very top of the note (or add the property to existing frontmatter), not inside a node block:

```yaml
---
paper_id: demo-family
---
```

From the note, run **Open current paper graph**. If related results are in several notes, give those notes the same `paper_id`. **Open cross-paper graph** shows connections already recorded across groups. The group and matching tags never create connections on their own.

**Arrow direction depends on the view:** In 0.7.11, the single-paper, cross-paper, and embedded overviews draw solid arrows from **prerequisite → dependent**. In the example, that is parent → child. The local node graph and read-only API show the stored direction, **dependent → prerequisite** (child → parent). This changes the drawing, not the underlying relationships. Dashed connections do not become prerequisites.

In an overview, click a node to read its source section, or double-click it to focus it. Drag the background to pan and use the wheel, pinch, or **+ / −** to zoom. **Node spacing**, **Tidy layout**, and the type filters change the view, not the notes.

## 8. Query the graph from an agent or another tool

The [Agent Skill](skills/math-graph-obsidian/SKILL.md) describes how to annotate nodes from reliable sources, validate evidence, and use the read-only API. The plugin never infers edges from a topic label or an unannotated link.

With [Obsidian CLI](https://help.obsidian.md/cli) enabled on desktop and the target vault open, replace `YourVault` with the vault name:

```bash
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.prepare())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.status())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.query({scope:"node",id:"FAM-HE",depth:2,relations:"proof"}))'
```

Wait for `ready: true` before querying. If the query returns `INDEX_NOT_READY`, check status and try again once the index is ready. Expect five nodes and four direct edges from the recorded relationships, with Aunt excluded. `proof` is the API’s name for `depends_on` edges, even for a non-mathematical graph. The CLI is optional when using the graph in Obsidian.

**Verification:** The examples were checked against the 0.7.11 parser and command entry in a local test harness. This was not a native desktop or mobile UI test of rendering, navigation, or Undo.
