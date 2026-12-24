# The last 8 Hz LiDAR run in a Codespace (2026-12-24)

One Codespace (2 cores, AMD EPYC 7763), created 00:14:47 UTC, deleted by the script 00:26:12 UTC, none left; at most
0.387 core-hours of the 0.93 Gautham approved. What it showed, and why 10 Hz stays: `docs/v8/V8_STATUS.md`.

- `summary.json` ends with the rule and its answer. `rtf_*.json` are the speeds, read from Gazebo's own clock from
  outside the Codespace; `drive_*.json` the drives; `nav_log_counts.txt` the collision-monitor stops.
- `scripts/` is what ran, from commit 008f3f66 on the branch `v9/measure-8hz`, which is never merged.
  `measure-rehearsal.yml.txt` was `.github/workflows/measure-rehearsal.yml` there: it runs the same script against a
  container in CI, with `gh_stand_in.sh` in place of `gh`.
- `rehearsal/` has both ways in, `public` and `tunnel` (run 51469419183), from before the Codespace was created. Those
  runners are faster than a Codespace, so their speeds say nothing about one.
