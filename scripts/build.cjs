"use strict";
// These reviewed source sections run in one Obsidian CommonJS context.
// Concatenation preserves their scopes, code points and host-provided imports;
// there is no install step, source rewriting or patch against a previous build.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Script } = require("node:vm");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const check = process.argv[2] === "--check";
assert(process.argv.length === (check ? 3 : 2), "Usage: node scripts/build.cjs [--check]");
const parts = [
  "messages", "settings", "scan", "index", "chapter-model", "graph",
  "canvas", "focus-diagram", "reader", "chapter-view", "node-view",
  "book", "scope", "layout", "overview-controls", "overview", "api",
  "paper-view", "settings-tab", "author", "locator", "entry-scope",
  "templates", "commands", "selection", "range-frames", "graph-windows", "plugin"
];
const names = parts.map(name => "src/" + name + ".js");
assert.deepEqual(
  fs.readdirSync(path.join(root, "src")).sort(),
  [...names.map(file => path.basename(file)), "manifest.json", "styles.css"].sort(),
  "Include each source section exactly once."
);
const js = names.map(file => {
  const text = read(file);
  new Script(text, { filename: file });
  assert(!text.includes("\r"), "Use LF line endings: " + file);
  return text;
}).join("");
new Script(js, { filename: "main.js" });
const css = read("src/styles.css");
assert(!/!important\b/i.test(css), "Respect the user's theme.");
const pkg = JSON.parse(read("package.json"));
const spec = JSON.parse(read("src/manifest.json"));
assert.equal(spec.id, "math-dependency-prototype");
assert.equal(spec.name, "Math Dependency Prototype");
assert.equal(spec.author, "I0amLK");
assert.equal(pkg.author, spec.author);
assert.equal(pkg.name, spec.id);
assert.equal(pkg.license, "MIT");
assert.equal(pkg.private, true);
assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
assert.match(spec.minAppVersion, /^\d+\.\d+\.\d+$/);
assert(!Object.hasOwn(spec, "version"), "Version is defined only in package.json.");
const manifest = { ...spec, version: pkg.version };
const outputs = {
  "main.js": js,
  "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
  "styles.css": css
};
for (const [name, text] of Object.entries(outputs)) {
  if (check) {
    assert(read(name) === text, name + " is out of date; run npm run build.");
  } else {
    fs.writeFileSync(path.join(root, name), text);
  }
  console.log(crypto.createHash("sha256").update(text).digest("hex"), name);
}
