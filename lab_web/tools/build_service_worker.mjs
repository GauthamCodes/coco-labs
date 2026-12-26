// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Hash the finished static site. Never discovers URLs from user requests. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export function buildServiceWorker(root, template) {
 const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(e.name==='v1'?[]:walk(join(dir,e.name))):[join(dir,e.name)]);
 const files=walk(root).filter(p=>!['sw.js','cache-manifest.json','index.html'].includes(relative(root,p))&&!p.endsWith('.map')).sort();
 const read = path => readFileSync(path, 'utf8').replace(/<meta name="coco-build" content="[^"]*">/g, '');
 const hash = bytes => createHash('sha256').update(bytes).digest('hex');
 const aliases = files.filter(path => path.endsWith('/index.html'));
 const htmlFiles = [join(root,'index.html'), ...aliases];
 const assets = Object.fromEntries(files.map(path => [relative(root,path).split('\\').join('/'),
   hash(path.endsWith('/index.html') ? read(path) : readFileSync(path))]));
 const version = createHash('sha256').update(JSON.stringify(assets)).update(read(htmlFiles[0])).update(template).digest('hex');
 for (const path of htmlFiles) {
   const html = read(path).replace('</head>', `<meta name="coco-build" content="${version}"></head>`);
   writeFileSync(path, html);
   assets[relative(root,path).split('\\').join('/')] = hash(html);
 }
 // V9 (2026-12-25): what driving, building and the book need without a connection. The research data (recordings, experiments, their
 // answers and pictures) is not in it: a page that shows some fetches it, and the worker keeps what has been fetched.
 const COPY = [/^(.+\/)?index\.html$/, /^manifest\.webmanifest$/, /^(assets|icons|assets3d)\//, /^generated\/(pyodide|arena|py|g1|levels|play|v9)\//, /^generated\/(course|glossary|studio-starter|fidelity)\.json$/, /^light\//,
  // the pictures as AVIF only: every browser that keeps a copy shows them, and both kinds would be twice as much to fetch
  /^(scene|learn)\/.*\.(avif|json|gz)$/, /^scene\/hall-floor\.webp$/, /^learn\/race_.*\.webp$/];
 const critical=Object.keys(assets).filter(p=>COPY.some(r=>r.test(p)));
 const manifest={version,assets,critical};
 writeFileSync(join(root,'cache-manifest.json'),JSON.stringify(manifest,null,1)+'\n');
 writeFileSync(join(root,'sw.js'),template.replace('/*__COCO_MANIFEST__*/',JSON.stringify(manifest)));
 return manifest;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const web=resolve(fileURLToPath(new URL('..',import.meta.url))),root=resolve(process.argv[2]??join(web,'dist'));
 const result=buildServiceWorker(root,readFileSync(join(web,'src/offline/sw.template.js'),'utf8'));console.log(`Static cache ${result.version}: ${result.critical.length} precached, ${Object.keys(result.assets).length} allowlisted`);
}
