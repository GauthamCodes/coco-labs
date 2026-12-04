# Repeat verification after the numerics fix

- `test_numerics_v3.py` and `test_diagnosis.py` passed all 27 focused tests.
- The rebuilt core browser model archive was `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066`.
- [Chromium](browser.json) replayed the failing benchmark route and reproduced the blocked-clearance diagnosis.
