# "Run real ROS 2" guide screenshots of 2026-12-15

The site showed these until V9. Since 2026-12-24 it ships two cuts from the first two and two new pictures
(lab_web/public/guide/codespace/, made by lab_web/tools/v9/guide_pictures.py and recorded in docs/v10/MEDIA.json).
The originals were moved here, unchanged.

Taken during the first real Codespace test, 2026-12-15 (Gautham's approved test; the Codespace was deleted afterwards).
Checksums: [sha256.txt](sha256.txt).

| File | What | Source | Edits |
| --- | --- | --- | --- |
| 1-create.jpg | GitHub's "Create a new codespace" page for this repository, 2-core | Chrome screenshot, github.com/codespaces/new/GauthamCodes/coco-labs | cropped to the form (account avatar removed) |
| 2-ready.jpg | The Codespace in VS Code: README and `coco-codespace` saying ready, ports public, the link | Chrome screenshot of the Codespace | right panel cropped; the link and control code blurred |
| 3-live.jpg | Play on the public site connected LIVE to that Codespace; Nav2 driving to a goal | Playwright Chromium screenshot (tools/v7/codespace_e2e.mjs) | none |

Licence: the screenshots are this project's (Apache-2.0, like the repository). They show GitHub's and VS Code's
interfaces, which belong to their owners and are shown to explain how to use them.
