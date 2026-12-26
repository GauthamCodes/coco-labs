// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Static checks on a production build (`dist/`), for CI and for 1D-8.
 *
 *   node tools/check_dist.mjs [--base /coco-labs/] [--expect-hash HEX] [--dist DIR]
 *
 * 1. Every src/href in dist/index.html is under the base path (or data:).
 * 2. The CSP names exactly the pinned Pyodide CDN directory.
 * 3. No external URL appears in any built file except the pinned Pyodide
 *    directory, and a short, justified list of strings that are never
 *    fetched (XML namespace identifiers, React's error-page link text).
 * 4. Prints a sha256 over the whole tree (sorted paths + bytes), so two
 *    builds can be compared (`--expect-hash`).
 * The site's own text (catalog, bundles) is checked too: it names no URL.
 */

import { createHash } from 'node:crypto';
import { imageFor } from './build_public_pages.mjs';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const here = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const dist = resolve(opt('--dist') ?? join(here, 'dist'));

const siteConfig = readFileSync(join(here, 'site.config.ts'), 'utf-8');
const base = opt('--base') ?? process.env.LAB_BASE ??
  siteConfig.match(/DEFAULT_BASE = '([^']+)'/)[1];
const version = siteConfig.match(/PYODIDE_VERSION = '([^']+)'/)[1];
const pyodide = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`;

/** URL-shaped strings that are identifiers, not requests. */
const NOT_FETCHED = [
  // G2.5: comment lines inside ROS 2's own message definitions (builtin_interfaces/Time,
  // geometry_msgs/TransformStamped), which the rosbag2 export writes byte for byte as each
  // schema's text (src/ros/msgdefs.json, from ROS 2 Jazzy); text in a saved file, never requested
  /^https:\/\/design\.ros2\.org\/articles\/clock_and_time\.html$/,
  /^https:\/\/docs\.ros\.org\/en\/rolling\/p\/tf2\/$/,
  /^http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1998\/Math\/MathML|XML\/1998\/namespace|1999\/xhtml)$/,
  /^https:\/\/react\.dev\/errors\/$/, // React builds an error message with this link text
  /^http:\/\/www\.apache\.org\/licenses\/LICENSE-2\.0$/, // the licence header of the embedded recompute.py
  // two of our documents that a visitor may open: the Docker quickstart, and the bridge for their own robot. Navigation,
  // not a request the page makes.
  /^https:\/\/github\.com\/GauthamCodes\/coco-labs\/blob\/main\/docs\/(DOCKER|v4\/ROS2)\.md$/,
  // M2.8: the prefix of Learn's evidence hyperlinks (a claim's committed
  // file); followed by a visitor, never requested by the page
  /^https:\/\/github\.com\/GauthamCodes\/coco-labs\/blob\/main\/$/,
  // M1.6: three.js 0.186.0 keeps a citation of a graphics paper (JCGT) in a
  // shader-chunk string; it is text, never requested.
  /^https:\/\/jcgt\.org\/published\/0007\/04\/01\/$/,
  // R1.6: the Datasets tab's "Open in Colab" hyperlink, built from the repository's URL (the
  // minified template text); followed by a visitor, never requested by the page
  /^https:\/\/colab\.research\.google\.com\/github\/\$\{/,
  // R2.2: the user-code worker's lockdown probe proves a dynamic import() of a remote module is
  // blocked (the CSP refuses it); .invalid never resolves (RFC 2606)
  /^https:\/\/example\.invalid\/x\.mjs$/,
  // V9: the author's own page, a link in the footer (Gautham, 2026-12-24); followed by a visitor, never requested
  /^https:\/\/gauthamcodes\.github\.io\/$/,
  // V7.2: "Run real ROS 2 in a free GitHub Codespace": hyperlinks a visitor follows (create a Codespace from this
  // repository, manage or stop it, GitHub's billing docs); navigation, never requested by the page
  /^https:\/\/codespaces\.new\/\$\{/,
  /^https:\/\/github\.com\/codespaces$/,
  // V8.4: the guide's "How did it go?" link (a link the visitor opens, never fetched)
  /^https:\/\/github\.com\/GauthamCodes\/coco-labs\/issues\/new\?template=first-visit\.yml$/,
  /^https:\/\/github\.com\/settings\/codespaces$/,
  /^https:\/\/docs\.github\.com\/en\/[\w/-]+(#[\w-]+)?$/,
  // V9: the licences of what the site is made with, links on the page of licences
  /^https:\/\/github\.com\/(pyodide\/pyodide\/blob\/main|mrdoob\/three\.js\/blob\/dev|facebook\/react\/blob\/main)\/LICENSE$/,
];

// Local licence texts contain credit URLs; they never trigger a network request.
const LICENCE_CREDITS = [
  /^https?:\/\/scripts\.sil\.org\/OFL$/,
  /^https?:\/\/openfontlicense\.org\/?$/,
  /^https:\/\/github\.com\/jpt\/barlow(\/.*)?$/,
  // V6.3: urdf-loader's credit line and the Apache-2.0 text it is licensed under (text in a licence file, never fetched)
  /^https:\/\/github\.com\/gkjohnson\/urdf-loaders$/,
  /^http:\/\/www\.apache\.org\/licenses\/(LICENSE-2\.0)?$/,
];
const failures = [];
const walk = (d) => readdirSync(d).sort().flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(dist);

const publicPages = JSON.parse(readFileSync(join(here, 'public_pages.json'), 'utf8'));
const publicBase = siteConfig.match(/DEFAULT_BASE = '([^']+)'/)[1];
const publicOrigin = 'https://gauthamcodes.github.io';
const publicMetadata = new Set(publicPages.flatMap(page => [
  publicOrigin + publicBase + (page.path ? page.path + '/' : ''),
  publicOrigin + publicBase + 'social/' + imageFor(page),
]));
// 1 + 2: index.html
const html = readFileSync(join(dist, 'index.html'), 'utf-8');
for (const m of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
  if (!(m[1].startsWith(base) || m[1].startsWith('data:') || (m[0].startsWith(' href=') && publicMetadata.has(m[1])))) failures.push(`index.html: ${m[1]} is not under ${base}`);
}
const csp = html.match(/Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? '';
if (!csp.includes(`script-src 'self' 'wasm-unsafe-eval' ${pyodide};`)) failures.push(`CSP does not pin ${pyodide}: ${csp}`);
// Phase 2 Part C: a configured remote session adds exactly its own host,
// as wss: (the socket) and https: (the /healthz probe). Unset: neither.
const remoteWs = siteConfig.match(/LIVE_REMOTE[^=]*= \{ ws: '(wss:\/\/[^/']+)[^']*' \}/)?.[1] ?? null;
if (!remoteWs && !/LIVE_REMOTE[^=]*= null;/.test(siteConfig)) failures.push('LIVE_REMOTE is neither null nor { ws: \'wss://...\' }');
const remoteHttps = remoteWs ? remoteWs.replace(/^wss:/, 'https:') : null;
// V6.5: the hosted session broker adds exactly its own host, as https: (the API) and wss: (the proxied
// sockets). Unset (null): neither.
const hostedHttps = siteConfig.match(/HOSTED_DEPLOYED[^=]*= \{ base: '(https:\/\/[^/']+)' \};/)?.[1] ?? null;
if (!hostedHttps && !/HOSTED_DEPLOYED[^=]*= null;/.test(siteConfig)) failures.push('HOSTED_DEPLOYED is neither null nor { base: \'https://host\' }');
const hostedWss = hostedHttps ? hostedHttps.replace(/^https:/, 'wss:') : null;
// V7.2: a visitor's own Codespace's forwarded ports: exactly wss://*.<CODESPACES.domain>, sockets only (no https)
const csDomain = siteConfig.match(/CODESPACES = \{ repo: '[^']+', domain: '([a-z0-9.-]+)' \}/)?.[1] ?? null;
if (!csDomain) failures.push("site.config's CODESPACES is not { repo: '...', domain: '...' }");
const csWss = csDomain ? `wss://*.${csDomain}` : null;
// M0 fix A.2: the Live tab asks a LOCAL stack's /healthz before opening its
// socket, so LIVE_CONNECT_SRC_LOCAL may name loopback http: origins -- only
// loopback, and only exactly those listed there.
const liveListed = [...(siteConfig.match(/LIVE_CONNECT_SRC[^=]*= \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)]
  .map((m) => m[1]);
const localHttp = liveListed.filter((o) => o.startsWith('http'));
for (const o of localHttp) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\*$/.test(o)) failures.push(`LIVE_CONNECT_SRC_LOCAL names a non-loopback http origin: ${o}`);
  if (!csp.split(/[\s;]+/).includes(o)) failures.push(`CSP lacks the local probe origin ${o}`);
}
if ((csp.match(/https?:\/\//g) ?? []).length !== 2 + (remoteHttps ? 1 : 0) + (hostedHttps ? 1 : 0) + localHttp.length) failures.push(`CSP names another origin: ${csp}`);
if (hostedHttps && !csp.split(/[\s;]+/).includes(hostedHttps)) failures.push(`CSP lacks the hosted broker origin ${hostedHttps}`);
if (remoteHttps && !csp.includes(` ${remoteHttps}`)) failures.push(`CSP lacks the remote probe origin ${remoteHttps}`);

// 5 (Phase 2): the Live tab may open WebSockets ONLY to LIVE_CONNECT_SRC
const live = liveListed.filter((o) => /^wss?:/.test(o)).concat(remoteWs ? [remoteWs] : [], hostedWss ? [hostedWss] : [], csWss ? [csWss] : []).sort();
const wsInCsp = (csp.match(/wss?:\/\/[^\s;]+/g) ?? []).sort();
if (!live.length || JSON.stringify(wsInCsp) !== JSON.stringify(live)) {
  failures.push(`CSP WebSocket origins ${JSON.stringify(wsInCsp)} != LIVE_CONNECT_SRC ${JSON.stringify(live)}`);
}

// 6 (Phase 2): the Live tab ships coco_web's own frame decoder, byte for byte
const frameSrc = readFileSync(join(here, '..', 'coco_web', 'web', 'frame.js'));
let frameDist = null;
try { frameDist = readFileSync(join(dist, 'coco', 'frame.js')); } catch { /* reported below */ }
if (!frameDist) failures.push('dist/coco/frame.js is missing');
else if (!frameDist.equals(frameSrc)) failures.push('dist/coco/frame.js differs from coco_web/web/frame.js');

// 3: external URLs anywhere in the build
// R3 Part A: a leaderboard entry's `paper` is a hyperlink the page shows (rel="noopener"), never
// fetched; it is allowed only in the leaderboard file, and only as some entry's `paper` value
const boardFile = join(dist, 'generated', 'r2', 'leaderboard.json');
// The unchanged Studio starter is serialized from the same ROS 2 exporter as
// the sandbox. These schema identifiers and the generated README link live in
// the downloaded package. Studio fetches only the local JSON asset.
const starterFile = join(dist, 'generated', 'studio-starter.json');
const starterMetadata = new Set([
  'http://download.ros.org/schema/package_format3.xsd',
  'http://www.w3.org/2001/XMLSchema',
  'https://github.com/GauthamCodes/coco-labs',
]);
const papers = new Set();
try {
  for (const rows of Object.values(JSON.parse(readFileSync(boardFile, 'utf-8')).boards ?? {})) {
    for (const r of rows) if (typeof r?.entry?.paper === 'string') papers.add(r.entry.paper);
  }
} catch { /* no leaderboard in this build */ }
const found = new Map();
const isPage = (f) => /\/(index|404)\.html$/.test(f);   // V9: 404.html is the app as well, for an address that leads nowhere
for (const f of files) {
  if (!/\.(html|js|css|json|txt|map)$/.test(f)) continue;
  const text = readFileSync(f, 'utf-8');
  for (const m of text.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) {
    const url = m[0];
    const ok = url.startsWith(pyodide) || (url === pyodide.slice(0, -1)) ||
      NOT_FETCHED.some((re) => re.test(url)) || (f.includes('/licenses/') && LICENCE_CREDITS.some((re) => re.test(url))) || url.startsWith('https://cdn.jsdelivr.net/pyodide/v${') ||
      // R3.7: About's "Cite" BibTeX names the project's own site (citation text in a <pre>, copied
      // by a visitor, never requested): its origin, joined to the base path at run time; About only
      (/\/About-[\w-]+\.js$/.test(f) && /^https:\/\/gauthamcodes\.github\.io(\$\{\w+\})?$/.test(url)) ||
      // the configured remote session's probe origin, named in the CSP
      (isPage(f) && publicMetadata.has(url)) ||
      (remoteHttps !== null && isPage(f) && url.replace(/;$/, '') === remoteHttps) ||
      // V6.5: the hosted broker's origin, in the CSP and as site.config's HOSTED_DEPLOYED base
      (hostedHttps !== null && (isPage(f) || /site\.config-[\w-]+\.js$/.test(f)) && url.replace(/;$/, '') === hostedHttps) ||
      // a local stack's /healthz origin, named in the CSP (checked above)
      (isPage(f) && localHttp.includes(url.replace(/;$/, ''))) ||
      // R1.6: the Datasets tab's hyperlinks to each dataset's committed files; followed by a
      // visitor, never requested by the page (only in that one generated file)
      (f.endsWith(join('generated', 'r1', 'datasets.json')) && /^https:\/\/github\.com\/GauthamCodes\/coco-labs\/blob\/main\/[\w./-]+$/.test(url)) ||
      (f === boardFile && papers.has(url)) ||
      (f === starterFile && starterMetadata.has(url));
    const key = `${relative(dist, f)}: ${url}`;
    found.set(key, ok);
    if (!ok) failures.push(`external URL ${key}`);
  }
}
// M2.10: v1 Lab 1's recompute worker (pyodide.worker-*.js) went with the v1
// lab views; it lives on in the frozen build at v1/ (docs/v2/adr/0003). The
// pinned CDN URL must still be in the page bundle (the Arena's ?pyodide=cdn).
// M1.5: the page is code-split (main.tsx loads the v1 App or the Arena), so
// the pinned URL lives in an app chunk, not necessarily in index-*.js.
const pageJs = files.filter((f) => /assets\/[^/]+\.js$/.test(f) && !/\.worker-/.test(f))
  .map((f) => readFileSync(f, 'utf-8')).join('');
if (!pageJs.includes(pyodide)) failures.push(`the page bundle does not contain the pinned ${pyodide}`);
// M1.5: the Arena runs on the SELF-HOSTED Pyodide copy, which must be here
for (const f of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'pyodide-lock.json', 'python_stdlib.zip']) {
  if (!files.some((p) => p.endsWith(`generated/pyodide/${f}`))) failures.push(`self-hosted Pyodide lacks ${f}`);
}
if (!files.some((f) => /arena\.worker-.*\.js$/.test(f))) failures.push('no arena worker chunk in dist');
// M5.3: modes are lazy boundaries, and the engine has one content-hashed cache key.
const appAssets = files.filter((f) => /assets\/[^/]+\.js$/.test(f) && !f.includes('/v1/'));
if (appAssets.filter((f) => /\/three-[\w-]+\.js$/.test(f)).length !== 1) {
  failures.push('expected one content-hashed Three.js engine chunk');
}
// every place is a part of its own, loaded when it is opened
for (const page of ['GameApp', 'Contents', 'Chapter', 'UrdfStudio', 'WorkbenchApp', 'ArenaApp', 'Recordings', 'CompareWorkspace', 'InsideRos2', 'OwnRobot']) {
  if (!appAssets.some((f) => new RegExp('/' + page + '-[\\w-]+\\.js$').test(f))) failures.push(`missing lazy ${page} chunk`);
}

// M5.11: the title app (including its worker) must fit 350 kB gzip.
// Interpreter glue warms separately; report that additional payload explicitly.
// V10: so does the drive that Home gets ready while somebody reads (game/stage.ts and the engine): a still picture is painted first.
/** Add a chunk and everything it imports before it can run. */
function withImports(file, scripts) {
  if (scripts.has(file)) return;
  scripts.add(file);
  const source = readFileSync(file, 'utf8');
  const imports = /\b(?:import|export)\s*(?:\{[^}]*\}|\*\s*(?:as\s+\w+)?|[\w$]+(?:\s*,\s*\{[^}]*\})?)?\s*(?:from\s*)?["'](\.[^"']+\.js)["']/g;
  for (const match of source.matchAll(imports)) withImports(resolve(dirname(file), match[1]), scripts);
}
/** Every chunk is named here: one that is renamed or folded into another must fail, not leave the sum smaller. */
function chunk(name, scripts) {
  const found = appAssets.filter((file) => new RegExp(`/${name}-[\\w-]+\\.js$`).test(file));
  if (!found.length) failures.push(`the build has no ${name} chunk: the title app cannot be measured`);
  for (const file of found) withImports(file, scripts);
}
const gzipBytes = (scripts) => [...scripts].reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0);
const titleScripts = new Set();
for (const name of ['index', 'Home', 'arena\\.worker']) chunk(name, titleScripts);
const titleGzipBytes = gzipBytes(titleScripts);
const with3d = new Set(titleScripts);
chunk('stage', with3d);
const interpreterJavaScriptGzipBytes = ['pyodide.mjs', 'pyodide.asm.mjs'].reduce((sum, name) => sum + gzipSync(readFileSync(join(dist, 'generated/pyodide', name))).length, 0);
if (!titleScripts.size || titleGzipBytes > 350000) failures.push(`title app JavaScript ${titleGzipBytes} gzip bytes exceeds 350000`);

