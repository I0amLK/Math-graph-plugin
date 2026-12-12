"use strict";
// Synthetic in-memory host for the packaged plugin.
function meta(md) {
  const headings = [], blocks = Object.create(null), links = [];
  let offset = 0;
  for (const [line, row] of md.split('\n').entries()) {
    const position = (col=0, last=row.length) => ({start:{line, col, offset:offset+col}, end:{line, col:last, offset:offset+last}});
    const h = /^(#+) (.*)$/.exec(row), b = / \^([\w-]+)$/.exec(row);
    if (h) headings.push({heading:h[2], level:h[1].length, position:position()});
    if (b) blocks[b[1]] = {id:b[1], position:position()};
    for (const m of row.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
      links.push({link:m[1], original:m[0], displayText:m[2], position:position(m.index, m.index + m[0].length)});
    }
    offset += row.length + 1;
  }
  const frontmatter={};
  const tags=/^tags: \[(.+)\]$/m.exec(md);
  if(tags) frontmatter.tags=tags[1].split(',').map(t=>t.trim());
  const id=/^paper_id: (.+)$/m.exec(md); if (id) frontmatter.paper_id=id[1];
  return {headings, blocks, links,frontmatter};
}
function host(copy) {
  const files = new Map(Object.keys(copy).map(p => [p, {path:p, extension:'md', stat:{mtime:1, size:copy[p].length}}]));
  const calls = [];
  const cache = new Map([...files.keys()].map(p => [p, meta(copy[p])]));
  const read = async f => copy[f.path];
  const app = {
    vault: { getAbstractFileByPath:p=>files.get(p) || null, read, cachedRead:read },
    metadataCache: {
      getFileCache:f=>cache.get(f.path),
      getFirstLinkpathDest:(p,from='')=>{
        const name=p.endsWith('.md')?p:p+'.md';
        return files.get(from.slice(0,from.lastIndexOf('/')+1)+name)||files.get(name)||null;
      }
    },
    workspace:{openLinkText:async (...args)=>{ calls.push(args); }}
  };
  return {app, files, calls, cache};
}
const api = {
  parseLinktext(link) { const i=link.indexOf('#'); return i<0 ? {path:link,subpath:''} : {path:link.slice(0,i),subpath:link.slice(i)}; },
  resolveSubpath(cache,sub) {
    if (sub.startsWith('#^')) {
      const block=cache.blocks[sub.slice(2)];
      return block?{type:'block',block,start:block.position.start,end:block.position.end}:null;
    }
    const current=cache.headings.find(h=>h.heading===sub.slice(1));
    return current?{type:'heading',current,start:current.position.start}:null;
  }
};

module.exports={api,host,meta};
