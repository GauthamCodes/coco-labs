# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The budget guard: a hard monthly cap on what the session host costs, enforced on the host itself.

What costs money is the VM being allocated, not sessions: an allocated VM bills by the hour whether
or not anyone drives. So the guard meters the VM's own hours (persisted, so a restart cannot reset
it) at the configured hourly price, plus the fixed monthly costs (disk, public IP), and:

  - at `warn_fraction` of the cap: status says so (the site shows it);
  - at the cap: the broker closes (every session ends, the site falls back to the MODEL) and the VM
    is DEALLOCATED through Azure's API with the VM's own managed identity (an OS shutdown alone does
    not stop compute billing on Azure). The hook is injected: tests use a fake.

The month is the UTC calendar month. A new month starts at zero. The guard is a backstop below the
real controls: the subscription's own budget alert and a nightly auto-shutdown (HOSTING.md §Budget).
Pure apart from the state file; `now` is passed in.
"""
from __future__ import annotations

import dataclasses
import json
import os
import time
from typing import Callable, Optional


@dataclasses.dataclass(frozen=True)
class BudgetConfig:
    monthly_cap_usd: float          # the hard cap Gautham approves
    vm_hourly_usd: float            # the VM size's price (HOSTING.md §Cost, from the retail price API)
    fixed_monthly_usd: float = 0.0  # disk + public IP, billed whether running or not
    warn_fraction: float = 0.8
    state_file: str = '/var/lib/coco-broker/budget.json'


def month_of(now: float) -> str:
    return time.strftime('%Y-%m', time.gmtime(now))


class BudgetGuard:
    def __init__(self, cfg: BudgetConfig, on_cap: Callable[[str], None], now: float):
        self.cfg = cfg
        self.on_cap = on_cap
        self.month = month_of(now)
        self.vm_hours = 0.0
        self.last = now
        self.capped_at: Optional[float] = None
        self._load(now)

    def _load(self, now: float) -> None:
        try:
            with open(self.cfg.state_file) as f:
                s = json.load(f)
        except (OSError, ValueError):
            return
        if s.get('month') == self.month:
            self.vm_hours = float(s.get('vm_hours', 0.0))
            self.capped_at = s.get('capped_at')

    def _save(self) -> None:
        d = os.path.dirname(self.cfg.state_file)
        if d:
            os.makedirs(d, exist_ok=True)
        tmp = self.cfg.state_file + '.tmp'
        with open(tmp, 'w') as f:
            json.dump({'month': self.month, 'vm_hours': round(self.vm_hours, 4), 'capped_at': self.capped_at}, f)
        os.replace(tmp, self.cfg.state_file)

    def spent_usd(self) -> float:
        return self.vm_hours * self.cfg.vm_hourly_usd + self.cfg.fixed_monthly_usd

    def tick(self, now: float) -> bool:
        """Account the hours since the last tick. Returns True when the cap is (or already was) hit."""
        m = month_of(now)
        if m != self.month:
            self.month, self.vm_hours, self.capped_at = m, 0.0, None
        else:
            # a gap (the VM was deallocated, or the broker was down) is not billed time: count at most
            # 10 minutes per tick; the broker ticks every few seconds while the VM is up
            self.vm_hours += min(max(0.0, now - self.last), 600.0) / 3600.0
        self.last = now
        hit = self.spent_usd() >= self.cfg.monthly_cap_usd
        if hit and self.capped_at is None:
            self.capped_at = now
            self._save()
            self.on_cap(f'the monthly budget of ${self.cfg.monthly_cap_usd:.2f} is used up')
        else:
            self._save()
        return hit

    def status(self) -> dict:
        spent = self.spent_usd()
        return {'month': self.month, 'spent_usd': round(spent, 2), 'cap_usd': self.cfg.monthly_cap_usd,
                'fraction': round(spent / self.cfg.monthly_cap_usd, 3) if self.cfg.monthly_cap_usd else None,
                'warning': spent >= self.cfg.warn_fraction * self.cfg.monthly_cap_usd,
                'capped': self.capped_at is not None}


def azure_deallocate_self(log: Callable[[str], None] = print) -> None:
    """Deallocate this VM through Azure Resource Manager, authenticated by its managed identity.

    No secret exists on the VM: the token comes from the instance metadata service (IMDS), and the
    identity's only role is a custom one allowing virtualMachines/deallocate/action on this VM
    (hosting/infra/role-deallocate-self.json). Standard library only.
    """
    import urllib.request
    md = 'http://169.254.169.254/metadata'
    hdr = {'Metadata': 'true'}

    def get(url):
        with urllib.request.urlopen(urllib.request.Request(url, headers=hdr), timeout=10) as r:
            return json.load(r)
    inst = get(f'{md}/instance/compute?api-version=2021-02-01')
    tok = get(f'{md}/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/')
    url = (f"https://management.azure.com/subscriptions/{inst['subscriptionId']}/resourceGroups/"
           f"{inst['resourceGroupName']}/providers/Microsoft.Compute/virtualMachines/{inst['name']}"
           f"/deallocate?api-version=2024-07-01")
    req = urllib.request.Request(url, method='POST', data=b'',
                                 headers={'Authorization': f"Bearer {tok['access_token']}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        log(f'deallocate requested: HTTP {r.status}')
