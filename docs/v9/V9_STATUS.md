# COCO Lab V9 · status

[Prompt](V9_PROMPT.md) (word for word) · [approved plan](V9_PLAN.md) · started 2026-12-23 from main d23498d6.
Work happens in `~/coco_labs_ws/worktrees/v6` on `v9/*` branches.

**Next step:** finish V9.1's Drive screen (see "Where V9.1 stopped" below), then the look check, then stop for Gautham.

## Where V9.1 stopped (2026-12-23, usage limit)

Branch `v9/three-screens`, pushed, no PR yet. The last commit is unfinished work: the type-check fails in
`src/game/world/day.ts` and `flat.ts` only. Nothing below has been through vitest, a build or the look check.

- **Merge first:** #121 (V9 start) and #122 (8 Hz record), each when its last checks are green, with a self-review.
  Then fast-forward the canonical checkout and remove the `v9-lidar` worktree.
- **Home:** drawn and wired. Missing: the two short clips (`public/home/depot`, `gazebo`; .mp4 and .webp) and a new
  portrait picture from `tools/v9/render_stills.mjs`.
- **Drive:** every part is written in `src/drive/` and type-checks; none has been opened in a browser and **nothing is
  wired in**. `PlayGame.tsx` and `GameApp.tsx` still draw the old screen. To do:
  - `PlayGame`: when `p.game === 'free'`, return the new screen (`Loading`, `MiniPlan` + `Speed`, `Corner`, notes,
    `FloatJoystick cls="dr"`, `ActionButton`, `StopButton`, the sheets, `Data`, `FullPlan`); drop the old free-drive
    branches. `GameApp`: `Worlds` instead of `PlayHome`; no old pause or settings screen for free drive.
  - Begin by itself when ready and `startAsked()`; Start again and a quality change call `askToStart()`.
  - Safety: a mouse press on a HUD button must not take focus (else Space presses that button instead of STOP); let go of
    the stick and keys when a sheet opens; only STOP stays usable beside a sheet; help is a page in the sheet, because the
    shared help dialog is modal and would block STOP.
  - LIVE: pause the model again when the connection comes up (a sheet closed meanwhile resumes it); give LIVE its own
    `Recorder`, so a saved model run never holds LIVE frames.
  - Then delete `LiveConnect`, `CodespaceWait`, `ChallengeSheet`, `PlayHome`; take `DOCKER_COMMAND` from
    `src/live/container.ts`; update the tests and tools that look for the old names.
- **The world by day** (`day.ts`, `flat.ts`): half written. Missing: chooser pictures (`public/drive/depot`, `proving`
  .webp), the clips, `docs/v9/MEDIA.json`, `test/v9_day_look.test.ts`.
- **Lesson:** only the earlier stub and the search race (`src/design/SearchRace.tsx`); the page is not written.
- **Fonts, licences, Home tests:** mostly written, not run. `test/v6_home_doors.test.ts` is replaced by
  `test/v9_home.test.ts`; check that nothing it asserted about truth or old links was lost.

## Decided with the plan (Gautham, 2026-12-23)

1. The public site changes once. V9.2 and V9.3 PRs merge into `v9/site`; that branch merges to main when every page is done.
2. The light/dark setting goes away: dark means a simulator or viewer is running. Old `?theme=` links still open.
3. COCO's path is orange wherever it is drawn. The edge of a search gets another colour, and the Arena's picture
   baselines are re-recorded. Model traces and golden hashes do not change.
4. COCO's colours are corrected: the 3D file showed `#E6731A` as `#F3B359` because `convert_robot.py` wrote sRGB
   values where glTF expects linear ones. V9.1 corrects them as the three screens load the model; V9.2 fixes the file.
5. v8.0.0 is prepared, then waits for Gautham's yes before a tag or release.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| 0. Close V8 | #120 merged (d23498d6). 8 Hz: 0/50 leg-3 aborts in CI, but the one Codespace run measured nothing (no connection from outside), so 10 Hz stays. Record: #122, open | `docs/v8/V8_STATUS.md` on `v9/lidar-8hz` |
| V9.0 start, before pictures | done | [`data/before/`](data/before/), `lab_web/tools/v9/look.mjs` |
| V9.1 three screens | in progress, see above | |
| V9.2 shared system | waits for V9.1's approval | |
| V9.3 other pages | | |
| V9.4 small things | | |
| V9.5 release v8.0.0 | | |

## The list in the prompt's section 2, reproduced on the live site (2026-12-22, build 70f2c78a)

Pictures at 1440 × 900, 915 × 412 and 412 × 915 (the phone is emulated) with measurements in `data/before/look.json`.

| Problem | Before, measured | Now |
| --- | --- | --- |
| Header moves and wraps | wordmark x = 90 Home, 24 Concepts, 12 Learn, URDF Studio and Research, 288 algorithms, 331 Run real ROS 2; 63 or 119 px high. On a phone: 63 to 204 px high | open |
| Title sizes | 18.4, 28, 32, 36, 40, 52, 56 and 86.4 px | open |
| Play looks like another site | Chakra Petch and Inter against Outfit and Manrope; orange against cream | open |
| Home is cards; Play three times | 9 bordered boxes on one page | open |
| Everything is a bordered box | 14 boxes on Play, 13 on Learn, 11 on Concepts | open |
| Weak hero clip | `home-desktop.jpg` | open |
| "Sessions are on the way" | `drive-desktop.jpg` | open |
| Learn button overlaps the text below | found by the overlap check at all three sizes | open |
| Research: button touches the presets; bare dropdown | `question-desktop.jpg` | open |
| Three worlds share one picture | `drive-desktop.jpg` | open |
| Challenge row cut off mid-card | found by the cut-off check | open |
| "All tools" is 19 plain links | `full-tools-desktop.jpg` | open |
| Four loading messages at once | `loading-held-landscape-18s.jpg` (3D files held back 40 s to reproduce it) | open |
| Nearly 20 things over the phone game | `game-landscape.jpg`, `game-portrait.jpg` | open |
| MODEL repeated | 3 times in the phone game, 7 on Play, 9 on Recordings | open |
| Codespace picture says GauthamCodes pays | `full-ros2-desktop.jpg` | open |

Found while measuring, not in the prompt:

- Run real ROS 2 is 440 px wider than a phone's screen: the `docker run` line does not wrap.
- In portrait, "Back to games" lies over the loading text, and a "Rotate your phone" sheet covers PLAY.
- In the upright phone game, the ROS log box lies over the driving stick and its text is cut off.
- In phone landscape, URDF Studio's sliders overlap the numbers and Apply buttons next to them.

Across all pages: 7 font families, 53 text sizes, 28 text colours, 38 fill colours, 15 corner radii.

## Not verified

- A real phone: none is connected. Phone pictures and timings are emulated until one is on USB.
