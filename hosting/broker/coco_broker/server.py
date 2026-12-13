# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The session broker's HTTP and websocket front (tornado, the version the coco-ros2 gateway pins).

    python3 -m coco_broker.server --config /etc/coco-broker/broker.json

Behind Caddy (automatic TLS) on 127.0.0.1. Routes:

  GET    /healthz                       liveness
  GET    /api/status                    public: capacity, queue, wait estimate, budget, open/closed
  GET    /api/challenge                 a proof-of-work bot check (botcheck.py), unless Turnstile is set
  POST   /api/sessions                  {pow: {challenge, nonce}} or {turnstile} -> a ticket
                                        {id, token, state, position, eta_s}
  GET    /api/sessions/<id>             X-Session-Token -> state; when ready, the two wss URLs + code
  POST   /api/sessions/<id>/renew       one renewal when nobody waits
  DELETE /api/sessions/<id>             end it now
  WS     /s/<id>/bridge?t=TOKEN         -> the session's read-only foxglove_bridge (topics, TF, graph)
  WS     /s/<id>/ws?t=TOKEN             -> the session's coco.v1 control gateway (STOP wins; starts STOPPED)

No cookies, no storage, no logs of addresses: one-session-per-visitor uses an HMAC of the client
address under a salt that rotates every UTC day and lives only in memory.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
import urllib.parse
from typing import Optional

from tornado import httpclient, web, websocket
from tornado.ioloop import IOLoop, PeriodicCallback

from .botcheck import ProofOfWork
from .budget import BudgetConfig, BudgetGuard
from .core import READY, STARTING, Broker, Limits, Refused
from .runtime import DockerRuntime, RuntimeConfig

log = logging.getLogger('coco_broker')
VERSION = '1'
SUBPROTOCOLS = ('foxglove.sdk.v1', 'foxglove.websocket.v1')


class Visitors:
    """visitor key = HMAC(daily salt, address); the salt rotates at 00:00 UTC and is never written."""

    def __init__(self):
        self.day, self.salt = None, b''

    def key(self, address: str, now: float) -> str:
        day = time.strftime('%Y-%m-%d', time.gmtime(now))
        if day != self.day:
            self.day, self.salt = day, secrets.token_bytes(32)
        return hmac.new(self.salt, address.encode(), hashlib.sha256).hexdigest()[:32]


async def turnstile_ok(secret: Optional[str], token: str, address: str, client=None) -> bool:
    """Cloudflare Turnstile's siteverify. With no secret configured (development only) it passes."""
    if not secret:
        return True
    if not token or len(token) > 2048:
        return False
    client = client or httpclient.AsyncHTTPClient()
    body = urllib.parse.urlencode({'secret': secret, 'response': token, 'remoteip': address})
    try:
        r = await client.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', method='POST',
                               body=body, request_timeout=10, raise_error=False)
        return r.code == 200 and json.loads(r.body).get('success') is True
    except Exception:          # the check is unreachable: refuse (fail closed)
        return False


