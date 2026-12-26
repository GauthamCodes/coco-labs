# COCO Lab V9 · status

[Prompt](V9_PROMPT.md) (word for word, with Gautham's later answers at its end) · [plan](V9_PLAN.md) · [design rules](DESIGN.md) ·
started 2026-12-23 from main d23498d6. Work happens in `~/coco_labs_ws/worktrees/v6` on `v9/*` branches.

**Now: V9 is finished. It is part of v8.0.0** ([changelog](../../CHANGELOG.md), [release notes](../v10/RELEASE_NOTES.md)), whose look and speed are [V10's](../v10/V10_STATUS.md). The approved V9 became public on
2026-12-25 (#136), the smaller site the same day (#138), and Gautham approved that too. His order for the release is the last part of the
[prompt](V9_PROMPT.md). **From here only real faults get touched.** `main` is what is public.

## Fewer doors

What can be pressed on a page, without the header, counted in the page before (the approved V9) and after:

| Page | Before | After | What went, and where to |
| --- | --- | --- | --- |
| Home | 10 | 12 | The section on ROS 2 is one sentence with a link. Each clip got its action, as he asked: two links more |
| Drive | 2 worlds, 3 links | 2 worlds, 6 challenges, 1 link | "Drive COCO" on Home goes straight into the Depot |
| Challenges | 11 names, 15 with their variants | 6 | The other 9 keep their addresses |
| Pause | 13 entries | 10 | "Save this run" and "Download this world" are in ROS 2 data; "Let COCO drive to the goal" did what Set goal does |
| Learn | 14 chapters, 10 pages of code, 4 more | 14 chapters, 4 more | The ten are linked from their chapters and stand on "Write it yourself"; "For teachers" is in All pages and Help |
| Research | 8 questions, 2 links, 11 tools | 7 questions, 7 tools, 1 line | Narrow aisles: on the page about A* and Dijkstra. Benchmarks: from the Leaderboard. The fleet: from chapter 12 and its question. Draw a world: from Drive |
| Footer | 9 | 6 | Version and Licences: About. Install: Help. Settings: Pause, and Help opens them |

Every old address still opens its page, and [All pages](https://gauthamcodes.github.io/coco-labs/tools/) lists what has left a list. New:
`/drive/` (`/play/` leads there), `/urdf/`, `/leaderboard/`, `/experiments/`, `/studio/`, `/fleet/`.

## Repaired

| Fault | Now |
| --- | --- |
| Every first visit fetched about 12 MB in the background | Reading Home to its end takes **1.42 MB in all**, on a phone's screen and a computer's (15.5 MB before, measured the same way). The copy that works without a connection (10 MB, no research data) comes once somebody drives, opens a page that runs the model, or installs the app. `tools/v9/first_visit.mjs`, in CI |
| An open page must survive a deploy | It does, with a copy and without one: the next page opens in the new version, and what starts the model says "New version ready". `tools/update_isolation_check.mjs` |
| The Depot once drew all its textures black | **Explained and fixed.** The pictures the page paints for its textures lived on the graphics chip; when the browser loses the chip for a moment they go blank, and the blank ones were sent again. Reproduced every time by crashing the graphics process: 13 of 13 textures black before, none after, on both chips of the laptop. The small map lost its walls in the same way. `tools/v9/lost_chip_check.mjs` |
| The citation said "Gautham" | "Gautham Anil", given and family name apart, in `CITATION.cff`, on About and in the paper |
| Thirty recordings had the person 2 m to the side | corrected (#135), with the one golden file he allowed |
| The README showed the old site | its top part is the site as it is |

Left alone, as he asked: the picture that once stood still for 0.23 s.

## See it

```bash
cd ~/coco_labs_ws/worktrees/v6/lab_web
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
npm run build && node tools/perf/serve_dist.mjs --port 4174     # then open http://localhost:4174/coco-labs/
```

[`data/final/`](data/final/) has every page of the approved V9 at the three sizes, and [before and after](data/final/before_after.jpg).

## The list in the prompt's section 2

| Problem | Now |
| --- | --- |
| Header moves and wraps; eight title sizes | fixed: drawn once, 64 px high (56 on a phone); titles 40, or 28 on a phone. CI fails if one page differs |
| Play looks like another site | fixed: everything that is driven has one screen |
| Home is cards; Play three times; weak hero clip | fixed: COCO itself, to turn; no boxes; each place once |
| Everything is a bordered box | fixed on every page |
| "Sessions are on the way" | fixed: links to the guide |
| Research: button touches the presets, bare dropdown under an empty search box | fixed: a list of questions, no search box, a form in four parts |
| Worlds share one picture; challenge row cut off; four loading messages; nearly 20 things over the phone game | fixed |
| "All tools" is 19 plain links | fixed: "Everything on this site", in groups, a line on each |
| MODEL repeated | fixed: once on a screen, always in the same place |
| Codespace picture says GauthamCodes pays | fixed: cut below that line, and the page says what a visitor sees there |
| Learn button overlaps the text below | fixed: that page is gone, Learn begins with its contents |

His four points and the footer of 2026-12-24 are done too (#127), and so are "Sensors", the sentence on Home, the visitors' labels and
"Keep driving" (#123).

## What went where

| Before | Now |
| --- | --- |
| The course (10 modules, 20 lessons of six tabs), 11 Concepts playgrounds, the algorithms path | 14 chapters, one page each, and 10 pages to write code on. Every exercise is still there and graded by the course |
| Puzzles: next node, beat the planner, search the bays, case file detective | parts of chapters 5, 6, 10 and 13 |
| Fetch Rush · Fetch by colour · Rush Hour · Race Nav2 | "Deliver" two or three things · "Fetch a coloured rod" · "Dodge the forklifts" · "Race the recording", in either world |
| Fog Scout, Lost & Found · Race the ghost, Map the arena | "Find the marker", "Where is COCO?" · "Race COCO's planner", "Map the world" |
| Case files, the recordings library, guided tours, missions | **Recordings**: 100 drives in six tests, good and bad, each with what was measured and where from. A mission's claim stands in its chapter, and `missions/*.yaml` still holds it to its evidence |
| The arena with 5 modes and 40 switches | **Look inside COCO**: five things to watch, drawn on COCO's plan |
| Compare in 3D | **Compare**: up to four methods on the same route, with the numbers of all in one table |
| Mission Control · Connect your own robot | **COCO's ROS 2, live** · **Connect your own robot**, in three steps |

Every old address opens the page that has its content (`src/landing.ts`, `src/lesson/chapters.ts`, `tools/perf/v1_links_check.mjs`). A link
that carries somebody's score still opens and is scored again.

**Gone on purpose:** new "challenge a friend" links · stars, results screens, the menu of 12 games, the tutorial, "Rotate your phone" · the help
window with its tours · "Was this clear?" · the touch stick and tank sliders in the arena · Compare's 3D view and "timing device" ·
guided tours and missions as pages of their own · the card for the scheduled public demo · the light/dark setting · 35 old
measuring tools (at tag v7.1.0).

## What a fresh reader did with the smaller site

One agent that knew nothing about the project used the finished site on a phone's screen, with nothing but its fingers and pictures of the
screen (2026-12-25). It said what the site is, who made it and what one can do, drove, stopped and went on, fetched the red rod in 101
seconds, finished chapter 1, changed a number of the robot, and found out how to run real ROS 2, what it costs and how long it takes. It
reported 26 faults.

- **A real fault behind one line of it:** COCO stood still for 45 seconds without a word. Looking for that showed that a goal 10 to 20 cm from
  a shelf leaves COCO hanging on the shelf's corner for good: 28 of 60 drives, none of 180 with 20 cm of room
  ([`data/goals_beside_things.json`](data/goals_beside_things.json)). Such a goal goes to the nearest place where COCO fits now, and while COCO waits
  for somebody, or is stuck, the page says so for as long as it lasts.
- **The camera:** a shelf over COCO at the start of "Dodge the forklifts", and a post over half the picture. Fixed, with COCO's own way as a test.
- **Build:** a changed robot was gone after a visit to another page, and a button moved the page away from the others. Both fixed; the page says
  that Drive keeps COCO as it is.
- **Contradictions, fixed:** chapter 1 explained the other direction than the one on the screen · a steering method decides ten times a second, not
  twenty · "hold the red button", which is white by then · a finished challenge "(doing it now)" · 0.1 m in the list and 10 cm in the result · "neither"
  is quicker, although one was, by luck · "Open COCO's file" opened its parts · a rod against the clock that did not say so.
- **Covered or cut off, fixed:** the label of two kinds · the words under the search field · COCO under the ROS 2 data · GitHub's form, the Docker
  command and the citation on a phone.
- **Left as it is:** the large map lies on its side on an upright phone, so that it fills the screen, and the small one does not · links to GitHub
  carry no sign · Home does not mention the book by name.

## What the reviewer of the approved V9 said

Somebody who knew nothing about the project saw 58 pictures of the whole site and made 31 points. Home's first screen, Drive's world and Build
looked like one designed product to them; the rest did not yet. Wrong things were fixed (ten recorded drives counted as a success although a person
had walked through COCO; the laser lay off the walls in the recordings; the orange line led home before it led to the rod), about 280 sentences were
reworded, and tools, maps and charts were tidied. Kept: forms and lists look plain, because a picture on each would be decoration; the comments in
the file one starts from are long, because the file is part of recorded hash chains; the chapters share one build, as a book's do.

## Measured

On mains power, balanced profile, this laptop; phones are emulated (Nothing Phone (1), processor slowed 4 times). Gautham's own browser was open
and kept one processor core busy.

| | Result | Where |
| --- | --- | --- |
| Home, first paint: v7.1.0 → approved V9 → now | computer 800 → 704 → **648 ms**, phone 864 → 780 → **744 ms** (the approved one came out at 720 and 776 on the day of the last measurement) | [`data/loading.json`](data/loading.json), [`data/loading_smaller.json`](data/loading_smaller.json) |
| COCO in 3D, which loads afterwards | can be turned after 2.1 s on the computer and 2.3 s on the phone (2.3 and 2.4 before); the page is busy for 151 and 276 ms meanwhile (148 and 232) | same |
| Reading Home to its end, everything that arrives | 15.5 → **1.42 MB**, on both screens | [`data/first_visit.json`](data/first_visit.json) |
| Driving for a minute | median 60 pictures a second on both graphics chips and both screens; lowest second 59 on the computer, 57 on the phone. The same in a round, but once, on the NVIDIA chip, the picture stood still for 0.23 s; not explained | [`data/frame_rate.json`](data/frame_rate.json), and after the changes to the textures [`data/frame_rate_smaller.json`](data/frame_rate_smaller.json) |
| An experiment of 400 runs | 49.4 s, the same digest as in November (54.3 s) | [`data/speed/`](data/speed/) |
| STOP on the real ROS 2 stack | on 0.1 to 0.2 s after it is pressed; COCO rolls on 4 to 9 cm, then stands still. Nav2 reached all four goals. Measured on the approved V9 and again on the smaller site | [`data/live/`](data/live/), [`smaller/`](data/live/smaller/) |
| The look check, with axe (WCAG 2.2 A, AA) | 559 states of all pages of the smaller site at the three sizes: nothing overlaps, touches or is cut off, 0 faults | `tools/v9/look.mjs` |
| One design (in CI) | every page and every public address: typefaces, sizes, colours, corners, header, one label, one orange button, handles of all sliders | `tools/v9/one_design.mjs` |
| Tests | 1,158 unit tests, 331 of the site's Python tools, the 18 browser checks of CI on the built site | |

## Older faults found and fixed on the way

These were on the public site until V9 replaced it:

- *Learn:* the tests of three exercises could never finish in a browser ("Why paths keep their distance", "Benchmark your own planner",
  "Choose the lookahead"). In "Next node" two squares had the same sum and only one counted. Checking a chosen moment took about 10 s.
- *Drive:* a window that loses the focus while W is held drove on · W right after R was lost in a slow frame · without a fast graphics chip the
  page stood still for 13 to 19 s · COCO's colours were wrong.
- *Studio:* the 5-second limit for the reader's code also stopped COCO's own methods.
- *Build:* missing mesh files left an empty picture · the view stayed black after the graphics card was lost.
- *Live, found on the real stack:* Nav2's old route was drawn again after STOP · it could say "You are driving" with STOP on · bays of
  another world on the Depot's map · the keys did nothing right after "Drive it" · the comparison with your own robot counted the time spent
  waiting ([`data/live/`](data/live/)).
- *Privacy* did not say that GitHub stores the address of every visitor. The citation names version 3.0.0.
- *Recordings:* the laser lay off the walls (10 cm on average, now 2), because it was drawn from where COCO was and not from where it believed it
  was. The person in the crossing drives stood 2 m off. Ten drives counted as a success although the person had walked through COCO.
- *Rounds:* the orange line led home before it led to the rod.

## Not verified

- **A fresh GitHub Codespace** with the new pages: no further run is approved. The real stack ran on this laptop instead, and in CI's container.
- **A real phone:** none was connected. Every phone picture, speed and loading time is emulated.
- **Safari by hand.** CI runs its WebKit checks (Playwright), which is not the same browser.
- **The commands of chapter 14** were not typed in a real Codespace.
- **A usability test with people.** All three reviewers were agents without history: two looked at pictures, one used the site on an emulated phone.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| 0. Close V8 | done; 8 Hz tried twice, 10 Hz stays, subject closed | #120, #122, `docs/v8/V8_STATUS.md` |
| V9.0 start, before pictures | done | #121, [`data/before/`](data/before/) |
| V9.1 three screens | approved, merged into `v9/site` | #123, `data/v91/` |
| V9.3 Research, Build, Run real ROS 2 | approved, merged with his fixes and the footer | #124 to #127, `data/v93/` |
| V9.3 Learn · older games · small pages, Recordings, Compare, live pages | merged | #128 · #129 · #130, #131; `data/learn/`, `data/live/` |
| V9.2 one shared system | merged | #132 |
| V9.4 the small things | merged | #133 |
| The last look: a fresh reviewer, and what came of it | merged | #134 |
| The last stop | approved on 2026-12-25 | [`data/final/`](data/final/) |
| Corrected recordings | merged | #135 |
| V9 public | merged into main and deployed | #136 |
| The smaller site | merged and deployed on 2026-12-25 (run 51781427373); the last comment there has what was checked on the public address | #138 |
| Release v8.0.0 | changelog, version, the places for two pictures of VS Code, and a stricter rule for updates that merge by themselves; released on 27 December 2026 with V10 | #139 |

## For whoever works on this next

- Look at the **built** site, not at development: the order of stylesheets differs. `src/design/design.css` has every value, and the layers
  `base, parts, pages` decide what wins. `test/v9_design.test.ts` and `tools/v9/one_design.mjs` (CI) fail on anything outside it.
- `tools/v9/look.mjs SITE OUT --axe` is the look check. `learn_check`, `rounds_check` and `drive_check` read the site as a visitor does.
- A page with an address of its own is one entry in `lab_web/public_pages.json`; its card for shared links comes from `tools/v10/cards.mjs`.
- New fonts or icons: run `tools/assets/build_design_assets.mjs`, then `build_assets.mjs`, and commit the lists; CI's build checks them.
- An experiment's title is part of every run's hash chain. A question can be worded better, its stored title must stay
  (`src/workbench/questions.ts`).
- Every shipped picture is in [MEDIA.json](../v10/MEDIA.json) with its hash and how it was made. The film from Gazebo is unretouched.
- Step 2 of Run real ROS 2 has a place for a picture of each question that VS Code asks. `tools/v9/vscode_pictures.py` puts one in and paints over
  what must not be read (the access code). Without a picture nothing is shown there.
- COCO's stack starts without Docker from `docker/coco-ros2/entrypoint.sh --level depot` with this laptop's paths, a ROS domain of its own
  and the loopback only; ready after about 45 s. `tools/v9/live_pages_probe.mjs` reads both live pages on it.
