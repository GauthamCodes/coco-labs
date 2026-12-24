# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The broker over HTTP and websockets: a fake runtime, real upstream websocket servers."""
import hashlib
import json

from tornado import web, websocket
from tornado.httpclient import HTTPRequest
from tornado.testing import AsyncHTTPTestCase, bind_unused_port, gen_test

from coco_broker.server import Service, make_app

ORIGIN = 'https://gauthamcodes.github.io'


class Upstream(websocket.WebSocketHandler):
    """Stands in for foxglove_bridge / the gateway: echoes, tagged with its name and subprotocol."""

    def initialize(self, name):
        self.name = name

    def select_subprotocol(self, subprotocols):
        return subprotocols[0] if subprotocols else None

    def on_message(self, m):
        if isinstance(m, bytes):
            self.write_message(b'\x01' + m, binary=True)
        else:
            self.write_message(json.dumps({'from': self.name, 'echo': m, 'proto': self.selected_subprotocol}))


class FakeRuntime:
    def __init__(self, port):
        self.port = port
        self.started, self.stopped, self.ready = [], [], set()

    async def start(self, sid):
        self.started.append(sid)

    async def probe(self, sid):
        if sid not in self.ready:
            return None
        return {'bridge': f'ws://127.0.0.1:{self.port}/bridge', 'gateway': f'ws://127.0.0.1:{self.port}/ws',
                'control_code': '424242'}

    async def running(self, sid):
        return sid not in self.stopped

    async def stop(self, sid):
        self.stopped.append(sid)

    async def sweep(self):
        return []


class Clock:
    def __init__(self):
        self.t = 1_800_000_000.0

    def __call__(self):
        return self.t