class Service:
    """Owns the broker, the runtime and the budget guard; performs the broker's actions."""

    def __init__(self, cfg: dict, runtime=None, clock=time.time, turnstile=turnstile_ok, deallocate=None):
        self.cfg = cfg
        self.clock = clock
        self.runtime = runtime or DockerRuntime(RuntimeConfig(**cfg.get('runtime', {})))
        limits = dict(cfg.get('limits', {}))
        cap = getattr(self.runtime, 'capacity', None)
        if cap is not None:                       # the cap is the number of CPU slots, never more
            limits['cap'] = min(limits.get('cap', cap), cap)
        self.broker = Broker(Limits(**limits))
        self.visitors = Visitors()
        self.turnstile = turnstile
        self.pow = None if cfg.get('turnstile_secret') else ProofOfWork(bits=int(cfg.get('pow_bits', 18)))
        self.public_base = cfg.get('public_base', 'wss://localhost')   # e.g. wss://coco-ros2.example.org
        self.origins = set(cfg.get('origins', ['https://gauthamcodes.github.io']))
        self.trusted_proxies = set(cfg.get('trusted_proxies', ['127.0.0.1', '::1']))
        self.sockets: dict[str, set] = {}
        self.started_at = clock()
        self.pending: set = set()
        self._deallocate = deallocate
        b = cfg.get('budget')
        self.budget = BudgetGuard(BudgetConfig(**b), self._on_cap, clock()) if b else None
        # security gate: with `verified_file` set, no session starts until that file exists. Only
        # `deploy.sh verify` writes it, after the isolation tests pass ON this host with its firewall.
        self.verified_file = cfg.get('verified_file')
        # V6.5 on demand: the host is started by hand (deploy.sh open) and turns itself off once nobody has
        # used it for idle_close_s seconds, so a forgotten start costs at most that long. None: never.
        self.idle_close_s = cfg.get('idle_close_s')
        self.last_busy = clock()
        self.idle_closed = False
        self._gate()

    UNVERIFIED = 'awaiting the host security check (deploy.sh verify)'

    def _gate(self) -> None:
        if not self.verified_file:
            return
        ok = os.path.isfile(self.verified_file)
        if not ok and self.broker.closed_reason is None:
            self.perform(self.broker.close(self.UNVERIFIED, self.clock()))
        elif ok and self.broker.closed_reason == self.UNVERIFIED:
            self.broker.reopen()

    # -- budget ------------------------------------------------------------------------------------
    def _on_cap(self, reason: str) -> None:
        log.warning('budget cap: %s', reason)
        self.perform(self.broker.close(reason, self.clock()))
        if self._deallocate:
            self._deallocate(log.warning)

    # -- actions -----------------------------------------------------------------------------------
    def perform(self, actions: list[tuple]) -> None:
        for a in actions:
            if a[0] == 'start':
                self._spawn(self._start(a[1]))
            elif a[0] == 'stop':
                for s in list(self.sockets.pop(a[1], ())):
                    s.close(4000, a[2][:120])
                self._spawn(self.runtime.stop(a[1]))

    def _spawn(self, coro) -> None:
        t = asyncio.ensure_future(coro)
        self.pending.add(t)
        t.add_done_callback(self.pending.discard)

    async def _start(self, sid: str) -> None:
        try:
            await self.runtime.start(sid)
        except Exception as e:  # noqa: BLE001 -- any failure ends the ticket with its reason
            self.perform(self.broker.start_failed(sid, str(e)[:200], self.clock()))

    async def tick(self) -> None:
        if getattr(self, '_ticking', False):      # a slow probe must not stack ticks
            return
        self._ticking = True
        try:
            await self._tick()
        finally:
            self._ticking = False

    def _idle(self, now: float) -> None:
        if self.broker.live() or self.broker.queue:
            self.last_busy = now
            return
        if self.idle_close_s is None or self.idle_closed or now - self.last_busy < self.idle_close_s:
            return
        self.idle_closed = True
        reason = (f'nobody used it for {round(self.idle_close_s / 60)} minutes, so the host switched itself off '
                  'to save credit')
        log.warning('idle close: %s', reason)
        self.perform(self.broker.close(reason, now))
        if self._deallocate:
            self._deallocate(log.warning)

    async def _tick(self) -> None:
        now = self.clock()
        self._gate()
        if self.budget:
            self.budget.tick(now)
        self.perform(self.broker.tick(now))
        self._idle(now)
        for t in list(self.broker.live()):
            if t.state == STARTING:
                ep = await self.runtime.probe(t.id)
                if ep:
                    self.broker.became_ready(t.id, ep, self.clock())
            elif t.state == READY and not await self.runtime.running(t.id):
                self.perform(self.broker.start_failed(t.id, 'the simulator stopped', self.clock()))

    # -- views -------------------------------------------------------------------------------------
    def ticket_view(self, t, now: float, with_token: bool = False) -> dict:
        out = t.public(self.broker.position(t.id), self.broker.eta(t.id, now), now)
        if with_token:
            out['token'] = t.token
        if t.state == READY and t.endpoint:
            q = urllib.parse.urlencode({'t': t.token})
            out['bridge'] = f'{self.public_base}/s/{t.id}/bridge?{q}'
            out['gateway'] = f'{self.public_base}/s/{t.id}/ws?{q}'
            out['control_code'] = t.endpoint['control_code']
        return out

    def status(self) -> dict:
        now = self.clock()
        s = self.broker.status(now)
        s.update({'service': 'coco-ros2 hosted sessions', 'version': VERSION, 'evidence_class': 'LIVE',
                  'uptime_s': round(now - self.started_at), 'utc': time.strftime('%FT%TZ', time.gmtime(now))})
        if self.budget:
            s['budget'] = self.budget.status()
        return s


