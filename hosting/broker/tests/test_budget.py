# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The budget guard: metering, persistence across restarts, the cap, the new month."""
import calendar

from coco_broker.budget import BudgetConfig, BudgetGuard

DEC = calendar.timegm((2026, 12, 1, 0, 0, 0))
JAN = calendar.timegm((2027, 1, 1, 0, 0, 0))


def cfg(tmp_path, **kw):
    return BudgetConfig(**{'monthly_cap_usd': 10.0, 'vm_hourly_usd': 0.5, 'fixed_monthly_usd': 1.0,
                           'state_file': str(tmp_path / 'b.json'), **kw})


def run(g, start, hours, step=60.0):
    t = start
    for _ in range(int(hours * 3600 / step)):
        t += step
        g.tick(t)
    return t


def test_meters_vm_hours_at_the_hourly_price(tmp_path):
    hits = []
    g = BudgetGuard(cfg(tmp_path), hits.append, DEC)
    run(g, DEC, 4)
    assert abs(g.vm_hours - 4) < 1e-6
    assert g.status()['spent_usd'] == 3.0 and not g.status()['capped'] and hits == []


def test_cap_fires_once_and_says_why(tmp_path):
    hits = []
    g = BudgetGuard(cfg(tmp_path), hits.append, DEC)
    t = run(g, DEC, 18)              # 18 h * 0.5 + 1 = 10.0 -> the cap
    run(g, t, 1)
    assert len(hits) == 1 and '$10.00' in hits[0] and g.status()['capped']


def test_warning_before_the_cap(tmp_path):
    g = BudgetGuard(cfg(tmp_path), lambda r: None, DEC)
    run(g, DEC, 14)                  # 8.0 of 10.0
    assert g.status()['warning'] and not g.status()['capped']


def test_restart_keeps_the_month_so_far(tmp_path):
    g = BudgetGuard(cfg(tmp_path), lambda r: None, DEC)
    t = run(g, DEC, 5)
    g2 = BudgetGuard(cfg(tmp_path), lambda r: None, t)
    assert abs(g2.vm_hours - 5) < 1e-3


def test_a_gap_is_not_billed_beyond_ten_minutes(tmp_path):
    g = BudgetGuard(cfg(tmp_path), lambda r: None, DEC)
    g.tick(DEC + 3 * 86400)          # deallocated for three days, then booted
    assert abs(g.vm_hours - 600 / 3600) < 1e-9


def test_new_month_starts_at_zero_and_uncaps(tmp_path):
    hits = []
    g = BudgetGuard(cfg(tmp_path), hits.append, DEC)
    run(g, DEC, 20)
    assert g.status()['capped']
    g.tick(JAN + 30)
    assert g.month == '2027-01' and g.vm_hours == 0 and not g.status()['capped']
