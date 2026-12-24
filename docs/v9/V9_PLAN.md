<!-- Approved by Gautham on 2026-12-23. What happened since is in V9_STATUS.md. -->

# COCO Lab V9: one designed product

## Context

The features are built, but each page came from a different milestone with its own header, width, fonts and colours. V9 adds no features. It gives the site one layout, one look and plainer words, and removes what looks generated or unfinished. Before that, it closes V8 with the 8 Hz LiDAR trial you approved.

So far I have only read the code and the stored screenshots; nothing has changed. Three causes explain much of your list:

- **The header is drawn inside each page** (20 files), so it takes that page's width and margins. That is why it moves and wraps.
- **There are 22 stylesheets and no enforced shared values.** Play's main one alone has 53 colours, 16 corner radii and 22 text sizes.
- **COCO is drawn in the wrong colours.** The converter copies the URDF's colours into the 3D file without converting them. The orange arm (`#E6731A`) comes out pale amber (`#F3B359`), and the dark grey body comes out mid grey. This is part of why COCO looks washed out, and it wasn't on your list.

## Choices to check

1. **The public site changes once.** The V9.2 and V9.3 PRs merge into a branch, `v9/site`. When every page is done, that branch merges to main and deploys. Going page by page would leave the live site half light and half dark until the end.
2. **The light/dark setting goes away.** In your direction dark means "this is live", so it can't also be a preference. Old `?theme=` links still open.
3. **COCO's path becomes orange wherever it is drawn.** The edge of a search is orange today, so it gets another colour. The Arena's picture baselines are re-recorded. Model traces and golden hashes do not change.
4. **COCO's colours are corrected.** In V9.1 the three preview screens correct them as they load the model. In V9.2 the 3D file itself is fixed, for every page. COCO's shape and the model stay the same; the file's checksum in the asset list changes.
5. **v8.0.0 waits for your yes.** I prepare all of it, then ask before tagging and publishing, as the current rules say.

## Step 0: close V8

1. Merge PR #120 (all checks green, no conflicts).
2. On `v9/lidar-8hz`:
   - Add a `lidar8` setting to `docker/coco-ros2/variant.py`: LiDAR 10 to 8 Hz, and the collision monitor's scan limit 0.2 to 0.25 s. Its separate 5.0 s default stays.
   - Add a `lidar10` setting that puts today's values back, for the comparison.
   - Bake `costrates,lidar8` in `.devcontainer/Dockerfile`.
3. Run `codespace-check` twice from that same commit, 10 containers × 5 rounds each: once at 8 Hz, once with `lidar10`. If 8 Hz has any leg-3 abort, stop there, keep 10 Hz and use no Codespace hours.
4. Do one Codespace run with `measure_8hz.sh`, adapted from `measure_10hz.sh`, on a branch that only adds SSH and is never merged. The script deletes the Codespace, and a separate guard deletes it 28 minutes after creation. That caps it at 0.93 core-hours.
5. Adopt 8 Hz only if all three hold, with no second run if it is close:
   - 0 of 50 leg-3 aborts
   - an average speed of at least 0.60 of real time, both driving by hand and in the Nav2 round
   - fewer than 84 collision-monitor stops
6. Record the numbers in `docs/v8/V8_STATUS.md` either way. No more speed tuning.

## V9.0: start

- One small PR to main: your prompt as `docs/v9/V9_PROMPT.md`, `docs/v9/V9_STATUS.md`, and pointers in `AGENTS.md` and `docs/STATUS.md`.
- Then fast-forward `~/coco_labs_ws/src/coco-labs`. It is 283 commits behind with no local changes, and your resume line needs these files there. I work in the existing worktree, `~/coco_labs_ws/worktrees/v6`.
- Reproduce every section 2 problem on the live site and save before pictures at the three sizes in `docs/v9/data/before/`.

## V9.1: three screens, then stop

Branch `v9/three-screens`, draft PR. New shared parts go in `lab_web/src/design/` and only these three screens use them. The other pages stay as they are.

**Shared values**

| | |
|---|---|
| Reading pages | page `#E9EDEF`, text `#14191D`, quiet text `#4A555D`, dividing lines `#C3CBD0` |
| Edges of fields and outlined buttons | the quiet text colour (6.5:1), because the dividing line is only 1.4:1 and WCAG asks for 3:1 |
| Live surfaces | `#12171B`, only where a simulator or viewer is running |
| Accent | COCO's orange `#E6731A`, with near-black text on it (5.8:1). Never as text on the pale page, where it is only 2.6:1 |
| Type | Barlow for text; Barlow Condensed for signs and large numerals; IBM Plex Mono for code, topics and measured values |
| Sizes | 14, 16, 18, 22, 28, 40, 64. One page-title size: 40, or 28 on a phone |
| Corners | square for pictures and panels, 4 px for buttons and fields |
| Left edge | the header, titles and text all start on the same line, on every page |

