# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.5: start a session like the browser, then hold its bridge WebSocket open (as a visitor would) for HOLD seconds.

    test_venv/bin/python hosting/measure/vm_hold.py https://<host> 330      (needs tornado)
"""
import asyncio, contextlib, io, json, os, runpy, sys, time
from tornado.websocket import websocket_connect
from tornado.httpclient import HTTPRequest
BASE, HOLD = sys.argv[1], float(sys.argv[2])
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    sys.argv = ['vm_session.py', BASE]   # vm_session.py reads the broker base from argv
    g = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vm_session.py'), run_name='__main__')
out = json.loads(buf.getvalue()); print(json.dumps(out), flush=True)
st, gsess = g['call']('GET', f"/api/sessions/{out['id']}", token=g['tok'])
async def hold():
    req = HTTPRequest(gsess['bridge'], headers={'Origin': 'https://gauthamcodes.github.io'})
    ws = await websocket_connect(req, subprotocols=['foxglove.sdk.v1'])
    first = await ws.read_message(); print('bridge first message:', (first if isinstance(first, str) else f'<{len(first)} bytes>')[:120], flush=True)
    t0 = time.time(); n = 0
    while time.time() - t0 < HOLD:
        m = await asyncio.wait_for(ws.read_message(), timeout=HOLD)
        if m is None: print('bridge closed after', round(time.time() - t0, 1), 's', flush=True); return
        n += 1
    print(f'held {HOLD:.0f} s, {n} messages', flush=True); ws.close()
asyncio.run(hold())
g['call']('DELETE', f"/api/sessions/{out['id']}", token=g['tok']); print('session deleted', flush=True)
