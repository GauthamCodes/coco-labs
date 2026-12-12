# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.5: start ONE real session on the hosted broker exactly as the browser does; print the phase timings as JSON.

    python3 hosting/measure/vm_session.py https://<host>       (standard library only)
"""
import hashlib, json, sys, time, urllib.request, urllib.error
BASE = sys.argv[1]
def call(method, path, body=None, token=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', **({'X-Session-Token': token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
def lzb(d):
    n = 0
    for b in d:
        if b == 0: n += 8; continue
        return n + 8 - b.bit_length()
    return n
t0 = time.time(); out = {'base': BASE, 'phases': []}
_, ch = call('GET', '/api/challenge')
i = 0
while lzb(hashlib.sha256(f"{ch['challenge']}:{i:x}".encode()).digest()) < ch['bits']: i += 1
out['pow_s'] = round(time.time() - t0, 2); out['bits'] = ch['bits']
st, t = call('POST', '/api/sessions', {'pow': {'challenge': ch['challenge'], 'nonce': f'{i:x}'}})
out['post_status'] = st
if st not in (200, 201, 202): print(json.dumps({**out, 'refused': t})); sys.exit(1)
sid, tok = t['id'], t['token']; out['id'] = sid; last = None
while time.time() - t0 < 600:
    st, g = call('GET', f'/api/sessions/{sid}', token=tok)
    if g.get('state') != last:
        last = g.get('state'); out['phases'].append({'state': last, 's': round(time.time() - t0, 1)})
    if last in ('ready', 'READY') or g.get('bridge'):
        out['ready_s'] = round(time.time() - t0, 1); out['urls'] = sorted(k for k in ('bridge', 'gateway', 'control_code') if g.get(k)); break
    if last in ('ended', 'refused'): out['end'] = g; break
    time.sleep(2)
print(json.dumps(out))
