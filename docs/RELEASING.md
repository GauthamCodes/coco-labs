# Releasing COCO Lab

COCO Lab uses semantic Git tags such as `v5.0.0`. The GitHub release and GHCR tag use the same version. The site takes the latest release number from `CITATION.cff`.

## Check a pull request

- Staging is switched off since 2026-12-26: its hourly job failed every time. Nothing was deleted there. `gh workflow enable pages.yml --repo GauthamCodes/coco-labs-staging` switches it on again; what follows about it holds then.
- Open the staging link at `https://gauthamcodes.github.io/coco-labs-staging/pr-<number>/`. Check `preview.json` for the exact pull request head. Staging can lag the pull request until its next successful build.
- Staging uses a separate public GitHub Pages repository and a path for each open same-repository PR. Its workflow lists open PRs hourly and can run on demand. The build job has read-only repository permissions. The Pages job publishes static files.
- A fork’s code can run in ordinary PR CI. Publishing that code to a sibling path on the owner’s Pages origin would give the page access to that origin’s browser state. Use the CI artifact for fork review. A maintainer can move a reviewed change onto a same-repository branch for staging.
- Confirm the site build, tests, parity, determinism and browser checks on the exact head. Keep known baseline failures and unsupported device checks in the milestone report.

## Deploy and publish

1. Merge the PR with a merge commit. Deploy the exact state of main with `gh workflow run lab.yml --ref main -f confirmation=DEPLOY`.
2. Run `node lab_web/tools/r3/live_smoke.mjs https://gauthamcodes.github.io/coco-labs/ <output-directory>`. Keep the smoke report and the deployed model archive hash. Roll back immediately if the live smoke fails.
3. For a release, update `CHANGELOG.md` and `CITATION.cff` in the release PR. After deploying and verifying the merge, create the semantic Git tag on that verified commit and publish the GitHub release. Tag the matching GHCR image with the version and verify its digest. Attach the refreshed demo and link the live audit from the release notes.

## Roll back a failed deployment

Run this from the COCO Lab repository with GitHub CLI authenticated and the browser smoke dependencies installed.

```bash
./scripts/rollback_pages.sh FULL_MERGE_SHA
```

The command checks the target against main and the last successful manual Pages deploy. It opens a smoke tab when the site is reachable, writes a merge revert with `git revert -m 1`, merges the revert PR, dispatches Pages, and runs the live smoke test against the restored site. If the old build is unreachable, it runs the fresh-tab smoke after redeploying. It prints the directory holding the smoke output. If the smoke test fails again, retain the reports and stop for Gautham.

## Daily check

The daily smoke job runs against the production Pages site at 02:23 UTC. When it fails, it opens an issue or adds the current run link to the open failure issue. The run keeps the smoke report as an artifact.
