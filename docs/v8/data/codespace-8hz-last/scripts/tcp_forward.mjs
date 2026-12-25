// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Opens local ports that lead to other local ports: `node tcp_forward.mjs LISTEN:TARGET ...`. Used by gh_stand_in.sh. */
import net from 'node:net';
for (const pair of process.argv.slice(2)) {
  const [listen, target] = pair.split(':').map(Number);
  net.createServer((a) => {
    const b = net.connect(target, '127.0.0.1'), end = () => { a.destroy(); b.destroy(); };
    a.on('error', end); b.on('error', end); a.on('close', end); b.on('close', end);
    a.pipe(b); b.pipe(a);
  }).listen(listen, '127.0.0.1');
}
