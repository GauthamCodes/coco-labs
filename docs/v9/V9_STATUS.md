# COCO Lab V9 · status

[Prompt](V9_PROMPT.md) (word for word, with Gautham's two later answers at its end) · [plan](V9_PLAN.md) · [design rules](DESIGN.md) ·
started 2026-12-23 from main d23498d6. Work happens in `~/coco_labs_ws/worktrees/v6` on `v9/*` branches.

**Now (2026-12-25): the whole site is rebuilt and waits for Gautham.** Everything is on `v9/site`; `main` and the public site are untouched
(`1dfefd89`, v7.1.0). This is the last stop before anything is public, as he ordered: [the site on localhost](#see-it),
[pictures of every page at the three sizes](data/final/), [what a fresh reviewer said](#what-the-last-reviewer-said), [what is not
verified](#not-verified). **Merging `v9/site` into main with its deploy, and the tag v8.0.0, each need his yes.** After it: V9.5 (README,
demo film, release notes).

## See it

```bash
cd ~/coco_labs_ws/worktrees/v6/lab_web
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
npm run build && node tools/perf/serve_dist.mjs --port 4174     # then open http://localhost:4174/coco-labs/
```

[`data/final/`](data/final/): every page on a computer, a phone held sideways and a phone held upright, side by side, and
[before and after](data/final/before_after.jpg). [`data/before/`](data/before/): the old site alone.

| Page | What it is now |
| --- | --- |
| Home | COCO itself, large, to turn by hand; one sentence, one button. Below it one scroll through what you can do, each part a real piece |
| Drive | Two worlds, chosen from real pictures. In the world: stick, STOP, one action, map, Sensors, pause. The older games are challenges in it |
| Learn | One book of 14 chapters. Each begins with a question, has something that runs in the page and something to do, and says what it is in ROS 2. Ten pages to write Python on |
| Build | COCO large on a lit floor, its 16 parts with plain names, its file on paper. Bigger wheels, a longer arm, a sensor plate are one press away |
| Research | Eight questions, each with its answer, the runs behind it and what ROS 2 did. One quiet index of tools. Recordings, Compare and "Look inside COCO" |
| Run real ROS 2 | One button, an honest time, three numbered steps with a picture each, what it costs, seven troubles as single lines |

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

## What the last reviewer said

Somebody who knew nothing about the project saw 58 pictures of the whole site, with nothing but the pages' names. Their verdict: Home's first
screen, Drive's world and Build look like one designed product; Home's lower half was too technical, Drive did not say well enough what to do
next, Learn's text had not been read aloud, and Research looked like several generations stacked. They made 31 points.

- **Wrong, and fixed:** ten recorded drives counted as a success although a person had walked through COCO; they have a mark of their own now
  and do not count · in a round the orange line and the map led home before they led to the rod · in the recordings the laser lay off the
  walls and the person stood in the wrong place (below) · chapter 1 named the wrong wheels, and a caption something that is not in its
  picture · the citation said version 3.0.0 · Home claimed more about the browser model than the data shows.
- **Words, fixed:** about 280 sentences reworded and read aloud again. One thing has one name on every page. No sayings, no word-for-word English.
  Groups of buttons show their question. Settings give their technical names.
- **Looks, fixed:** STOP is one sign everywhere · a ramp and "checked" have one colour on every plan · "What you see" begins with what one needs,
  and every mark has a sign of its own · a map fills a phone held upright, 1.4 times as large · tools with one large picture begin higher ·
  code has more room, and a wrapped line hangs · charts have a scale · "Which rod?" and the 404 page have pictures of their own · Compare's
  first drive is one on which the two methods differ · what can be pressed is underlined.
- **Kept, and why:** *forms and lists look plain:* a picture on each would be decoration. *Comments in the file one starts from are long:* the
  file is part of recorded hash chains. *Chapters share one build:* a book does.
- **Not mine to decide:** the last four questions below.

## Measured

On mains power, balanced profile, this laptop; phones are emulated (Nothing Phone (1), processor slowed 4 times). Gautham's own browser was open
and kept one processor core busy.

| | Result | Where |
| --- | --- | --- |
| Home, first paint, v7.1.0 → now | computer 800 → 704 ms, phone 864 → 780 ms; largest paint 936 → 904 and 968 → 944 ms | [`data/loading.json`](data/loading.json) |
| The price | COCO in 3D loads afterwards: the page is busy for 129 ms (it was 0) and 255 ms (35), and COCO can be turned after 2.3 and 2.5 s | same |
| Driving for a minute | median 60 pictures a second on both graphics chips and both screens; lowest second 59 on the computer, 57 on the phone. The same in a round, but once, on the NVIDIA chip, the picture stood still for 0.23 s; not explained | [`data/frame_rate.json`](data/frame_rate.json) |
| An experiment of 400 runs | 49.4 s, the same digest as in November (54.3 s) | [`data/speed/`](data/speed/) |
| STOP on the real ROS 2 stack | on 0.1 to 0.2 s after it is pressed; COCO rolls on 5 to 9 cm, then stands still. Nav2 reached all four goals | [`data/live/`](data/live/) |
| The look check, with axe (WCAG 2.2 A, AA) | 553 states of all pages at the three sizes: nothing overlaps, touches or is cut off, 0 faults | [`data/final/look.json`](data/final/look.json) |
| One design (in CI) | 239 pages: typefaces, sizes, colours, corners, header, one label, one orange button, handles of all sliders | `tools/v9/one_design.mjs` |
| Tests | 1,144 unit tests, 331 of the site's Python tools, the 18 browser checks of CI on the built site | |

## Older faults found and fixed on the way

These are on the public site today:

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
- **Black textures:** once, on the NVIDIA chip, one run drew every texture of the Depot black. It did not come back in five more runs. Not explained.
- **A usability test with people.** Two reviewers without history looked at pictures; nobody new has used the site.

## Questions for Gautham

1. May I merge `v9/site` into `main` and deploy it?
2. After that, may I tag and release v8.0.0?
3. **Corrected recordings** (branch `v9/recordings-data`): the converter had moved the person in 30 of the 100 recordings 2 m to the side and drew
   them too large. The site shows them right already; the files one can download still hold the old place. Putting that right changes one golden file
   of the converter, which your rule forbids without you.
4. The citation names "Gautham" as author, as you chose on 2026-11-07. Should it be "Gautham Anil", like the footer?
5. The leaderboard is led by your own entry, Theta*. It says so. Is that how you want it?
6. The two pictures of VS Code's questions are still to come; they complete step 2 of Run real ROS 2.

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
| The last stop | here | this page, [`data/final/`](data/final/) |
| V9.5 release v8.0.0 | after his yes | |

## For whoever works on this next

- Look at the **built** site, not at development: the order of stylesheets differs. `src/design/design.css` has every value, and the layers
  `base, parts, pages` decide what wins. `test/v9_design.test.ts` and `tools/v9/one_design.mjs` (CI) fail on anything outside it.
- `tools/v9/look.mjs SITE OUT --axe` is the look check. `learn_check`, `rounds_check` and `drive_check` read the site as a visitor does.
- A page with an address of its own is one entry in `lab_web/public_pages.json`; its card for shared links comes from `tools/v9/render_cards.mjs`.
- New fonts or icons: run `tools/assets/build_design_assets.mjs`, then `build_assets.mjs`, and commit the lists; CI's build checks them.
- An experiment's title is part of every run's hash chain. A question can be worded better, its stored title must stay
  (`src/workbench/questions.ts`).
- Every shipped picture is in [MEDIA.json](MEDIA.json) with its hash and how it was made. The film from Gazebo is unretouched.
- COCO's stack starts without Docker from `docker/coco-ros2/entrypoint.sh --level depot` with this laptop's paths, a ROS domain of its own
  and the loopback only; ready after about 45 s. `tools/v9/live_pages_probe.mjs` reads both live pages on it.
