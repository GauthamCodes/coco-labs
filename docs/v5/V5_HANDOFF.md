# COCO Lab V5 handoff

Updated 10 December 2026 by Claude Code. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where things stand

- **V5.1 to V5.4 are live.** V5.3 [#73](https://github.com/GauthamCodes/coco-labs/pull/73) merged as `91d31370` and V5.4 [#74](https://github.com/GauthamCodes/coco-labs/pull/74) merged as `cfe3d67a`. Each Pages deploy succeeded, each live smoke passed 9/9, and the model archive hash still equals V4's `acaf2d79…`. V5.4 is the latest verified production deploy ([Pages run 48431386814](https://github.com/GauthamCodes/coco-labs/actions/runs/48431386814)). The evidence is in STATUS, under "V5.3 and V5.4 · Live".
- **V5.5 continues on `v5/home`** in the sibling `v5-home` worktree. Verified main was merged in without rewriting history (`d758dbac`). The branch carries the printable kit, browser-local feedback and JSON download, release tools, a changelog draft, and the Concepts caption fix. The deferred offline download was withdrawn: it had no measured benefit and was the only V5.5 change on the path of an intermittent CI update-isolation hang (STATUS, V5.5 gate). V5.5 is draft [PR #75](https://github.com/GauthamCodes/coco-labs/pull/75), with a public staging preview at `coco-labs-staging/pr-75/`.
- `v5/product` and `v5/production` are merged. Keep them; branch deletion is reserved.

## What the live measurements say

- The first V5.3 first goals and V5.4 vitals are **invalid**. They rendered on SwiftShader, because from 2026-12-08 06:06 until the 2026-12-10 reboot the installed NVIDIA libraries did not match the loaded driver. STATUS keeps those rows, marked invalid, and shows the RTX remeasurement next to them.
- RTX, quiet machine: live V5.4 vitals 11/12 (phone Concepts LCP 11.57 s), staging V5.5 vitals 12/12 (the Caption fix brings phone Concepts LCP to 1.06 s). Play INP was 56–104 ms.
- Play first goals wait on one 3.5 MB Pyodide WASM file from the Pages CDN, the same bytes as in V4. Its download took 8.5–29.6 s. The rest of each Play goal took 0.50–2.70 s. The Play comparison is UNRESOLVED, not a measured V5 regression. Non-Play single samples carry open failures that need repeated live samples after the V5.5 deploy.

## Next for V5.5, in order

1. Open the V5.5 PR from `v5/home`. Run the AGENTS.md suites and write the `local-tests-passed-<head>` marker in `../.v4-ops/` only after they pass. Ship it with the same exact-head gate pattern (`../.v4-ops/ship.sh`).
2. After V5.5 is live, rerun the matched first goals and vitals on a quiet machine with `G1_GPU=nvidia`. `../.v4-ops/v53-live-measure.sh` and `v54-live-measure.sh` now export it. Take at least three rounds of each first goal, so a single CDN sample cannot decide the 10% rule, and compare them with the RTX rows in STATUS.
3. Run the independent fresh-session personas on production, the matched 200-run research journey and Play fps against V4's 60.19 fps.
4. Record the demo with `lab_web/tools/v5/record_demo.mjs`, cut the README GIFs and video, then update `CITATION.cff`, `CHANGELOG.md` and README. Publish the tag, the GitHub release and the GHCR 5.0.0 image only when the release gates pass. No v5.0.0 release exists yet.

Pending and non-blocking: physical phone (Gautham), local real-container driving timings, remote ROS 2 forwarding, native Safari, full WCAG 2.2 AA.

## Running the gate scripts

- Scripts and raw output live in `/home/gautham/coco_labs_ws/worktrees/.v4-ops/`, outside git. `ship.sh` merges by merge commit with `--match-head-commit`, dispatches Pages, smokes the live site and automatically reverts if the smoke fails. Stop if the revert does not restore the site.
- **`rg` trap:** the scripts call `rg`. In a Claude Code shell, `rg` is only a function, so a plain `bash script.sh` cannot see it and fails at the lid check. Launch the scripts with `export -f rg; bash ../.v4-ops/<script>.sh …`, or put a real `rg` on PATH.
- Measurements need AC, the lid open, at least 8 GB free and no FR3, Isaac or Gazebo processes. Every live audit tool now requires `G1_GPU=nvidia`, or `G1_GPU=software` for a labelled SwiftShader run. Each records and checks its renderer (`lab_web/tools/v5/audit_browser.mjs`). Wait for a quiet GPU: another browser once used 110% CPU and up to 94% of the GPU. After the 2026-12-10 reboot the driver matches the libraries, so `v5-nvidia-env.sh` is no longer needed. If `dpkg.log` shows another NVIDIA library upgrade, it will be needed again until a reboot.
- [Public staging](https://gauthamcodes.github.io/coco-labs-staging/) gives each same-repository PR its own path, with the source SHA in `pr-N/preview.json`. Refresh it with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`.
