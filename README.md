# Math-graph-plugin · Obsidian 节点关系图

我们要在 Obsidian 里做一棵虚构的家谱。以小禾为中心打开图谱，第一层看到爸爸和妈妈，第二层沿着爸爸看到他的父母，也就是小禾的爷爷和奶奶。点谁，就能读到谁的小节。

整个例子只用一篇笔记。我们先给三代人设不同的类型和颜色，再用连线标明谁是谁的父母。

## 1. 安装

1. 从 [GitHub 仓库](https://github.com/I0amLK/Math-graph-plugin)下载代码并解压。只需要同一版本的 `main.js`、`manifest.json`、`styles.css` 三个文件，不需要 Node.js 或编译。
2. 把三个文件放进目标 Obsidian 库的 `.obsidian/plugins/math-dependency-prototype/`。如果库使用自定义配置目录，把 `.obsidian` 换成对应目录。
3. 打开 Obsidian，在 **设置 → 第三方插件** 启用 **Math Dependency Prototype**。更新时替换三个文件，必要时重启 Obsidian。见 [Obsidian 插件安装说明](https://docs.obsidian.md/plugins/build)。

插件声明的最低 Obsidian 版本是 **1.5.0**。

> **先看版本。** 以下类型设置适用于 **0.7.5 起**的开发版，目前本地版是 0.7.6。GitHub `main` 的插件还是 [0.7.2](https://github.com/I0amLK/Math-graph-plugin/tree/128dce654171a7b328d2cdddc8ea6d7dc181db67)。如果装的是 0.7.2，跳过第 2 节，在第 3 节的同一个示例里删掉所有 `kind:` 行即可。

## 2. 先在设置里定义节点类型

打开 **设置 → Math Dependency Prototype**，在 **显示预设** 选择 **通用（不按标题归类）**。接着进入 **节点类型 → 管理类型 → 添加类型**，把下面三种类型逐条填入并保存：

| 用在哪些节点 | 类型键 | 显示名称 | 颜色 |
| --- | --- | --- | --- |
| 小禾 | `child` | 子女 | `#2563EB` |
| 爸爸、妈妈 | `parent` | 父母 | `#0F766E` |
| 爷爷、奶奶 | `grandparent` | 祖父母 | `#B45309` |

设置里的**类型键**对应笔记里的 `kind`。例如爸爸和妈妈都写 `kind: parent`，两人就使用「父母」这类的配色。类型只控制图上的分类、配色和图例，不会自动连线，也不用把笔记标题改成「父母」。

## 3. 从小禾往上看两代

新建笔记「小禾家谱」，复制下面这份完整示例。示例约定把 `depends_on` 用作有向的**子女 → 直接父母**关系，这只是本家谱的建图约定，不表示数学证明，也不会替你推断亲属。爷爷、奶奶是从小禾的角度称呼的；这里没录妈妈那边的长辈。

> **使用 0.7.2？** 保留同一份笔记，只删掉五个 `kind:` 行：小禾的 `kind: child`、爸爸和妈妈的两行 `kind: parent`、爷爷和奶奶的两行 `kind: grandparent`。其余内容不用改。

````markdown
## 小禾

小禾的爸爸和妈妈分别见下方两个小节。

```math-dependency
id: FAM-HE
title: 小禾
kind: child
tags: [小禾家, 子女]
depends_on: [FAM-DAD, FAM-MOM]
source: 小禾家谱 · 小禾
evidence: FAM-DAD@本示例将爸爸记为小禾的父亲; FAM-MOM@本示例将妈妈记为小禾的母亲
```

## 爸爸

爸爸是小禾的父亲；他的父母是爷爷和奶奶。

```math-dependency
id: FAM-DAD
title: 爸爸
kind: parent
tags: [小禾家, 父母辈, 爸爸这边]
depends_on: [FAM-GRANDPA, FAM-GRANDMA]
```

## 妈妈

妈妈是小禾的母亲；这份示例暂不记录她的父母。

```math-dependency
id: FAM-MOM
title: 妈妈
kind: parent
tags: [小禾家, 父母辈]
```

## 爷爷

爷爷是爸爸的父亲。

```math-dependency
id: FAM-GRANDPA
title: 爷爷
kind: grandparent
tags: [小禾家, 祖父母辈, 爸爸这边]
```

## 奶奶

奶奶是爸爸的母亲。

```math-dependency
id: FAM-GRANDMA
title: 奶奶
kind: grandparent
tags: [小禾家, 祖父母辈, 爸爸这边]
```
````

切到**阅读视图**，点小禾下方的 **查看定理关系 · FAM-HE**（通用预设也使用这个按钮名）：

| 在关系页上操作 | 应看到什么 |
| --- | --- |
| 点「前置」→「1 层」 | 小禾连向爸爸、妈妈。实线箭头从子女指向直接父母。 |
| 保持「前置」，改为「2 层」 | 再显示爸爸连向爷爷、奶奶。没有小禾直连祖父母的线，也没有补出妈妈那边的长辈。 |
| 从小禾切到「后续」 | 当前没有记录小禾的子女，只显示小禾。 |
| 切到「相关」 | 五节点示例没有填 `related_to`，所以没有额外连线。 |
| 切到「综合」 | 将前置、后续及额外关联放在同一视图；在两层、未加关联时，仍是五个节点、四条实线。 |

单击「爸爸」可读他的小节，中心仍是小禾。桌面双击「爸爸」，或在手机点选后按「以它为中心」，再点「后续」，就能反过来看到小禾；不用给爸爸补一条指向小禾的箭头。点「返回上一个中心」回到小禾的图。

`source` 是节点的出处；`evidence` 为一条已声明的边记录理由，用 `目标ID@依据` 写，多条用半角 `;` 分隔。选回小禾，在详情可以看到父母两条边的依据。这个例子完全虚构；整理真实材料时应核对原始记录，没核实的关系先留空。

## 4. 再给节点加主题标签（可选）

示例里小禾用的是 `tags: [小禾家, 子女]`。`tags` 直接写在 `math-dependency` 块里，一行可以填多个，用半角逗号分开，不用到设置注册。选中小禾，在详情里可以看到「标签：小禾家 · 子女」。

`kind` 每个节点只填一种类型，用于分类和配色；`tags` 可以有多个主题，同一标签下也可以有不同类型。家谱里的五个人都标了「小禾家」，但只有写进关系字段的节点才会连线。这里的 `tags` 也不会创建 Obsidian 原生的 `#标签`。

标注块的 `id` 是全库唯一的连线用编号，以英文字母开头，后续可用字母、数字、`.`、`_`、`-`。小节标题决定正文预览定位，`title` 决定图上显示的名字；同一文件里尽量不要给两个小节取同名标题。

## 5. 旁系关系不算祖先

如果想把姑姑也放进同一棵家谱，可以在笔记末尾追加下面的小节。姑姑是爸爸的姐妹，不是爸爸的父母：

````markdown
## 姑姑

姑姑是爸爸的姐妹。

```math-dependency
id: FAM-AUNT
title: 姑姑
tags: [小禾家, 旁系, 爸爸这边]
```
````

然后在**爸爸**已有的标注块里另加 `related_to: [FAM-AUNT@related]`。以爸爸为中心打开「相关」就能看到姑姑。虚线表示额外关联，不参与祖先查找；小禾的两层「前置」仍然只有前面的五个节点。

`related_to` 可写裸 ID（等同 `@related`），也支持内置的 `@method`、`@note`、`@example`，分别表示方法复用、笔记／对照和示例。同一个目标不要同时写在 `depends_on` 和 `related_to` 里。插件暂不支持新建 `@sibling` 之类的关系类型，可以在 `evidence` 写明「姑姑是爸爸的姐妹」。

## 6. 把连线改成家谱的说法（0.7.5 起）

回到 **设置 → Math Dependency Prototype → 关系名称 → 编辑名称**，把通用预设里的「直接依赖」（`depends_on`）改为 **直接父母**。如果添加了姑姑，可把「关联」（`related_to`）改为 **亲属关联**。保存后重新打开图；也可以用 **图谱预览 → 查看关系图** 选小禾。

小禾的「前置」图例现在显示 **实线 · 直接父母**。如果打开爸爸的「相关」，可在「关系」摘要里看到「亲属关联」，虚线图例仍统称「辅助关系」。改名不会改变两条规则：子女仍指向直接父母，旁系仍不参与祖先查找。API 里的 `proof`／`related` 类型也不变；编辑名称不能新增边类型。

<details>
<summary>可选：同一份家谱的总图</summary>

若要看这份家谱的全篇图，在文件开头加下方属性（不写进节点块），然后从该笔记执行 **打开当前论文关系图谱**。这项功能沿用「论文」这个名字；`paper_id` 是分组标识，局部图不需要它。

```yaml
---
paper_id: demo-family
---
```

</details>

## 给 AI 或外部工具使用

[AI Skill](skills/math-graph-obsidian/SKILL.md) 介绍如何从可靠材料标注节点、核对依据并查询图谱。插件只显示已标注的关系。

在支持并已启用 [Obsidian CLI](https://help.obsidian.md/cli) 的桌面端，保持应用和目标库打开，把 `YourVault` 换成库名，再用只读接口查小禾向上的两代：

```bash
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.prepare())'
obsidian vault=YourVault eval 'code=JSON.stringify(globalThis.MathDependencyGraph.query({scope:"node",id:"FAM-HE",depth:2,relations:"proof"}))'
```

如果返回 `INDEX_NOT_READY`，稍后重跑第二条。结果应有小禾、爸爸、妈妈、爷爷、奶奶五个节点及四条边，不含姑姑；`proof` 是 API 对 `depends_on` 的类型名。读图不需要 CLI。
