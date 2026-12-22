// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Pin provenance and bytes for the self-hosted typefaces and one icon set. */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const web = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repo = join(web, '..');
const output = join(repo, 'docs/v2/DESIGN_ASSETS.json');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const walk = (path) => readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap((entry) => entry.isDirectory() ? walk(join(path, entry.name)) : [join(path, entry.name)]);
/** R2.2: CodeMirror 6 as shipped (lab_web/src/studio/editor.ts imports these; the rest come with them).
 *  V6.3: the URDF Studio's XML editor adds @codemirror/lang-xml and @lezer/xml (lab_web/src/urdf/xmlEditor.ts). */
export const CODEMIRROR = ['@codemirror/autocomplete', '@codemirror/commands', '@codemirror/lang-python', '@codemirror/lang-xml', '@codemirror/language',
  '@codemirror/lint', '@codemirror/state', '@codemirror/streamparser', '@codemirror/view', '@lezer/common', '@lezer/highlight',
  '@lezer/lr', '@lezer/python', '@lezer/xml', 'crelt', 'style-mod', 'w3c-keyname'];
/** V6.3: urdf-loader (Apache-2.0, declared in its package.json; the package ships no LICENSE file). */
export function urdfLoaderLicence() {
  const pkg = JSON.parse(readFileSync(join(web, 'node_modules/urdf-loader/package.json')));
  if (pkg.license !== 'Apache-2.0') throw new Error('Expected Apache-2.0 urdf-loader');
  // the copyright notice exactly as the package's README states it (Apache-2.0 requires keeping it)
  const readme = readFileSync(join(web, 'node_modules/urdf-loader/README.md'), 'utf8');
  const notice = readme.slice(readme.indexOf('Copyright ©'), readme.indexOf('written permission.') + 'written permission.'.length);
  if (!notice.startsWith('Copyright ©')) throw new Error('urdf-loader README notice not found');
  return `urdf-loader ${pkg.version} (https://github.com/gkjohnson/urdf-loaders)\n` +
    'Licensed under the Apache License, Version 2.0, as declared in its package.json and README (the npm package ships no LICENSE file).\n\n' +
    notice + '\n\nThe full licence text follows.\n\n----------------------------------------\n\n' + readFileSync(join(repo, 'LICENSE'), 'utf8');
}
/** The faces the site ships, where a package holds more of them. V9's six are the @font-face rules in src/design/design.css. */
const SHIPPED = {
  'chakra-petch': /^chakra-petch-latin-(500|700)-normal\.woff2$/, inter: /^inter-latin(-ext)?-wght-normal\.woff2$/,
  barlow: /^barlow-latin-(400|500|600)-normal\.woff2$/, 'barlow-condensed': /^barlow-condensed-latin-600-normal\.woff2$/,
  'ibm-plex-mono': /^ibm-plex-mono-latin-(400|500)-normal\.woff2$/,
};
/** A font's own LICENSE must say SIL OFL 1.1 (package.json only claims it). Its first line repeats one notice per file: keep each notice once. */
function oflCopyright(name, licence) {
  if (!/licensed under the SIL Open Font License, Version 1\.1\./.test(licence) || !/^SIL OPEN FONT LICENSE Version 1\.1 /m.test(licence)) throw new Error('LICENSE is not SIL OFL 1.1: ' + name);
  const notices = [...new Set(licence.split('\n')[0].split(/ \S+\.ttf: /))];
  if (!notices.every((notice) => /^Copyright \d{4} \S/.test(notice))) throw new Error('LICENSE has no copyright line: ' + name);
  return notices.join('\n');
}
/** Each package's version, licence and npm integrity, and one licence file holding every LICENSE. */
export function codemirror() {
  const lock = JSON.parse(readFileSync(join(web, 'package-lock.json')));
  const packages = [];
  const texts = [];
  for (const name of CODEMIRROR) {
    const root = join(web, 'node_modules', name);
    const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
    if (pkg.license !== 'MIT') throw new Error('Expected an MIT package: ' + name);
    packages.push({ package: name, version: pkg.version, licence: pkg.license, npm_integrity: lock.packages['node_modules/' + name].integrity });
    texts.push(`${name} ${pkg.version} (MIT)\n\n${readFileSync(join(root, 'LICENSE'), 'utf8').trim()}\n`);
  }
  return { packages, licence: texts.join('\n----------------------------------------\n\n') };
}
export function designManifest() {
  const lock = JSON.parse(readFileSync(join(web, 'package-lock.json')));
  const assets = [];
  // G1.1: Chakra Petch (game display face) and Inter (small text), both OFL, self-hosted
  // V9.1: Barlow, Barlow Condensed and IBM Plex Mono, the only three V9.2 keeps
  for (const [name, family, role] of [['@fontsource-variable/outfit', 'outfit', 'display'], ['@fontsource-variable/manrope', 'manrope', 'UI'],
    ['@fontsource/chakra-petch', 'chakra-petch', 'game display (G1)'], ['@fontsource-variable/inter', 'inter', 'game UI (G1)'],
    ['@fontsource/barlow', 'barlow', 'text (V9)'], ['@fontsource/barlow-condensed', 'barlow-condensed', 'wordmark, signs and large numerals (V9)'],
    ['@fontsource/ibm-plex-mono', 'ibm-plex-mono', 'code, topics and measured values (V9)']]) {
    const root = join(web, 'node_modules', name);
    const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
    const meta = JSON.parse(readFileSync(join(root, 'metadata.json')));
    if (pkg.license !== 'OFL-1.1' || meta.license.type !== 'OFL-1.1') throw new Error('Expected OFL font: ' + name);
    const fontFiles = readdirSync(join(root, 'files')).filter((file) => file.endsWith('.woff2') && (SHIPPED[family]?.test(file) ?? true)).sort();
    const files = fontFiles.map((file) => { const path = join(root, 'files', file); const bytes = readFileSync(path); return { path: relative(repo, path), bytes: bytes.length, sha256: sha(bytes) }; });
    const licence = readFileSync(join(root, 'LICENSE'));
    assets.push({ name: meta.family, kind: 'font', role, package: name, version: pkg.version,
      licence: pkg.license, attribution: meta.license.attribution, copyright: oflCopyright(name, licence.toString('utf8')), source: 'https://fontsource.org/fonts/' + family,
      npm_integrity: lock.packages['node_modules/' + name].integrity, files,
      licence_path: 'lab_web/public/licenses/' + family + '.txt', licence_sha256: sha(licence) });
  }
  const root = join(web, 'node_modules/lucide-react');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
  if (pkg.license !== 'ISC') throw new Error('Expected permissive Lucide licence');
  const sources = walk(join(root, 'dist/esm')).filter((path) => /\.(js|mjs)$/.test(path)).sort();
  if (!sources.length) throw new Error('No distributed icon modules to checksum');
  const digest = createHash('sha256');
  for (const path of sources) { digest.update(relative(root, path) + '\0'); digest.update(readFileSync(path)); digest.update('\0'); }
  assets.push({ name: 'Lucide', kind: 'icon set', package: pkg.name, version: pkg.version, licence: 'ISC (retained Feather MIT notice included)',
    source: 'https://lucide.dev', npm_integrity: lock.packages['node_modules/lucide-react'].integrity,
    checksum_method: 'sha256 of sorted ESM JavaScript paths and bytes, NUL-separated', sha256: digest.digest('hex'), source_files: sources.length,
    licence_path: 'lab_web/public/licenses/lucide.txt', licence_sha256: sha(readFileSync(join(root, 'LICENSE'))) });
  // R2.2: the Algorithm Studio's code editor -- CodeMirror 6 and every package it pulls in, all MIT
  const cm = codemirror();
  const cmDigest = createHash('sha256');
  let cmFiles = 0;
  for (const name of CODEMIRROR) {
    const r = join(web, 'node_modules', name);
    for (const path of walk(r).filter((f) => !relative(r, f).includes('node_modules') && /\.(js|cjs|mjs)$/.test(f))) {
      cmDigest.update(relative(web, path) + '\0'); cmDigest.update(readFileSync(path)); cmDigest.update('\0'); cmFiles += 1;
    }
  }
  assets.push({ name: 'CodeMirror 6', kind: 'code editor', role: 'Algorithm Studio editor (R2)',
    version: cm.packages.map((p) => `${p.package}@${p.version}`).join(', '), licence: 'MIT', source: 'https://codemirror.net',
    packages: cm.packages, checksum_method: 'sha256 of sorted shipped JavaScript paths (from lab_web) and bytes, NUL-separated, package by package',
    checksum_label: `complete distributed CodeMirror 6 JavaScript (${CODEMIRROR.length} packages)`, sha256: cmDigest.digest('hex'), source_files: cmFiles,
    licence_path: 'lab_web/public/licenses/codemirror.txt', licence_sha256: sha(cm.licence) });
  // V6.3: the URDF Studio's 3D builder
  {
    const r = join(web, 'node_modules/urdf-loader');
    const pkg = JSON.parse(readFileSync(join(r, 'package.json')));
    const files = walk(join(r, 'src')).filter((f) => /\.js$/.test(f));
    const d = createHash('sha256');
    for (const path of files) { d.update(relative(web, path) + '\0'); d.update(readFileSync(path)); d.update('\0'); }
    assets.push({ name: 'urdf-loader', kind: 'library', role: 'URDF Studio: builds the 3D robot from URDF (V6.3)', npm_package: 'urdf-loader', version: pkg.version,
      licence: pkg.license, source: 'https://github.com/gkjohnson/urdf-loaders', npm_integrity: lock.packages['node_modules/urdf-loader'].integrity,
      checksum_method: 'sha256 of sorted src/*.js paths (from lab_web) and bytes, NUL-separated', checksum_label: 'urdf-loader src JavaScript', sha256: d.digest('hex'), source_files: files.length,
      licence_path: 'lab_web/public/licenses/urdf-loader.txt', licence_sha256: sha(urdfLoaderLicence()) });
  }
  assets.push({name:'COCO Lab app icon',kind:'original icon',role:'installable app',version:'1.0',licence:'Apache-2.0',source:'lab_web/public/icons/coco.svg (original repository artwork)',files:['coco.svg','coco-192.png','coco-512.png'].map(name=>{const b=readFileSync(join(web,'public/icons',name));return {path:'lab_web/public/icons/'+name,bytes:b.length,sha256:sha(b)}}),licence_path:'LICENSE',licence_sha256:sha(readFileSync(join(repo,'LICENSE')))});
  return { schema: 'lab_web.design_assets', version: '1.0', hosting: 'local Vite content-hashed font assets; no font CDN or third-party script', assets };
}
export function designAssetDoc() {
  const manifest = JSON.parse(readFileSync(output));
  return ['## Fonts and icons', '', 'Source of full checksums: [DESIGN_ASSETS.json](DESIGN_ASSETS.json). Packages are pinned in lab_web/package-lock.json; licences are self-hosted under public/licenses/.', '',
    '| Asset | Role | Version | Licence | Source |', '| --- | --- | --- | --- | --- |',
    ...manifest.assets.map((asset) => `| ${asset.name} | ${asset.role ?? asset.kind} | ${asset.version} | ${asset.licence} | ${asset.source} |`), '',
    ...manifest.assets.flatMap((asset) => [`**${asset.name}**`, '', ...(asset.files ?? [{ path: asset.checksum_label ?? 'complete distributed Lucide ESM tree', sha256: asset.sha256 }]).map((file) => `- ${file.path}: \`${file.sha256}\``), `- Licence checksum: \`${asset.licence_sha256}\``, ''])].join('\n');
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const manifest = designManifest();
  const text = JSON.stringify(manifest, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8') !== text) throw new Error('DESIGN_ASSETS.json is not current');
    for (const asset of manifest.assets) if (sha(readFileSync(join(repo, asset.licence_path))) !== asset.licence_sha256) throw new Error('Licence mismatch: ' + asset.name);
  } else {
    mkdirSync(join(web, 'public/licenses'), { recursive: true });
    writeFileSync(output, text);
    for (const asset of manifest.assets) if(asset.package) writeFileSync(join(repo, asset.licence_path), readFileSync(join(web, 'node_modules', asset.package, 'LICENSE')));
    writeFileSync(join(web, 'public/licenses/codemirror.txt'), codemirror().licence);
    writeFileSync(join(web, 'public/licenses/urdf-loader.txt'), urdfLoaderLicence());
  }
  console.log('Verified licence/source/checksums: ' + manifest.assets.map((asset) => asset.name).join(', '));
}