**Header.** Drawn once by `src/main.tsx`, outside the page, so it cannot move. It holds the wordmark, Drive, Learn, Build, Research, the MODEL/STACK/LIVE label and an outlined Run real ROS 2 button. On a phone it is the wordmark, the label and Menu. Help and Settings move to the footer, and behind Pause in the game. The label describes what you can operate on that page, and on model views it reads `MODEL · kinematic`, as the project rules require. A recorded piece says so in its caption, in words.

**Home**
- COCO fills the first screen in soft studio light on the pale page. Drag sideways to turn it; dragging up or down still scrolls. A still picture shows first, so loading doesn't wait for 3D, and it stays if the browser has no 3D.
- Draft sentence: "COCO is a simulated warehouse robot you can drive in your browser." Button: Drive COCO. Link: Run real ROS 2.
- Below, one scroll of real pieces, each laid out differently, with one link per destination:
  - **Driving:** a new, well-lit Depot recording beside the same robot under ROS 2 in Gazebo.
  - **Learn:** the A* and Dijkstra recording described under the lesson.
  - **Build:** COCO coming apart into its URDF links.
  - **Research:** one question with its committed result.

**Drive on a phone**
- **Choosing:** real pictures of the Depot and the Proving Ground. Tap one and you go straight in. "Build your own world" is a plain link.
- **Loading:** COCO's picture, one message, one progress line. If it is slow, that message changes and offers Start again. A shared link shows one Drive button when ready, because browsers need a tap before full screen or sound. It keeps PLAY's test name, so the 57 test scripts that look for that button still work.
- **Driving:** stick, STOP, one action button, minimap, pause, and the label. The action button reads Set goal, Go, Grab or Drop, depending on what COCO can do. A running challenge adds one line at the top.
- **Behind Pause:** challenges, AUTO, camera, the RViz-style view, ROS 2 data, connecting to ROS 2, settings, saving the run, help.
- **STOP** keeps its own layer above everything, including Pause. When connected to real ROS 2, the sheet says COCO keeps moving, because pausing does not stop it.
- Portrait and landscape both work. The "Rotate your phone" screen goes.

**Lesson: A\* against Dijkstra**
- One page you scroll instead of six tabs, with its chapter number and contents in the margin. The question comes first and the rest opens once you answer or skip it. Old `&step=` links land on their part.
- Its picture is a real recording already in the repo (`lab1c_astar`, `lab1c_dijkstra`): same map, start and goal from COCO's Nav2 costmap. Both paths cost the same, but Dijkstra checked 33,374 squares and A* checked 7,100. You drag through both searches side by side.
- A build script makes a small file from those recordings, and a test checks it against them.

**How you see it.** I send screenshots at 1440 × 900, 915 × 412 and 412 × 915, and run the real build on this laptop at `http://localhost:4174/coco-labs/`. Your phone needs a USB cable, because the browser model only runs on a secure address and the laptop's Wi-Fi address is not one. If COCO doesn't turn in Chrome on this laptop, use Firefox or the phone.

**Then I stop and wait for you.** Nothing else is restyled. If you reject it, I change the direction, not just the colours.

## V9.2: the shared system

- Move every page to the one header, button, field and panel. Delete the old stylesheets, `src/ui/tokens.ts`, the four old font packages and the old design-reference screens. Fix COCO's colours in the 3D file (`tools/assets/convert_robot.py`) and drop the V9.1 correction at load.
- Add a CI check that opens every page at the three sizes. It fails on a font, size, colour or corner outside the system, a header that moves, more than one label, or more than one orange button. Simulator drawings and the frozen `/v1/` site are exempt.
- Run the web checks on PRs into `v9/site`; today `lab.yml` only covers PRs into main.
- Tests for behaviour, truth or safety keep what they assert and only change how they find things. Tests that pin the old look are replaced and listed in the PR.

## V9.3: the other pages, one PR each

