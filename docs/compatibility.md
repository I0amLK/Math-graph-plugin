# Compatibility and rollback

[中文说明](#兼容性与回退)

## Before upgrading to 0.8.0

**Keep the previous build if you need your existing graphs.** Version 0.8.0 identifies a node by a pair of `math-range` comments with a v1 declaration on the closing line. Older `math-dependency` code blocks and bare marker pairs remain in the Markdown, but 0.8.0 does not index them as nodes. An empty graph after an upgrade is not evidence of deleted text.

There is no automatic conversion in either direction. Try the [Dinner at 7 example](../examples/readme/Dinner%20at%207%20-%20README%20Demo.md) once, or work on a disposable copy. Do not duplicate a marked note in the same vault with its IDs unchanged.

1. Save a matching copy of the **previous** `main.js`, `manifest.json`, and `styles.css`, the plugin’s settings (`data.json` if present), and any notes you may edit. Record which plugins were enabled.
2. Disable the old build before testing 0.8.0. If you used a separate experimental range plugin, leave it off while the combined plugin is active.
3. Test one new statement and one dependency. An ID and paired markers are enough. A native `^block-id` is for a precise wiki link, not for drawing the graph or its frames.
4. If you choose to add an anchor to another note, check both files. Undo in the source does not undo the target change. After an interrupted edit, inspect both notes before retrying.

## What has been tested

- **Desktop:** The maintainer reported successful checks of a clean install, the minimum Obsidian version (`1.5.0`), opening a marked passage without a native anchor, and the dependency shortcut with and without Vim key bindings.
- **Mobile:** This version is not restricted to desktop, but it has not been tested on a mobile device.
- **Known limitation:** After Redo, the source markers and gray editor frame may return without the Reading view outline. Close and reopen the note. Do not create a second node to restore the outline.

## To roll back

Disable 0.8.0. Restore all three files from the same previous build and its matching settings, then re-enable the plugins that were active before the test. Do not run two range renderers together.

**Rollback restores the software, not your Markdown.** The previous build may not recognize new v1 statements. Keep copies of any new work. If the old annotations are needed, restore the corresponding note versions separately and reconcile later edits rather than overwriting them.

## 兼容性与回退

如果你还需要旧格式的关系图，请先保留旧版。0.8.0 只把带 v1 结束声明的成对 `math-range` 标记识别为节点，不会自动转换或删除旧 `math-dependency` 代码块和早期空白结束标记。升级后图为空，不代表正文丢失。

- 测试前保存同一旧版本的 `main.js`、`manifest.json`、`styles.css`、已有的 `data.json` 和准备编辑的笔记，记下插件启用状态。先在测试副本尝试，不要把含同一批 ID 的笔记重复放入同一个库。
- 新版已包含范围框。测试时请停用旧的独立画框插件。建框和看图不需要 `^块锚点`。跨笔记添加原生双链时，如果同意在目标笔记补锚点，撤销来源笔记的编辑不会撤销目标笔记的改动。
- **桌面端：** 据维护者反馈，全新安装、最低版本 Obsidian 1.5.0、无原生锚点时从图中跳转到原文，以及开启和关闭 Vim 时的依赖登记快捷键均已通过检查。此版本不限制在桌面使用，但尚未做移动端真机测试。
- **已知问题：** 重做后若源码标记和编辑灰框已恢复，但阅读框还没显示，请关闭再打开这篇笔记，不要再建一个节点。
- 回退时停用 0.8.0，恢复同一旧版本的三个插件文件及设置，再恢复原先启用的插件。**回退软件不会把新写的 v1 笔记转换成旧格式。** 如需旧标记，请单独从笔记副本恢复，并先保留和核对后来写入的内容。
