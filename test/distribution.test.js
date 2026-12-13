"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const read = file => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const manifest = JSON.parse(read("manifest.json"));
test("package metadata describes the single plugin", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(manifest.id, "math-dependency-prototype");
  assert.equal(manifest.name, "Math Dependency Prototype");
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.author, "I0amLK");
  assert.equal(pkg.license, "MIT");
  assert.match(read("LICENSE"), /^MIT License[\s\S]*Copyright \(c\) 2026 I0amLK/);
  assert.match(manifest.minAppVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.isDesktopOnly, false);
});
test("the npm lock describes this version and no external packages", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.deepEqual(Object.keys(lock.packages), [""]);
  for (const entry of [lock, lock.packages[""]]) {
    assert.equal(entry.name, pkg.name);
    assert.equal(entry.version, pkg.version);
  }
  for (const entry of [pkg, lock.packages[""]]) {
    for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"])
      assert.deepEqual(entry[field] ?? {}, {}, `Unexpected ${field} in the zero-dependency build`);
  }
});
test("shipped code imports only host modules", () => {
  const js = read("main.js");
  const imports = Array.from(js.matchAll(/\brequire\(([^)]+)\)/g), hit => hit[1]);
  assert(imports.length);
  for (const name of imports)
    assert.match(name,/^(['"])(?:obsidian|@codemirror\/(?:state|commands|view|language))\1$/);
  assert.doesNotMatch(js, /(?:\bwindow\.require\b|\bprocess\.env\b|\beval\s*\(|\bnew Function\s*\()/);
  assert.doesNotMatch(read("styles.css"),/!important\b|https?:\/\//);
});
test("CI checks code and assets without publishing", () => {
  const yml = read(".github/workflows/check.yml");
  assert.match(yml,/contents: read/);
  assert.match(yml,/persist-credentials: false/);
  assert.doesNotMatch(yml,/:\s*write\b|write-all|tags:|pull_request_target|gh release|git push|npm publish/);
  assert.deepEqual(fs.readdirSync(path.resolve(__dirname,"..",".github","workflows")), ["check.yml"]);
});
