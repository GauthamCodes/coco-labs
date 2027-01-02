// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Pin provenance and bytes for the self-hosted typefaces, and for the libraries whose licences the site carries. */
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
  '@lezer/lr', '@lezer/python', '@lezer/xml', '@marijn/find-cluster-break', 'crelt', 'style-mod', 'w3c-keyname'];
/** v8.0.1: every other package that goes into the site. The minifier drops their notices, so one file carries the texts (a test holds it to package-lock.json). */
export const LIBRARIES = ['react', 'react-dom', 'scheduler', 'three', '@mcap/core', '@foxglove/crc', 'heap-js', 'fzstd', 'yaml', '@bufbuild/protobuf', 'tslib'];
/** Two that three.js carries inside it, by their own first lines. */
const INSIDE_THREE = [['fflate', 'examples/jsm/libs/fflate.module.js', /version (\S+)/, 'Copyright (c) Arjun Barrett'],
  ['meshoptimizer decoder', 'examples/jsm/libs/meshopt_decoder.module.js', /Built from meshoptimizer (\S+)/, 'Copyright (C) 2016-2026, by Arseny Kapoulkine']];
export function libraries() {
  const lock = JSON.parse(readFileSync(join(web, 'package-lock.json'))), at = (...p) => join(web, 'node_modules', ...p), text = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();
  const packages = LIBRARIES.map((name) => ({ package: name, version: JSON.parse(readFileSync(at(name, 'package.json'))).version, licence: lock.packages['node_modules/' + name].license.replace(/[()]/g, ''), npm_integrity: lock.packages['node_modules/' + name].integrity }));
  const own = (name) => readdirSync(at(name)).find((f) => /^licen[cs]e/i.test(f));
  const texts = packages.map(({ package: name, version, licence }) => {
    if (own(name)) return `${name} ${version} (${licence})\n\n${text(at(name, own(name)))}`;
    // protobuf-es ships no LICENSE file: Google's notice stands in one of its files, the Apache licence is this repository's too
    if (name !== '@bufbuild/protobuf') throw new Error('No licence text: ' + name);
    const google = readFileSync(at(name, 'dist/esm/wire/varint.js'), 'utf8').split('\n').filter((l, i, all) => all.slice(0, i + 1).every((k) => k.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
    if (!google.startsWith('Copyright 2008 Google Inc.')) throw new Error('protobuf-es: Google’s notice not found');
    return `${name} ${version} (${licence})\n\nCopyright 2021-2026 Buf Technologies, Inc. Licensed under the Apache License, Version 2.0; its text follows.\nReading and writing of varints:\n\n${google.trim()}\n\n${text(join(repo, 'LICENSE'))}`;
  });
  const mit = text(at('fzstd', 'LICENSE')).split('\n').slice(4).join('\n');
  if (!mit.startsWith('Permission is hereby granted, free of charge')) throw new Error('No MIT text');
  for (const [name, file, version, notice] of INSIDE_THREE) {
    const said = readFileSync(at('three', file), 'utf8').slice(0, 1200), v = version.exec(said);
    if (!v || !/MIT/.test(said)) throw new Error('Expected an MIT notice: ' + name);
    texts.push(`${name} ${v[1]}, inside three (MIT)\n\nMIT License\n\n${notice}\n\n${mit}`);
  }
  return { packages, licence: texts.join('\n\n----------------------------------------\n\n') + '\n' };
}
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
/** The faces the site ships, where a package holds more of them: the @font-face rules in src/design/design.css. */
const SHIPPED = {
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
  // the only three typefaces of the site (V9)
  for (const [name, family, role] of [['@fontsource/barlow', 'barlow', 'text (V9)'], ['@fontsource/barlow-condensed', 'barlow-condensed', 'wordmark, signs and large numerals (V9)'],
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
  // v8.0.1: the rest of what is in the build
  const libs = libraries(), libsDigest = createHash('sha256');
  for (const p of libs.packages) libsDigest.update(`${p.package}@${p.version}\0${p.npm_integrity}\0`);
  assets.push({ name: 'Libraries', kind: 'libraries', role: 'pages, 3D, recordings and descriptions of experiments',
    version: libs.packages.map((p) => `${p.package}@${p.version}`).join(', '), licence: 'MIT, ISC, BSD-3-Clause, Apache-2.0, 0BSD', source: 'lab_web/package-lock.json',
    packages: libs.packages, checksum_method: 'sha256 of package@version and npm integrity, NUL-separated, package by package', checksum_label: `${libs.packages.length} packages, by their npm checksums`,
    sha256: libsDigest.digest('hex'), licence_path: 'lab_web/public/licenses/libraries.txt', licence_sha256: sha(libs.licence) });
  assets.push({name:'COCO Lab app icon',kind:'original icon',role:'browser tab and installable app',version:'2.0',licence:'Apache-2.0',source:'lab_web/public/icons/coco.svg (original repository artwork; tools/v9/render_icons.mjs)',files:['coco.svg','favicon.svg','coco-192.png','coco-512.png'].map(name=>{const b=readFileSync(join(web,'public/icons',name));return {path:'lab_web/public/icons/'+name,bytes:b.length,sha256:sha(b)}}),licence_path:'LICENSE',licence_sha256:sha(readFileSync(join(repo,'LICENSE')))});
  return { schema: 'lab_web.design_assets', version: '1.0', hosting: 'local Vite content-hashed font assets; no font CDN or third-party script', assets };
}
export function designAssetDoc() {
  const manifest = JSON.parse(readFileSync(output));
  return ['## Fonts and icons', '', 'Source of full checksums: [DESIGN_ASSETS.json](DESIGN_ASSETS.json). Packages are pinned in lab_web/package-lock.json; licences are self-hosted under public/licenses/.', '',
    '| Asset | Role | Version | Licence | Source |', '| --- | --- | --- | --- | --- |',
    ...manifest.assets.map((asset) => `| ${asset.name} | ${asset.role ?? asset.kind} | ${asset.version} | ${asset.licence} | ${asset.source} |`), '',
    ...manifest.assets.flatMap((asset) => [`**${asset.name}**`, '', ...(asset.files ?? [{ path: asset.checksum_label, sha256: asset.sha256 }]).map((file) => `- ${file.path}: \`${file.sha256}\``), `- Licence checksum: \`${asset.licence_sha256}\``, ''])].join('\n');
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
    writeFileSync(join(web, 'public/licenses/libraries.txt'), libraries().licence);
  }
  console.log('Verified licence/source/checksums: ' + manifest.assets.map((asset) => asset.name).join(', '));
}
