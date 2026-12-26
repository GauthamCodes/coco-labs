// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { DEFAULT_BASE, DEFAULT_LANDING, counterConnectSrc, liveConnectSrc, PYODIDE_INDEX_URL, PYODIDE_VERSION } from './site.config.ts';

/** coco_web's own binary-frame decoder: shipped as-is, never ported. */
const FRAME_JS = fileURLToPath(new URL('../coco_web/web/frame.js', import.meta.url));

const base = process.env.LAB_BASE ?? DEFAULT_BASE;
const citation = readFileSync(new URL('../CITATION.cff', import.meta.url), 'utf8');
const labVersion = citation.match(/^version:\s*['"]?([0-9]+\.[0-9]+\.[0-9]+)/m)?.[1];
if (!labVersion) throw new Error('CITATION.cff needs a semantic version');

/** What the bare URL opens (site.config.ts): `LANDING=arena|v1` overrides the default for one build. */
const landing = process.env.LANDING ?? DEFAULT_LANDING;
if (landing !== 'arena' && landing !== 'v1') throw new Error(`LANDING must be "arena" or "v1", not "${landing}"`);

/**
 * Serve `*.gz` as the file's own bytes (`application/gzip`, NO
 * `Content-Encoding`). Vite's static server marks `.gz` files
 * `Content-Encoding: gzip`, so the browser would inflate `arrays.bin.gz`
 * before the decoder saw it, and the decoder -- which checks the gzip magic
 * and never repairs -- would refuse every gzipped bundle (measured in 1D-4).
 * This fixes the SERVER, for `vite` and `vite preview`; GitHub Pages is a
 * different server, checked separately.
 */
function gzipAsBytes(root: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = decodeURIComponent((req.url ?? '').split('?')[0]);
    if (!url.startsWith(base) || !url.endsWith('.gz')) return next();
    const file = resolve(root, url.slice(base.length));
    if (!file.startsWith(resolve(root) + sep) || !existsSync(file)) return next();
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Length', statSync(file).size);
    res.setHeader('Cache-Control', 'no-cache');
    createReadStream(file).pipe(res);
  };
}

/** V10: how large the files are that Python and the model start from, so that the page can say truly how much of them has arrived (src/arena/arena.worker.ts). */
const runtimeBytes = Object.fromEntries(['pyodide/pyodide.asm.wasm', 'pyodide/python_stdlib.zip', 'arena/coco_lab.zip'].flatMap((f) => {
  const file = fileURLToPath(new URL(`./public/generated/${f}`, import.meta.url));
  return existsSync(file) ? [[f.split('/').pop(), statSync(file).size]] : [];
}));

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      name: 'coco-lab-gzip-as-bytes',
      configureServer: (server) => {
        server.middlewares.use(gzipAsBytes(resolve(server.config.root, 'public')));
      },
      configurePreviewServer: (server) => {
        server.middlewares.use(gzipAsBytes(resolve(server.config.root, 'dist')));
      },
    },
    {
      // V5.5: the home renders only after a second wave of lazy chunks (the home and the chunks it
      // imports), which could start only once the entry had run. Preloading them from the root
      // index.html overlaps that wave with the entry. Local A/B at 170 ms latency: a clickable home took 1.47 s
      // and now 0.97 s on desktop, and 1.52 s and now 1.02 s on the emulated phone (docs/v5/V5_STATUS.md). The links are
      // marked so build_public_pages.mjs leaves them out of every page but the home.
      name: 'coco-lab-home-preload',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          if (!ctx.bundle || !ctx.chunk || ctx.path !== '/index.html') return html;
          const bundle = ctx.bundle;
          const home = Object.values(bundle).find(c => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/home/Home.tsx'));
          if (!home || home.type !== 'chunk') throw new Error('coco-lab-home-preload: no Home chunk in the bundle');
          const loaded = new Set([ctx.chunk.fileName, ...ctx.chunk.imports]);
          const entryCss = new Set([ctx.chunk, ...ctx.chunk.imports.map(f => bundle[f])]
            .flatMap(c => (c?.type === 'chunk' ? [...(c.viteMetadata?.importedCss ?? [])] : [])));
          const js: string[] = [];
          const css = new Set<string>();
          const visit = (file: string) => {
            const c = bundle[file];
            if (loaded.has(file) || js.includes(file) || !c || c.type !== 'chunk') return;
            js.push(file);
            for (const sheet of c.viteMetadata?.importedCss ?? []) if (!entryCss.has(sheet)) css.add(sheet);
            c.imports.forEach(visit);
          };
          visit(home.fileName);
          const links = [...js.map(f => `<link rel="modulepreload" crossorigin href="${base}${f}">`),
            ...[...css].map(f => `<link rel="preload" as="style" crossorigin href="${base}${f}">`)];
          const at = html.indexOf('<link rel="stylesheet"');
          if (at < 0) throw new Error('coco-lab-home-preload: no stylesheet link to insert before');
          return `${html.slice(0, at)}<!-- coco-home-preload -->${links.join('')}<!-- /coco-home-preload -->\n    ${html.slice(at)}`;
        },
      },
    },
    {
      // V10: the lettering of headings and signs is asked for with the page itself. The first picture shows a heading, and the words painted on the
      // warehouse's floor wait for it (src/game/world/flat.ts, lettering).
      name: 'coco-lab-sign-preload',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          if (!ctx.bundle) return html;
          const font = Object.keys(ctx.bundle).find(f => /barlow-condensed-latin-600-normal-.*\.woff2$/.test(f));
          if (!font) throw new Error('coco-lab-sign-preload: no such font in the bundle');
          return html.replace('<link rel="stylesheet"', `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${font}">\n    <link rel="stylesheet"`);
        },
      },
    },
    {
      // index.html's CSP names the pinned Pyodide directory; fill it from
      // site.config.ts so the two can never disagree.
      name: 'coco-lab-csp',
      transformIndexHtml: (html: string) => html.replaceAll('%PYODIDE_INDEX_URL%', PYODIDE_INDEX_URL)
        .replaceAll('%LIVE_CONNECT_SRC%', [...liveConnectSrc(), ...counterConnectSrc()].join(' ')),
    },
    {
      // The Live tab decodes binary sensor frames with coco_web/web/frame.js
      // itself: copied byte for byte into the build (check_dist.mjs compares
      // them) and served from the same path by the dev server.
      name: 'coco-lab-frame-js',
      configureServer: (server) => {
        server.middlewares.use((req, res, next) => {
          if ((req.url ?? '').split('?')[0] !== `${base}coco/frame.js`) return next();
          res.setHeader('Content-Type', 'text/javascript');
          createReadStream(FRAME_JS).pipe(res);
        });
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'coco/frame.js', source: readFileSync(FRAME_JS) });
      },
    },
  ],
  define: {
    // The site footer names the commit it was built from. Local builds say
    // "local" so two local builds stay byte-identical.
    __LAB_VERSION__: JSON.stringify(labVersion),
    __BUILD_COMMIT__: JSON.stringify(process.env.GITHUB_SHA ?? 'local'),
    __PYODIDE_VERSION__: JSON.stringify(PYODIDE_VERSION),
    __LANDING__: JSON.stringify(landing),
    __RUNTIME_BYTES__: JSON.stringify(runtimeBytes),
  },
  build: {
    outDir: 'dist',
    // Fonts stay same-origin files, including tiny subsets; CSP forbids data fonts.
    assetsInlineLimit: 0,
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Content-hashed engine chunk stays stable across shell changes.
        // The shared fflate utility must not pull the engine into 2D Play links.
        // V3: post-processing (bloom, GTAO) and its shaders load lazily with ./post, so they stay
        // out of the title-critical engine chunk (they were ~10 kB gzip of it); so do the GLTF loader and
        // meshopt decoder (src/game/render/gltf_loader.ts, ~21 kB).
        // V9: what Home needs before it can paint comes in few files, because each one can cost a round trip: the crumbs (under
        // 1 kB each) that several pages share, and the two searches.
        codeSplitting: { groups: [
          { name: 'three', test: /node_modules[\/]three[\/](?!examples[\/]jsm[\/](?:postprocessing[\/]|shaders[\/]|loaders[\/]GLTFLoader|libs[\/]meshopt))(?!.*fflate\.module\.js$)/ },
          { name: 'shared', test: /lab_web[\/](?:site\.config\.ts|src[\/](?:drive[\/]start|play[\/]phone|home[\/]useSeen|bundle[\/](?:gzip|sha256))\.ts)$/ },
          { name: 'search_race', test: /lab_web[\/]src[\/]design[\/](?:SearchRace\.tsx|search_race\.ts)$/ },
        ] },
      },
    },
  },
  worker: {
    format: 'es',
  },
  test: {
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    environment: 'node',
    testTimeout: 60_000,
  },
});
