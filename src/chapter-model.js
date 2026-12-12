const MGChapters={
...(()=>{const module={exports:{}};
"use strict";

// Projection only. Do not use the quotient graph for ranking, reachability or cycle detection.
// Neither the Markdown, the source index nor the proof edges are altered.
const CHAPTER_KINDS = new Map(["proof", "related", "method", "note", "example", "wiki"].map((k, i) => [k, i]));
const chapterId = value => typeof value === "string" && value.length > 0;
const chapterLive = (signal, isCurrent) => !signal?.aborted && (!isCurrent || isCurrent());

function chapterCount(snapshot, options, query) {
  const {scope, kinds, owners, isCurrent, signal, chapterScope} = options;
  if (!chapterLive(signal, isCurrent)) return null;
  const groups = new Map(), ownership = new Map(), duplicates = new Set(), invalid = new Set();
  const buckets = new Map();
  const skipped = {duplicates: 0, unknown: 0, outside: 0, invalid: 0, self: 0};
  function addGroup(key, label) {
    if (!chapterId(key) || invalid.has(key) || (chapterScope && !chapterScope.has(key))) return;
    if (!groups.has(key)) groups.set(key, {key, label: label || key, size: 0, innerCount: 0});
  }
  for (const group of snapshot.bookGroups || []) {
    if (groups.has(group.key)) {
      invalid.add(group.key);
      groups.delete(group.key);
    } else addGroup(group.key, group.label);
  }
  const nodes = snapshot.nodes instanceof Map ? snapshot.nodes.values() : snapshot.nodes;
  for (const n of nodes) {
    if (!chapterId(n.id) || (scope && !scope.has(n.id))) continue;
    // Never let a duplicate id silently take an existing node's ownership.
    if (ownership.has(n.id)) {
      duplicates.add(n.id);
      ownership.set(n.id, null);
      continue;
    }
    const group = owners ? owners.get(n.id) : (n.bookGroup ?? n.paper);
    ownership.set(n.id, chapterId(group) ? group : null);
  }
  skipped.duplicates = duplicates.size;
  let uid = 0;
  for (const [id, key] of ownership) {
    if (!key || invalid.has(key)) { ownership.set(id, null); skipped.unknown++; continue; }
    if (chapterScope && !chapterScope.has(key)) { ownership.set(id, null); continue; }
    addGroup(key);
    groups.get(key).size++;
    ownership.set(id, {id: uid++, key});
  }
  const ordinals = new Map();
  for (const key of groups.keys()) ordinals.set(key, {id: uid++, key});
  const seen = new Set(), seenSites = new Set();
  const selected = query && new Map(), from = query && new Set(), to = query && new Set();
  let visited = 0, siteCount = 0;
  function collect(input, origin, witnessOnly = false) {
    const direct = origin === "chapter";
    if (query && query.origin !== origin) return true;
    const links = typeof input === "function" ? input() : input;
    const ids = direct ? ordinals : ownership;
    for (const link of links || []) {
      if (!(++visited % 256) && !chapterLive(signal, isCurrent)) return false;
      const kind = link.kind ?? (direct ? "wiki" : link.aux ? null : "proof");
      const type = CHAPTER_KINDS.get(kind);
      if (type === undefined || (direct && kind === "proof") || !chapterId(link.source) || !chapterId(link.target)) {
        skipped.invalid++; continue;
      }
      if (query && query.kind !== kind || kinds && !kinds.has(kind)) continue;
      let a = link.source, b = link.target;
      if (a === b && !direct) { skipped.self++; continue; }
      // Stored proof: result -> premise. Draw exactly one reversal.
      if (kind === "proof") [a, b] = [b, a];
      let x = ids.get(a), y = ids.get(b);
      if (!x || !y) { skipped.outside++; continue; }
      const directed = kind !== "related" && kind !== "note";
      if (!directed && (x.key > y.key || (x.key === y.key && a > b))) {
        [x, y] = [y, x]; [a, b] = [b, a];
      }
      const left = x.key, right = y.key;
      if (query && (left !== query.from || right !== query.to)) continue;
      // Collision-free for ordinary scopes. Chapter and block ordinals are disjoint.
      const pair = (x.id * uid + y.id) * CHAPTER_KINDS.size + type;
      const key = Number.isSafeInteger(pair) ? pair : JSON.stringify([origin, kind, a, b]);
      const fresh = !seen.has(key);
      if (fresh && witnessOnly) continue;
      if (fresh) seen.add(key);
      let site = false;
      if (chapterId(link.witness)) {
        const location = JSON.stringify([key, link.witness]);
        if (!seenSites.has(location)) { seenSites.add(location); site = true; siteCount++; }
      }
      if (!fresh && !site) continue;
      if (query) {
        if (fresh) {
          from.add(a); to.add(b);
          if (seen.size > query.start && selected.size < query.limit)
            selected.set(key, {from: a, to: b, sites: 0, witnesses: [], evidence: []});
        }
        const row = selected.get(key);
        if (row && site) {
          // Count every distinct occurrence, but copy only the requested window.
          // A pager for one proof pair must not rebuild evidence for its siblings.
          const i = row.sites++, window = query.window;
          if (window && (i < window.start || i >= window.end ||
              (window.from != null && (a !== window.from || b !== window.to)))) continue;
          const {witness, sourcePath, targetPath, subpath, line} = link;
          const evidence = {witness, sourcePath, targetPath, subpath, line};
          if (window) evidence.ordinal = link.ordinal;
          row.evidence.push(evidence);
          row.witnesses.push(witness);
        }
        continue;
      }
      const slot = ((ordinals.get(left).id * uid + ordinals.get(right).id) * CHAPTER_KINDS.size + type) * 2 + Number(direct);
      const cluster = Number.isSafeInteger(slot) ? slot : JSON.stringify([origin, kind, left, right]);
      let bucket = buckets.get(cluster);
      if (!bucket) {
        bucket = {key: JSON.stringify([origin, kind, left, right]), from: left, to: right, kind, origin, directed, count: 0, sites: 0};
        buckets.set(cluster, bucket);
        if (buckets.size > (options.maxBundles ?? Infinity)) throw new RangeError("chapter bundle limit");
      }
      if (fresh) {
        bucket.count++;
        if (left === right) groups.get(left).innerCount++;
      }
      if (site) bucket.sites++;
    }
    return true;
  }
  if (!collect(snapshot.links, "block") || !collect(options.witnessed, "block", true)
      || !collect(options.directLinks, "chapter")
      || !chapterLive(signal, isCurrent)) return null;
  if (query) return {total: seen.size, sites: siteCount, fromCount: from.size, toCount: to.size, items: [...selected.values()]};
  const bundles = [], innerBundles = [];
  for (const b of buckets.values()) (b.from === b.to ? innerBundles : bundles).push(b);
  return {chapters: [...groups.values()], bundles, innerBundles, skipped};
}

// During construction dedup sets are transient. The view keeps counts only;
// callers may supply a current-generation loader to avoid holding the inputs.
// In-memory fixtures may instead reuse their existing arrays (no copies).
function reuseChapterSource(snapshot, options) {
  return () => ({snapshot, options});
}
function projectChapters(snapshot, options = {}) {
  const result = chapterCount(snapshot, options, null);
  if (!result) return null;
  return chapterView(result, options.reload || reuseChapterSource(snapshot, options), options.signal, options.isCurrent, options.maxBundles, options.generation, !!(options.scope || options.kinds || options.chapterScope));
}
function chapterView(result, reload, signal, isCurrent, cap = Infinity, generation = -1, filtered = false) {
  const {chapters, bundles, innerBundles} = result;
  let closed = false;
  function valid() { return !closed && chapterLive(signal, isCurrent); }
  function details(bundleOrKey, page = 0, limit = 25, sites = null) {
    if (!valid()) return null;
    const match = b => typeof bundleOrKey === "string" ? b.key === bundleOrKey : b === bundleOrKey;
    const bucket = bundles.find(match) || innerBundles.find(match);
    if (!bucket) return null;
    const size = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 100) : 25;
    const start = Number.isSafeInteger(page) && page > 0 ? page * size : 0;
    // The public three-argument API still returns complete evidence.
    let window;
    if (sites) {
      const {from, to, start = 0, limit = 20} = sites;
      if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1) return null;
      window = {from, to, start, end: start + Math.min(100,limit)};
    }
    const inputs = reload(bucket);
    if (!inputs || !valid()) return null;
    const data = chapterCount(inputs.snapshot, inputs.options || {}, {...bucket, limit: size, start, window});
    return valid() && data && data.total === bucket.count && data.sites === bucket.sites ? data : null;
  }
  // Verified structural deltas from graphCore only. The view owner must first
  // exclude membership/range/site changes. A false return means reconcile the
  // scoped view. No partial mutation, copy of graph edges, or proof-rank updates.
  let byChapter, byBucket;
  function applyDelta(delta, owners, opts = {}) {
    if (!valid() || filtered || !delta || delta.ok === false || !owners || typeof opts.reload !== "function"
        || !Number.isSafeInteger(delta.generation) || delta.generation <= generation
        || (generation >= 0 && delta.generation !== generation + 1
          && opts.confirmThrough !== delta.generation - 1)) return false;
    if (!byChapter) {
      byChapter = new Map(chapters.map(c => [c.key, c]));
      byBucket = new Map();
      for (const rows of [bundles, innerBundles]) for (const row of rows) byBucket.set(row.key, row);
    }
    const change = new Map(), unique = new Set();
    for (const sign of [-1, 1]) for (const e of (sign < 0 ? delta.removedEdges : delta.addedEdges) || []) {
      // For undirected associations deleting one direction need not remove
      // the edge. Reconcile rather than guessing whether the reverse survived.
      if (!["proof","example","method"].includes(e.kind) || e.witness) return false;
      if (e.source === e.target) continue;
      const token = JSON.stringify([sign, e.kind, e.source, e.target]);
      if (unique.has(token)) continue;
      unique.add(token);
      let from = owners.get(e.source), to = owners.get(e.target);
      if (!byChapter.has(from) || !byChapter.has(to)) return false;
      if (e.kind === "proof") [from, to] = [to, from];
      const key = JSON.stringify(["block", e.kind, from, to]);
      if (!change.has(key)) change.set(key, {from, to, kind:e.kind, net:0});
      change.get(key).net += sign;
    }
    let resultingSize = byBucket.size;
    for (const [key, c] of change) {
      const bucket = byBucket.get(key);
      const count = (bucket?.count || 0) + c.net;
      if (count < 0 || (!opts.allowTopology && (!bucket || count === 0))) return false;
      if (!bucket && count) resultingSize++;
      if (bucket && !count) {
        if (bucket.sites > 0) return false;
        resultingSize--;
      }
    }
    if (resultingSize > cap || !valid()) return false;
    for (const [key, c] of change) {
      if (!c.net) continue;
      const {from,to,kind} = c, rows = from === to ? innerBundles : bundles;
      let bucket = byBucket.get(key);
      if (!bucket) {
        bucket = {key,from,to,kind,directed:true,origin:"block",count:0,sites:0};
        byBucket.set(key,bucket); rows.push(bucket);
      }
      if (from === to) byChapter.get(from).innerCount += c.net;
      bucket.count += c.net;
      if (!bucket.count) { byBucket.delete(key); rows.splice(rows.indexOf(bucket),1); }
    }
    generation = delta.generation;
    reload = opts.reload;
    return true;
  }
  function dispose() {
    if (closed) return;
    closed = true;
    chapters.length = bundles.length = innerBundles.length = 0;
    signal?.removeEventListener?.("abort", dispose);
    isCurrent = signal = reload = byChapter = byBucket = null;
  }
  signal?.addEventListener?.("abort", dispose, {once: true});
  return Object.assign(result, {details, valid, dispose, applyDelta});
}

// One slot per mounted reader. The caller's token must include scope, visible
// tier, filter and membership revisions. Cold readers do no work.
function createChapterCache() {
  let key, current = null;
  function clear() {
    current?.dispose();
    current = null; key = undefined;
  }
  function get(token, load) {
    if (typeof token !== "string") throw new TypeError("Expected a chapter view revision key");
    if (current && token === key && current.valid()) return current;
    clear();
    const value = load();
    if (!value?.valid()) { value?.dispose(); return null; }
    current = value; key = token;
    return current;
  }
  return {get, clear, dispose: clear};
}
module.exports = {projectChapters, createChapterCache};

return module.exports;})(),
...(()=>{const module={exports:{}};
"use strict";

// Official Obsidian cache adapter. Ownership is a temporary view of a named
// scope; never walk the vault or infer a chapter from a basename, title prefix,
// number, source order, or a nearby result. Positions below are zero-based.
// Rebuild evidence on demand, without retaining a second link/metadata index.
function chapterReload(app, api, snapshot, config) {
  return () => chapterMetadata(app, api, snapshot, config);
}

// Scope the cache to one source and one synchronous pass only. Different
// sources may resolve the same basename differently, even inside one folder.
function chapterLinkResolver(api,cache,path) {
  const refs = new Map();
  return value => {
    if (refs.has(value)) return refs.get(value);
    const parsed = api.parseLinktext?.(value);
    const dest = parsed?.path ? cache.getFirstLinkpathDest(parsed.path,path)?.path : path;
    const ref = parsed && {path:parsed.path, subpath:parsed.subpath, dest};
    refs.set(value,ref);
    return ref;
  };
}
// A native block can span multiple rows; its END, not necessarily its start,
// must be the exact Markdown row on which the scanner validated ^anchor.
function chapterBlockValid(block,id,range,anchorLine) {
  const first=block?.position?.start?.line,last=block?.position?.end?.line;
  return !!id && block?.id===id && Number.isSafeInteger(first) && first>=0 &&
    Number.isSafeInteger(last) && first<=last &&
    (anchorLine===undefined || last===anchorLine) &&
    (!range || first>=range.startLine && last<=range.endLine);
}
function chapterMetadata(app, api, snapshot, config = {}) {
  const {paths, tier = "book", level = 6, signal, isCurrent, fresh, indexNodes, ranges} = config;
  const live = () => !signal?.aborted && (!isCurrent || isCurrent());
  if (!live()) return null;
  const maxPaths = config.maxPaths ?? 2000, maxLinks = config.maxLinks ?? 12000,
    maxGroups = config.maxGroups ?? 128, maxBundles = config.maxBundles ?? 2048;
  const nodes = snapshot.nodes instanceof Map ? snapshot.nodes.values() : snapshot.nodes;
  const claims = new Map(), witnessed = [], duplicates = new Set(), present = new Set();
  const files = new Map(), owners = new Map(), directLinks = [], groups = new Map();
  const cache = app.metadataCache, vault = app.vault;
  let unknown = 0, outOfScope = 0;
  const validLine = line => Number.isSafeInteger(line) && line >= 0;
  const lineOf = item => item?.position?.start?.line;
  const add = (key, label) => {
    if (!groups.has(key)) groups.set(key, {key, label});
    if (groups.size > maxGroups) throw new RangeError("chapter group limit");
    return key;
  };
  function include(path) {
    if (typeof path === "string" && /\.md$/i.test(path) && !files.has(path))
      files.set(path, {path, nodes: [], papers: new Set(), anchors: new Map(), intervals: []});
    if (files.size > maxPaths) throw new RangeError("chapter file limit");
  }
  if (paths) for (const path of paths) include(path);
  for (const n of nodes) {
    if (!paths) include(n.path);
    const entry = files.get(n.path);
    if (!entry) { outOfScope++; continue; }
    if (present.has(n.id)) duplicates.add(n.id);
    present.add(n.id);
    entry.nodes.push(n);
    const paper = n.bookGroup || n.paper;
    if (paper) entry.papers.add(paper);
  }
  const byPaper = new Map((snapshot.bookGroups || []).map(g => [g.key, g.label]));
  const asFile = f => add(JSON.stringify(["file", f.path]), f.path.replace(/\.md$/i, ""));
  // Count the selected native metadata first, before sorting stamps or resolving
  // a single destination. The exact same cache objects feed the synchronous pass.
  let linkBudget = maxLinks;
  for (const f of files.values()) {
    if (!live()) return null;
    f.file = vault.getFileByPath?.(f.path) || vault.getAbstractFileByPath?.(f.path);
    f.meta = f.file && cache.getFileCache(f.file);
    linkBudget -= f.meta?.links?.length || 0;
    if (linkBudget < 0) throw new RangeError("chapter link limit");
  }
  function prepare(f) {
    const meta = f.meta;
    if (!meta) { unknown++; return; }
    f.ref = chapterLinkResolver(api,cache,f.path);
    f.targets = new Map();
    if (fresh && !fresh(f.path, meta, f.ref)) { f.meta = null; unknown++; return; }
    if (tier === "book") {
      const paper = meta.frontmatter?.paper_id;
      if (typeof paper === "string" && paper) f.papers.add(paper);
      if (f.papers.size > 1) { f.meta = null; unknown++; return; }
      const [key] = f.papers;
      f.book = key ? add(key, byPaper.get(key) || key) : asFile(f);
      return;
    }
    f.headings = []; f.named = new Map();
    const stack = [];
    for (const h of meta.headings || []) {
      const line = lineOf(h);
      if (!validLine(line) || !Number.isInteger(h.level) || h.level < 1 || h.level > 6
          || (f.headings.length && line <= f.headings[f.headings.length - 1].line)) {
        f.meta = null; unknown++; return;
      }
      while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
      const key = h.level <= level ? JSON.stringify(["heading", f.path, f.headings.length]) : stack[stack.length - 1]?.key;
      const row = {line, ordinal: f.headings.length + 1, level: h.level, key, name: h.heading};
      stack.push(row); f.headings.push(row);
      f.named.set(h.heading, f.named.has(h.heading) ? null : row);
    }
    for (const h of f.headings) if (h.level <= level) {
      const where = f.path.replace(/\.md$/i, "");
      add(h.key, where + " › " + h.name + (f.named.get(h.name) ? "" : " · " + h.ordinal));
    }
    if (!f.headings.some(h => h.key)) asFile(f);
  }
  function at(f, line) {
    if (!validLine(line)) return null;
    if (f.book) return f.book;
    let lo = 0, hi = f.headings.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (f.headings[mid].line <= line) lo = mid + 1;
      else hi = mid;
    }
    return f.headings[lo - 1]?.key || asFile(f);
  }
  function resolve(f, subpath) {
    if (!subpath) return f.book || asFile(f);
    if (subpath.startsWith("#^")) {
      const id=subpath.slice(2);
      if (f.anchors.get(id)===null || !chapterBlockValid(f.meta.blocks?.[id],id)) return null;
    }
    if (!f.targets.has(subpath)) f.targets.set(subpath,api.resolveSubpath?.(f.meta,subpath));
    const ref = f.targets.get(subpath);
    if (ref?.type === "block") {
      if (!ref.block?.id || "#^" + ref.block.id !== subpath) return null;
      const native=f.meta.blocks?.[ref.block.id];
      if (!chapterBlockValid(ref.block,ref.block.id,null,native?.position?.end?.line) ||
          lineOf(ref.block)!==lineOf(native)) return null;
      return at(f, lineOf(ref.block));
    }
    if (ref?.type === "heading") {
      const name = ref.current?.heading;
      if (!name) return null;
      // A bare duplicate title cannot identify a result or a unique chapter.
      if (!f.book && !subpath.slice(1).includes("#") && !f.named.get(name)) return null;
      return at(f, lineOf(ref.current));
    }
    return null;
  }
  function locate(f, node) {
    const src = indexNodes?.get(node.id) || node, range = ranges?.get(node.id);
    if (src.path && src.path !== f.path) return null;
    if (duplicates.has(node.id)) return null;
    const block = src.anchor && f.meta.blocks?.[src.anchor];
    const blockLine = lineOf(block), blockEnd = block?.position?.end?.line;
    const anchorLine = config.anchorLines?.get(node.id);
    if (range && (range.path && range.path !== f.path || !validLine(range.startLine)
        || range.endLine != null && (!validLine(range.endLine) || range.endLine < range.startLine)
        || at(f, range.startLine) !== at(f, range.endLine ?? range.startLine))) return null;
    const confirmed = chapterBlockValid(block,src.anchor,range,anchorLine);
    const anchorGroup = confirmed ? resolve(f, "#^" + src.anchor) : null;
    if (src.anchor && (!anchorGroup || range && anchorGroup !== at(f,range.startLine))) {
      // A stale native destination cannot be cited by #^. The v1 source
      // interval remains valid for citations *from* this result.
      f.anchors.set(src.anchor,null);
      if (!range) return null;
    } else if (anchorGroup) f.anchors.set(src.anchor, f.anchors.has(src.anchor) ? null : node.id);
    // Only a stable, explicitly owned interval can attach a textual occurrence to
    // an existing proof. Neither a shared heading nor a nearby node is evidence.
    const span = range || (confirmed && anchorGroup && {startLine: blockLine, endLine: blockEnd});
    if (span && validLine(span.endLine)) f.intervals.push({start: span.startLine, end: span.endLine, id: node.id});
    if (f.book) return f.book;
    if (range) return at(f, range.startLine);
    if (src.anchor) return anchorGroup;
    if (validLine(src.line)) return at(f, src.line);
    return f.named.get(src.heading)?.key || null;
  }
  // First establish all targets. Then resolve cross-file links; backreferences
  // are not traversed a second time. Bare links stay at the file level.
  for (const f of files.values()) {
    if (!live()) return null;
    prepare(f);
    if (f.meta) for (const n of f.nodes) {
      const owner = locate(f, n);
      if (!owner) unknown++;
      owners.set(n.id, owner);
    }
  }
  // Use disjoint closed intervals only. A conflict in a pasted range invalidates
  // that overlapping cluster rather than assigning all its links to one result.
  let canAttach = false;
  for (const f of files.values()) {
    const spans = f.intervals.sort((a, b) => a.start - b.start);
    let first = 0, end = -1;
    for (let i = 0; i < spans.length; i++) {
      const item = spans[i];
      if (item.start > end) first = i;
      else { spans[first].conflict = true; item.conflict = true; }
      end = Math.max(end, item.end);
    }
    if (spans.length) canAttach = true;
  }
  function sourceId(f, line) {
    let lo = 0, hi = f.intervals.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (f.intervals[mid].start <= line) lo = mid + 1;
      else hi = mid;
    }
    const item = f.intervals[lo - 1];
    return item && !item.conflict && item.end >= line ? item.id : null;
  }
  const rawLinks = () => typeof snapshot.links === "function" ? snapshot.links() : snapshot.links || [];
  if (canAttach) for (const e of rawLinks()) {
    if (e.kind !== "proof" && (e.kind || e.aux)) continue;
    if (!claims.has(e.source)) claims.set(e.source, new Set());
    claims.get(e.source).add(e.target);
  }
  let visited = 0;
  for (const f of files.values()) {
    if (!live()) return null;
    let ordinal = -1;
    for (const link of f.meta?.links || []) {
      if (++visited > maxLinks) throw new RangeError("chapter link limit");
      if (!(visited % 128) && !live()) return null;
      if (!link.original?.startsWith("[[") || !link.link) continue;
      const line = lineOf(link), pos = link.position?.start;
      ordinal++;
      const parsed = f.ref(link.link);
      if (!parsed || !validLine(line) || !(validLine(pos.col) || validLine(pos.offset))) { unknown++; continue; }
      if (!parsed.dest) { unknown++; continue; }
      const to = files.get(parsed.dest);
      if (!to) { outOfScope++; continue; }
      if (!to.meta) { unknown++; continue; }
      const subpath = parsed.subpath || "";
      const source = at(f, line), target = resolve(to, subpath);
      if (!source || !target) { unknown++; continue; }
      const witness = JSON.stringify([f.path, line, pos.col ?? pos.offset]);
      const site = {witness, sourcePath: f.path, targetPath: to.path, subpath, line, ordinal};
      const from = sourceId(f, line), destId = subpath.startsWith("#^") ? to.anchors.get(subpath.slice(2)) : null;
      if (from && destId && from !== destId && claims.get(from)?.has(destId))
        witnessed.push({source: from, target: destId, kind: "proof", ...site});
      else directLinks.push({source, target, kind: "wiki", ...site});
    }
  }
  if (!live()) return null;
  return {
    snapshot: {nodes: snapshot.nodes, links: snapshot.links, bookGroups: [...groups.values()]},
    options: {owners, directLinks, witnessed, maxBundles, isCurrent, signal,
      reload: config.reload || chapterReload(app, api, snapshot, config)}, unknown, outOfScope
  };
}
module.exports = {chapterMetadata,chapterLinkResolver,chapterBlockValid};

return module.exports;})()
};