class BrokerHTTP(AsyncHTTPTestCase):
    def get_app(self):
        sock, self.up_port = bind_unused_port()
        up = web.Application([(r'/bridge', Upstream, {'name': 'bridge'}), (r'/ws', Upstream, {'name': 'gateway'})])
        self.up_server = up.listen(0, address='127.0.0.1')
        sock.close()
        self.up_port = list(self.up_server._sockets.values())[0].getsockname()[1]
        self.clock = Clock()
        self.rt = FakeRuntime(self.up_port)
        self.verdicts = []

        async def turnstile(secret, token, addr, client=None):
            self.verdicts.append(token)
            return token == 'good'
        self.svc = Service({'limits': {'cap': 1, 'session_s': 600}, 'public_base': 'wss://hosted.example',
                            'origins': [ORIGIN], 'turnstile_secret': 'x'},
                           runtime=self.rt, clock=self.clock, turnstile=turnstile)
        return make_app(self.svc)

    def tearDown(self):
        self.up_server.stop()
        super().tearDown()

    def api(self, method, path, body=None, token=None):
        h = {'Origin': ORIGIN}
        if token:
            h['X-Session-Token'] = token
        r = self.fetch(path, method=method, headers=h, raise_error=False,
                       body=None if body is None and method != 'POST' else json.dumps(body or {}),
                       allow_nonstandard_methods=True)
        return r.code, json.loads(r.body) if r.body else None, r

    def test_status_is_public_with_cors(self):
        code, s, r = self.api('GET', '/api/status')
        assert code == 200 and s['cap'] == 1 and s['open'] and s['evidence_class'] == 'LIVE'
        assert r.headers['Access-Control-Allow-Origin'] == ORIGIN

    def test_bot_check_gates_sessions(self):
        code, body, _ = self.api('POST', '/api/sessions', {'turnstile': 'bad'})
        assert code == 403 and body['error'] == 'bot_check' and self.rt.started == []

    def test_request_starts_a_container_and_ready_gives_urls(self):
        code, t, _ = self.api('POST', '/api/sessions', {'turnstile': 'good'})
        assert code == 200 and t['state'] == 'starting' and self.rt.started == [t['id']]
        assert 'bridge' not in t and t['token']
        self.rt.ready.add(t['id'])
        self.io_loop.run_sync(self.svc.tick)
        code, v, _ = self.api('GET', f"/api/sessions/{t['id']}", token=t['token'])
        assert v['state'] == 'ready' and v['remaining_s'] == 600 and v['control_code'] == '424242'
        assert v['bridge'].startswith(f"wss://hosted.example/s/{t['id']}/bridge?t=")
        code, _, _ = self.api('GET', f"/api/sessions/{t['id']}", token='wrong')
        assert code == 404

    def test_second_visitor_queues_with_position_and_eta(self):
        _, a, _ = self.api('POST', '/api/sessions', {'turnstile': 'good'})
        # the test client always comes from 127.0.0.1: a second visitor needs another address
        self.svc.trusted_proxies = {'127.0.0.1'}
        r = self.fetch('/api/sessions', method='POST', body=json.dumps({'turnstile': 'good'}),
                       headers={'Origin': ORIGIN, 'X-Forwarded-For': '203.0.113.9'})
        b = json.loads(r.body)
        assert b['state'] == 'queued' and b['position'] == 1 and b['eta_s'] == 600 + 60 + 60
        # the same address again is refused, and gets no token, URL or code of the open ticket
        r = self.fetch('/api/sessions', method='POST', body=json.dumps({'turnstile': 'good'}),
                       headers={'Origin': ORIGIN, 'X-Forwarded-For': '203.0.113.9'}, raise_error=False)
        body = json.loads(r.body)
        assert r.code == 409 and body['error'] == 'limit'
        assert not {'id', 'token', 'bridge', 'gateway', 'control_code'} & set(body)

    def test_delete_ends_and_stops_the_container(self):
        _, t, _ = self.api('POST', '/api/sessions', {'turnstile': 'good'})
        code, _, _ = self.api('DELETE', f"/api/sessions/{t['id']}", token=t['token'])
        assert code == 200 and self.rt.stopped == [t['id']]

    async def _ready_session(self):
        r = await self.http_client.fetch(self.get_url('/api/sessions'), method='POST',
                                         body=json.dumps({'turnstile': 'good'}), headers={'Origin': ORIGIN})
        t = json.loads(r.body)
        self.rt.ready.add(t['id'])
        await self.svc.tick()
        return t

    def ws(self, path, origin=ORIGIN, proto=None):
        req = HTTPRequest(f'ws://127.0.0.1:{self.get_http_port()}{path}', headers={'Origin': origin})
        return websocket.websocket_connect(req, subprotocols=proto)

    @gen_test
    async def test_proxy_relays_both_ways_with_the_subprotocol(self):
        t = await self._ready_session()
        c = await self.ws(f"/s/{t['id']}/bridge?t={t['token']}", proto=['foxglove.websocket.v1'])
        assert c.selected_subprotocol == 'foxglove.websocket.v1'
        await c.write_message('hi')
        m = json.loads(await c.read_message())
        assert m == {'from': 'bridge', 'echo': 'hi', 'proto': 'foxglove.websocket.v1'}
        await c.write_message(b'\x07\x08', binary=True)
        assert await c.read_message() == b'\x01\x07\x08'
        g = await self.ws(f"/s/{t['id']}/ws?t={t['token']}")
        await g.write_message('{"type":"stop"}')
        assert json.loads(await g.read_message())['from'] == 'gateway'
        assert self.svc.broker.tickets[t['id']].connections == 2
        c.close()
        g.close()

    @gen_test
    async def test_proxy_refuses_bad_token_and_foreign_origin(self):
        t = await self._ready_session()
        c = await self.ws(f"/s/{t['id']}/ws?t=nope")
        assert await c.read_message() is None and c.close_code == 4004
        try:
            await self.ws(f"/s/{t['id']}/ws?t={t['token']}", origin='https://evil.example')
            raise AssertionError('a foreign origin was accepted')
        except websocket.WebSocketError:
            pass
        except Exception as e:   # tornado reports the 403 handshake as an HTTP error
            assert '403' in str(e)

    @gen_test
    async def test_time_up_closes_the_browser_socket(self):
        t = await self._ready_session()
        c = await self.ws(f"/s/{t['id']}/ws?t={t['token']}")
        await c.write_message('x')
        await c.read_message()                 # the proxy is open end to end
        self.clock.t += 601
        await self.svc.tick()
        assert await c.read_message() is None and c.close_code == 4000 and c.close_reason == 'time is up'
        assert self.rt.stopped == [t['id']]


