# V10: where it stands

Order: [V10_PROMPT.md](V10_PROMPT.md). Branch `v10/look`, from `v9/release`. Nothing is merged or deployed; v8.0.0 (PR #139) waits.

## First stop: built

The Depot's light and paint, the laser in colour, Home's first scene, driving, and the flight between them. Every other page still has the old look.

- **Light.** `lab_web/tools/v10/bake_light.mjs` follows the light of the hall's lamps through the same boxes the page draws, once: a map of the floor (5 cm) and what falls
  on a surface anywhere in the air (every 50 cm, six directions). 355 KB for the Depot (`lab_web/public/light/`), 15 s on the laptop. No lamp and no shadow map is
  left in the page: every material looks its light up (`src/game/world/light.ts`), COCO, people and forklifts too. A dark base light keeps the darkest place readable.
- **Floor.** No second rendering of the hall. The floor's shader follows the line of sight, thrown back, through a coarse copy of racks and loads and up to the
  lamps, and it shows the drawn beams from below. The same on a phone, with fewer steps.
- **Paint.** The values of `shots_final.json`: uprights #1763e6, beams #ff6a13. The floor is #2b3138, a little greyer than your #2a333d, because the lamps' cold white made it blue.
- **Laser.** All 480 beams of the model's own scan and every hit, in Turbo by the distance measured, 0 to 6 m, with a scale beside it (`src/game/render/senses.ts`,
  `src/design/turbo.ts`). They start at COCO's scanner; in the target they started in front of it.
- **Home and driving share one stage** (`src/game/stage.ts`): the picture first, the live world in the same frame, then the model. The press only moves the camera.
- **A free drive in the Depot begins in the first aisle** and not at the World Spec's start, through the model's own `kidnap` input at tick 0, and 19 ticks later: where the pictures
  were taken, just as the forklift crosses. Challenges, rounds and results keep their starts.
- **Pause** has the six choices of the order. The map of the driving screen is the model's own, with what the laser hits.

## What differs from the target, and why

- Home looks east, not west: nobody walks in that aisle in the model, but a forklift crosses its end every few seconds, and its driver and the laser on it are real.
- COCO is seen from behind and the side, because the flight then only has to rise and move in; from the front it would have to turn half round in one second.

## Times

Measured with `lab_web/tools/v10/times.mjs`: a window of 412 x 915, 10 Mbit/s with 60 ms for the whole browser, no graphics chip, on mains, five times, middle value. Both builds from the same
local server (`tools/v10/serve.mjs`: HTTP/2, gzip and ten minutes of caching, as GitHub Pages). Files: `docs/v10/data/`.

| | Before | Now | Target |
|---|---|---|---|
