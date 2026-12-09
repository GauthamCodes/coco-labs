# COCO Lab V5 handoff for Claude Code

Updated 10 December 2026. Gautham requested a fast wrap-up or a clean handoff. Continue the existing V5 scope and authority in [V5_PROMPT.md](V5_PROMPT.md), [V5_STATUS.md](V5_STATUS.md) and [AGENTS.md](../../AGENTS.md).

## Where to start

- Use `/home/gautham/coco_labs_ws/worktrees/v5`. The canonical checkout is `/home/gautham/coco_labs_ws/src/coco-labs`. Keep the owner’s canonical working files and evidence intact.
- V5.1 [#71](https://github.com/GauthamCodes/coco-labs/pull/71) and V5.2 [#72](https://github.com/GauthamCodes/coco-labs/pull/72) shipped. Both live smokes passed 9/9. V5.2 is the latest verified production deploy, merge `696b2a2d`, Pages run [48133782986](https://github.com/GauthamCodes/coco-labs/actions/runs/48133782986). All 11 playgrounds are live.
- V5.3 [#73](https://github.com/GauthamCodes/coco-labs/pull/73) is on `v5/product`. V5.4 [#74](https://github.com/GauthamCodes/coco-labs/pull/74) is on `v5/production` in the sibling `v5-production` worktree. Keep the merge and deployment order #73, then #74. GitHub runs take about 50 minutes.
- V5.5 has a backup branch `v5/home` in the sibling `v5-home` worktree. It has the printable kit, browser-local feedback and JSON download, release tools, a changelog draft, and a change that defers cold offline downloads during Play and Research. The final V5.5 PR, audit, media and release are open.

## Restart the release queue

The last failed hosted runs, [#73](https://github.com/GauthamCodes/coco-labs/actions/runs/48329293549) and [#74](https://github.com/GauthamCodes/coco-labs/actions/runs/48331067636), each had five successful required checks. The cross-browser job passed determinism and the 80-pose HUD check. Its legacy URL corpus failed only on the bare URL because the test waited for the old 3D home canvas. The fix checks the ready home heading and Play entry. The other 49 URL forms and six archive views passed. Watch the **new** heads and inspect any subsequent failure.

From the V5 worktree:

```bash
gh pr checks 73
gh pr checks 74
gh run list --workflow lab.yml --limit 8
gh run list --repo GauthamCodes/coco-labs-staging --limit 5
```

Use `../.v4-ops/ship-v53.sh 73 "$(git rev-parse HEAD)"` from `v5` once its exact local evidence marker is present. Use `../.v4-ops/ship-v54.sh 74 "$(git rev-parse HEAD)"` from `v5-production` for #74. The scripts check the exact heads, open a pre-deploy smoke tab, merge by merge commit, dispatch Pages and smoke the result. The second waits for successful V5.3 smoke and the exact staging SHA. See the logs and markers in `../.v4-ops/v53-checks`, `v54-checks` and `v5-handoff-*.log`. Check current processes and GitHub before relaunching a gate. Production smoke failures require immediate revert, redeploy and smoke. Stop if the revert fails.

[Public staging](https://gauthamcodes.github.io/coco-labs-staging/) uses a separate no-cost GitHub Pages repository with one path per same-repository PR. Each `pr-N/preview.json` gives its source SHA. Refresh on demand with `gh workflow run pages.yml --repo GauthamCodes/coco-labs-staging --ref main`. Fork builds use their ordinary CI artifacts until moved to a reviewed same-repository branch.

## Evidence and remaining work

- V5.4 local evidence includes 708 web unit tests, 331 Python tooling tests, deterministic model archive hash unchanged, nine update-isolation assertions and ten routes in Chromium, Firefox and WebKit. Chromium reported zero automated axe violations on those routes and passed offline Play, Concepts and Learn. Native Safari and full WCAG 2.2 AA verification remain open. Keep the daily smoke and Web Vitals pending until verified on production.
- Workbench and Play startup traces and the RTX preflight are linked in STATUS. The laptop’s installed NVIDIA libraries and loaded driver differ. `source ../.v4-ops/v5-nvidia-env.sh` loads matching 580.178.04 libraries for a benchmark shell only. It verified the RTX 4050 in Chromium and left the installed driver alone. Its extracted library directory lives in `/dev/shm` and needs recreation after a reboot. Keep AC, lid open, balanced profile for measurements, restore the original profile, check for FR3/Isaac work and keep at least 8 GB free.
- After #73 smoke, `../.v4-ops/v53-live-measure.sh` collects the matched first goals. After #74 smoke, `../.v4-ops/v54-live-measure.sh` triggers the daily workflow and collects desktop and emulated-phone vitals. Verify the deployed build before and after timing. Play and Research cache contention has a local functional check in V5.5. It has no before/after production timing yet.
- After #74, carry the saved V5.5 commits onto the verified main without rewriting public history. Run the requested independent fresh-session personas on production, compare all 12 first goals against the original V4 live evidence, and record the matched 200-run research journey and Play fps. Keep physical phone (Gautham), local real-container driving timings, and remote ROS 2 forwarding pending and non-blocking. Preserve the V4 digest and model hash.
- Record the final demo from production with `lab_web/tools/v5/record_demo.mjs`, then cut and verify the README GIFs and release video. Update `CITATION.cff`, `CHANGELOG.md` and README with the verified build. Publish the versioned tag, GitHub release and GHCR image only when the release gates pass. There is no V5.0.0 release at this checkpoint.
