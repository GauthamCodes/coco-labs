// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('..', import.meta.url));
/** Every page with an address of its own. One with `at` is an old address: it says and shows what the page at the new one does. */
export const pages = JSON.parse(readFileSync(join(web, 'public_pages.json'), 'utf8'));
const target = page => page.at === undefined ? page : pages.find(p => p.path === page.at);
const defaultBase = readFileSync(join(web, 'site.config.ts'), 'utf8').match(/DEFAULT_BASE = '([^']+)'/)[1];
const publicSite = new URL(defaultBase, 'https://gauthamcodes.github.io');
const htmlEscape = (value) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const urlFor = path => new URL(path ? path + '/' : '', publicSite).href;
export const imageFor = page => { const p = target(page); return p.image ?? (p.path.replaceAll('/', '-') || 'home') + '.jpg'; };
/** As src/publicPages.ts says it when the page runs. */
export const titleFor = page => { const { path, title } = target(page); return !path ? `COCO Lab · ${title}` : /COCO Lab/.test(title) ? title : `${title} · COCO Lab`; };

const withoutPreload = html => html.replace(/<!-- coco-home-preload -->[\s\S]*?<!-- \/coco-home-preload -->\n?\s*/g, '');

export function buildPublicPages(root, base) {
  const sourceFile = join(root, 'index.html');
  const source = readFileSync(sourceFile, 'utf8').replace(/<meta name="coco-build" content="[^"]*">/g, '');
  const template = source.replace(/<!-- coco-public-page -->[\s\S]*?<!-- \/coco-public-page -->/g, '')
    .replace(/<meta name="description"[^>]*>/, '').replace(/<title>[^<]*<\/title>/, '');
  for (const page of pages) {
    const path = page.path;
    if (!/^(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(path)) throw new Error('Bad page path');
    const folder = join(root, path), shown = target(page);
    const title = htmlEscape(titleFor(page));
    const description = htmlEscape(shown.description);
    const url = htmlEscape(urlFor(shown.path));
    const image = new URL('social/' + imageFor(page), publicSite).href;
    readFileSync(join(root, 'social', imageFor(page)));
    const imageAlt = htmlEscape(`“${shown.title}”, beside a picture from the page`);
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
    mkdirSync(folder, { recursive: true });
    // V5.5: the home's chunk preloads (vite.config.ts, coco-lab-home-preload) belong only on the home page
    const page_template = path === '' ? template : withoutPreload(template);
    // who has no JavaScript still reads what the page is about
    writeFileSync(join(folder, 'index.html'), page_template.replace('<noscript>', `<noscript><h1>${htmlEscape(shown.title)}</h1><p>${description}</p>`).replace('</head>', `  <!-- coco-public-page -->\n    ${head.join('\n    ')}\n  <!-- /coco-public-page -->\n  </head>`));
  }
  const links = pages.filter(page => page.at === undefined).map(page => `  <url><loc>${htmlEscape(urlFor(page.path))}</loc></url>`);
  writeFileSync(join(root, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + links.join('\n') + '\n</urlset>\n');
  // GitHub Pages answers every address that leads nowhere with this file. It is the app, which then says so (src/pages/Errors.tsx)
  writeFileSync(join(root, '404.html'), withoutPreload(template).replace('</head>', `  <title>There is no page here · COCO Lab</title>\n    <meta name="robots" content="noindex">\n  </head>`));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildPublicPages(resolve(process.argv[2] ?? join(web, 'dist')), process.env.LAB_BASE ?? defaultBase);
}
