# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The broker's rules, exactly, on an injected clock."""
import itertools

import pytest

from coco_broker.core import ENDED, QUEUED, READY, STARTING, Broker, Limits, Refused

EP = {'bridge': 'ws://10.0.0.2:8765', 'gateway': 'ws://10.0.0.2:8766/ws', 'control_code': '123456'}


def broker(**kw):
    n = itertools.count()
    return Broker(Limits(**{'cap': 2, 'session_s': 600, 'startup_s': 60, **kw}),
                  token_source=lambda k: f'tok{next(n):04d}'[:max(6, k)])


def admit(b, visitor, now):
    t = b.request(visitor, now)
    acts = b.tick(now)
    return t, acts


def test_admits_up_to_cap_then_queues():
    b = broker()
    t1, a1 = admit(b, 'v1', 0)
    t2, a2 = admit(b, 'v2', 0)
    t3, a3 = admit(b, 'v3', 0)
    assert a1 == [('start', t1.id)] and a2 == [('start', t2.id)] and a3 == []
    assert (t1.state, t2.state, t3.state) == (STARTING, STARTING, QUEUED)
    assert b.position(t3.id) == 1
    assert (t1.admitted, t2.admitted, t3.admitted) == (1, 2, None)


def test_one_session_per_visitor():
    b = broker()
    t1, _ = admit(b, 'v1', 0)
    # refused, never the open ticket (whose token would let another person at the same address drive it)
    with pytest.raises(Refused) as e:
        b.request('v1', 5)
    assert e.value.code == 'limit' and len(b.tickets) == 1 and b.tickets[t1.id] is t1


def test_session_lasts_session_s_from_ready_then_is_torn_down():
    b = broker()
    t, _ = admit(b, 'v1', 0)
    b.became_ready(t.id, EP, 40)
    b.connected(t.id, +1, 41)
    assert t.state == READY and t.expires == 640
    assert b.tick(639) == []
    assert b.tick(640) == [('stop', t.id, 'time is up')]
    assert t.state == ENDED and t.endpoint is None


def test_ending_admits_the_next_in_line():
    b = broker(cap=1)
    t1, _ = admit(b, 'v1', 0)
    t2, _ = admit(b, 'v2', 1)
    b.became_ready(t1.id, EP, 30)
    acts = b.end(t1.id, t1.token, 100)
    assert acts == [('stop', t1.id, 'visitor ended')]
    b.get(t2.id, t2.token, 99)            # the waiting visitor's page polls
    assert b.tick(100) == [('start', t2.id)]


def test_wrong_token_is_unknown():
    b = broker()
    t, _ = admit(b, 'v1', 0)
    with pytest.raises(Refused) as e:
        b.get(t.id, 'nope', 1)
    assert e.value.code == 'unknown'


def test_eta_counts_slots_and_rounds():
    b = broker(cap=2)
    a, _ = admit(b, 'a', 0)
    c, _ = admit(b, 'c', 0)
    b.became_ready(a.id, EP, 60)    # expires 660
    b.became_ready(c.id, EP, 100)   # expires 700
    q = [b.request(f'q{i}', 100) for i in range(3)]
    # at t=100: slots free in 560 and 600; each wait adds a 60 s start
    assert b.eta(q[0].id, 100) == 560 + 60
    assert b.eta(q[1].id, 100) == 600 + 60
    assert b.eta(q[2].id, 100) == 560 + 600 + 60     # the next round of the first slot


def test_eta_with_a_free_slot_is_one_start():
    b = broker(cap=2)
    admit(b, 'a', 0)
    q = b.request('q', 0)     # queued, not yet ticked: one slot is free
    assert b.eta(q.id, 0) == 60


def test_queue_limit_refuses_busy():
    b = broker(cap=1, queue_max=2)
    admit(b, 'a', 0)
    b.request('b', 0)
    b.request('c', 0)
    with pytest.raises(Refused) as e:
        b.request('d', 0)
    assert e.value.code == 'busy'


def test_queued_visitor_who_stops_polling_is_dropped():
    b = broker(cap=1, poll_timeout_s=30)
    admit(b, 'a', 0)
    q = b.request('q', 0)
    b.tick(29)
    assert q.state == QUEUED
    b.tick(31)
    assert q.state == ENDED and q.end_reason == 'left the queue' and b.queue == []


def test_start_timeout_tears_down():
    b = broker(startup_timeout_s=300)
    t, _ = admit(b, 'a', 0)
    assert b.tick(301) == [('stop', t.id, 'the simulator did not start in time')]


def test_idle_ready_session_is_ended():
    b = broker(idle_s=90)
    t, _ = admit(b, 'a', 0)
    b.became_ready(t.id, EP, 40)          # nobody connected yet: idle from 40
    assert b.tick(130) == []
    assert b.tick(131) == [('stop', t.id, 'nobody connected')]


def test_connection_keeps_it_alive_and_closing_starts_idle():
    b = broker(idle_s=90)
    t, _ = admit(b, 'a', 0)
    b.became_ready(t.id, EP, 40)
    b.connected(t.id, +1, 41)
    assert b.tick(400) == []
    b.connected(t.id, -1, 400)
    assert b.tick(491) == [('stop', t.id, 'nobody connected')]


def test_renew_once_only_when_nobody_waits():
    b = broker(cap=1, renew_s=300, max_renewals=1)
    t, _ = admit(b, 'a', 0)
    b.became_ready(t.id, EP, 0)
    b.connected(t.id, +1, 0)
    b.renew(t.id, t.token, 10)
    assert t.expires == 900 and t.renewals == 1
    with pytest.raises(Refused) as e:
        b.renew(t.id, t.token, 20)
    assert e.value.code == 'limit'
    b2 = broker(cap=1)
    u, _ = admit(b2, 'a', 0)
    b2.became_ready(u.id, EP, 0)
    b2.request('waiting', 1)
    with pytest.raises(Refused) as e:
        b2.renew(u.id, u.token, 2)
    assert e.value.code == 'waiting'


def test_close_ends_everything_and_refuses_new():
    b = broker(cap=1)
    t, _ = admit(b, 'a', 0)
    q = b.request('q', 0)
    acts = b.close('budget', 5)
    assert acts == [('stop', t.id, 'budget')] and q.state == ENDED and b.queue == []
    with pytest.raises(Refused) as e:
        b.request('new', 6)
    assert e.value.code == 'closed'
    assert b.tick(7) == []
    b.reopen()
    admit(b, 'new', 8)


def test_start_failure_frees_the_slot():
    b = broker(cap=1)
    t, _ = admit(b, 'a', 0)
    q = b.request('q', 1)
    assert b.start_failed(t.id, 'no image', 2) == [('stop', t.id, 'start failed: no image')]
    assert b.tick(2) == [('start', q.id)]


def test_status_reports_capacity_and_wait():
    b = broker(cap=1)
    t, _ = admit(b, 'a', 0)
    b.became_ready(t.id, EP, 60)
    s = b.status(100)
    assert s['active'] == 1 and s['queued'] == 0 and s['open'] and s['next_slot_s'] == 560
    assert s['wait_estimate_s'] == 560 + 60
    assert 'probe' not in b.tickets


def test_ended_tickets_are_forgotten():
    b = broker()
    t, _ = admit(b, 'a', 0)
    b.end(t.id, t.token, 1)
    b.tick(100)
    assert t.id in b.tickets
    b.tick(200)
    assert t.id not in b.tickets
