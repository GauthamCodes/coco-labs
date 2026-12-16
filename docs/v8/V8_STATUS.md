# COCO Lab V8 · status

[Prompt](V8_PROMPT.md) · started 2026-12-16 · base: v7.0.0 (a1514c48). V7's record: [V7 status](../v7/V7_STATUS.md).

## Gautham's answers, 2026-12-16

| Answer | Done |
| --- | --- |
| merge #106 | merged 068678c5 (docs only) |
| merge Dependabot #103 if every check is green | **not merged: not green.** Its `lab_web` jobs fail at "schemas are fresh": the npm group bumps the protobuf code generator, so `coco_schemas/scripts/generate.py` no longer reproduces the committed `lab_web/src/schemas/gen` (run 49431310826). Merging it means regenerating protocol code: a question for Gautham, not a silent fix |
| move the Codespace to 7.0.0, verify with one Codespace test | `.devcontainer/Dockerfile` FROM coco-ros2:7.0.0 by digest (sha256:c820c430…); the Codespace test is pending |

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V8.0 measurement harness: stages, RTF idle / driving / Nav2, CPU per process, container round gate | in progress | `docker/coco-ros2/profile_stack.sh`, `drive_load.mjs`, codespace-check |
| V8.1 start time (prebuilds, smaller image, parallel start) | prebuild cost check done (below); waiting for Gautham's yes | |
| V8.2 simulation speed ≥ 0.8 driving on 2 cores | not started | |
| V8.3 waiting screen: real progress, MODEL meanwhile, auto switch to LIVE | not started | |
| V8.4 first-visitor script + "How did it go?" issue link | not started | |
| v7.1.0 | after 1–3 | |

## Prebuild cost check (GitHub's docs, read 2026-12-16)

Sources: docs.github.com billing for Codespaces; about prebuilds; configuring prebuilds.

- Prebuild **storage is billed to the repository owner** (this repo: Gautham's personal account), $0.07 per GB-month,
  measured hourly; **each region and each retained version is a separate prebuild**. GitHub Free includes
  **15 GB-month** of Codespaces storage and 120 core-hours a month.
- **Creating** a prebuild runs a GitHub Actions workflow whose runner compute "can draw from your included compute
  usage" (the docs do not say whether a public repository's free Actions minutes cover it).
- A visitor's own Codespace (compute and its storage) is billed to the visitor, not to the owner.
- With **no payment method**, usage is **blocked** when the quota is used up; nothing is charged. With a payment
  method, usage beyond the quota is charged up to the budget.
- Controls: regions (default all), template history 1–5 versions (default 2), trigger "on configuration change"
  (only devcontainer.json and its Dockerfile) or scheduled. No option to limit machine types.

Estimate for one prebuild (not measured: only GitHub's own prebuild shows its size): the 7.0.0 image unpacks to
**2.68 GB** (run 49634459265), the repository is **0.78 GB** (GitHub API `size`); with the working tree and VS Code
server, **about 4–5 GB**. Minimal configuration (1 region, 1 version, on configuration change): **about 4–5 GB-month
of the 15 included**, held all month, plus one prebuild run per devcontainer change. Every extra region adds the
same again; template history 2 doubles it while a new version is built.
