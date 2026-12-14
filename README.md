# Math Dependency Prototype

English · [简体中文](README.zh-CN.md) · [Try the example](#try-the-example) · [Write your own](#write-your-own) · [Settings](#settings) · [Changelog](CHANGELOG.md)

**See what depends on what, even within a single note.** Obsidian’s built-in Graph view shows links between notes. This plugin lets you connect specific passages inside those notes. If one proof uses two lemmas under the same heading, you can see both arrows without splitting the lemmas into separate files.

## Dinner at 7

It’s 6:45. The pasta is ready. The table is bare and the playlist is empty. **What’s holding up dinner?**

```text
Cook pasta     ──▶ Serve dinner ◀── Set the table
                        ┊
                  Pick a playlist
```

Set the table. The music can wait. A **solid arrow** points from a prerequisite to the result that needs it. A **dashed line** marks a reference, not a requirement. You decide which is which. The plugin doesn’t infer dependencies just because two passages link to each other.

> **Upgrading from 0.7.x?** Version **0.8.0** uses a new note format (v1). Older `math-dependency` code blocks and bare range markers stay in your notes but won’t appear as nodes. There’s no automatic conversion. Keep your previous build and test on copies. [Compatibility and rollback](docs/compatibility.md)

## Install

In Obsidian **1.5.0 or later**, go to **Settings → Community plugins → Browse** and search for **Math Dependency Prototype**. Install and enable it. If you used the separate experimental frame plugin, disable it first.

For manual installation, download `main.js`, `manifest.json` and `styles.css` from the **same [GitHub release](https://github.com/I0amLK/Math-graph-plugin/releases)**. Put them in `.obsidian/plugins/math-dependency-prototype/` inside your vault, restart Obsidian and enable the plugin. [Building from source](docs/BUILDING.md)

For English commands, go to **Settings → Math Dependency Prototype → 界面语言 (Interface language)** and choose **English**. The default is Simplified Chinese. Reopen any existing graphs after switching. Open the command palette with `Cmd+P` on macOS or `Ctrl+P` on Windows/Linux.

## Try the example

![Illustration of four dinner tasks, with two solid prerequisites and a dashed optional reference](examples/readme/dinner-at-seven.png)

*HTML illustration, not an Obsidian screenshot.* Save the [interactive walkthrough](examples/readme/dinner-at-seven.html) using GitHub’s **Download raw file** button and open it in a browser.

1. Save the original Markdown files [Dinner at 7](examples/readme/Dinner%20at%207%20-%20README%20Demo.md) and [Grocery List](examples/readme/Grocery%20List%20-%20README%20Demo.md) in the same folder. Keep their filenames. Use one copy per vault so the marked passages have unique IDs.
2. Open the dinner note. Choose **Graph → Note graph** in the ribbon or run **Open current note graph**. Expect **four nodes, two solid arrows and one dashed line**. If the dashed line is hidden, click **Show auxiliary edges**.
3. Click **Serve dinner**. The reader beside the graph shows **Incoming · prerequisites (2)** and **Other links (1)**. Double-click to focus on the task. Switch between **Prerequisites** and **Related**. Focus on **Cook pasta** and choose **Dependents** to see the relationship from the other end.
4. Return to the note. Run **Open note neighborhood** and choose **Show ordinary wiki links**. The grocery list appears here because the introduction links to it. It isn’t a fifth task or a prerequisite.

The sample already has block IDs such as `^dinner-cook` so you can try an existing block link. You don’t need to enter these IDs or set up a type to read the example.

## Write your own

Start in an empty note. If you also loaded the example, choose targets **from your new note** when names repeat.

### 1. Give tasks a color

In plugin settings, open **Node types → Manage types → Add type**. Enter `task` as **Type key**, `Task` as **Display name** and choose blue (`#2563EB`) as **Color**. Click **Save**. If `task` exists, edit it instead.

This adds **Task** to the type picker. The same blue identifies tasks in the graph and in Reading view. It does **not** create a task. For math, you can skip setup and use the built-in **Lemma** and **Theorem** types.

### 2. Mark the four tasks

```markdown
## Before the guests arrive

Cook pasta

Set the table

Pick a playlist

Serve dinner
```

In Editing view, select the full **Cook pasta** paragraph. Right-click **Create node or adjust range** and choose **Task · task**. Repeat for each remaining task separately. Leave the heading out.

**One frame is one node.** The plugin generates an ID and derives the title from the first line. You don’t fill in a node form or add a native block anchor (`^…`). Run **Open current note graph** now: you should see **four nodes and no edges**.

Switch to Reading view. By default, each task has a blue outline and a light blue tint. In the editor, the frames stay gray.

A statement can span multiple paragraphs and complete display equations. Begin with text, include each formula in full and keep a separate proof outside. To resize a frame, select the desired complete paragraphs overlapping just that frame and run the same command. Its ID and relationships stay the same.

### 3. Tell the graph what dinner needs

Put **one cursor at the end of Serve dinner**. Run **Add graph relationship**. Start on the result, even though the arrows point **toward** it. For each subsequent command, return the cursor to plain text in the same frame, outside any link.

| Step | Choose | Target | Result |
| --- | --- | --- | --- |
| 1 | **This node uses the target (target → this node)** | Cook pasta | A solid arrow. With the default settings, a wiki link appears at the cursor and a native block anchor is added to **Cook pasta**. |
| 2 | Turn off **Insert a wiki link when adding a relationship** in plugin settings. Run the same command and choose the same relationship. | Set the table | A second solid arrow. No new link or anchor. |
| 3 | Run **Add graph relationship** and choose **Reference (dashed, not a proof dependency)**. | Pick a playlist | A dashed line. The playlist doesn’t count as a prerequisite. |

Run **Open current note graph** again. You now have **three relationships but just one wiki link**. You only recorded each relationship once. Turn the insertion setting back on if you want links next time.

### 4. Use the keyboard

- **Mark a statement:** With Vim key bindings enabled, press `V` for line selection and extend with `j` or `k`. Keep the selection active and run **Create node or adjust range** from the command palette. You can assign it a shortcut in **Settings → Hotkeys**.
- **Register an existing link:** If you already wrote a wiki link to a specific marked block, put the cursor **inside** the link, not after `]]`. Run **Register wiki link at cursor as direct dependency** or press **Cmd+Option+Shift+D** on Mac (**Ctrl+Alt+Shift+D** on Windows/Linux). Press all four keys together. This registers the dependency without rewriting the link, even with automatic insertion off. If asked, choose the result that uses it. A link to the unmarked grocery list won’t work.

### 5. Turn a recurring task into a snippet

In plugin settings, open **Node types → Manage types → Node templates → Manage templates → Add template**.

| Field | Value |
| --- | --- |
| Template name | Dinner task |
| Node type | Task · task |
| Statement inside the frame | `${1:Wash the dishes}` |
| Text after the frame (optional) | `Notes:` |

Save it. Put one cursor on a blank line **outside** any frame, with nothing selected. Run **Insert graph node template** and choose **Dinner task**. You get a fifth, independent node. **Wash the dishes** is selected for you to replace, and **Notes:** stays outside the frame. The graph title uses the template name and a short unique suffix.

With no selection, **Create node or adjust range** opens the same picker. Use a single `${1:your text}` for selected text or `{{cursor}}` for a caret, not both. The built-in **Lemma + proof** template starts the proof outside the frame. Writing the proof doesn’t automatically register its dependencies.

## Settings

| Setting | What changes |
| --- | --- |
| **Node types → Manage types** | Rename a type or choose its color for graph nodes and Reading view frames. The stored key stays the same. Removing its display override doesn’t delete existing tasks. |
| **Connection names → Edit names** | Try **Direct dependency** → “Required step” and **Note / comparison** → “Optional”. These are display labels only. The relationship picker, arrows and counts stay the same. |
| **Insert a wiki link when adding a relationship** | On by default. Off means graph records only, with no new body link or native anchor. Existing links stay in place. |
| **Show range frames in Reading view** | On by default. Turn it off to hide both the outline and the fill. This leaves the gray editor frames, note text and graph unchanged. |
| **Show range fill in Reading view** | On by default. Turn it off to keep just the outline. The fill follows the node type, so lemmas and theorems can have different tints. |
| **Show dependency button in Reading view** | Off by default. Hover over a marked passage, then click the margin button to see its prerequisites. It appears only when frames are on, the passage can be identified and there is enough room. |
| **Graph preview → Preview graph** | Opens the paper graph if the current note has marked nodes and a `paper_id`. Otherwise it opens the only node or lets you pick one from this note. |
| **Math preset → Apply** | Sets math labels for dependencies and examples, preserving custom names. **Recognize math types from headings** is a separate fallback for missing types. A heading alone never creates a node. |

## Which graph should I open?

- **One statement:** Put the cursor in a frame and choose **Graph → Node graph · Serve dinner**. Before the first lookup, you may see **Inspect node at cursor…**.
- **One note:** **Note graph** shows its marked passages. **Filter graph** searches titles, IDs and node tags. **Note neighbourhood** also lets you follow one-hop connections beyond the note.
- **Several notes in the same project:** Give them the same `paper_id` property, then run **Open current paper graph**. **Cross-paper graph** follows explicit relationships between projects.
- **A book or collection:** **Whole-group graph…** lets you choose a folder containing this note or a tag on it. Compare **Proof uses** at depth 1 to see which result other proofs use most. Each distinct dependent counts once, not once per mention.
- **Sections:** Use **Chapter links** in a paper or whole-group graph. A paper groups by H1–H2 headings. A whole group starts with `paper_id` and can switch to **Sections (H1–H2)**. All dinner tasks share a section, so there are no cross-section arrows. Choose **Back to blocks** to see individual tasks again.

The graph views share the same canvas styling and toolbar. Hover over a node to highlight its direct connections. In dense graphs, fewer labels are shown to make room; this does not hide nodes.

**Working with long notes?** Note and paper overviews each support up to 150 nodes. For a larger collection, use **Whole-group graph…** or focus on one result. A single Whole-group view accepts up to 1,800 nodes, 12,000 in-scope relationship records (before merging reciprocal references), and 128 groups. These limits apply to the view, not the vault index.

<details>
<summary>Optional: the dinner example’s paper ID and command</summary>

The sample already has `paper_id: demo-dinner-at-seven`. You don’t need this property for a single note. These screenshots show the property and command, not the full command list.

![Dinner at 7 with the paper_id property set to demo-dinner-at-seven](examples/readme/paper-id.png)

![Open current paper graph in the command palette](examples/readme/open-current-paper-graph.png)

</details>

In a theorem or result graph, click a node type such as **Definition** to hide those nodes and their connecting lines. Click it again to show them. This is a display filter; it does not change the saved relationships.

In a result graph, select a node and choose **Dependencies only** to follow its direct and indirect proof prerequisites within the current graph. The node positions and zoom stay in place, and auxiliary references are not included. Clicking blank space clears the selected node and its reading panel without changing which part of the graph is shown. Choose **Full graph** to restore the original view.

Choose **Graph → Node dependencies in this note…** to see a result’s direct prerequisites. A single valid node opens directly. If there are several, choose by title and ID. This menu works even when the reading frames are off.

## When the graph and the note look different

**Why do I see an outline but no fill?** If your system uses forced colors or requests a different contrast level, the plugin draws the outline without the fill. Some themes place an opaque background over the fill. You can turn off **Show range fill in Reading view** to use outlines alone.

**Why is there an arrow but no wiki link?** Graph relationships use IDs stored in paired HTML comments around each passage. A native block anchor is for linking to a specific block. When automatic insertion is on, the plugin reuses a verified anchor or adds one if safe. It won’t duplicate an existing matching link. If it can’t safely place the link or verify the anchor, you can still record the relationship alone.

**Will this edit another note?** If a target in another note needs a new anchor, the plugin asks before writing it. Choose **Record the relationship only; leave the other note unchanged** to avoid that edit. If you approve the anchor, Undo in the source note **won’t remove it from the target**.

**How do I return to the original passage?** Click the node and choose **Open note in a tab**. This uses the frame, not a wiki link. If Reading view hasn’t rendered the start of the passage, the note may open without scrolling to it.

**The gray frame returned after Redo but Reading view is missing it.** This is a known issue in the 0.8 series. Close and reopen that note. Don’t create a second node to restore the outline.

## How the plugin reads your vault

To find dependencies across notes, the plugin asks Obsidian for the list of Markdown files in your vault when it needs to build or refresh the index. It reads those notes on the first build and normally checks only changed files afterward. The plugin processes your notes on your device and does not upload them.

[AI Skill and record format](skills/math-graph-obsidian/SKILL.md) · [MIT license](LICENSE)