class Base(web.RequestHandler):
    svc: Service

    def initialize(self, svc: Service):
        self.svc = svc

    def set_default_headers(self):           # runs before initialize(): no self.svc yet
        self.set_header('Cache-Control', 'no-store')
        self.set_header('Content-Type', 'application/json')

    def prepare(self):
        o = self.request.headers.get('Origin')
        if o and o in self.svc.origins:
            self.set_header('Access-Control-Allow-Origin', o)
            self.set_header('Vary', 'Origin')
            self.set_header('Access-Control-Allow-Headers', 'Content-Type, X-Session-Token')
            self.set_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')

    def options(self, *_):
        self.set_status(204)

    def address(self) -> str:
        ip = self.request.remote_ip
        fwd = self.request.headers.get('X-Forwarded-For')
        if fwd and ip in self.svc.trusted_proxies:
            ip = fwd.split(',')[-1].strip()
        return ip

    def reply(self, code: int, body: dict):
        self.set_status(code)
        self.finish(json.dumps(body))

    def refused(self, e: Refused):
        http = {'busy': 503, 'closed': 503, 'unknown': 404, 'not_ready': 409, 'limit': 409, 'waiting': 409}
        self.reply(http.get(e.code, 400), {'error': e.code, 'message': str(e)})


class Health(Base):
    def get(self):
        self.reply(200, {'ok': True})


class Status(Base):
    def get(self):
        self.reply(200, self.svc.status())


class Challenge(Base):
    def get(self):
        if self.svc.pow is None:
            return self.reply(200, {'kind': 'turnstile'})
        self.reply(200, {'kind': 'pow', **self.svc.pow.challenge(self.svc.clock())})


class Sessions(Base):
    async def post(self):
        try:
            body = json.loads(self.request.body or b'{}')
        except ValueError:
            return self.reply(400, {'error': 'json'})
        if not isinstance(body, dict):
            return self.reply(400, {'error': 'json'})
        addr = self.address()
        now = self.svc.clock()
        if self.svc.pow is not None:
            w = body.get('pow') if isinstance(body.get('pow'), dict) else {}
            ok = self.svc.pow.verify(w.get('challenge'), w.get('nonce'), now)
        else:
            ok = await self.svc.turnstile(self.svc.cfg.get('turnstile_secret'), str(body.get('turnstile', '')), addr)
        if not ok:
            return self.reply(403, {'error': 'bot_check', 'message': 'the bot check did not pass'})
        try:
            t = self.svc.broker.request(self.svc.visitors.key(addr, now), now)
        except Refused as e:
            return self.refused(e)
        self.svc.perform(self.svc.broker.tick(now))       # admit now if a slot is free
        self.reply(200, self.svc.ticket_view(t, now, with_token=True))


class OneSession(Base):
    def _ticket(self, sid):
        return self.svc.broker.get(sid, self.request.headers.get('X-Session-Token', ''), self.svc.clock())

    def get(self, sid):
        try:
            t = self._ticket(sid)
        except Refused as e:
            return self.refused(e)
        self.reply(200, self.svc.ticket_view(t, self.svc.clock()))

    def delete(self, sid):
        try:
            self.svc.perform(self.svc.broker.end(sid, self.request.headers.get('X-Session-Token', ''),
                                                 self.svc.clock()))
        except Refused as e:
            return self.refused(e)
        self.reply(200, {'ended': True})


class Renew(OneSession):
    def post(self, sid):
        try:
            t = self.svc.broker.renew(sid, self.request.headers.get('X-Session-Token', ''), self.svc.clock())
        except Refused as e:
            return self.refused(e)
        self.reply(200, self.svc.ticket_view(t, self.svc.clock()))


