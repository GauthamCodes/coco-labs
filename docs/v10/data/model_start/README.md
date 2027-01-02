# The model's start, before and after (28 December 2026)

What the drive's worker does before COCO can move, timed in Pyodide inside Node with `lab_web/tools/perf/model_start.mjs`: Pyodide from the built site's own
files, `coco_lab.zip`, the glue, the game's pack, then `game_init` for a free drive in the Depot, and `game_init` once more, as **Start again** does. Each run
is a new Node process; the numbers are the middle of the runs, in milliseconds.

| | Before (`main`, 73114fd) | After | |
|---|---|---|---|
| Pyodide starts | 447 | 450 | unchanged |
| coco_lab and the glue imported | 148 | 156 | unchanged |
| The game's pack | 65 | 66 | unchanged |
| **The Depot built (`game_init`)** | **809** | **337** | 58 % less |
| **Start again (`game_init` a second time)** | **785** | **136** | 83 % less |
| All of the model's work before COCO can move | 1469 | 1009 | 31 % less |

Both builds give the same state hash, `07c5c57b…` ([before.json](before.json), [after.json](after.json)); `main` measured again afterwards gave the same
numbers within 10 ms ([before_again.json](before_again.json)).

**Conditions:** a cloud machine (Intel Xeon at 2.10 GHz, 4 threads, no GPU), not Gautham's laptop and not a phone, so `standard` is false in every file. No
browser could be started there, so nothing in this record is a time in a browser. A phone does the same work more slowly; how much of these 472 ms (first
start) and 649 ms (Start again) a visitor gains on the drive's own timings (`tools/v10/times.mjs`) was measured on the laptop a day later, below.

**On Gautham's laptop** (29 December, on mains, profile performance, [start.json](../../../v8.0.1/data/start.json)), the joined version of v8.0.1 with these changes and
without them, in turns: the Depot built in 0.23 s instead of 0.60 s, Start again in 0.10 s instead of 0.58 s. In a browser without a graphics chip, on a line of
10 Mbit/s, nine new browsers each, the middle value: from a link until COCO drives 7.0 s instead of 7.5 s, on a second visit 2.7 s instead of 3.3 s.

## What changed, in the model's own code

The Depot's start spent most of its time on work it did more than once:

- `worldspec.normalize` checked the whole World Spec four times per start (the Arena, its two maps, its terrain), each time a tenth of a second of geometry
  checks. It now remembers its last answers, by the spec's exact text and the numerics in force, and hands every caller its own copy.
- `sketch.edt`, the distance map, was built for the map that the LiDAR scans, which only casts rays and never asks for distances. `SketchMap.dist` is now
  worked out the first time it is asked for.
- `sketch.edt` remembers its last maps, and within one map it transforms a row or column equal to one already done only once.
- A forklift's lane check asks the exact test for a rectangle only when the rectangle is near the forklift's footprint.

Every answer is the one worked out before, bit for bit: 1810 distance maps (every shipped world and random ones, both numerics), 2488 answers of
`normalize` (every shipped World Spec and 600 broken ones, both numerics, refusals with the same message), and the Arena's state hash. That comparison was run once, and its script is not stored (a second reader wrote another
on 29 December: 1,830 cases, no difference). `coco_lab/test/test_start_kept.py` holds the same rule on the Depot and on 60 small random maps.
