// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a line to measure on: a proxy that lets a whole browser through at so many Mbit/s, with so many ms of delay. Everything the browser
 * does goes this way, what its workers fetch as well (DevTools' own throttling reaches the page only), to the public site and to
 * a local one alike. Launch Chromium with `lineArgs(port)`.
 *
 *   const line = await startLine({ mbit: 10, delay: 60 }); ... line.close()
 */
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function startLine({ mbit = 10, delay = 60, port = 0 } = {}) {
  const perMs = (mbit * 1e6) / 8 / 1000;
  let free = 0, bytes = 0;   // when the line is free again (ms), and what came down it
  /** Hands on what comes down as fast as the line allows, in pieces that every open connection shares. */
  const down = (from, to) => {
    from.on('data', (all) => {
      from.pause();
      let left = 0, i = 0;
      const step = 8192, next = () => {
        if (i >= all.length) { from.resume(); return; }
        const piece = all.subarray(i, i += step), now = performance.now();
        free = Math.max(free, now) + piece.length / perMs; bytes += piece.length; left = free - now;
        setTimeout(() => { if (!to.destroyed) to.write(piece); next(); }, Math.max(0, left));
      };
      next();
    });
    from.on('end', () => setTimeout(() => to.end(), delay)); from.on('error', () => to.destroy()); to.on('error', () => from.destroy()); to.on('close', () => from.destroy());
  };
  /** Hands on what goes up after the delay: one round trip more for whatever is asked. */
  const up = (from, to) => {
    from.on('data', (d) => setTimeout(() => { if (!to.destroyed) to.write(d); }, delay)); from.on('end', () => setTimeout(() => to.end(), delay)); from.on('error', () => to.destroy()); to.on('error', () => from.destroy());
  };
  const server = createServer((req, res) => {   // plain http: a local site
    const u = new URL(req.url);
    setTimeout(() => {
      const out = request({ host: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: req.method, headers: req.headers }, (back) => {
        res.writeHead(back.statusCode, back.headers); down(back, res);
      });
      out.on('error', () => res.destroy()); req.pipe(out);
    }, delay);
  });
  server.on('connect', (req, socket, head) => {   // https: the public site, or a local one with a certificate
    const [host, p] = req.url.split(':'), there = connect(Number(p) || 443, host, () => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) there.write(head);
      up(socket, there); down(there, socket);
    });
    there.on('error', () => socket.destroy()); socket.on('error', () => there.destroy());
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ port: server.address().port, get bytes() { return bytes; }, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
/**
 * For a local site with a certificate of its own (tools/v10/serve.mjs): the browser takes that one certificate as good. Only then does it keep what it
 * has loaded, as it does for the public site: with a certificate it merely puts up with, it stores nothing, and a second visit would be measured as a first one.
 */
export function trust(folder = join(homedir(), 'coco_labs_ws', 'look_target', 'certificate')) {
  if (!existsSync(folder)) return [];
  const keys = readdirSync(folder).filter((f) => f.endsWith('.crt')).map((f) => createHash('sha256').update(new X509Certificate(readFileSync(join(folder, f))).publicKey.export({ type: 'spki', format: 'der' })).digest('base64'));
  return keys.length ? [`--ignore-certificate-errors-spki-list=${keys.join(',')}`] : [];
}
export const lineArgs = (port) => [`--proxy-server=http://127.0.0.1:${port}`, '--proxy-bypass-list=<-loopback>'];
