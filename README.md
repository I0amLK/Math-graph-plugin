# Math Dependency Prototype

English · [简体中文](README.zh-CN.md) (family-tree walkthrough)

**Math Graph helps you understand how the ideas, results, and tasks in your notes fit together.** Follow what something depends on, see what uses it, and tell prerequisites apart from material that’s simply related.

[Obsidian’s built-in Graph view](https://obsidian.md/help/plugins/graph) shows **which notes link to each other**. Math Graph shows **how specific pieces of content are related**. A heading can be its own node, even when several nodes share one Markdown file. The graph follows the relationships you record, so a reference doesn’t automatically become a prerequisite. Click a node to read its section without leaving the graph.

## Install

In Obsidian, go to **Settings → Community plugins → Browse** and search for **Math Dependency Prototype**. Choose **Install**, then **Enable**. For updates, use **Check for updates**.

If the update is not offered yet, or if you prefer a manual installation, download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub release](https://github.com/I0amLK/Math-graph-plugin/releases/latest). Put all three in the same vault folder, `.obsidian/plugins/math-dependency-prototype/`, and enable the plugin. If your vault uses a custom configuration folder, use it in place of `.obsidian`. The plugin declares Obsidian 1.5.0 as its minimum version.

## Choose a graph

Open a Markdown note and click **Graph** in Obsidian’s ribbon, or choose **Graph…** in the note’s file menu. The launcher offers views for that note, not whichever tab happens to be active. In the editor, it can offer the node under the cursor when it can identify that node. Opening the menu alone does not read notes or build a graph.

| View | What it shows |
| --- | --- |
| **Node graph** | A focused node, its prerequisites, uses, and auxiliary connections. Choose a relationship tab and follow up to the nearest 30 nodes. |
| **Note graph** | Annotated nodes and relationships inside one Markdown file, without a `paper_id` (up to 150 nodes). |
| **Note neighbourhood** | One-hop connections, with up to 30 nodes and 180 edges. **Show ordinary wiki links** adds dotted links; it does not turn them into proof dependencies. |
| **Paper graph** / **Cross-paper graph** | A `paper_id` group (up to 150 nodes), or a smaller view of relationships between papers (up to 38 nodes). |
| **Whole-group graph…** | Annotated nodes in a folder you choose, or in notes carrying an existing Obsidian tag. The view supports up to 1,800 nodes, 12,000 relationships, and 128 groups. No extra note or Base is required. |

The Canvas overview groups related nodes spatially. Choose **Layout → Proof tiers** to read dependencies in layers. **Full screen graph** enlarges an overview without losing your place; select **Exit full screen** or press Esc to return. Clicking a node shows its section in the graph’s reader. Use **Open note in a tab** to switch to the source note. If the heading is repeated in that note, the plugin opens the note without choosing an ambiguous section.

Use **Filter graph** to show matches by full title, node ID, or annotation tag. **Include directly linked nodes** keeps immediate context; it does not invent shortcuts through hidden nodes. **Clear keyword** restores the prior graph view, without changing type filters or chapter folds.

In a whole-group graph, **Ranked nodes** searches and jumps to a node rather than filtering the graph. **Proof uses** starts with direct uses. Choose up to two or three steps to count distinct downstream results, or select **Total connections** to include incoming and outgoing relationships of all typed relationships in the scope. Ranking counts use the full scope and do not change when you fold a chapter or filter the view.

Solid proof arrows point from **prerequisite to result** in both overview and focused views. The read-only API still reports proof edges as result → prerequisite. See the [changelog](CHANGELOG.md) for changes by release.

## Example: Dinner at 7

Your dinner note links to the grocery list. Obsidian’s graph shows that link. Math Graph answers a different question: **What needs to happen before we can serve?** Buy groceries, prep the ingredients, and cook, in that order. Set the table in parallel. The playlist is related, but it can wait.

![Dinner at 7 overview: the cooking chain and setting the table are prerequisites for serving, while the dotted playlist link is optional](examples/readme/whole-plan-after.png)

*The finished Math Graph overview. The solid arrows show what needs to happen before dinner.*

## Quick start: Dinner at 7

### 1. Open the finished plan

Install the plugin using the steps above. The screenshots show the earlier 0.7.19 interface; the current layout and some buttons look different.

Save [Dinner at 7](examples/readme/Dinner%20at%207%20-%20README%20Demo.md) and [Grocery List](examples/readme/Grocery%20List%20-%20README%20Demo.md) in the same folder in your vault. Keep the filenames and use only one copy of the example per vault; node IDs must be unique. Select **Interface language → English** to match the buttons below. The dinner note uses explicit types, so you do not need to change how headings are classified.

With **Dinner at 7** open, choose **Graph → Paper graph** in the ribbon. You can also right-click the Markdown file and choose **Graph… → Paper graph**, or use **Open current paper graph** from the command palette. The note’s `paper_id: demo-dinner-at-seven` puts its six sections in one group. “Paper” is the plugin’s name for a group, not a requirement to use an academic paper. You can give several notes the same `paper_id` to view them together. A single node’s graph needs no `paper_id`.

The overview draws solid arrows in the order work needs to happen: **Buy groceries → Prep ingredients → Cook dinner → Serve dinner**. **Set the table → Serve dinner** is a parallel branch. The playlist is linked by a dashed line and doesn’t block dinner.

![The Dinner at 7 note has paper_id set to demo-dinner-at-seven](examples/readme/paper-id.png)

![The Obsidian command palette shows Open current paper graph and other Math Dependency Prototype commands](examples/readme/open-current-paper-graph.png)

### 2. See how one relationship is recorded

Switch to **Editing view**. Under **Prep ingredients**, you’ll find:

```math-dependency
id: MGP-DINNER-PREP
title: Prep ingredients
kind: task
depends_on: [MGP-DINNER-BUY]
```

The last line means **Prep ingredients requires Buy groceries**. Use `depends_on` for direct prerequisites and `related_to` for optional links like the playlist. Don’t list indirect prerequisites: the graph follows the chain for you. Tags and ordinary Obsidian links never become prerequisites. Ordinary wiki links appear only in the neighborhood view when you turn them on.

Place each block under a distinct heading. Only `id` is required: it identifies the node across the vault. The heading locates the source text, `title` supplies the display name, and `kind` is optional.

![The Buy groceries and Prep ingredients sections show separate annotations and an explicit dependency](examples/readme/buy-and-prep-markup.png)

<details>
<summary>Creating a node in your own note</summary>

In an unannotated section, run **Insert graph node template** with the cursor in the section. The dialog suggests a stable ID and a display title. The sample below shows the optional node type; 0.7.19 also offers an optional remark.

![The Insert graph node template dialog shows a suggested ID, display title and optional node type](examples/readme/insert-node-template.png)

</details>

To try **Add graph relationship**, remove only the playlist’s `related_to:` line from **Serve dinner** in the supplied demo note. Put the cursor in that section’s prose in Editing view, run the command, then choose **Reference (dashed) → Pick a playlist**. It restores the relationship and inserts an Obsidian link if the section doesn’t already contain the matching link. Both nodes must already exist. For a prerequisite, choose **Direct dependency (solid)** instead.

### 3. Read a section without losing your place

In **Reading view**, select **View node graph · MGP-DINNER-PREP** below **Prep ingredients**. Choose **Prerequisites → 1 level** to see **Buy groceries**. Click the groceries node to read its section while **Prep ingredients** stays in focus.

Then open **View node graph · MGP-DINNER-SERVE** under **Serve dinner**. **1 level** shows cooking and setting the table. **Nearest 30 nodes** follows the chain farther to prep and groceries. **Related** shows the playlist instead. The focused graph uses the same visual direction as the overview: solid arrows point from what a task requires to the task itself.

Double-click a node on desktop, or select it and use **Focus this node**, to put it at the center. Use **Back to previous focus** to return.

![The Prep ingredients local graph shows Buy groceries as its prerequisite, with the source reader beside the graph](examples/readme/prep-local-graph-and-source.png)

*Older focused-view screenshot. The current arrows point from Buy groceries to Prep ingredients.*

### 4. Make the plan easier to scan

Without custom display types, the dinner nodes start gray. In **Settings → Math Dependency Prototype**, open **Node types → Manage types → Add type** to give each role a name and a color:

| Type key | Display name | Example color |
| --- | --- | --- |
| `task` | Task | `#2563EB` |
| `milestone` | Milestone | `#15803D` |
| `extra` | Optional | `#7C3AED` |

Next, open **Connection names → Edit names**. Change the label for `depends_on` (**Direct dependency** or **Proof dependency**) to **Requires**. Change **Note / comparison** (`related_to @note`) to **Nice to have**, then click **Save**.

Reopen the whole plan: the node colors distinguish tasks, the serving milestone, and the optional playlist. The solid-line legend now says **Requires**; the dashed legend still groups all auxiliary connections. To see **Nice to have** by name, reopen the local graph for **Serve dinner** and select **All connections**. Both names appear in the relationship summary.

| Before adding custom display types | After setting types and connection names |
| --- | --- |
| ![The whole dinner plan before display settings, with gray nodes](examples/readme/whole-plan-before.png) | ![The same plan with colored tasks, milestone and optional nodes, plus the Requires legend](examples/readme/whole-plan-after.png) |

These settings apply to this vault. They don’t edit the note, reverse arrows, or turn the playlist into a prerequisite. For an overview that’s crowded, try **Node spacing**, **Tidy layout**, or the type filters.

## Settings reference

Open **Settings → Math Dependency Prototype**. Changes are stored for the current vault. Reopen any graphs or rendered notes that are already open to apply display changes. Settings do not rewrite node annotations.

### Interface language

Choose **简体中文** (the default) or **English**. This changes the plugin’s interface and its built-in labels. Note titles, text, tags, and your custom labels are not translated.

### Math defaults and heading recognition

**In 0.7.16 and later:** All notes use the same **Node types** and **Connection names** settings. **Math preset → Apply** fills in math terminology for dependencies and examples that do not have custom names. It does not change node colors or turn on heading recognition. **Recognize math types from headings** is a separate switch; it only affects nodes without an explicit `kind`. Updating from an earlier version preserves the existing heading behavior and custom types and names.

**In 0.7.11:** The **Display preset** menu still offers two options.

- **Mathematics (legacy styles)** is the default. It honors explicit types, including custom ones. Without an explicit `kind`, it also tries to recognize types such as Theorem or Lemma from the start of a heading or title.
- **General (no inference from headings)** honors the same explicit types but puts nodes without `kind` into gray **Other**, regardless of their titles. If an older note relied on a heading like “Theorem 1,” keep **Mathematics** or set `kind: theorem` explicitly to keep its type and color under **General**. The preset applies across the whole vault.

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

**Restore default** is available for built-in types with an override. **Remove display override** is available for saved custom types. For example, removing the Task override leaves `kind: task` in the notes; the graph displays the key `task` in gray until you add or restore its display rule. The unclassified **Other** color (`#9AA3AD`) is not editable.

### Connection names

Select **Edit names** to change how connections are labeled.

| Annotation | Mathematics default | General default | Meaning |
| --- | --- | --- | --- |
| `depends_on` | Proof dependency | Direct dependency | A direct prerequisite, such as prepping before cooking. |
| Bare ID or `@related` in `related_to` | Related | Related | A general association. |
| `@method` in `related_to` | Method reuse | Method reuse | A reused method, not a prerequisite. |
| `@note` in `related_to` | Note / comparison | Note / comparison | A reference or supporting note, such as the optional playlist. |
| `@example` in `related_to` | Worked example | Example | Illustrative material. |

Names can be 1–40 characters long. Clear a name and select **Save** to return to the standard label in 0.7.16, or the active preset’s label in 0.7.11. Renaming changes labels in the interface, not note fields, arrow direction, traversal, or API types. Dashed edges still share the **Auxiliary connections** legend.

### Graph preview

Select **Preview graph** and the plugin uses the following scope:

| Current context | Preview result |
| --- | --- |
| Current note has valid nodes in a `paper_id` group | A paper graph preview, with that group selected if available. Choose another group under **Paper**, select **Show cross-paper graph** or **Back to single paper**, or use **Open in tab**. |
| Current note has one valid, ungrouped node | That node’s local graph. |
| Current note has several valid, ungrouped nodes | A node picker for that note. Choose the section you want to explore. |
| No current note, or no valid nodes in it | The whole vault is used as a fallback: one node opens directly; multiple nodes open a picker. If the vault has none, the plugin reports that no valid nodes have been indexed. |

## Optional: Add a remark

In 0.7.17 or later, add one `remark:` line when a section needs a source locator or extra context. For example: `remark: Paper A, p. 12; the proof uses Lemma 2.2 to choose an orthonormal basis.` The dinner notes need no remark because the reasons are already in the prose. Leave it blank or omit it if you have nothing to add.

A remark belongs to the node and appears in the source reader. It does not create any links. Older notes with `source` or `evidence` are read without rewriting them: if there is no explicit remark, their legacy text is shown together as the remark. API v2 returns node `remark` rather than separate source or edge-evidence metadata. The API edge `source` still means the source node ID.

## Read-only graph queries and AI Skill

The [AI Skill](skills/math-graph-obsidian/SKILL.md) explains how to annotate notes, check evidence, and query the graph. On desktop, with the [Obsidian CLI](https://help.obsidian.md/cli) enabled and the target vault open, replace `YourVault` with the vault name:

```bash
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.prepare())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.status())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.query({scope:"node",id:"MGP-DINNER-SERVE",depth:3,relations:"proof"}))'
```

Wait for `ready: true` before querying. The last line returns the five nodes and four edges in the prerequisite graph; the playlist is excluded. `proof` is the API name for dependency edges, including non-mathematical ones.

## Data access and license

Math Dependency Prototype runs locally, without an account, network requests, or telemetry. To find relationships across notes, it enumerates Markdown files in the current vault and reads them through Obsidian’s Vault API. It indexes the headings and graph annotations it needs. The optional wiki-link display reads Obsidian’s local link metadata. The plugin does not upload note contents or access files outside the vault. Browsing a graph is read-only. The editor commands insert or update annotations only when you invoke them.

[MIT license](LICENSE).
