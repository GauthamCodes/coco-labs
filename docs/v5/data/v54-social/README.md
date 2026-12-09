# Link preview images

The share cards use COCO Lab’s own browser-model footage. The source frame is `lab_web/public/hero/robot.webp`, captured in the Depot in the [V5.3 recording](../v53-hero/README.md). The cards render their titles and descriptions from `lab_web/public_pages.json`. COCO Lab distributes the cards under the repository’s Apache-2.0 licence.

Run `node tools/v5/render_social_cards.mjs` from `lab_web` with Playwright Chromium installed. [SHA-256 manifest](SHA256SUMS) paths are relative to the repository root.
