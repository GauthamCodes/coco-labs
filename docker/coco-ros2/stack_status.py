# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V8: while COCO's stack starts, tell the website how far it has got, on the control gateway's port.

    python3 stack_status.py PORT STAGE_FILE ORIGINS

The entrypoint runs this first, on the gateway's port (8766), and stops it just before the real gateway
(coco_web platform_server) takes the port. It serves two things, nothing else:

  /ws      a WebSocket that sends ONE frame and closes (1013, "try again later"):
           {"type": "starting", "protocol": "coco.v1", "stage": ..., "stages": [...], "elapsed_s": ...}
           Play keeps the browser model running and shows the stages, and reconnects until the gateway's
           own "welcome" arrives (then LIVE). It reads nothing from the client and commands nothing.
  /healthz 503 with the same JSON (the gateway's /healthz answers 200 once it is up).

The same origin allowlist as the gateway (coco_web.control.origin_allowed): a page not on the list gets
tornado's 403 at the handshake. STAGE_FILE is JSON the entrypoint rewrites at every stage; it holds no
secret (the control code is never in it). Standard library + tornado (in the image for coco_web).
"""
import json
import os
import sys
import time

import tornado.ioloop
import tornado.web
import tornado.websocket

sys.path.insert(0, '/opt/coco_ws/install/coco_web/lib/python3.12/site-packages')
from coco_web import control  # noqa: E402  (the gateway's own origin rule)

STARTED = time.time()


def status(stage_file):
    """The stage file, or a first stage if the entrypoint has not written it yet."""
    try:
        with open(stage_file) as f:
            s = json.load(f)
    except (OSError, ValueError):
        s = {'stage': 'container', 'stages': []}
    s = {k: s[k] for k in ('stage', 'stages') if k in s}
    return {'type': 'starting', 'protocol': 'coco.v1', **s, 'elapsed_s': round(time.time() - STARTED, 1)}


class Starting(tornado.websocket.WebSocketHandler):
    def initialize(self, stage_file, allowed):
        self.stage_file, self.allowed = stage_file, allowed

    def check_origin(self, origin):
        return control.origin_allowed(origin, self.allowed)

    def open(self):
        self.write_message(json.dumps(status(self.stage_file)))
        self.close(1013, 'COCO is starting')

    def on_message(self, message):
        pass                                    # nothing a client says is read


class Health(tornado.web.RequestHandler):
    def initialize(self, stage_file, allowed):
        self.stage_file = stage_file

    def get(self):
        self.set_status(503)
        self.set_header('Content-Type', 'application/json')
        self.set_header('Cache-Control', 'no-store')
        self.write(json.dumps(status(self.stage_file)))


def main():
    port, stage_file, origins = int(sys.argv[1]), sys.argv[2], sys.argv[3]
    allowed = control.parse_origins(origins)
    if not allowed:
        sys.exit('stack_status: an origins allowlist is required (as the remote gateway requires)')
    kw = {'stage_file': stage_file, 'allowed': allowed}
    app = tornado.web.Application([(r'/ws', Starting, kw), (r'/healthz', Health, kw)])
    # SO_REUSEPORT: the gateway binds the same port before this page stops, so the port never closes (a
    # Codespace drops its port forward when the port closes, even briefly: V8 real Codespace test)
    app.listen(port, address=os.environ.get('COCO_STATUS_BIND', '0.0.0.0'), reuse_port=True)
    print(f'stack_status on :{port}, origins {",".join(allowed)}', flush=True)
    tornado.ioloop.IOLoop.current().start()


if __name__ == '__main__':
    main()