1. **Learn:** one numbered contents page of about 14 chapters. Each gathers the existing playground, lessons and side-by-side comparison for one idea. Then the remaining lessons and playgrounds.
2. **Drive on a desktop**, the older games and the results screens.
3. **Research:** questions as a list you click, the answer as the page, and one quiet index of tools with a line on each.
4. **Compare, Recordings, Inspect** and the Research tools.
5. **Build:** same layout, more room for the robot, long joint names and the XML comment folded.
6. **Run real ROS 2** and the connection pages: three steps, one picture each. The time becomes 3 to 4 minutes (212 and 233 s measured), not today's "about 6 minutes".
7. **About, Help, Privacy, Licences, Status.**

I cut each page's text by about a third and read it through as speech. Then `v9/site` gets one full look check, merges to main, deploys and passes the live smoke test. If the smoke test fails, I revert and redeploy.

## V9.4 and V9.5

- **V9.4:** hover, focus, empty, error and loading states; keyboard; reduced motion; link previews for the 23 public pages; favicon; 404 page.
- **V9.5:** new screenshots, demo video, README, changelog and version. Then I ask for your yes to release v8.0.0.

## Your section 2 list

| Problem | Cause or fix | Where |
|---|---|---|
| Header moves and wraps | drawn inside each page; now drawn once | 9.1, 9.2 |
| Five title sizes | one size, one left edge | 9.2 |
| Play looks like another site | its own fonts and colours in `src/game/*.css`, deleted | 9.1–9.3 |
| Home is cards, Play three times | real pieces, one link each | 9.1 |
| Everything is a bordered box | lines and space; boxes only for things you pick up | 9.1–9.3 |
| Weak hero clip | COCO in 3D, corrected colours, new recording | 9.1 |
| "Sessions are on the way" | stale text in `PlayHome.tsx`; link to the guide | 9.1 |
| Learn button overlaps text | page replaced | 9.3 |
| Research spacing, bare dropdown | question list | 9.3 |
| Worlds share one picture | all three use one drawing, `modes.svg`; real pictures | 9.1 |
| Challenge row cut off | moved inside the world | 9.1 |
| "All tools" is a bare list | quiet index with a line each | 9.3 |
| Four loading messages at once | robot, world and a 15 s timer each write their own; one message | 9.1 |
| Nearly 20 things over the phone game | five controls and one label | 9.1 |
| MODEL repeated | one fixed place | 9.1, 9.2 |
| Codespace picture says you pay | crop that line; say visitors use their own free quota | 9.3 |

## Verification

**Every PR**
- `npm run typecheck`, `npm test`, `npm run build`, `node tools/check_dist.mjs`, then green CI on the exact commit.
- `tools/v9/look.mjs` (new): pictures of every changed page at the three sizes, plus checks for overlaps, cut-off text and header position. I open and look at each picture.
- A fresh subagent sees only the pictures and lists what looks generated, crowded or unclear. I fix each point or say why not.
- Every old link still opens (`landing.test.ts`, `v1_links_check.mjs`), and the diff leaves `coco_lab`, the schemas and the golden files untouched.

**Safety and speed, whenever Drive or Home changes**
- STOP: `play_stop_browser.mjs`, `stop_hold_blocked.mjs`, `live_play_controls.mjs`, and STOP pressed with Pause and every sheet open.
- Play at 60 fps: `perf_play.mjs` on both laptop GPUs. The emulated phone is labelled as emulated; a real figure needs your phone on USB, and none is connected now.
- Loading: v7.1.0 and V9 built and timed alternately on this laptop, on mains power, same tool. V9 must be no slower.
- Accessibility: automated WCAG 2.2 AA checks, plus keyboard and reduced-motion passes by hand.

**Report:** everything in your section 7, kept current in `V9_STATUS.md`.

## Main files

- **Shell:** `lab_web/src/main.tsx`, new `lab_web/src/design/`, `src/ui/ModeNav.tsx` (replaced), `src/shell/TitleScreen.tsx`
- **Drive:** `src/game/PlayHome.tsx`, `PlayGame.tsx`, `GameApp.tsx`, `src/game/hud/`
- **Learn:** `src/course/CourseApp.tsx`, `src/learn/AlgorithmsPath.tsx`, `src/concepts/ConceptsApp.tsx`
- **Reused:** `src/urdf/view3d.ts` and `robot_high.glb` for COCO on Home, `src/bundle/decode.ts` for the recordings, `tools/g1/shot.mjs` for world pictures, `tools/perf/serve_dist.mjs` for the preview
- **V8 trial:** `docker/coco-ros2/variant.py`, `.devcontainer/Dockerfile`, `docs/v8/data/codespace-10hz/scripts/measure_10hz.sh`
