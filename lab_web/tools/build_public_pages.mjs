// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('..', import.meta.url));
const pages = JSON.parse(readFileSync(join(web, 'public_pages.json'), 'utf8'));
const defaultBase = readFileSync(join(web, 'site.config.ts'), 'utf8').match(/DEFAULT_BASE = '([^']+)'/)[1];
const publicSite = new URL(defaultBase, 'https://gauthamcodes.github.io');
const htmlEscape = (value) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const urlFor = path => new URL(path ? path + '/' : '', publicSite).href;
export const imageFor = page => page.image ?? (page.path.replaceAll('/', '-') || 'home') + '.jpg';

export function buildPublicPages(root, base) {
  const sourceFile = join(root, 'index.html');
  const source = readFileSync(sourceFile, 'utf8').replace(/<meta name="coco-build" content="[^"]*">/g, '');
  const template = source.replace(/<!-- coco-public-page -->[\s\S]*?<!-- \/coco-public-page -->/g, '')
    .replace(/<meta name="description"[^>]*>/, '').replace(/<title>[^<]*<\/title>/, '');
  for (const page of pages) {
    const path = page.path;
    if (!/^(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(path)) throw new Error('Bad page path');
    const target = join(root, path);
    const title = htmlEscape(page.title + ' · COCO Lab');
    const description = htmlEscape(page.description);
    const url = htmlEscape(urlFor(path));
    const image = new URL('social/' + imageFor(page), publicSite).href;
    readFileSync(join(root, 'social', imageFor(page)));
    const imageAlt = htmlEscape(page.title + ' above a scene from COCO Lab’s browser model');
    const head = [
      `<title>${title}</title>`, `<meta name="description" content="${description}">`,
      `<link rel="canonical" href="${url}">`,
      '<meta property="og:type" content="website">', '<meta property="og:site_name" content="COCO Lab">',
      `<meta property="og:title" content="${title}">`, `<meta property="og:description" content="${description}">`,
      `<meta property="og:url" content="${url}">`, `<meta property="og:image" content="${image}">`,
      '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      `<meta property="og:image:alt" content="${imageAlt}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      ...((base !== defaultBase) ? ['<meta name="robots" content="noindex, nofollow">'] : []),
    ];
    mkdirSync(target, { recursive: true });
    // V5.5: the home's chunk preloads (vite.config.ts, coco-lab-home-preload) belong only on the home page
    const page_template = path === '' ? template : template.replace(/<!-- coco-home-preload -->[\s\S]*?<!-- \/coco-home-preload -->\n?\s*/g, '');
    writeFileSync(join(target, 'index.html'), page_template.replace('</head>', `  <!-- coco-public-page -->\n    ${head.join('\n    ')}\n  <!-- /coco-public-page -->\n  </head>`));
  }
  const links = pages.map(page => `  <url><loc>${htmlEscape(urlFor(page.path))}</loc></url>`);
  writeFileSync(join(root, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + links.join('\n') + '\n</urlset>\n');
  writeFileSync(join(root, '404.html'), `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Page missing · COCO Lab</title>
    <meta name="robots" content="noindex"><main><h1>This page moved or does not exist.</h1>
    <p><a href="${htmlEscape(base)}">Return to COCO Lab</a> or <a href="${htmlEscape(base)}help/">open Help</a>.</p></main></html>\n`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildPublicPages(resolve(process.argv[2] ?? join(web, 'dist')), process.env.LAB_BASE ?? defaultBase);
}
