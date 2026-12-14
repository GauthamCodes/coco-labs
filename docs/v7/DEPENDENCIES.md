# Every external dependency, and what happens if it disappears (V7.4, 2026-12-14)

COCO Lab must keep working for years at **zero cost to Gautham**. This lists everything outside this repository
that the site, the real-ROS-2 paths or CI rely on, and the plan if each goes away. **Paid services:** none.
**Expiring tokens:** none (CI uses only the per-run `GITHUB_TOKEN`). **The laptop:** only `LIVE_REMOTE`, which is
optional (see the end).

## The public site (what a visitor's browser loads)

| Dependency | Pinned how | If it disappears |
| --- | --- | --- |
| **GitHub Pages** (`gauthamcodes.github.io/coco-labs`) | n/a (hosting) | The site is offline. It is plain static files (`lab_web/dist`), so any static host can serve it: change `DEFAULT_BASE`, build, upload. |
| **jsDelivr CDN** for Pyodide | exact version `314.0.7` in `site.config.ts`; the CSP names only that directory | The browser model (Python in the browser) can't load, so Play, Learn and Research can't compute. Fix: serve Pyodide's files from Pages under the same path (they are Apache/MPL-licensed) and point `PYODIDE_INDEX_URL` at them. |
| Fonts, three.js, React and the rest | bundled at build time from `package-lock.json` | Nothing at run time; the build needs npm (below). |

## Real ROS 2 (the visitor's own machines)

| Dependency | Pinned how | If it disappears |
| --- | --- | --- |
| **GitHub Codespaces** (the visitor's free allowance; [CODESPACES.md](CODESPACES.md)) | `.devcontainer/` | The main zero-cost path is gone. Docker on the visitor's computer (below) still works; the guide says so. |
| **GHCR** image `ghcr.io/gauthamcodes/coco-ros2:5.0.0` | by digest in `.devcontainer/Dockerfile` and `hosting/image/Dockerfile.hosted` | Codespace and Docker paths can't pull. Rebuild it from `docker/coco-ros2/Dockerfile` (every input is in this repo) and push to any registry; change the two `FROM` lines. |
| Devcontainer feature `github-cli` (ghcr.io/devcontainers) | major `:1` | `coco-codespace` can't make the ports public by itself; it then tells the visitor how to do it in the PORTS tab. |
| `codespaces.new` links and `*.app.github.dev` port forwarding | `CODESPACES` in `site.config.ts`; CSP `wss://*.app.github.dev` | Change the domain in one place if GitHub changes it; the monthly check builds the container but can't see GitHub's forwarding. |
| Docker (visitor's computer) | n/a | Visitors without Docker use the Codespace. |

## Building the image and the site (CI and maintainers)

| Dependency | Pinned how | If it disappears |
| --- | --- | --- |
| **Docker Hub** `ros:jazzy-ros-base-noble`, `ros:jazzy-ros-core-noble`, `python:3.12.3-slim-bookworm`, `osrf/ros:jazzy-desktop` | by digest (multi-arch) | Already-published images keep working; a rebuild needs a mirror of the same digests. |
| **ROS 2 and OSRF apt repositories** (Jazzy, Gazebo) | not pinnable per package; the image records `packages.txt` | A rebuild gets whatever Jazzy ships then. The published image stays as it was. Jazzy is supported until May 2029; after that, the image is frozen as is. |
| **npm registry** | `lab_web/package-lock.json` (`npm ci`), Node `24.21.0` in `.nvmrc` | No new builds until a mirror is used; the deployed site is unaffected. |
| **PyPI** | `==` versions (and `--require-hashes` for the broker) | as npm |
| **GitHub Actions** (free and unlimited for public repositories, GitHub's words) | each action by full commit SHA, except `leaderboard-reverify.yml`, whose own change starts a 6-hour run (pinned when it is next touched) | CI stops; the site keeps running. `docs/MAINTAINING.md` has the build commands to run by hand. |
| GitHub's arm64 runner `ubuntu-24.04-arm` | label | Only the monthly arm64 check (V7.3) stops. |
| `tools/r2/verifier.Dockerfile` base `python:3.12.3-slim-bookworm` | exact version tag (not digest: changing that file starts the 6-hour re-verify) | as Docker Hub |

## Optional, off, or parked

| Item | State | Note |
| --- | --- | --- |
| `LIVE_REMOTE` (`wss://coco-live.taile7cb60.ts.net`) | in the CSP; works only while Gautham's laptop serves it through Tailscale Funnel | **The one laptop dependency.** Nothing fails without it (the Live tab says it can't reach it). A question for Gautham: remove it (one line in `site.config.ts`)? |
| V6.5 Azure session host | **parked** (deallocated, not deleted; `HOSTED_DEPLOYED = null`) | Its static IP and disk still bill a little on Gautham's Azure credit (he checks it himself). `hosting/infra/deploy.sh destroy` removes it. |
| Visit counter | off (`VISIT_COUNTER_ID = ''`) | |
| `COCO_HELDOUT_SECRET` | a repository secret for the leaderboard's held-out maps; does not expire | If lost: generate a new one; held-out results become re-verifiable only with the new secret. |

## Checks that keep this true

- **Daily:** `live-smoke.yml` opens the live site in a browser at 02:23 UTC and files one issue, "Daily live smoke failed", if it fails.
- **Monthly:**
  - `codespace-check.yml` builds `.devcontainer` as Codespaces does and runs it at 2 cores / 8 GB. It drives, sets a Nav2 goal, presses STOP and spawns a URDF.
  - `arm64-check.yml` does the same natively on arm64.
  - A scheduled failure of either opens an issue.
- **Monthly:** Dependabot opens grouped update PRs. `dependabot-automerge.yml` merges one only when every check on its exact head passed.
- **Monthly, by hand:** `python3 tools/v7/ci_usage.py 30 > docs/v7/data/ci-usage-<date>.json` records Actions usage.
  2026-12-14: 588 runs, 11,600 run-minutes in 30 days, all on free public-repository runners.
