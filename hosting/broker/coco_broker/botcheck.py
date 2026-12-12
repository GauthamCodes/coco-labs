# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""A free bot check that needs no account and no third party: proof of work.

The broker hands out a challenge (random, HMAC-signed with a key that lives only in memory, with an
expiry); the browser finds a nonce such that SHA-256(challenge ":" nonce) starts with `bits` zero bits
(about 2^bits hashes: a second or two in a browser, a real cost to anyone asking thousands of times);
the broker checks the signature, the expiry, the work, and that the challenge was not used before.

Cloudflare Turnstile remains available instead (server.turnstile_ok, with a secret): it is the
prompt's example, but it needs a Cloudflare account and loads a third-party script on the page.
Pure apart from `now`; standard library only.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets


def leading_zero_bits(digest: bytes) -> int:
    n = 0
    for b in digest:
        if b == 0:
            n += 8
            continue
        return n + 8 - b.bit_length()
    return n


class ProofOfWork:
    def __init__(self, bits: int = 18, ttl_s: float = 120.0, key: bytes | None = None):
        self.bits, self.ttl = bits, ttl_s
        self.key = key or secrets.token_bytes(32)
        self.used: dict[str, float] = {}

    def challenge(self, now: float) -> dict:
        body = f'{secrets.token_hex(12)}.{int(now + self.ttl)}.{self.bits}'
        sig = hmac.new(self.key, body.encode(), hashlib.sha256).hexdigest()[:24]
        return {'challenge': f'{body}.{sig}', 'bits': self.bits, 'algorithm': 'SHA-256',
                'expires_in_s': self.ttl}

    def verify(self, challenge: str, nonce: str, now: float) -> bool:
        if not isinstance(challenge, str) or not isinstance(nonce, str) or len(nonce) > 32 or len(challenge) > 128:
            return False
        parts = challenge.split('.')
        if len(parts) != 4:
            return False
        rand, exp, bits, sig = parts
        body = f'{rand}.{exp}.{bits}'
        good = hmac.new(self.key, body.encode(), hashlib.sha256).hexdigest()[:24]
        if not hmac.compare_digest(sig, good):
            return False
        try:
            exp_i, bits_i = int(exp), int(bits)
        except ValueError:
            return False
        if now > exp_i or bits_i < self.bits:
            return False
        for c, e in list(self.used.items()):          # forget spent challenges once they expire
            if e < now:
                del self.used[c]
        if challenge in self.used:
            return False
        if leading_zero_bits(hashlib.sha256(f'{challenge}:{nonce}'.encode()).digest()) < bits_i:
            return False
        self.used[challenge] = exp_i
        return True


def solve(challenge: str, bits: int) -> str:
    """What the browser does (lab_web implements the same with WebCrypto); for tests and the load test."""
    i = 0
    while True:
        n = format(i, 'x')
        if leading_zero_bits(hashlib.sha256(f'{challenge}:{n}'.encode()).digest()) >= bits:
            return n
        i += 1
