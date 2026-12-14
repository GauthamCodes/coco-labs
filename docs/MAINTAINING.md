# Maintaining COCO Lab: release, roll back or fix it in an afternoon

For anyone looking after the site, years from now. You need a GitHub account with write access to
`GauthamCodes/coco-labs`, the GitHub CLI (`gh auth login`), Git and Node 24 (`lab_web/.nvmrc`). Docker or ROS is
needed only to change the robot stack. Nothing here costs money: Pages, Actions on a public repository and each
visitor's own Codespace are free ([v7/DEPENDENCIES.md](v7/DEPENDENCIES.md)).

## What runs by itself

| When | What | If it fails |
| --- | --- | --- |
| daily 02:23 UTC | `live-smoke.yml`: opens the live site in a browser | an issue, **Daily live smoke failed** |
| monthly, 3rd | `codespace-check.yml`: builds `.devcontainer` like Codespaces, 2 cores / 8 GB; drive, Nav2 goal, STOP, spawn | an issue, **Monthly check: the Codespace path did not start** |
| monthly, 4th | `arm64-check.yml`: the same on arm64 | an issue |
| monthly, 1st Monday | Dependabot: grouped update PRs (`[deps]`) | stays open for a person |
| every 6 h | `dependabot-automerge.yml`: merges a `[deps]` PR whose exact head is all green | comments on the PR if it can't |

Deploying is never automatic: a person deploys after merging (below).

## The afternoon checklist

1. **Read the open issues.** A smoke or monthly-check issue links its run; the run's artifact has the logs.
2. **Is it the site or the stack?**
   - *Site* (smoke failed): roll back first (below), then fix calmly on a branch.
   - *Codespace path* (codespace-check failed): open the artifact's `container.log` and `coco_logs.tgz`. Usually an
     upstream package moved: rebuild the image (below), or pin the last good digest in `.devcontainer/Dockerfile`.
   - *A `[deps]` PR is red:* read its failing check. Close it if the update is the problem, and add an `ignore` in
     `.github/dependabot.yml` with a dated comment.
3. **Change on a branch, open a PR.** CI runs the same suites as `AGENTS.md` → "Build and tests".
4. **Merge with a merge commit** once every check on the exact head is green:
   `gh pr merge N --merge --match-head-commit <full head sha>`.
5. **Deploy and smoke-test:**
   ```bash
   gh workflow run lab.yml --ref main -f confirmation=DEPLOY      # wait for it to finish
   gh workflow run live-smoke.yml --ref main                       # then this
   ```
6. **If the smoke fails, roll back:** `./scripts/rollback_pages.sh FULL_MERGE_SHA` (it reverts the merge with
   `git revert -m 1`, redeploys and smoke-tests; details in [RELEASING.md](RELEASING.md)). Never force-push `main`.

## Releasing a version

[RELEASING.md](RELEASING.md): update `CHANGELOG.md` and `CITATION.cff` in the release PR, deploy and verify, then tag
the verified merge commit, publish the GitHub release and tag the GHCR image with the same version.

## Rebuilding the robot stack image

Every input is in this repository (`docker/coco-ros2/`). Base images are pinned by digest; ROS and Gazebo packages
come from their apt repositories at build time.

```bash
gh workflow run coco-ros2-image.yml --ref main -f push_image=true -f release_tag=X.Y.Z   # builds, tests, pushes
```

Then point `.devcontainer/Dockerfile` and `hosting/image/Dockerfile.hosted` at the new digest. The PR's
`codespace-check` proves the Codespace path still starts.

## Things that are deliberate

- Labels: **MODEL** (browser model), **STACK** (recorded ROS 2 runs), **LIVE** (ROS 2 running now). Whenever the
  model drives, the page says "Browser model, not ROS 2" with one tap to run the real thing (V7.1).
- A visitor's Codespace has public ports so this site can reach it. Watching is open; driving needs the 8-character
  control code; STOP always wins. Spawned URDFs are primitive shapes only (`coco_web/coco_web/spawn.py`).
- V6.5's Azure host is parked. `site.config.ts` says how to offer it again; it costs money, so only with Gautham's yes.
- The rules for coding agents are in [`AGENTS.md`](../AGENTS.md). Progress and decisions are in `docs/v7/V7_STATUS.md`.

## Recording CI usage (monthly)

```bash
python3 tools/v7/ci_usage.py 30 > docs/v7/data/ci-usage-$(date -u +%F).json
```