class BrokerPoW(AsyncHTTPTestCase):
    """No Turnstile secret: the broker's own proof-of-work check gates sessions."""

    def get_app(self):
        self.rt = FakeRuntime(1)
        self.svc = Service({'limits': {'cap': 1}, 'origins': [ORIGIN], 'pow_bits': 10},
                           runtime=self.rt, clock=Clock())
        return make_app(self.svc)

    def test_challenge_then_session(self):
        from coco_broker.botcheck import leading_zero_bits, solve
        c = json.loads(self.fetch('/api/challenge', headers={'Origin': ORIGIN}).body)
        assert c['kind'] == 'pow' and c['bits'] == 10
        # any fixed word solves 10 bits once in 1,024 challenges: take the first number that does not
        wrong = next(str(n) for n in range(100)
                     if leading_zero_bits(hashlib.sha256(f"{c['challenge']}:{n}".encode()).digest()) < 10)
        bad = self.fetch('/api/sessions', method='POST', headers={'Origin': ORIGIN}, raise_error=False,
                         body=json.dumps({'pow': {'challenge': c['challenge'], 'nonce': wrong}}))
        assert bad.code == 403
        ok = self.fetch('/api/sessions', method='POST', headers={'Origin': ORIGIN},
                        body=json.dumps({'pow': {'challenge': c['challenge'], 'nonce': solve(c['challenge'], 10)}}))
        assert json.loads(ok.body)['state'] == 'starting' and len(self.rt.started) == 1


def test_security_gate_keeps_the_service_closed_until_verified(tmp_path):
    """With verified_file set, sessions are refused until deploy.sh verify writes that file."""
    from coco_broker.core import Refused
    flag = tmp_path / 'security-verified.json'
    clk = Clock()
    svc = Service({'limits': {'cap': 1}, 'verified_file': str(flag)}, runtime=FakeRuntime(1), clock=clk)
    assert svc.broker.status(clk())['open'] is False
    assert 'security check' in svc.broker.status(clk())['closed_reason']
    try:
        svc.broker.request('v1', clk())
        raise AssertionError('a session started before the security check')
    except Refused as e:
        assert e.code == 'closed'
    flag.write_text('{}')
    svc._gate()
    assert svc.broker.status(clk())['open'] is True
    flag.unlink()                     # the check result removed: closed again, nothing new starts
    svc._gate()
    assert svc.broker.status(clk())['open'] is False


def test_idle_host_switches_itself_off_once_and_never_while_used():
    """V6.5 on demand: no live or queued session for idle_close_s -> close with a reason and deallocate, once."""
    import asyncio

    async def main():
        clk = Clock()
        calls = []
        svc = Service({'limits': {'cap': 1}, 'idle_close_s': 1200, 'pow_bits': 10}, runtime=FakeRuntime(1),
                      clock=clk, deallocate=lambda log: calls.append(clk()))
        t0 = clk()
        clk.t = t0 + 1199
        await svc._tick()
        assert calls == [] and svc.broker.status(clk())['open'] is True
        t = svc.broker.request('visitor', clk())         # someone starts a session: busy, the idle clock restarts
        clk.t = t0 + 1200                               # past the idle limit, but busy: admitted and starting
        await svc._tick()
        assert calls == [] and svc.broker.live()
        svc.perform(svc.broker.end(t.id, t.token, clk()))   # the session ends: idle from here
        await asyncio.sleep(0)
        assert not svc.broker.live() and not svc.broker.queue
        clk.t = t0 + 1200 + 1199
        await svc._tick()
        assert calls == []
        clk.t = t0 + 1200 + 1200
        await svc._tick()
        st = svc.broker.status(clk())
        assert len(calls) == 1 and st['open'] is False and 'switched itself off' in st['closed_reason']
        clk.t += 3600
        await svc._tick()
        assert len(calls) == 1                            # once, not every tick
    asyncio.run(main())


def test_idle_close_is_off_unless_configured():
    import asyncio
    clk = Clock()
    calls = []
    svc = Service({'limits': {'cap': 1}}, runtime=FakeRuntime(1), clock=clk, deallocate=lambda log: calls.append(1))
    clk.t += 10 ** 6

    async def main():
        await svc._tick()
    asyncio.run(main())
    assert calls == [] and svc.broker.status(clk())['open'] is True
