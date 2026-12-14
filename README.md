# Math Dependency Prototype

[简体中文](README.zh-CN.md) · [Quick start](#quick-start) · [More ways to use the graph](#more-ways-to-use-the-graph) · [Changelog](CHANGELOG.md)

**If I change this lemma, which proofs should I check?**

One bound on the derivative gives two estimates: one for sine, one for the natural logarithm. Keep all three statements in a single Obsidian note. Record which lemma each result uses, then follow the arrows to see both results without splitting the note into separate files.

**One note. Three statements. Two arrows.** The graph shows the dependencies you record. It does not infer dependencies from wiki links or verify proofs.

![Obsidian note graph with two solid arrows from the lemma and a reading panel listing both results](examples/readme/calculus-dependency.png)

*Obsidian desktop: the derivative bound is used by both the sine and logarithm results.*

## Install

Use Obsidian 1.5.0 or later. In **Settings → Community plugins → Browse**, find **Math Dependency Prototype**, then install and enable it. If you previously installed the separate experimental frame plugin, disable that one first.

For English menus, open the plugin settings, find **界面语言 (Interface language)**, and select **English**. Reopen any graphs that were already open.

> **Upgrading from 0.7.x?** The v1 note format introduced in 0.8.0 does not read older `math-dependency` blocks or bare range markers as nodes. The old text remains in your notes, but it is not automatically converted. [Compatibility and rollback](docs/compatibility.md)

## Quick start

Create a new note and paste this Markdown. Each statement has a short title on its first line. Leave the proofs outside the marked ranges.

```markdown
# One lemma, two estimates

A bound for the change in a function
Let $f$ be continuous on an interval $I$ and differentiable in its interior. If $|f'(t)|\le M$ throughout the interior, then $|f(x)-f(y)|\le M|x-y|$ for all $x,y\in I$.

**Proof.** For $x\ne y$, the mean value theorem gives a point $\xi$ between $x$ and $y$ such that
$$
f(x)-f(y)=f'(\xi)(x-y).
$$
Take absolute values and use $|f'(\xi)|\le M$. The case $x=y$ is immediate.

How much can sine change?
For all real $x,y$, we have $|\sin x-\sin y|\le |x-y|$.

**Proof.** Apply the lemma with $f(t)=\sin t$ on $\mathbb R$ and $M=1$, since $|f'(t)|=|\cos t|\le 1$.

How much can log change?
For $x,y\ge 1$, we have $|\ln x-\ln y|\le |x-y|$.

**Proof.** Apply the lemma with $f(t)=\ln t$ on $[1,\infty)$ and $M=1$, since $|f'(t)|=1/t\le 1$ there.
```

1. **Mark the statements.** In Editing view, select the two lines of the first statement, without its proof. Right-click **Create node or adjust range** and choose **Lemma**. Repeat for the other two statements with **Proposition**. The plugin creates the IDs for you.
2. **Record two dependencies.** Put the cursor at the end of the sine statement, inside its marked range. Open the command palette (`Cmd+P` on Mac, `Ctrl+P` on Windows/Linux), run **Add graph relationship**, choose **This node uses the target (target → this node)**, and select **A bound for the change in a function**. Repeat from the log statement.
3. **Check the graph.** Open **Graph → Note graph**, or run **Open current note graph**. You should see three nodes and two solid arrows, both pointing from the lemma to the propositions.

   ![Ribbon menu showing the Note graph command](examples/readme/calculus-note-menu.png)

4. **See where the lemma is used.** Double-click the lemma and choose **Dependents**. Keep **Full graph** selected on the second toolbar row to see both results. Select either result and choose **Open note in a tab** to return to its statement.

   ![Dependents mode selected, with three nodes, two edges, and both propositions listed under Used by](examples/readme/calculus-dependents.png)

By default, adding a relationship also adds a wiki link when it can be placed safely. To record just the relationship, turn off **Insert a wiki link when adding a relationship** in the plugin settings before step 2.

## More ways to use the graph

- **Follow a proof backward.** Open a result’s graph and choose **Prerequisites** to inspect what it uses. A solid arrow points from the prerequisite toward the result.
- **Group a manuscript.** Give its notes the same `paper_id` to open a paper graph. For a collection, use the whole-group graph and choose a tag or folder. You do not need `paper_id` for the quick start.
- **Add references without treating them as premises.** The [Dinner at 7 walkthrough](https://github.com/I0amLK/Math-graph-plugin/blob/0.8.5/README.md#try-the-example) shows the difference between a solid arrow, a dashed reference and an ordinary wiki link. Its browser illustration is not an Obsidian screenshot.

- **Write with the keyboard.** See [Vim selection and link shortcuts](https://github.com/I0amLK/Math-graph-plugin/blob/0.8.5/README.md#4-use-the-keyboard) and [reusable templates](https://github.com/I0amLK/Math-graph-plugin/blob/0.8.5/README.md#5-turn-a-recurring-task-into-a-snippet).

## Settings and troubleshooting

- In Reading view, the outline, background tint, and optional dependency button help you find marked statements. The tint follows the node type. Themes and system contrast settings can affect its appearance.
- The graph uses range IDs stored in Markdown comments. Native Obsidian block anchors are for wiki links. If adding a link would require changing a different note, the plugin asks before adding an anchor. Undo in the source note does not undo a change in the target note.
- If a Reading view outline is missing after Redo while the editor still has the mark, close and reopen that note. Do not create a second node.
- The plugin indexes local Markdown on your device. It does not upload note contents. The first index build reads the Markdown files; subsequent updates normally check changed files.

[Full settings reference](https://github.com/I0amLK/Math-graph-plugin/blob/0.8.5/README.md#settings) · [Manual installation](https://github.com/I0amLK/Math-graph-plugin/blob/0.8.5/README.md#install) · [Building from source](docs/BUILDING.md) · [MIT license](LICENSE)
