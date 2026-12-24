# COCO Lab V9 · status

[Prompt](V9_PROMPT.md) (word for word) · [approved plan](V9_PLAN.md) · [design rules](DESIGN.md) · started 2026-12-23 from main d23498d6.
Work happens in `~/coco_labs_ws/worktrees/v6` on `v9/*` branches.

**V9.1 is built and waits for Gautham (2026-12-24).** Draft PR #123, branch `v9/three-screens`, not merged, not public.
Nothing else is restyled before he says yes. If he says no, the direction changes, not just the colours.

## See it

```bash
cd ~/coco_labs_ws/worktrees/v6/lab_web
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
node tools/perf/serve_dist.mjs --port 4174     # then open http://localhost:4174/coco-labs/
```

Phone on USB: `adb reverse tcp:4174 tcp:4174`, then the same address on the phone.
Pictures: [`data/v91/`](data/v91/), the old site beside the new one in the four `before_after_*.jpg`.

| Screen | What it is now |
| --- | --- |
| Home | COCO in 3D from its own URDF, in its true colours, to turn by hand. One sentence, Drive COCO, Run real ROS 2. Below: two films, two recorded searches, COCO taken apart, one measured answer. Each place is linked once |
| Drive | Two worlds with their own pictures; a tap starts the drive. Stick, STOP, one action button, map, Pause. The rest is behind Pause. Upright and on its side |
| Lesson | A* against Dijkstra as one page: a question, the two recorded searches, why, an exercise COCO's model checks, ROS 2 |

## The list in the prompt's section 2

"9.1": fixed on the three screens, the rest follows when they are approved.

| Problem | Before, measured on the live site (2026-12-22) | Now |
| --- | --- | --- |
| Header moves and wraps | wordmark at x = 12 to 331, 63 to 204 px high | 9.1: drawn once, 64 px (56 on a phone), same place |
| Title sizes | eight, 18.4 to 86.4 px | 9.1: 40, or 28 on a phone |
| Play looks like another site | its own two typefaces and accent | fixed for Drive; the older games in V9.3 |
| Home is cards; Play three times | 9 boxes | fixed: no boxes, each place once |
| Everything is a bordered box | 14 on Play, 13 on Learn, 11 on Concepts | 9.1 |
| Weak hero clip | dark, COCO tiny | fixed: COCO itself, to turn |
| "Sessions are on the way" | on Play | fixed: links to the guide, 3 to 4 minutes |
| Learn button overlaps the text below | all three sizes | V9.3 |
| Research: button touches the presets; bare dropdown | | V9.3 |
| Worlds share one picture | all three | fixed: their own |
| Challenge row cut off | | fixed: a list behind Pause |
| "All tools" is 19 plain links | | V9.3 |
| Four loading messages at once | | fixed: one message, one line, COCO |
| Nearly 20 things over the phone game | | fixed: map, label with Pause, stick, action, STOP |
| MODEL repeated | 3 in the game, 7 on Play | 9.1: once per screen |
| Codespace picture says GauthamCodes pays | | V9.3 |

## What a reviewer without history said (34 pictures, no context)

It called the pages one designer's work. Its 17 points:

- **Fixed:** "Hold" did not say what for · no steering keys on a desktop · Home never said that no physical COCO exists, nor
  what ROS 2, Gazebo and a "link" are · DWA and DWB unexplained · the Pause list was one long row of jargon · columns that ran
  together in the ROS 2 data · the exercise's task and limits were hard to find · "Yes." far below its question · Home gave
  away the lesson's answer · two greys in the key looked the same · the map had no key · a yellow rod looked like a stray
  line · Home's sections all had the same layout · a name ran into the phone's margin.
- **Kept, and why:** *"MODEL · kinematic" means nothing to an outsider*: our own rule (AGENTS.md) and the prompt ask for it, with the
  explanation behind a tap; see the question below. *The orange route zigzags*: it is the route COCO's planner found, square by
  square; a straighter line would not be true, so the help explains it. *Run real ROS 2 twice on a screen*: the prompt asks for
  both. *Dimension lines as decoration*: they are the URDF's own size. *A focus frame round the slider*: only for keyboard users.
  *The ROS 2 data is an engineer's console*: it is one, behind Pause.

