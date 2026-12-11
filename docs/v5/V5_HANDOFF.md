# COCO Lab V5 handoff

Updated 11 December 2026 by Claude Code. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where things stand

- **V5.1 to V5.6 are live.** V5.5 [#75](https://github.com/GauthamCodes/coco-labs/pull/75) merged as `f013caa3`, and the audit fixes [#76](https://github.com/GauthamCodes/coco-labs/pull/76) as `d0dccc3f` (Pages 48657953127, build `aa0de080`). Smoke passed 9/9, and the core model archive is still `acaf2d79…`. STATUS "V5.6 · Audit fixes live" holds the re-walk and a full RTX audit of the final build.
- **v5.0.0 is not tagged.** 3 of 12 first-goal medians miss V4 +10%. Two are Play rows, where the CDN download of the WASM (identical in V4) is UNRESOLVED. The third, portrait Develop, is the V5.3 home's slower first click.
- `v5/product` and `v5/production` are merged. Keep them; branch deletion is reserved.

## Next, in order

1. **Fix the home's first click** (measured V5.3 regression, 0.4–0.6 s on the Studio starter path): preload the home's lazy chunks and stop `help.css` blocking the first paint. Ship with the exact-head gate, then rerun `first_goal_rounds` and the persona rounds on a quiet machine (G1_GPU=nvidia).
2. **Resolve the Play comparison**, or have Gautham accept it as UNRESOLVED: a same-time V4 reference on the same CDN (for example, a V4 build on the staging Pages repository) would settle it.
3. When the release gates pass: record the demo (`record_demo.mjs`, G1_GPU required), cut the README GIFs and video, and update `CITATION.cff`, `CHANGELOG.md` and README. Then publish the tag, the GitHub release and the GHCR 5.0.0 image.
4. Decisions for Gautham: D8 (Play opens the game chooser?), D15 and D17 (look changes), and the screenshots in `docs/v5/data/v55-preview/screens/` and `v56-live/rewalk/`.

Pending and non-blocking: physical phone (none connected over USB on 2026-12-10/11), local real-container driving timings, remote ROS 2 forwarding, native Safari, full WCAG 2.2 AA.

## Running the gate scripts

- Scripts and raw output live in `/home/gautham/coco_labs_ws/worktrees/.v4-ops/`, outside git. `ship.sh` merges by merge commit with `--match-head-commit`, dispatches Pages, smokes the live site and automatically reverts if the smoke fails. Stop if the revert does not restore the site.
- **`rg` trap:** the scripts call `rg`. In a Claude Code shell, `rg` is only a function, so a plain `bash script.sh` cannot see it and fails at the lid check. Launch the scripts with `export -f rg; bash ../.v4-ops/<script>.sh …`, or put a real `rg` on PATH.
- Measurements need AC, the lid open, at least 8 GB free and no FR3, Isaac or Gazebo processes. Every live audit tool now requires `G1_GPU=nvidia`, or `G1_GPU=software` for a labelled SwiftShader run. Each records and checks its renderer (`lab_web/tools/v5/audit_browser.mjs`). Wait for a quiet GPU: another browser once used 110% CPU and up to 94% of the GPU. After the 2026-12-10 reboot the driver matches the libraries, so `v5-nvidia-env.sh` is no longer needed. If `dpkg.log` shows another NVIDIA library upgrade, it will be needed again until a reboot.
- [Public staging](https://gauthamcodes.github.io/coco-labs-staging/) gives each same-repository PR its own path, with the source SHA in `pr-N/preview.json`. Refresh it with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`.
