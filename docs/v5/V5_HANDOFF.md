# COCO Lab V5 handoff

Updated 10 December 2026 by Claude Code. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where things stand

- **V5.1 to V5.4 are live.** V5.3 [#73](https://github.com/GauthamCodes/coco-labs/pull/73) merged as `91d31370` and V5.4 [#74](https://github.com/GauthamCodes/coco-labs/pull/74) merged as `cfe3d67a`. Each Pages deploy succeeded, each live smoke passed 9/9, and the model archive hash still equals V4's `acaf2d79…`. V5.4 is the latest verified production deploy ([Pages run 48431386814](https://github.com/GauthamCodes/coco-labs/actions/runs/48431386814)). The evidence is in STATUS, under "V5.3 and V5.4 · Live".
- **V5.5 continues on `v5/home`** in the sibling `v5-home` worktree. Verified main was merged in without rewriting history (`d758dbac`). The branch carries the printable kit, browser-local feedback and JSON download, release tools, a changelog draft, and the change that defers cold offline downloads during Play and Research. No V5.5 PR is open yet.
- `v5/product` and `v5/production` are merged. Keep them; branch deletion is reserved.

## What the live measurements say

- V5.3 matched first goals: 8/12 within V4 +10%. All three Play goals and portrait Learn failed (desktop Play 20.18 s vs 4.01 s). [Comparison](data/v53-live/vs-v4.json)
- V5.4 Web Vitals: 7/12 areas passed. Play INP was 240 ms on desktop and 216 ms on the emulated phone. Concepts LCP was 7.36 s on the emulated phone. Research INP was not captured. [Vitals](data/v54-live/vitals.json)

## Next for V5.5, in order

1. Open the V5.5 PR from `v5/home`. Run the AGENTS.md suites and write the `local-tests-passed-<head>` marker in `../.v4-ops/` only after they pass. Ship it with the same exact-head gate pattern (`../.v4-ops/ship.sh`).
2. After the deferral fix is live, rerun `../.v4-ops/v53-live-measure.sh` (matched first goals) and `v54-live-measure.sh` (vitals). Compare the results with the V5.3 and V5.4 rows in STATUS. Investigate Play INP, phone Concepts LCP and the missing Research INP.
3. Run the independent fresh-session personas on production, the matched 200-run research journey and Play fps against V4's 60.19 fps.
4. Record the demo with `lab_web/tools/v5/record_demo.mjs`, cut the README GIFs and video, then update `CITATION.cff`, `CHANGELOG.md` and README. Publish the tag, the GitHub release and the GHCR 5.0.0 image only when the release gates pass. No v5.0.0 release exists yet.

Pending and non-blocking: physical phone (Gautham), local real-container driving timings, remote ROS 2 forwarding, native Safari, full WCAG 2.2 AA.

## Running the gate scripts

- Scripts and raw output live in `/home/gautham/coco_labs_ws/worktrees/.v4-ops/`, outside git. `ship.sh` merges by merge commit with `--match-head-commit`, dispatches Pages, smokes the live site and automatically reverts if the smoke fails. Stop if the revert does not restore the site.
- **`rg` trap:** the scripts call `rg`. In a Claude Code shell, `rg` is only a function, so a plain `bash script.sh` cannot see it and fails at the lid check. Launch the scripts with `export -f rg; bash ../.v4-ops/<script>.sh …`, or put a real `rg` on PATH.
- Measurements need AC, the lid open, at least 8 GB free and no FR3, Isaac or Gazebo processes. They also need `source ../.v4-ops/v5-nvidia-env.sh`, whose `/dev/shm` library directory must be recreated after a reboot. The scripts set the `balanced` profile and restore the original afterwards.
- [Public staging](https://gauthamcodes.github.io/coco-labs-staging/) gives each same-repository PR its own path, with the source SHA in `pr-N/preview.json`. Refresh it with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`.
