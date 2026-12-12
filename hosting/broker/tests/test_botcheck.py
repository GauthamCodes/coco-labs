# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The proof-of-work bot check: work, signature, expiry, single use."""
import hashlib

from coco_broker.botcheck import ProofOfWork, leading_zero_bits, solve


def test_leading_zero_bits():
    assert leading_zero_bits(b'\x00\x00\x80') == 16
    assert leading_zero_bits(b'\x00\x01') == 15
    assert leading_zero_bits(b'\xff') == 0


def test_a_solved_challenge_passes_once():
    p = ProofOfWork(bits=10)
    c = p.challenge(1000)
    n = solve(c['challenge'], c['bits'])
    assert leading_zero_bits(hashlib.sha256(f"{c['challenge']}:{n}".encode()).digest()) >= 10
    assert p.verify(c['challenge'], n, 1001)
    assert not p.verify(c['challenge'], n, 1002)          # replay


def test_wrong_nonce_forged_signature_and_expiry_fail():
    p = ProofOfWork(bits=10, ttl_s=60)
    c = p.challenge(1000)
    n = solve(c['challenge'], 10)
    assert not p.verify(c['challenge'], 'zz', 1001)
    rand, exp, bits, sig = c['challenge'].split('.')
    assert not p.verify(f'{rand}.{exp}.{bits}.{"0" * 24}', n, 1001)
    assert not p.verify(f'{rand}.{int(exp) + 999}.{bits}.{sig}', n, 1001)
    assert not p.verify(f'{rand}.{exp}.4.{sig}', n, 1001)    # easier work, same signature
    assert not p.verify(c['challenge'], n, 1061)           # expired


def test_another_brokers_challenge_fails():
    a, b = ProofOfWork(bits=8), ProofOfWork(bits=8)
    c = a.challenge(0)
    assert not b.verify(c['challenge'], solve(c['challenge'], 8), 1)


def test_garbage_is_refused():
    p = ProofOfWork(bits=8)
    for ch, n in [(None, None), ('a.b', 'x'), ('x' * 500, '1'), ('a.b.c.d', 'x' * 99)]:
        assert not p.verify(ch, n, 0)