// V10 (Gautham, 2026-12-25): a world's baked light, at most 500 KB
for (const world of ['depot', 'proving']) {
  const light = files.filter((f) => new RegExp(`/light/${world}\\.[\\w.]+$`).test(f)), bytes = light.reduce((sum, f) => sum + statSync(f).size, 0);
  if (!light.length || bytes > 500000) failures.push(`the light of ${world}: ${light.length} files, ${bytes} bytes, at most 500000`);
}

// No cookie, no session storage, no IndexedDB. ONE localStorage write is allowed:
// the preferences module's (lab_web/src/prefs.ts; M4.5 generalised M3.5's personal
// bests into it), alone, in the chunk that holds its key prefixes.
const js = files.filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(f, 'utf-8')]);
if (js.some(([, s]) => /document\.cookie\s*=|sessionStorage\.setItem|indexedDB\.open/.test(s))) {
  failures.push('the build writes a cookie or browser storage');
}
const writes = js.flatMap(([f, s]) => (s.match(/localStorage\.setItem/g) ?? []).map(() => [f, s]));
if (writes.length > 1 || (writes.length === 1 && !(writes[0][1].includes('coco.play.best.v1.') && writes[0][1].includes('coco.prefs.v1.')))) {
  failures.push(`the build writes localStorage other than the preferences module's (${writes.length} writes)`);
}

// 4: tree hash
const h = createHash('sha256');
for (const f of files) {
  h.update(relative(dist, f) + '\0');
  h.update(readFileSync(f));
  h.update('\0');
}
const tree = h.digest('hex');
const expect = opt('--expect-hash');
if (expect && expect !== tree) failures.push(`dist tree ${tree} != expected ${expect}`);

console.log(JSON.stringify({
  base, pyodide, title_app_gzip_bytes: titleGzipBytes, background_interpreter_js_gzip_bytes: interpreterJavaScriptGzipBytes, background_drive_js_gzip_bytes: gzipBytes(with3d) - titleGzipBytes, title_app_scripts: [...titleScripts].map(file => relative(dist, file)).sort(), files: files.length, bytes: files.reduce((s, f) => s + statSync(f).size, 0),
  urls: Object.fromEntries(found), tree_sha256: tree, failures,
}, null, 1));
process.exit(failures.length ? 1 : 0);
