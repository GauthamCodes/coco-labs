# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The session broker's state machine: a queue, a cap on concurrent sessions, one session per visitor.

Pure: no I/O, no clock of its own (every call takes `now`), no randomness of its own (ids and tokens
come from an injected source). The server (server.py) drives it and performs the actions it returns:
start a container, stop a container. That keeps every rule here testable exactly.

States of a ticket:  queued -> starting -> ready -> ended
                                   \\-> ended (start failed / timed out / visitor left)
A visitor is a key the server derives (an HMAC of the client address with a salt that rotates daily);
the raw address never reaches this module.
"""
from __future__ import annotations

import dataclasses
import secrets
from typing import Callable, Optional

QUEUED, STARTING, READY, ENDED = 'queued', 'starting', 'ready', 'ended'


@dataclasses.dataclass(frozen=True)
class Limits:
    cap: int = 2                    # concurrent sessions (starting + ready); measured per VM size
    session_s: float = 600.0        # 10 minutes of driving, counted from READY
    renew_s: float = 300.0          # one renewal adds this much ...
    max_renewals: int = 1           # ... at most this many times, and only when nobody is waiting
    startup_s: float = 60.0         # the estimate of a container's start, for the wait estimate
    startup_timeout_s: float = 300.0  # a container that is not READY by then is torn down
    queue_max: int = 30             # more than this many waiting: refuse ("busy"), the site uses the MODEL
    poll_timeout_s: float = 30.0    # a queued visitor who stops polling for this long is dropped
    idle_s: float = 90.0            # a READY session with no open connection for this long is ended


@dataclasses.dataclass
class Ticket:
    id: str
    token: str
    visitor: str
    state: str
    created: float
    last_seen: float
    started: Optional[float] = None      # container start requested
    ready_at: Optional[float] = None
    expires: Optional[float] = None
    renewals: int = 0
    connections: int = 0
    idle_since: Optional[float] = None
    end_reason: Optional[str] = None
    endpoint: Optional[dict] = None      # {bridge, gateway, control_code}: set when READY
    admitted: Optional[int] = None       # admission number (1, 2, ...): the order slots were given

    def public(self, position: Optional[int], eta_s: Optional[float], now: float) -> dict:
        out = {'id': self.id, 'state': self.state, 'position': position,
               'eta_s': None if eta_s is None else round(eta_s), 'renewals': self.renewals,
               'admitted': self.admitted}
        if self.state == READY:
            out['remaining_s'] = max(0, round(self.expires - now))
        if self.state == ENDED:
            out['end_reason'] = self.end_reason
        return out


class Refused(Exception):
    """A request the broker will not take; .code is machine-readable, the site maps it to a banner."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class Broker:
    def __init__(self, limits: Limits, token_source: Callable[[int], str] = secrets.token_urlsafe):
        self.limits = limits
        self.tickets: dict[str, Ticket] = {}
        self.queue: list[str] = []           # ticket ids, first come first served
        self.closed_reason: Optional[str] = None   # set: no new sessions (budget cap, maintenance)
        self._token = token_source
        self._admissions = 0

    # -- views ------------------------------------------------------------------------------------
    def live(self) -> list[Ticket]:
        return [t for t in self.tickets.values() if t.state in (STARTING, READY)]

    def by_visitor(self, visitor: str) -> Optional[Ticket]:
        for t in self.tickets.values():
            if t.visitor == visitor and t.state != ENDED:
                return t
        return None

    def position(self, tid: str) -> Optional[int]:
        return self.queue.index(tid) + 1 if tid in self.queue else None

    def eta(self, tid: str, now: float) -> Optional[float]:
        """Seconds until this queued ticket is driving: when the slot it will get frees, plus a start.

        Slots free at each live session's expiry (a starting one counts a full session after its
        start estimate); the p-th in line takes the ((p-1) mod cap)-th soonest slot after
        (p-1) div cap full rounds. An estimate: visitors may leave early, never late.
        """
        p = self.position(tid)
        if p is None:
            return None
        L = self.limits
        frees = []
        for t in self.live():
            if t.state == READY:
                frees.append(max(0.0, t.expires - now))
            else:
                frees.append(max(0.0, t.started + L.startup_s - now) + L.session_s)
        frees += [0.0] * (L.cap - len(frees))
        frees.sort()
        k = p - 1
        return frees[k % L.cap] + (k // L.cap) * L.session_s + L.startup_s

    def status(self, now: float) -> dict:
        live = self.live()
        nxt = None
        if len(live) >= self.limits.cap:
            ends = sorted(max(0.0, t.expires - now) if t.state == READY else self.limits.session_s
                          for t in live)
            nxt = round(ends[0])
        return {'cap': self.limits.cap, 'active': len(live), 'queued': len(self.queue),
                'open': self.closed_reason is None, 'closed_reason': self.closed_reason,
                'session_s': self.limits.session_s, 'next_slot_s': nxt,
                'wait_estimate_s': None if self.closed_reason else
                round(self._wait_for_new(now))}

    def _wait_for_new(self, now: float) -> float:
        probe = Ticket('probe', '', '', QUEUED, now, now)
        self.tickets['probe'] = probe
        self.queue.append('probe')
        try:
            return self.eta('probe', now)
        finally:
            self.queue.remove('probe')
            del self.tickets['probe']

    # -- visitor actions --------------------------------------------------------------------------
    def request(self, visitor: str, now: float) -> Ticket:
        """A visitor asks for a session: a new ticket, or Refused('limit') if this visitor already has one.

        Never the existing ticket: a "visitor" is a public address, which many people can share (a school, an
        office, mobile carrier NAT), and handing back the open ticket would hand its token, URLs and control code
        to whoever else asks from that address (found by the V6.5 browser e2e, 2026-12-12)."""
        if self.closed_reason:
            raise Refused('closed', self.closed_reason)
        if self.by_visitor(visitor):
            raise Refused('limit', 'one session per visitor, and one is already open from this address')
        if len(self.queue) >= self.limits.queue_max:
            raise Refused('busy', f'{len(self.queue)} visitors are already waiting')
        t = Ticket(self._token(9), self._token(24), visitor, QUEUED, now, now)
        self.tickets[t.id] = t
        self.queue.append(t.id)
        return t

    def get(self, tid: str, token: str, now: float) -> Ticket:
        t = self.tickets.get(tid)
        if t is None or not secrets.compare_digest(t.token, token):
            raise Refused('unknown', 'no such session')
        t.last_seen = now
        return t

    def renew(self, tid: str, token: str, now: float) -> Ticket:
        t = self.get(tid, token, now)
        if t.state != READY:
            raise Refused('not_ready', 'only a running session can be renewed')
        if t.renewals >= self.limits.max_renewals:
            raise Refused('limit', 'this session has had its renewal')
        if self.queue:
            raise Refused('waiting', 'someone is waiting for a session')
        t.renewals += 1
        t.expires += self.limits.renew_s
        return t

    def end(self, tid: str, token: str, now: float, reason: str = 'visitor ended') -> list[tuple]:
        t = self.get(tid, token, now)
        return self._end(t, reason)

    def connected(self, tid: str, delta: int, now: float) -> None:
        """The proxy reports a websocket opened (+1) or closed (-1) for this session."""
        t = self.tickets.get(tid)
        if t is None:
            return
        t.connections = max(0, t.connections + delta)
        t.idle_since = None if t.connections else now

    # -- runtime reports --------------------------------------------------------------------------
    def became_ready(self, tid: str, endpoint: dict, now: float) -> None:
        t = self.tickets.get(tid)
        if t is None or t.state != STARTING:
            return
        t.state, t.ready_at, t.expires, t.endpoint = READY, now, now + self.limits.session_s, endpoint
        t.idle_since = now if not t.connections else None

    def start_failed(self, tid: str, why: str, now: float) -> list[tuple]:
        t = self.tickets.get(tid)
        return self._end(t, f'start failed: {why}') if t and t.state != ENDED else []

    # -- the clock --------------------------------------------------------------------------------
    def tick(self, now: float) -> list[tuple]:
        """Advance time. Returns actions: ('start', ticket_id) and ('stop', ticket_id, reason)."""
        L = self.limits
        actions: list[tuple] = []
        for t in list(self.tickets.values()):
            if t.state == QUEUED and now - t.last_seen > L.poll_timeout_s:
                actions += self._end(t, 'left the queue')
            elif t.state == STARTING and now - t.started > L.startup_timeout_s:
                actions += self._end(t, 'the simulator did not start in time')
            elif t.state == READY and now >= t.expires:
                actions += self._end(t, 'time is up')
            elif t.state == READY and t.idle_since is not None and now - t.idle_since > L.idle_s:
                actions += self._end(t, 'nobody connected')
        while self.queue and len(self.live()) < L.cap and not self.closed_reason:
            t = self.tickets[self.queue.pop(0)]
            self._admissions += 1
            t.state, t.started, t.admitted = STARTING, now, self._admissions
            actions.append(('start', t.id))
        # forget ended tickets after a while (their visitor may still poll once to read why)
        for t in [t for t in self.tickets.values() if t.state == ENDED and now - t.last_seen > 120]:
            del self.tickets[t.id]
        return actions

    def close(self, reason: str, now: float) -> list[tuple]:
        """No new sessions; end every live one and empty the queue (budget cap, maintenance)."""
        self.closed_reason = reason
        actions: list[tuple] = []
        for t in list(self.tickets.values()):
            if t.state != ENDED:
                actions += self._end(t, reason)
        return actions

    def reopen(self) -> None:
        self.closed_reason = None

    # -- internals --------------------------------------------------------------------------------
    def _end(self, t: Ticket, reason: str) -> list[tuple]:
        was = t.state
        if was == ENDED:
            return []
        if t.id in self.queue:
            self.queue.remove(t.id)
        t.state, t.end_reason, t.endpoint = ENDED, reason, None
        return [('stop', t.id, reason)] if was in (STARTING, READY) else []
