"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { api, host } = require("./support.cjs");
const code = fs.readFileSync(require.resolve("../main.js"), "utf8");
const start = new Function("module", "require", code +
  "\nreturn { graphText, overviewFromNote, relationDrawEndpoints };");
function plugin(settings) {
  const notices = [], dialogs = [], mod = { exports: {} };
  const obs = new Proxy({
    ...api,
    Notice: class { constructor(message) { notices.push(message); } },
    FuzzySuggestModal: class { setPlaceholder() {} open() { dialogs.push(this); } }
  }, { get: (o, k) => o[k] || class {} });
  const runtime = start(mod, () => obs);
  const g = mod.exports.logic;
  const p = new mod.exports();
  p.settings = g.normalizeGraphSettings(settings);
  return { ...runtime, g, p, dialogs, notices };
}
const dinner = "Dinner at 7 - README Demo.md";
const grocery = "Grocery List - README Demo.md";
const readExample = name => fs.readFileSync(path.join(__dirname, "../examples/readme", name), "utf8");
for (const language of ["en", "zh-CN"]) {
  test("shipped notes: displayed arrows agree with the legend, not storage order (" + language + ")", () => {
    const { g, p, overviewFromNote, relationDrawEndpoints, graphText } = plugin({ language });
    const index = g.makeIndex([dinner, grocery].map(path => ({ path, text: readExample(path) })), p.settings);
    const graph = overviewFromNote(index, dinner);
    const prefix = "MGP-DINNER-";
    const serve = prefix + "SERVE";
    assert.equal(index.nodes.size, 4);
    assert.equal(graph.nodes.length, 4);
    assert.equal(graph.links.length, 3);
    const proof = graph.links.filter(e => !e.aux);
    assert.deepEqual(proof.map(e => relationDrawEndpoints(e.source, e.target, e.aux)),
      [[prefix + "COOK", serve], [prefix + "TABLE", serve]]);
    const auxiliary = graph.links.find(e => e.aux);
    assert.equal(auxiliary.kind, "note");
    assert.deepEqual([auxiliary.source, auxiliary.target], [serve, prefix + "MUSIC"]);
    const summary = graphText(p.settings, "localSummary", { nodes: 4, edges: 3, relations: "" });
    assert.equal(summary, language === "en" ?
      "Nodes: 4. Edges: 3. Solid arrows point from prerequisites to results. Dashed edges are not traversed." :
      "4 个节点，3 条边。实线箭头从前提指向结果，虚线不参与依赖遍历。");
  });
  test("add a relationship: heading-free singletons are read-only until another target exists (" + language + ")", async () => {
    const { g, p, notices, dialogs } = plugin({ language });
    const box = id => ["<!-- math-range:start " + id + " -->", "", "Statement. ^key-" + id, "",
      g.packRangeEnd(id, { v: 1, kind: "lemma", anchor: "key-" + id }), ""].join("\n");
    const here = "No heading.md", command = "add-graph-relationship";
    const commands = new Map();
    const raw = box("L");
    const h = host({ [here]: raw, "Other.md": box("T") });
    const file = h.files.get(here);
    let writes = 0, notes = [{ path: here, text: raw }];
    const pos = { line: 2, ch: 3 };
    const editor = { getValue: () => raw, listSelections: () => [{ anchor: pos, head: pos }],
      transaction: () => { writes++; } };
    Object.assign(h.app.workspace, { activeLeaf: { view: { editor, file, getMode: () => "source" } },
      getActiveFile: () => file });
    Object.assign(p, { app: h.app, authorEpoch: 0, generation: 0,
      getIndex: async () => g.makeIndex(notes, p.settings), addCommand: c => commands.set(c.id, c) });
    p.installLocaleCommands();
    async function invoke() {
      commands.get(command).editorCallback(editor, { file });
      await new Promise(resolve => setImmediate(resolve));
    }
    await invoke();
    assert.equal(writes, 0);
    assert.equal(dialogs.length, 0);
    assert.deepEqual(notices, [language === "en" ? "No other indexed nodes are available." : "没有其他可选节点。"]);
    notes.push({ path: "Other.md", text: box("T") });
    await invoke();
    assert.equal(dialogs.length, 1);
    dialogs.shift().onChooseItem("proof");
    assert.deepEqual(dialogs.shift().getItems().map(n => n.id), ["T"]);
    assert.equal(writes, 0);
    assert.equal(notices.length, 1);
  });
}
