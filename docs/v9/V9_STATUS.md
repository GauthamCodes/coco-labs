# COCO Lab V9 · status

[Prompt](V9_PROMPT.md) (word for word, with Gautham's answer of 2026-12-24 at its end) · [approved plan](V9_PLAN.md) ·
[design rules](DESIGN.md) · started 2026-12-23 from main d23498d6. Work happens in `~/coco_labs_ws/worktrees/v6` on `v9/*` branches.

**Now (2026-12-25, morning): every page is rebuilt.** Gautham approved Research, Build and Run real ROS 2 on 2026-12-24 and asked for
everything that is left without stopping page by page. Learn (#128) and the older games (#129) are in `v9/site`; the small pages, Recordings,
Compare, Look inside COCO and the two live pages follow from `v9/tools`. Then V9.2 (old styles, fonts and tokens out, a CI check that
fails on an old page) and V9.4 (the small things, the guides). **One more stop before anything is public**: the whole site on localhost,
pictures of every page at the three sizes, a fresh reviewer's list, and what is not verified. Merging `v9/site` into main and tagging
v8.0.0 both need his yes. Nothing is public: main is still `1dfefd89`.

## See it

```bash
cd ~/coco_labs_ws/worktrees/v6/lab_web
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
npm run build && node tools/perf/serve_dist.mjs --port 4174     # then open http://localhost:4174/coco-labs/
```

Pictures at the three sizes: [`data/learn/`](data/learn/) (every chapter), [`data/v93/`](data/v93/) (Research, Build, Run real ROS 2, before and after), [`data/v91/`](data/v91/) (Home, Drive, the lesson).

| Page | What it is now |
| --- | --- |
| Research | Eight questions you can read, each with its answer and who did better how often. An answer shows what the two methods did on the same route, seen from above and drawn from the stored runs; under it every run, how sure it is, and what ROS 2 did. One quiet index of tools |
| Build | COCO large on a lit floor, its 16 parts with plain names, its file on paper. Bigger wheels, a longer arm and a sensor plate are one press away; "Your changes" shows the old line, then the new one |
| Run real ROS 2 | What ROS 2 is, one button, an honest time, a real picture. Three numbered steps with a picture each, what you get and what it costs, seven troubles as single lines, two other ways |
| Learn | One book of 14 chapters, each with a picture of its own and one question that comes first. Every chapter has something that runs in the page, something to do, and what the same looks like in ROS 2. Ten pages to write Python on. Glossary, progress, and what teachers need |

## Gautham's decisions of 2026-12-24, all done

1. Drive has a "Sensors" button (key V): laser, map and planned path in the world. Nothing else was added to the screen.
2. Home says under its headline that you can also learn how a robot finds its way and test your own ideas.
3. Visitors read "Browser model", "Recorded ROS 2" or "Live ROS 2", once on a screen, explained behind a tap. Research, the data and
   the docs keep MODEL, STACK and LIVE. AGENTS.md says so.
4. Pause has "Keep driving".
5. 8 Hz LiDAR: one last Codespace run, 0.543 of real time where 0.60 was needed. **10 Hz stays and the subject is closed**
   (`docs/v8/V8_STATUS.md`).
6. PR #123 merged into `v9/site` once its CI was green (12 of 12). No deploy.

## The list in the prompt's section 2

| Problem | Now |
| --- | --- |
| Header moves and wraps; eight title sizes | fixed on every V9 page: drawn once, 64 px high (56 on a phone); titles 40, or 28 on a phone |
| Play looks like another site | fixed: everything that is driven has one screen |
| Home is cards; Play three times; weak hero clip | fixed: COCO itself, to turn; no boxes; each place once |
| Everything is a bordered box | fixed on the V9 pages |
| "Sessions are on the way" | fixed: links to the guide |
| Research: button touches the presets, bare dropdown under an empty search box | fixed: a list of questions, no search box, a form in four parts |
| Worlds share one picture; challenge row cut off; four loading messages; nearly 20 things over the phone game | fixed |
| "All tools" is 19 plain links | Research's own have a line each; the old page itself follows |
| MODEL repeated | fixed on the V9 pages: once per screen |
| Codespace picture says GauthamCodes pays | fixed: cut below that line, and the page says what a visitor sees there |
| Learn button overlaps the text below | fixed: that page is gone, Learn begins with its contents |

## What went where in Learn

| Before | Now |
| --- | --- |
| The course: 10 modules, 20 lessons of six tabs each | 14 chapters, one page each, and 10 pages to write code on. Every exercise is still there and still graded by the course |
| 11 Concepts playgrounds | the part "watch" or "try it" of their chapter, with more to do than before |
| The algorithms path (4 steps) | chapters 4 to 7 |
| Puzzles: next node, beat the planner, search the bays, case file detective | parts of chapters 5, 6, 10 and 13. A link that carries somebody's answer opens there and is scored again |
| Notes on six planners and on late commands | links from chapters 5 and 7 to the prepared experiment |
| "Was this clear?", kept on the device | gone; "Report a problem" is in the footer |

Old addresses all land on the right part (`src/lesson/chapters.ts`, `test/v9_chapters.test.ts`).

## What went where in Drive

| Before | Now, behind Pause and "Challenges", in either world |
| --- | --- |
| Fetch Rush | "Deliver" two things, or three; six different rounds |
| Fetch by colour | "Fetch a coloured rod" |
| Rush Hour | "Dodge the forklifts" |
| Race Nav2 | "Race real ROS 2", against the same recording |
| Fog Scout, Lost & Found (2D pages of their own) | "Find the marker", "Where is COCO?": in the 3D world, a new place each time |
| Race the ghost, Map the arena (in the arena) | "Race COCO's planner" (its three routes), "Map the world" |
| Next node, beat the planner, search the bays, case file detective | chapters 5, 6, 10 and 13 of Learn |
| Stars, a results screen for each, a menu with 12 games, a tutorial, "Rotate your phone" | one line at the end, in words, with the model's own numbers |

Every old address opens the same thing (`src/landing.ts`, `test/v9_rounds.test.ts`), and bests are kept under their old names. A link
that carries somebody's score still opens and is scored again; **the new pages do not make such links any more.**

## What went where in Research and Run real ROS 2

| Before | Now |
| --- | --- |
| Case files, the recordings library, guided tours, missions | one page, **Recordings**: 100 drives of COCO's real software in six tests, good and bad, each with what was measured and where from, and two questions they answered. A mission's claim stands in the chapter it belongs to, and `missions/*.yaml` still holds each claim to its evidence |
| The arena with 5 modes, 40 switches and its own look | **Look inside COCO**: five things to watch (finding a way, knowing where it is, drawing a map, following the way, choosing where to look), drawn on COCO's plan |
| Compare in 3D, up to four worlds at once | **Compare**: up to four methods on the same way, drawn flat and from close by, with the numbers of all of them in one table |
| Mission Control | **Inside COCO's ROS 2**: its map, its plan, who turns the wheels. To drive it in 3D there is Drive |
| Connect your own robot | **Your own robot**, in three steps; the same drive in the browser beside it |

Every old address opens the page that has its content (`src/landing.ts`, `tools/perf/v1_links_check.mjs`).

## What a reviewer without history said (45 pictures of the three pages, no context)

"The faults are in words and priorities more than in looks." Its 37 points and what became of them:

- **Fixed, Research:** it never said what is compared, nor why fewer is better · nothing showed COCO or its floor · the small charts
  could not be read · "On 8 of 30 drives" did not sound like winning · the rows did not look like links · tools had two names each ·
  "places", "squares" and "expansions" for one thing · no robotics terms beside the plain ones · the ROS 2 table came before the
  sentence on what ROS 2 did not record · the marked column had nothing to do with the text · the key did not match the chart on a
  phone · results and player lay below the screen · sentences in the code were cut off · every map had its own signs · the experiment
  form and "Draw a world" gave unclear orders · the leaderboard did not say what decides, which way is good, or that its first entry
  is the maker's own.
- **Fixed, Build:** the orange button was on the hardest action · the file opened with a machine's note · corner marks looked like
  stray lines · new lines stood above old ones, tinted whole · "16 links" and three parts without a name · on a phone switches came
  before any part · black tyres on a black floor.
- **Fixed, Run real ROS 2:** the page never said what ROS 2 is or what runs there · the GitHub account came too late, and the time
  meant nothing to a visitor · the large picture looked like a running game · step 2's picture did not show the two questions · on a
  phone the warning came after the button.
- **Kept, and why:** *MODEL in Research*: Gautham's decision. *A label on Run real ROS 2 although nothing runs there*: its pictures are
  recordings, so it says "Recorded ROS 2". *The Drive button on "Draw a world" before there is a goal*: you can drive there without
  one; the words say it now. *A part opens inside the list*: it keeps its place among the others. *Benchmarks inside the Leaderboard, the
  drawing tool under Build*: taste, and old links would change their meaning. *A picture of VS Code's two questions*: we have none, and
  drawing one would not be real; their words are quoted instead.
- **Then open, now done:** nobody signed the site. The footer says "COCO Lab, by Gautham Anil", with his page behind the name.

Afterwards every sentence on the three pages was read aloud. That found a doubled word, "very unlikely to be luck" where the test says once in
64 tries, and lines nobody would say; all corrected.

## Measured

On mains power, balanced profile, Intel graphics where not said otherwise, this laptop; phones are emulated.

| | Result | Where |
| --- | --- | --- |
| Home, first paint, v7.1.0 → V9.1 | desktop 820 → 704 ms, phone 868 → 788 ms; largest paint 960 → 960 and 976 → 956 ms (NVIDIA) | [`data/loading.json`](data/loading.json) |
| The price | COCO in 3D loads afterwards: 0.7 MB more, the page busy for up to 0.2 s longer. Not for visitors who save data | same |
| Driving for a minute | median 60 pictures a second on both graphics chips, lowest second 58 | [`data/frame_rate.json`](data/frame_rate.json) |
| An experiment of 400 runs | 49.4 s, the same digest as in November (54.3 s) | [`data/speed/`](data/speed/) |
| Testing one's own algorithm on 50 routes | in turn: old 36 and 40 s, new 39 and 39 s; one run 5.7 to 5.9 s in both | same |
| Look check with axe (WCAG 2.2 A, AA) | 102 states of these three pages at the three sizes: nothing overlaps, touches or is cut off, 0 faults. Text over the 3D view has 4.7:1 or more | [`data/v93/look.json`](data/v93/look.json) |
| Learn, every part of every chapter, with axe | 244 states at the three sizes. Nothing overlaps or is cut off; what it found (a caption's role, a name that differed from the words on it, one text under 14 px, a box without keyboard) is fixed | [`data/learn/look.json`](data/learn/look.json) |
| Every round and challenge | opened at the three sizes: 21 of 21 say what to do and fit. COCO played each to its end by its own button | `tools/v9/rounds_check.mjs` |
| Drive on the real ROS 2 stack | STOP is on 0.1 to 0.2 s after it is pressed; COCO rolls on 5 to 9 cm, then stands still. Nav2 reached all four goals | [`data/live/`](data/live/) |

## Older faults found and fixed on the way

- *V9.1, in v7.1.0 too:* a window that loses the focus while W is held drove on · W right after R was lost in a slow frame · "10–60× real
  time" for two seconds after Pause · without a fast graphics chip the page stood still for 13 to 19 s · the first path waited for its
  shader · COCO's colours were wrong.
- *Studio:* the 5-second limit for the reader's code also stopped COCO's own methods. They have their own limit now.
- *Build:* missing mesh files left an empty picture; now the collision shapes show, with a message · the view stayed black after the
  graphics card was lost.
- *Learn, on the public site today:* the tests of three exercises could never finish in a browser ("Why paths keep their distance",
  "Benchmark your own planner", "Choose the lookahead"): they measured all their trips before the first word, and were stopped as hung.
  Each trip reports now; no trip and no result changed. · In the old puzzle "Next node" two squares had the same sum and only one counted.
- *Drive while it is live, found on the real stack:* Nav2's old route was drawn again after STOP or a takeover · on connecting it could say
  "You are driving" with STOP on, or "You are watching" before the code was accepted · a closed comparison went on drawing · the laser's dots
  on one shelf of an aisle were hidden inside it.

- *The live pages, found on the real stack:* bays of another world on the Depot's map · the keys did nothing right after "Drive it" was pressed ·
  the comparison with your own robot could name an old goal, and counted the time spent waiting ([`data/live/`](data/live/)).

## Decided with the plan (Gautham, 2026-12-23)

1. The public site changes once: V9.2 and V9.3 collect on `v9/site`; that branch merges to main when every page is done.
2. The light/dark setting goes away: dark means a simulator or viewer is running. Old `?theme=` links still open.
3. COCO's path is orange wherever it is drawn. The edge of a search gets another colour, and the Arena's picture baselines are
   re-recorded. Model traces and golden hashes do not change.
4. COCO's colours are corrected: V9.1 does it as the model loads, V9.2 fixes the file.
5. v8.0.0 is prepared, then waits for Gautham's yes before a tag or release.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| 0. Close V8 | done; 8 Hz tried twice, 10 Hz stays | #120, #122, `docs/v8/V8_STATUS.md` |
| V9.0 start, before pictures | done | #121, [`data/before/`](data/before/) |
| V9.1 three screens | approved, merged into `v9/site` | #123, `data/v91/` |
| V9.3 Research, Build, Run real ROS 2 | approved 2026-12-24, merged into `v9/site` with his four fixes and the footer | #124–#127, `data/v93/` |
| V9.3 Learn; the older games | merged into `v9/site` | #128, #129 |
| V9.3 small pages, Recordings, Compare, Look inside COCO, live pages | built | `v9/tools` (contains #130), `data/live/` |
| V9.2 shared system | next | |
| V9.4 small things, then the last stop; V9.5 release v8.0.0 | | |

## Not verified

- A fresh GitHub codespace with the new page and Drive: no further run is approved. The real stack ran on this laptop instead.
- A real phone: none is connected. Phone pictures, speed and loading are emulated.
- Safari by hand; CI runs its WebKit checks. In Firefox all 39 first screens of these pages were opened and looked at.
- Once, one page of one run on the NVIDIA chip drew every texture of the Depot black. It did not come back in five more runs. Not explained.

## Questions for Gautham

None that stop the work. The two screenshots of VS Code's questions are coming from him; they complete step 2 of Run real ROS 2.

## For whoever works on this next

- The built site puts a page's own stylesheet *before* the shared ones, development after them, so of two rules of equal weight another one
  wins. `tools/v9/same_when_built.mjs DEV BUILT` compares every V9 page in both. V9.2 should end this for good (cascade layers).
- `tools/v9/look.mjs SITE OUT --axe` is the look check. `tools/v9/draw_answers.py` draws the pictures of the answers from the stored runs,
  `tools/v9/live_shots.mjs` checks Drive on a real stack and takes its pictures. Every shipped picture is in [MEDIA.json](MEDIA.json)
  with its hash.
- COCO's stack starts without Docker from `docker/coco-ros2/entrypoint.sh --level depot` with this laptop's paths, a ROS domain of its own
  and the loopback only; ready after about 45 s.
- An experiment's title is part of every run's hash chain. A question can be worded better, its stored title must stay
  (`src/workbench/questions.ts`).
- `tools/v9/learn_check.mjs` reads every chapter as a reader does; `tools/v9/make_chapters.py` makes the recordings they show, and
  `tools/v9/render_chapters.mjs` their pictures.
- `tools/v9/rounds_check.mjs` opens every round and challenge (`--quick`, in CI), or lets COCO play them to their ends.
- Older milestone tools that no longer fit the new screens: `tools/v4/{intent_paths,persona_rehearsal,polish_preview,startup_profile}.mjs`, `tools/v3/reaudit_probe.mjs`,
  `tools/v5/{first_goals_precise,record_demo}.mjs`.
- The arm in the Gazebo film is amber: Gazebo draws the URDF's orange so. The film is unretouched.
