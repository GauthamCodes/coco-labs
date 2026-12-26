// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: serves a built site as GitHub Pages does: HTTP/2, gzip, ten minutes of caching, its own 404 page. With --lan a phone on the same
 * Wi-Fi can open it: the model needs a secure address, so this one has a certificate that it makes itself, and the phone asks once whether
 * to go on. Nothing leaves the network.
 *
 *   node tools/v10/serve.mjs DIR [--port 4443] [--lan]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import { networkInterfaces, homedir, tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), ROOT = resolve(args[0]), PORT = Number(opt('--port', 4443)), LAN = args.includes('--lan'), BASE = '/coco-labs/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.txt': 'text/plain', '.zip': 'application/zip', '.gz': 'application/gzip',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.xml': 'application/xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary' };
const SMALLER = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.wasm', '.txt', '.glb', '.bin', '.mcap', '.whl', '.xml', '.webmanifest']);
const addresses = Object.values(networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address);
// the certificate stays outside the repository, and only its owner can read it
const keep = join(homedir(), 'coco_labs_ws', 'look_target', 'certificate'); mkdirSync(keep, { recursive: true, mode: 0o700 });
const names = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((a) => `IP:${a}`)].join(','), key = join(keep, `${addresses.join('_') || 'local'}.key`), cert = key.replace(/key$/, 'crt');
if (!existsSync(cert)) execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '30', '-subj', '/CN=COCO Lab preview', '-addext', `subjectAltName=${names}`, '-keyout', key, '-out', cert], { stdio: 'ignore' });
const cache = new Map(), small = mkdtempSync(join(tmpdir(), 'coco-serve-'));
createSecureServer({ key: readFileSync(key), cert: readFileSync(cert), allowHTTP1: true }, (req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (!url.startsWith(BASE)) { res.writeHead(302, { Location: BASE }); res.end(); return; }
  let file = resolve(ROOT, normalize(url.slice(BASE.length)));
  if (!file.startsWith(ROOT + sep) && file !== ROOT) { res.writeHead(403); res.end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const found = existsSync(file); if (!found) file = join(ROOT, '404.html');
  const ext = extname(file), st = statSync(file), etag = `"${Math.floor(st.mtimeMs).toString(16)}-${st.size.toString(16)}"`;
  const head = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'max-age=600', etag, 'accept-ranges': 'bytes' };
  if (found && req.headers['if-none-match'] === etag) { res.writeHead(304, head); res.end(); return; }
  let body = cache.get(file + etag);
  if (!body) { body = readFileSync(file); if (SMALLER.has(ext)) body = Object.assign(gzipSync(body, { level: 6 }), { gz: true }); cache.set(file + etag, body); }
  if (body.gz) head['content-encoding'] = 'gzip';
  const part = !body.gz && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (part) { const from = Number(part[1]), to = part[2] ? Math.min(Number(part[2]), body.length - 1) : body.length - 1; res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1 }); res.end(body.subarray(from, to + 1)); return; }
  // from a file, so that its last piece says it is the last, as GitHub's server does it. What is ended from memory says so in a piece of its own, which waits behind all
  // the other files on the line: a small file then counts as loaded only when the largest is
  if (res.stream && req.method !== 'HEAD') {
    if (!body.kept) { body.kept = join(small, `${etag.replace(/"/g, '')}-${cache.size}${ext}`); writeFileSync(body.kept, body); }
    res.stream.respondWithFile(body.kept, { ':status': found ? 200 : 404, ...head, 'content-length': body.length }); return;
  }
  res.writeHead(found ? 200 : 404, { ...head, 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body);
}).listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => { for (const a of LAN ? addresses : ['localhost']) console.log(`https://${a}:${PORT}${BASE}`); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { rmSync(small, { recursive: true, force: true }); process.exit(0); });
