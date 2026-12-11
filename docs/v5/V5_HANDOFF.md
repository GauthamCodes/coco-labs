# COCO Lab V5 handoff

Updated 11 December 2026 by Claude Code. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where things stand

- **V5.1 to V5.8 are live.** V5.8 [#79](https://github.com/GauthamCodes/coco-labs/pull/79) merged as `b72b8a84` (Pages 48727700302, build `7bb7e465`). Smoke passed 9/9, the core archive is still `acaf2d79…`, and desktop Learn takes 0.404 s live. The audit fixes (#76), the home preload (#77) and the early Learn preview (#79) are all live.
- **Same-CDN V4 reference:** draft [#78](https://github.com/GauthamCodes/coco-labs/pull/78) (do not merge; an empty commit on the v4.0.0 tree) publishes V4 at `coco-labs-staging/pr-78/`. It was closed once its measurement was recorded. Reopen it to measure again; its branch `v5/v4-reference` is kept.
- **Timing method:** Playwright's locator waits poll in steps up to 500 ms. Use `lab_web/tools/v5/first_goals_precise.mjs` (frame-precise) for goals under 2 s, interleaved against the V4 reference. `intent_paths.mjs` is fine for long goals.
- **v5.0.0 is not tagged.** It is ready and waits only for Gautham's approval (STATUS "Eight-round confirmation").

## Next, in order

1. **Gautham decides on v5.0.0.** The 8-round frame-precise comparison found no statistically significant regression attributable to V5's code (STATUS "Eight-round confirmation"). The release is ready as draft PR #82: branch `v5/release` (CITATION 5.0.0 sets the site's footer version), `../.v4-ops/publish-v50.sh`, `publish-v50-image.sh` and `v5-release-notes.md`. When approved, record the demo with `record_demo.mjs` (`G1_GPU` required), cut the README GIFs and video, and update `CITATION.cff`, `CHANGELOG.md` and README. Then tag, publish the GitHub release, and push GHCR 5.0.0.
2. Investigate the two UNRESOLVED harness effects.
   - **CI's intermittent update-isolation reload stall.** Two traces in `data/v57-live/update-isolation-stall-*.json` match. In both, build B's worker installs for about 17 s on the CI runner; the page re-requests `sw.js` during the install (the app's 15 s registration timer); the reload starts as B activates; then no request reaches the server, and the old page stops answering. It never reproduced locally, where installs finish in about 1 s. Next step: capture the service worker's console and its fetch events (CDP `ServiceWorker` and `Target` attach) in the check.
   - The slowdown when goals run back to back.
3. Decisions for Gautham: D8 (Play opens the game chooser?), D15 and D17 (look changes), and the screenshots under `docs/v5/data/v55-preview/screens/` and `v56-live/rewalk/`.
4. Staging's discover step calls the GitHub API without a token and has failed twice with 403. Adding `-H "Authorization: Bearer ${{ github.token }}"` to its `curl` would remove the anonymous rate limit (staging repository; not changed here).

Pending and non-blocking: physical phone (none connected over USB on 2026-12-10/11), local real-container driving timings, remote ROS 2 forwarding, native Safari, full WCAG 2.2 AA.

## Running the gate scripts

- Scripts and raw output live in `/home/gautham/coco_labs_ws/worktrees/.v4-ops/`, outside git. `ship.sh` merges by merge commit with `--match-head-commit`, dispatches Pages, smokes the live site and automatically reverts if the smoke fails. Stop if the revert does not restore the site.
- **`rg` trap:** the scripts call `rg`. In a Claude Code shell, `rg` is only a function, so a plain `bash script.sh` cannot see it and fails at the lid check. Launch the scripts with `export -f rg; bash ../.v4-ops/<script>.sh …`, or put a real `rg` on PATH.
- Measurements need AC, the lid open, at least 8 GB free and no FR3, Isaac or Gazebo processes. Every live audit tool now requires `G1_GPU=nvidia`, or `G1_GPU=software` for a labelled SwiftShader run. Each records and checks its renderer (`lab_web/tools/v5/audit_browser.mjs`). Wait for a quiet GPU: another browser once used 110% CPU and up to 94% of the GPU. After the 2026-12-10 reboot the driver matches the libraries, so `v5-nvidia-env.sh` is no longer needed. If `dpkg.log` shows another NVIDIA library upgrade, it will be needed again until a reboot.
- [Public staging](https://gauthamcodes.github.io/coco-labs-staging/) gives each same-repository PR its own path, with the source SHA in `pr-N/preview.json`. Refresh it with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`.
