# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.5 browser half, end to end on this machine, no cloud and no simulator.

The REAL broker (coco_broker.server: proof of work, queue, tokens, origin check, websocket proxy, tick loop) on
127.0.0.1:8780, with a stand-in runtime in place of Docker: a session becomes READY after `--ready-s` seconds and
its upstream is a small websocket server here that records every connection the browser makes THROUGH the
broker's proxy (path, subprotocol). What this does not exercise: a real coco-ros2 container behind the proxy.

    python hosting/measure/e2e_browser_local.py --origin http://localhost:4733 --out report.json --seconds 240
"""
import argparse
import asyncio
import json
import logging
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'broker'))
from tornado import web, websocket  # noqa: E402
from tornado.ioloop import IOLoop, PeriodicCallback  # noqa: E402

from coco_broker.server import Service, make_app  # noqa: E402

UPSTREAM = 18799
seen: list[dict] = []


class Upstream(websocket.WebSocketHandler):
    def check_origin(self, origin):
        return True

    def select_subprotocol(self, subprotocols):
        return subprotocols[0] if subprotocols else None

    def open(self, which):
        seen.append({'t': round(time.time(), 3), 'which': which, 'subprotocol': self.selected_subprotocol,
                     'origin_header': self.request.headers.get('Origin')})


class StandIn:
    capacity = 1

    def __init__(self, ready_s):
        self.ready_s, self.started, self.stopped = ready_s, {}, []

    async def start(self, sid):
        self.started[sid] = time.time()

    async def probe(self, sid):
        if time.time() - self.started.get(sid, 1e18) < self.ready_s:
            return None
        return {'bridge': f'ws://127.0.0.1:{UPSTREAM}/up/bridge', 'gateway': f'ws://127.0.0.1:{UPSTREAM}/up/gateway',
                'control_code': 'E2ECODE1'}

    async def running(self, sid):
        return sid not in self.stopped

    async def stop(self, sid):
        self.stopped.append(sid)

    async def sweep(self):
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--origin', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--seconds', type=float, default=240)
    ap.add_argument('--ready-s', type=float, default=4)
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    rt = StandIn(a.ready_s)
    svc = Service({'public_base': 'ws://127.0.0.1:8780', 'origins': [a.origin], 'pow_bits': 18,
                   'limits': {'cap': 1, 'session_s': 600, 'startup_s': 60}}, runtime=rt)
    statuses = []
    make_app(svc).listen(8780, address='127.0.0.1')
    web.Application([(r'/up/(bridge|gateway)', Upstream)]).listen(UPSTREAM, address='127.0.0.1')
    PeriodicCallback(lambda: svc._spawn(svc.tick()), 1000).start()
    PeriodicCallback(lambda: statuses.append(svc.status()), 5000).start()
    loop = IOLoop.current()

    def finish():
        Path(a.out).write_text(json.dumps({
            'scope': 'real coco_broker server + stand-in runtime; upstream = local recorder (no simulator)',
            'origin': a.origin, 'pow_bits': 18, 'sessions_started': list(rt.started), 'sessions_stopped': rt.stopped,
            'upstream_connections': seen, 'status_samples': statuses[-6:]}, indent=1))
        loop.stop()
    loop.call_later(a.seconds, finish)
    loop.start()


if __name__ == '__main__':
    main()
