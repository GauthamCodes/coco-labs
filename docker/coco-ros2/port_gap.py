# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V8: does the control port ever close while the stack starts? Run INSIDE the container (CI feeds it to
`docker exec -i coco python3 -`): from the first connection that succeeds until the gateway's control_code exists,
connect to 127.0.0.1:PORT every 50 ms and count refusals. A real Codespace dropped its port forward when the port
closed between the status page and the gateway (2026-12-16); since then they hand over with SO_REUSEPORT, and
this must count 0. Prints and exits 1 on any refusal."""
import json
import os
import socket
import sys
import time

port = int(os.environ.get('GW_PORT', '8766'))
done = os.environ.get('DONE_FILE', '/tmp/coco/control_code')
t0 = time.time()
first = None
ok = refused = 0
gaps = []
while time.time() - t0 < 1500:
    s = socket.socket()
    s.settimeout(1)
    try:
        s.connect(('127.0.0.1', port))
        ok += 1
        first = first if first is not None else round(time.time() - t0, 2)
    except OSError:
        if first is not None:
            refused += 1
            gaps.append(round(time.time() - t0, 2))
    finally:
        s.close()
    if first is not None and os.path.exists(done) and os.path.getsize(done) > 0:
        break
    time.sleep(0.05)
r = {'port': port, 'first_open_s': first, 'connects_ok': ok, 'refused_after_open': refused,
     'refused_at_s': gaps[:20], 'pass': first is not None and refused == 0}
print(json.dumps(r))
sys.exit(0 if r['pass'] else 1)
