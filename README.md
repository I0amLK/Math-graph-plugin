# Math-graph-plugin · Obsidian 节点关系图

读到一个结论，想知道「它用到了什么」「后面谁又用到了它」？在原笔记的标题下标明节点及其直接依赖，就能从这个结论打开关系图，点选前提看正文，再沿着图继续读。节点可以是定理、引理，也可以是规范、步骤或案例。多个节点能共用一篇 Markdown，不必拆成一节点一文件，也不用额外维护图谱首页。

## 安装

1. 从[仓库](https://github.com/I0amLK/Math-graph-plugin)下载代码并解压。安装只需要同一版本的 `main.js`、`manifest.json` 和 `styles.css`，不需要 Node.js 或编译。
2. 在目标 Obsidian 库中新建 `.obsidian/plugins/math-dependency-prototype/`，把三个文件直接放进去。若库使用了自定义配置文件夹，把 `.obsidian` 换成它的名字。
3. 重新打开 Obsidian，在 **设置 → 第三方插件** 中启用 **Math Dependency Prototype**。更新时替换三个文件；若仍显示旧版本，重启 Obsidian。可参照 [Obsidian 的插件安装目录说明](https://docs.obsidian.md/plugins/build)。

插件声明的最低 Obsidian 版本是 **1.5.0**。以下示例兼容 [0.7.2](https://github.com/I0amLK/Math-graph-plugin/tree/128dce654171a7b328d2cdddc8ea6d7dc181db67)。

## 试一次：看一个步骤的前提和例子

新建一篇笔记，把下面的内容完整放进去。示例特意把三个节点放在同一个文件里：

````markdown
## 字段规范

每条记录必须有日期和读数。

```math-dependency
id: DEMO-SPEC
title: 字段规范
```

## 校验步骤

按字段规范检查记录；不符合要求时，可查阅下方示例。

```math-dependency
id: DEMO-CHECK
title: 校验步骤
depends_on: [DEMO-SPEC]
related_to: [DEMO-CASE@example]
evidence: DEMO-SPEC@按规范核对必填字段; DEMO-CASE@示例说明缺字段的情形
```

## 缺字段示例

某条记录只有读数，没有日期。

```math-dependency
id: DEMO-CASE
title: 缺字段示例
```
````

切到**阅读视图**，点「校验步骤」下的 **查看定理关系 · DEMO-CHECK**。在「前置」里应看到「字段规范」；切到「相关」就能看到「缺字段示例」。反过来，以「字段规范」为中心看「后续」，会找到「校验步骤」。不用再写一条反向关系。

## 怎样标注

| 字段 | 用法 |
| --- | --- |
| `id` | 必填，全库唯一。以英文字母开头，后续可用字母、数字、`.`、`_`、`-`。用它连线，标题可以改。 |
| `title` | 图上显示的名字；省略则显示 ID。 |
| `depends_on` | 只列**直接前提**的 ID。`A` 写 `depends_on: [B]` 表示 `A → B`，箭头指向前提。 |
| `related_to` | 记录有关但不是前提的节点。可用裸 ID，或加 `@related`、`@method`、`@note`、`@example`；同一目标不要同时写在两个关系字段里。 |
| `source`、`evidence` | `source` 记节点的出处；`evidence` 按 `目标ID@依据` 解释已声明的边，多条用半角 `;` 隔开。 |
| `tags` | 主题标签，写法如 `[校验, 记录]`。同标签不会自动连线。 |

一个 `math-dependency` 块写一个节点，字段一行一个。块放在对应的小节标题下；同一文件内尽量避免重名标题，否则节点虽可索引，正文预览却无法唯一定位。重名 ID 则不能作为有效节点。

## 从一个节点读到整篇

- **局部图**：用「前置／后续／相关／综合」切换问题。单击节点只更新正文阅读区，双击把它设为新中心；手机也可以先点选，再点「以它为中心」。用图中的返回按钮逐层退回。局部图通常最多显示中心及周围 30 个节点。
- **全篇图**：给同一篇论文或同一组材料的每份笔记加上相同的 `paper_id`，然后在其中一份笔记使用命令面板的「打开当前论文关系图谱」。单篇视图最多 150 个节点。下面是文件开头的属性，不是节点块的一部分：

  ```yaml
  ---
  paper_id: demo-handbook
  ---
  ```

- **跨篇图**：两组文件使用不同的 `paper_id`，再在节点间写明实际的 `depends_on` 或 `related_to`。从其中一组执行「打开跨论文关系图谱」，看跨组的边和邻近节点（最多 38 个）。不需要建一份总目录。零散笔记若只看局部关系，不用写 `paper_id`。

## 自定义图谱显示（0.7.5 起）

> 0.7.5 目前是本地开发版本。GitHub `main` 上可下载安装的插件仍是 0.7.2；下面是新版说明。

在 **设置 → Math Dependency Prototype** 的「显示预设」里切换数学或通用预设。通过「节点类型 → 管理类型」可添加类型并设置名称、颜色。例如新增键为 `procedure` 的类型后，在上面示例的「校验步骤」标注块里加一行 `kind: procedure`。「关系名称 → 编辑名称」更改图面上的称呼，不改变 `depends_on` 和 `related_to` 的含义。保存后，点「图谱预览 → 查看关系图」试效果；已打开的图请关闭再打开。0.7.2 没有这些自定义选项，也不识别 `kind`。

## 给 AI 或外部工具使用

[AI Skill](skills/math-graph-obsidian/SKILL.md) 提供从原文标注节点、检查依赖和查询图谱的步骤。**插件不负责从文章自动推断依赖**：应先在原文中找到依据，再决定写前提还是关联。

插件启用后，Obsidian 应用内可使用只读接口 `globalThis.MathDependencyGraph`。在支持并已启用 [Obsidian CLI](https://help.obsidian.md/cli) 的桌面端，保持应用和目标库打开，把 `YourVault` 换成库名：

```bash
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.prepare())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.query({scope:"node",id:"DEMO-CHECK",depth:1,relations:"all"}))'
```

若返回 `INDEX_NOT_READY`，等索引就绪后重跑第二条。示例查询应返回三个节点、两条边。不使用 CLI 也能在 Obsidian 界面完成全部阅读操作。
