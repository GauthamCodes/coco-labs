# COCO Lab V5 handoff

Updated 11 December 2026 by Claude Code. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where things stand

- **V5.1 to V5.5 are live.** V5.5 [#75](https://github.com/GauthamCodes/coco-labs/pull/75) merged as `f013caa3` (Pages 48606367065). Smoke passed 9/9, and the model archive was still `acaf2d79…`. The post-deploy RTX audit and the independent fresh-session persona audit are in STATUS under "V5.5 · Live and the independent audit".
- **Audit fixes continue on `v5/home`.** D1 (P1, research significance on rounding) plus D2–D7, D9, D10, D13, D14 and D16 are fixed after `f013caa3`. **D1 changes the model archive hash on purpose:** `exp_stats.py` and the course files are in the archive, so `verify-*.sh` must expect the new SHA-256 after that deploy. Experiment digests do not change.
- `v5/product` and `v5/production` are merged. Keep them; branch deletion is reserved.

## Next, in order

1. Ship the audit fixes as their own PR with the exact-head gate. Update the model hash in a new `verify-*.sh` from the built archive before shipping, and record old → new in STATUS.
2. After that deploy, rerun the persona endpoints over three quiet-machine rounds (the `v55_persona_rounds` method in STATUS), and the first goals and vitals with `G1_GPU=nvidia`. Re-walk D1–D16 on live.
3. Record the demo with `lab_web/tools/v5/record_demo.mjs` (it now needs `G1_GPU`), cut the README GIFs and video, and update `CITATION.cff`, `CHANGELOG.md` and README. Publish the tag, the GitHub release and the GHCR 5.0.0 image only when the release gates pass. No v5.0.0 release exists yet.
4. Decisions for Gautham: D8 (whether Play opens the game chooser), D15 and D17 (look changes), the Play-vs-V4 comparison that remains UNRESOLVED (network time; no same-time V4 reference exists), and the caption screenshots.

Pending and non-blocking: physical phone (none was connected over USB on 2026-12-10), local real-container driving timings, remote ROS 2 forwarding, native Safari, full WCAG 2.2 AA.

## Running the gate scripts

- Scripts and raw output live in `/home/gautham/coco_labs_ws/worktrees/.v4-ops/`, outside git. `ship.sh` merges by merge commit with `--match-head-commit`, dispatches Pages, smokes the live site and automatically reverts if the smoke fails. Stop if the revert does not restore the site.
- **`rg` trap:** the scripts call `rg`. In a Claude Code shell, `rg` is only a function, so a plain `bash script.sh` cannot see it and fails at the lid check. Launch the scripts with `export -f rg; bash ../.v4-ops/<script>.sh …`, or put a real `rg` on PATH.
- Measurements need AC, the lid open, at least 8 GB free and no FR3, Isaac or Gazebo processes. Every live audit tool now requires `G1_GPU=nvidia`, or `G1_GPU=software` for a labelled SwiftShader run. Each records and checks its renderer (`lab_web/tools/v5/audit_browser.mjs`). Wait for a quiet GPU: another browser once used 110% CPU and up to 94% of the GPU. After the 2026-12-10 reboot the driver matches the libraries, so `v5-nvidia-env.sh` is no longer needed. If `dpkg.log` shows another NVIDIA library upgrade, it will be needed again until a reboot.
- [Public staging](https://gauthamcodes.github.io/coco-labs-staging/) gives each same-repository PR its own path, with the source SHA in `pr-N/preview.json`. Refresh it with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`.