class Proxy(websocket.WebSocketHandler):
    """One browser websocket <-> the session's upstream (bridge or gateway). Frames pass unchanged."""

    MAX_IN_PER_S = 60       # the site sends drive at 10 Hz; anything far above is not a person

    def initialize(self, svc: Service, which: str):
        self.svc, self.which = svc, which
        self.upstream = None
        self.sid = None
        self.window = (0.0, 0)

    def check_origin(self, origin: str) -> bool:
        return origin in self.svc.origins

    def select_subprotocol(self, subprotocols):
        for p in SUBPROTOCOLS:
            if p in subprotocols:
                return p
        return None

    async def open(self, sid: str):
        now = self.svc.clock()
        try:
            t = self.svc.broker.get(sid, self.get_argument('t', ''), now)
        except Refused:
            return self.close(4004, 'no such session')
        if t.state != READY or not t.endpoint:
            return self.close(4009, 'the session is not running')
        url = t.endpoint['bridge' if self.which == 'bridge' else 'gateway']
        try:
            self.upstream = await websocket.websocket_connect(
                url, subprotocols=[self.selected_subprotocol] if self.selected_subprotocol else None,
                on_message_callback=self._down, max_message_size=32 * 2**20, connect_timeout=10)
        except Exception:
            return self.close(4502, 'the simulator did not answer')
        if t.state != READY:                     # the session ended while connecting upstream
            self.upstream.close()
            return self.close(4000, t.end_reason or 'the session ended')
        self.sid = sid
        self.svc.sockets.setdefault(sid, set()).add(self)
        self.svc.broker.connected(sid, +1, now)

    def _down(self, msg):
        if msg is None:
            self.close(4502, 'the simulator closed the connection')
            return
        try:
            self.write_message(msg, binary=isinstance(msg, bytes))
        except websocket.WebSocketClosedError:
            pass

    async def on_message(self, msg):
        now = self.svc.clock()
        start, n = self.window
        if now - start >= 1.0:
            start, n = now, 0
        n += 1
        self.window = (start, n)
        if n > self.MAX_IN_PER_S or self.upstream is None:
            return
        await self.upstream.write_message(msg, binary=isinstance(msg, bytes))

    def on_close(self):
        if self.upstream is not None:
            self.upstream.close()
        if self.sid:
            self.svc.sockets.get(self.sid, set()).discard(self)
            self.svc.broker.connected(self.sid, -1, self.svc.clock())


def make_app(svc: Service) -> web.Application:
    a = {'svc': svc}
    return web.Application([
        (r'/healthz', Health, a),
        (r'/api/status', Status, a),
        (r'/api/challenge', Challenge, a),
        (r'/api/sessions', Sessions, a),
        (r'/api/sessions/([A-Za-z0-9_-]{6,40})', OneSession, a),
        (r'/api/sessions/([A-Za-z0-9_-]{6,40})/renew', Renew, a),
        (r'/s/([A-Za-z0-9_-]{6,40})/bridge', Proxy, {'svc': svc, 'which': 'bridge'}),
        (r'/s/([A-Za-z0-9_-]{6,40})/ws', Proxy, {'svc': svc, 'which': 'gateway'}),
    ], websocket_max_message_size=2**20, xheaders=False)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--config', required=True)
    ap.add_argument('--port', type=int, default=8780)
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    with open(args.config) as f:
        cfg = json.load(f)
    sec = cfg.pop('turnstile_secret_file', None)
    if sec:
        with open(sec) as f:
            cfg['turnstile_secret'] = f.read().strip()
    dealloc = None
    if cfg.get('deallocate_on_cap', False):
        from .budget import azure_deallocate_self
        dealloc = azure_deallocate_self
    svc = Service(cfg, deallocate=dealloc)
    loop = IOLoop.current()

    async def boot():
        swept = await svc.runtime.sweep()
        if swept:
            log.info('removed %d leftover session containers', len(swept))
    loop.run_sync(boot)
    make_app(svc).listen(args.port, address='127.0.0.1')
    PeriodicCallback(lambda: svc._spawn(svc.tick()), 2000).start()
    log.info('coco broker on 127.0.0.1:%d, cap %d', args.port, svc.broker.limits.cap)
    loop.start()


if __name__ == '__main__':
    main()
