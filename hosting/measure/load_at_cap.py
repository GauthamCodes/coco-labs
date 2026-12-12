# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: the broker at its cap. N visitors arrive at once and poll the way the site does.

    python3 hosting/measure/load_at_cap.py BROKER_URL N OUT.json [--hold-s 20] [--leave-after-s 8]

BROKER_URL is the broker itself (http://127.0.0.1:8780): each visitor sends its own X-Forwarded-For
address, which the broker trusts only from 127.0.0.1, so N distinct visitors come from one machine.
Each visitor fetches a proof-of-work challenge, solves it, asks for a session and polls every second.
A visitor that gets a running session holds it for --leave-after-s, then ends it (so the queue moves).

Checks, recorded in OUT.json:
  - never more than `cap` sessions starting/ready at once (sampled from /api/status every 0.5 s);
  - queued visitors see positions 1..k with non-decreasing wait estimates;
  - admission is first come, first served;
  - beyond queue_max, visitors are refused 'busy' (the site then shows the MODEL with its banner);
  - one ticket per visitor (asking twice returns the same id).
"""
import argparse
import asyncio
import json
import sys
import time

from tornado.httpclient import AsyncHTTPClient, HTTPRequest

sys.path.insert(0, __file__.rsplit('/hosting/', 1)[0] + '/hosting/broker')
from coco_broker.botcheck import solve  # noqa: E402

ORIGIN = 'https://gauthamcodes.github.io'
T0 = time.monotonic()          # one clock for every visitor, so times compare across visitors


def now():
    return round(time.monotonic() - T0, 2)


async def call(client, url, method='GET', body=None, headers=None):
    r = await client.fetch(HTTPRequest(url, method=method, body=None if body is None else json.dumps(body),
                                       headers={'Origin': ORIGIN, **(headers or {})}, request_timeout=30),
                           raise_error=False)
    return r.code, (json.loads(r.body) if r.body else None)


async def visitor(i, base, client, log, hold_s, leave_after_s):
    xff = {'X-Forwarded-For': f'198.51.100.{i % 250 + 1}' if i < 250 else f'203.0.113.{i % 250 + 1}'}
    t0 = time.monotonic()
    _, ch = await call(client, base + '/api/challenge')
    nonce = await asyncio.get_running_loop().run_in_executor(None, solve, ch['challenge'], ch['bits'])
    code, t = await call(client, base + '/api/sessions', 'POST',
                         {'pow': {'challenge': ch['challenge'], 'nonce': nonce}}, xff)
    rec = {'visitor': i, 'request_code': code, 'first': t, 'polls': [], 'requested_at_s': now()}
    log.append(rec)
    if code != 200:
        return
    _, ch2 = await call(client, base + '/api/challenge')        # a fresh challenge: each is single use
    n2 = await asyncio.get_running_loop().run_in_executor(None, solve, ch2['challenge'], ch2['bits'])
    _, again = await call(client, base + '/api/sessions', 'POST',
                          {'pow': {'challenge': ch2['challenge'], 'nonce': n2}}, xff)
    rec['second_request_same_id'] = None if again is None else again.get('id') == t['id']
    hdr = {'X-Session-Token': t['token']}
    end = time.monotonic() + hold_s
    while time.monotonic() < end:
        code, v = await call(client, f"{base}/api/sessions/{t['id']}", headers=hdr)
        if code != 200:
            rec['polls'].append({'t': now(), 'code': code})
            return
        rec['polls'].append({'t': now(), 'state': v['state'], 'position': v['position'],
                             'eta_s': v['eta_s'], 'admitted': v.get('admitted')})
        if v['state'] == 'ready':
            rec['ready_at_s'] = now()
            await asyncio.sleep(leave_after_s)
            await call(client, f"{base}/api/sessions/{t['id']}", 'DELETE', headers=hdr)
            rec['left_at_s'] = now()
            return
        if v['state'] == 'ended':
            return
        await asyncio.sleep(1.0)


async def sampler(base, client, samples, stop):
    while not stop.is_set():
        _, s = await call(client, base + '/api/status')
        samples.append({'t': time.monotonic(), 'active': s['active'], 'queued': s['queued'], 'cap': s['cap']})
        await asyncio.sleep(0.5)


async def main(a):
    AsyncHTTPClient.configure(None, max_clients=max(50, a.n * 3))
    client = AsyncHTTPClient()
    _, st0 = await call(client, a.url + '/api/status')
    log, samples, stop = [], [], asyncio.Event()
    smp = asyncio.ensure_future(sampler(a.url, client, samples, stop))
    await asyncio.gather(*(visitor(i, a.url, client, log, a.hold_s, a.leave_after_s) for i in range(a.n)))
    stop.set()
    await smp
    cap = st0['cap']
    ok = [r for r in log if r['request_code'] == 200]
    busy = [r for r in log if r['request_code'] == 503]
    firsts = [r['first'] for r in ok]
    queued0 = sorted((f['position'], f['eta_s']) for f in firsts if f['state'] == 'queued')
    def started(r):        # the broker's own admission number (exact order), not a polled time
        return next((p['admitted'] for p in r['polls'] if p.get('admitted') is not None), None)
    admitted = sorted((started(r), r['visitor']) for r in ok if started(r) is not None)
    order_by_queue = [r['visitor'] for r in sorted(ok, key=lambda r: (r['first']['position'] or 0))
                      if r['first']['state'] == 'queued']
    order_ready = [v for _, v in admitted if v in order_by_queue]
    res = {
        'schema': 'coco_hosting.load_at_cap', 'version': 1, 'visitors': a.n, 'cap': cap, 'status_before': st0,
        'max_active_seen': max(s['active'] for s in samples), 'max_queued_seen': max(s['queued'] for s in samples),
        'cap_held': all(s['active'] <= cap for s in samples),
        'accepted': len(ok), 'refused_busy': len(busy),
        'positions_contiguous': [p for p, _ in queued0] == list(range(1, len(queued0) + 1)),
        'eta_non_decreasing': all(queued0[i][1] <= queued0[i + 1][1] for i in range(len(queued0) - 1)),
        'fifo_admission': order_ready == order_by_queue[:len(order_ready)],
        'one_ticket_per_visitor': all(r.get('second_request_same_id') for r in ok),
        'reached_ready': len(admitted), 'samples': len(samples), 'log': log,
    }
    json.dump(res, open(a.out, 'w'), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k not in ('log', 'status_before')}))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('url')
    ap.add_argument('n', type=int)
    ap.add_argument('out')
    ap.add_argument('--hold-s', type=float, default=20)
    ap.add_argument('--leave-after-s', type=float, default=8)
    asyncio.run(main(ap.parse_args()))