## Measured

| | Result | Where |
| --- | --- | --- |
| Home, first paint, v7.1.0 → V9 | desktop 836 → 704 ms; emulated phone 860 → 768 ms (medians of 9, same emulated link) | [`data/loading.json`](data/loading.json) |
| Home, largest paint | 964 → 944 ms; 968 → 944 ms | same |
| The price | COCO in 3D loads afterwards: 0.7 MB more, the page busy for 0.15 s (phone 0.3 s) longer. Not for visitors who save data | same |
| Driving for a minute | median 60 pictures a second on both chips, desktop and emulated phone; lowest second 47 to 59 | [`data/frame_rate.json`](data/frame_rate.json) |
| Accessibility | axe, WCAG 2.2 A and AA: 58 states, 0 faults | [`data/v91/look.json`](data/v91/look.json) |
| Look check | 58 states at the three sizes: nothing overlaps, touches or is cut off | same |

On mains power, balanced profile. Both were taken before the last commits of the night; the laptop has been off mains since.

## Older faults found and fixed on the way (all in v7.1.0 too)

- A window that loses the focus while W is held: COCO drove on. Now it stops.
- W pressed again right after R released STOP was lost if one frame was slow.
- After Pause in LIVE the page claimed "10–60× real time" for two seconds.
- Without a fast graphics chip the pictures queued up without limit and the page stood still: 13 and 19 s in v7.1.0, drawn by the
  processor alone. It also failed 4 of 20 LIVE runs in CI. Now at most two pictures wait, and all 20 pass.
- The first path COCO planned waited for its shader. All shaders are made behind the loading page now.
- COCO's colours were wrong everywhere: `convert_robot.py` wrote sRGB values where glTF expects linear ones.

## Decided with the plan (Gautham, 2026-12-23)

1. The public site changes once. V9.2 and V9.3 PRs merge into `v9/site`; that branch merges to main when every page is done.
2. The light/dark setting goes away: dark means a simulator or viewer is running. Old `?theme=` links still open.
3. COCO's path is orange wherever it is drawn. The edge of a search gets another colour, and the Arena's picture
   baselines are re-recorded. Model traces and golden hashes do not change.
4. COCO's colours are corrected. V9.1 does it as the three screens load the model; V9.2 fixes the file.
5. v8.0.0 is prepared, then waits for Gautham's yes before a tag or release.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| 0. Close V8 | #120 merged (d23498d6). 8 Hz: 0/50 leg-3 aborts in CI, but the one Codespace run measured nothing, so 10 Hz stays. Record: #122, merged (1dfefd89) | `docs/v8/V8_STATUS.md` |
| V9.0 start, before pictures | done (#121, merged f4823be9) | [`data/before/`](data/before/) |
| V9.1 three screens | built, waits for Gautham | PR #123, `data/v91/` |
| V9.2 shared system | waits for V9.1's yes | |
| V9.3 other pages | | |
| V9.4 small things | | |
| V9.5 release v8.0.0 | | |

## Not verified

- A real phone: none is connected. Phone pictures, speed and loading are emulated.
- Safari: the three screens were tried in Chromium and Firefox. CI runs its WebKit checks on the site as a whole.
- The final build's speed on mains power (above).

## Questions for Gautham

1. Do these three screens have the right direction?
2. May the label say just MODEL? "kinematic" is our rule, but the reviewer did not understand it.
3. One more 8 Hz Codespace run (at most 0.93 core-hours of the free allowance)? The first measured nothing.

## For whoever works on this next

- These older milestone tools no longer fit the new screens and were left as they are: `tools/r4/phone_explorer.mjs`,
  `tools/v4/{intent_paths,persona_rehearsal,polish_preview,startup_profile}.mjs`, `tools/v3/reaudit_probe.mjs`,
  `tools/v5/{first_goals_precise,record_demo}.mjs`.
- The arm in the Gazebo film is amber: Gazebo draws the URDF's orange so. The film is unretouched.
- `tools/v9/look.mjs SITE OUT --axe` is the look check: pictures, measurements and accessibility of every state.
