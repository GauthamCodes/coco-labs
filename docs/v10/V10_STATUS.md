# V10: where it stands

Order: [V10_PROMPT.md](V10_PROMPT.md). **This is v8.0.0, released on 27 December 2026** ([changelog](../../CHANGELOG.md), [release notes](RELEASE_NOTES.md)): branch `v10/look` went into
`v9/release` ([#140](https://github.com/GauthamCodes/coco-labs/pull/140)) and that into `main` ([#139](https://github.com/GauthamCodes/coco-labs/pull/139)). The model, its results and the recorded data did not change; there are no new features.

| | |
|---|---|
| First stop | sent 25 December, approved 26 December with five repairs; done |
| "One more repair": sideways on a phone | done ([pictures](sideways/)) |
| Every page, the README with [PLAN.md](../../PLAN.md), the staging job | built, 26 December |
| Second stop | sent 26 December; approved the same evening, after Gautham's test on his own phone |
| Release | 27 December, v8.0.0. What the public address showed after the deployment, and the times there, stand in a comment on [#139](https://github.com/GauthamCodes/coco-labs/pull/139) |

## How it is made

**Light.** `lab_web/tools/v10/bake_light.mjs` follows the light of the hall's lamps through the same boxes the page draws, once: a map of the floor (5 cm) and what falls on a surface
anywhere in the air (every 50 cm, six directions). Depot and Proving Ground have one each (`lab_web/public/light/`, at most 500 KB). No lamp and no shadow map is left in the page: every material
looks its light up (`src/game/world/light.ts`), COCO, people and forklifts too. Half of the Depot's floor gets no lamp's light at all, so every surface has a least light (`LEAST`), the floor most.
Under a lamp it changes nothing.

**Floor.** No second rendering of the hall. The floor's shader follows the line of sight, thrown back, through a coarse copy of racks and loads and up to the lamps, and it shows the drawn beams
from below. The same on a phone, with fewer steps.

**One scale of colours** (`src/design/turbo.ts`, Turbo) for everything COCO measures and computes: beams and hits by distance, squares by what it cost to get there, floor near walls by its cost, guesses
by their weight. Red is near, high or much; blue is far or little; the laser's scale runs from one metre to five, so that a view in an aisle holds all of it. A legend with numbers stands where a
scale first appears (`src/design/Scale.tsx`), so colour never carries the meaning alone.

**Home and driving share one stage** (`src/game/stage.ts`): the picture first, the live world in the same frame, then the model. The press only moves the camera. Home prepares the drive while
somebody reads (6.5 MB in all); with data saving switched on or a slow line it waits for the press (0.6 MB).

**A free drive in the Depot begins in the first aisle** and not at the World Spec's start, through the model's own `kidnap` input at tick 0, and 19 ticks later: where the pictures were taken, just as
the forklift crosses. Challenges, rounds and results keep their starts.

**A phone** is driven sideways: the same tap opens the whole screen and turns it, then the camera flies. A browser that refuses gets the picture of the place, "Turn your phone sideways", a button that
tries again and a small link "Drive upright". Home, Pause → Home and the back button let go of the screen again.

**Pictures** are the site's own renderer with the model's own data: `tools/v10/` (`still.mjs`, `scene_pictures.mjs`, `hall_picture.mjs`, `race_stills.mjs`, `cards.mjs`) and `tools/v9/draw_answers.py`. Every shipped file is in
[MEDIA.json](MEDIA.json) with its hash and how it was made (`node tools/v10/media.mjs`). The rules of the look are in [DESIGN.md](DESIGN.md); `test/v10_design.test.ts` and `tools/v9/one_design.mjs` hold them.

## What differs from the target, and why

- Home looks east, not west: nobody walks in that aisle in the model, but a forklift crosses its end every few seconds, and its driver and the laser on it are real.
- The arm that COCO raises on Home is a pose for the picture; it folds during the flight, before anybody can drive.
- The floor is a little greyer than #2a333d, because the lamps' cold white made it blue.
- The raised deck in the Depot's corner is a dark floor with a yellow line round it. In the target it is yellow all over, which is the colour of squares in the middle of the scale.
- Learn keeps three quiet links at its end (Write it yourself, What the words mean, Your progress).

Gautham saw the raised arm, the dark deck and the red that means near for the laser and far for the searches, and keeps them as they are (26 December).

## Faults that the checks found, and that are repaired

- What somebody pressed in the first moment of a drive could lose its answer: the goal was driven to, but its path was not drawn. Inputs now wait for the first step that is shown (`src/game/session.ts`).
- A key or a thumb held while COCO got ready did nothing until it was pressed again.
- **Start again** handed the same stuck model back when it had stalled while loading.
- In a private window an experiment could wait for ever for its first result: two workers asked for Python at the same moment, and Chrome lost both requests. It is older than V10 (V9: 1 of 3 tries; V10 before the
  repair: 6 of 8; after it: 0 of 3). One worker at a time fetches it now (`src/arena/in_turn.ts`).
- Home's preparation counted as using the site, so 15 seconds later every reader's browser fetched a copy of all of it (12 MB). Now only somebody who drives gets one. That copy also lacked the light and
  the first pictures, so nothing opened without a connection; now Home, Drive, Learn and Build do.
- If the driving page's styles broke off while Home fetched it ahead, **Drive COCO** opened that page without them. They are asked for once more now (`src/offline/gone.ts`).
- After a new version came, the offline copy of the old one could be there again right after it had been deleted, empty: two jobs of the service worker tidied up at once and one opened what the other had
  just deleted, and Chrome itself does the same when it stores what it has compiled of a script from there. Looking into a copy no longer opens it, deleting waits for writing, and what is left empty is
  cleared away by the next page (`src/offline/sw.template.js`, sixty orders in `test/service_worker.test.ts`).
- Whoever was quicker than the line, and left Home for the Proving Ground while the Depot was still on its way, got the Depot's light there: darker, with reflections of things that are not there. The automatic
  review of #140 found it. A picture that somebody has left puts nothing into the light that all worlds share any more (`src/game/render/GameRenderer.ts`, `tools/v5/home_check.mjs`).
- Just before the release several agents read the riskiest parts of the code, and others tried to disprove what they found. What held was shown in a browser first and then repaired, each with a check that fails without it:
  - **STOP, live:** a key or a thumb that drove in the same moment as STOP undid it, because choosing a mode is what releases STOP at the gateway. On the real stack 4 of 4 tries before, none of 4 now
    ([record](data/release/stop_race.json); `src/live/live_source.ts`). It was on the public site, too.
  - **STOP before the start:** it was ignored while COCO got ready, and a key that was still held then drove off. Now the drive begins with STOP on.
  - A thumb that was on the stick when the page went away (another app, a call) drove COCO on: the stick stands there before the drive begins now, and its listeners remembered "not begun". The automatic review of
    #139 found it (`src/drive/Stick.tsx`).
  - A drive opened from a link on a phone never got the whole screen: it was asked for when the finger came down, and a browser gives it when one is lifted (`src/game/PlayGame.tsx`).
  - Chapter 5 turned into an error page when somebody chose another method while the model had not loaded; a second assignment or results link in the same tab still showed the first; and in "Test your own method" squares
    kept the colours of an earlier, shorter scale, against the legend. In a low, wide window the parts list of Build cut the robot off.
  - Home stood still, and the flight was a cut, in every browser that had just been started: its first picture takes 250 ms even on a fast laptop, and that was taken for a slow device. A device with a graphics chip is
    judged by more than one picture now (`pictureCost` in `src/game/stage.ts`). A rehearsal of the check of the public address found it.
  - Home that got ready in a tab nobody saw stood still afterwards, and the flight became a cut: a browser answers the timers of such a tab once a second, and that was taken for a slow device.
  - A drive that was left kept its graphics memory until the browser took it. Three drives and back: 4 held before, at most 1 now.
  - After disconnecting from ROS 2 the model drove on with a key that was held long ago; a gamepad's stick kept COCO driving in a hidden tab; "Clear what this browser keeps" left the progress in the open page;
    with a full disk the offline copy could refuse a page that the network had answered.
- Without 3D, Drive gave advice that never helps. It says again what to try, and what works without it.
- Light text on the orange button at the end of every chapter and on the green squares of chapter 3, and pale line numbers beside code: axe finds nothing on 92 pages now.

## Somebody without history

On 26 December an agent that knew nothing of this project used the site for 39 minutes on an emulated phone, by touch. After ten seconds it wrote: "A page where I drive a pretend (simulated) warehouse robot
called COCO, in my phone's browser, and see the world the way its laser sees it. Nothing to install", and that it would press "the big orange button Drive COCO". It drove, stopped, set a goal, won two
challenges and finished chapter 1. To a friend it would say: "It's a little warehouse robot you drive in your phone's browser, you see its laser in colour and it finds its own way, and behind it are
surprisingly clear lessons; just skip the bits about ROS 2." What it objected to:

| It said | Now |
|---|---|
| A forklift beside COCO dissolved into dots and vanished, while the laser showed it | Whoever stands beside COCO is seen. What comes between it and the camera is seen through |
| Away from the lamps the hall was nearly black, and so were COCO and the red rod | A least light everywhere. All pictures were taken again in it |
| A thumb that scrolled past a slider changed its number | It goes back to where it was |
| The clock of a round ran while one still read | A round, its clock and its forklifts begin with the driver, as the race always did |
| Messages covered what COCO was driving to | On a phone one line at a time, and COCO stands lower in the picture when the camera is above it |
| A goal vanished without a word; a shelf in the way was not mentioned; "Grab, not magnetic" took the place of Set goal | It says all three, and Set goal stays |
| "Nothing was touched", "a large can" that is a thin rod, "Chapter 11", "Hold a moment", "free within your monthly hours" | "COCO did not bump into anything", "the yellow rod", "Chapter 11 of Learn", "Hold to drive", "free for 60 hours a month" |
| The two searches were over before one had read about them | They begin when both can be seen, and again when one comes back |
| Upright, chapter 1's picture lost half of COCO; on Learn the legend lay on it | Every chapter has a picture of its own for an upright screen; the legend stands under the picture |
| ROS 2 is never explained; what are the coloured sticks on the robot? | One sentence each, on Home and in chapter 1 |

Left as it is: red is near for the laser and far for the searches, as in the target. The laser meets a forklift as the round shape that the model gives it, not as the drawn one. When COCO drove itself in "Dodge the
forklifts", it bumped into something twice: nobody stops for it there, and choosing the moment is the driver's part.

## Choices

What can be pressed, counted in the browser on a computer, each name once ([list](data/choices.json), `tools/v10/choices.mjs`). Pages and old links stay; **Help → All pages** lists everything.

| | Before | Now | |
|---|---|---|---|
| Header | 7 | 6 | the name, Drive, Learn, Build, Research, Real ROS 2 |
| Home | 10 | 4 | Drive COCO, Learn, COCO's file, real ROS 2 |
| Drive | 9 | 5 | two worlds, three challenges (six before) |
| Driving | 5, and stick and STOP | 3, and stick and STOP | Set goal, Pause and the label; the laser is on, V still works |
| Pause | 13 | 12 | six rows: Keep driving, Challenges, Start again, Camera (4), Sensors (2), Home; and one line with Settings and How to drive |
| Learn | 18 | 18 | fourteen chapters, the button and three links |
| Build | 31 | 5 | Bigger wheels, Longer arm, Open your own robot, Download, All 16 parts; the rest opens with a part |
| Research | 17 | 9 | seven questions, and two tools (seven before) |
| Real ROS 2 | 14 | 15 | a link to the comparison came from Research |
| Footer | 7 | 4 | the name, About, Help, GitHub |

## Real ROS 2 in the new look

26 and 27 December, COCO's own stack in Gazebo on this laptop, three times, the last time with everything that is released ([record](data/live/README.md)): STOP after at most 209 ms and at most 0.097 m
further, all twelve Nav2 goals reached (0.23 to 0.37 m off), taking over by hand, a cart in Gazebo, back to the model. Not run again: a phone held upright, live. No Codespace was used.

## Times

Measured with `lab_web/tools/v10/times.mjs`: a window of 412 x 915, 10 Mbit/s with 60 ms for the whole browser, no graphics chip, on mains, five times, middle value. Both builds from the same
local server (`tools/v10/serve.mjs`: HTTP/2, gzip and ten minutes of caching, as GitHub Pages), one right after the other on 26 December, 14:48 to 14:58
([now](data/times_final.json), [before](data/times_v9_same_hour.json)).

| | Before (V9) | Now | Target | |
|---|---|---|---|---|
| Home, the first scene is complete | 0.48 s | 0.54 s | 1.2 s | met |
| Press on Home after 10 s of reading, until COCO moves | 6.8 s | **0.20 s** | 1.5 s | met |
| Direct link, first visit: the world is on the screen | 7.4 s | **2.0 s** | 2.5 s | met |
| Direct link, first visit: COCO moves | 7.4 s | 7.3 s | 6 s; about 7 s accepted | **not met** |
| Second visit, pressed at once, until COCO moves | 5.7 s | **3.0 s** | 2.5 s; 3.0 s accepted | **not met**, as accepted |
| While driving (`tools/v10/frames.mjs`, [data](data/frames_final.json)) | 60 pictures a second | 60, the longest step 17 ms | 60, no pause over 50 ms | met |

**What holds the direct link back:** on this line the model's 4.7 MB of Python alone take 3.8 s, after 1.2 s for the world's own files; then Python needs about two seconds to begin and to build the
model. So whoever comes by a link is in the warehouse after two seconds, but can drive no sooner than in V9.

The second visit was measured again on 26 December in the evening, after the last change to the offline copy, ten times: 3.0 s in the middle, 2.5 to 3.3 ([data](data/times_again.json)).

The laptop's own speed changes these numbers by a second and more: on 25 December V9 took 8.3 s from the press and 8.9 s by a direct link, and V10 on the morning of the 26th 8.1 s by a direct link
([before](data/times_before.json), [first stop](data/times_first_stop.json), [that morning](data/times_second_stop.json), [both builds in turns](data/times_same_morning.json)). Only two columns from the same hour can be compared.

The last row: both of this laptop's chips at 1440 x 900, and a window like a sideways phone's with the processor slowed to a quarter; its graphics chip is still the laptop's, so it is no phone.

## The change-over

What was public on 26 December stood open in Chromium, Firefox and WebKit while this version took its place on a local server ([record](data/release/change_over.json)): whoever drove, drove on, and STOP
worked; whoever read a page came into the new site with the next click; and whoever came back later got the new one at once.

## Not verified

On a real phone Gautham tried turning, driving and the way back on 26 December, and all three are fine. Nothing was measured there, and the look in daylight and the heat of a long drive are open. Safari by
hand. Somebody who is new to the site. A Codespace with the new look.

## The release

Gautham wrote "release" on 26 December ([his words](V10_PROMPT.md)). #140 went into `v9/release` and #139 into `main`, with merge commits, each when GitHub's checks were green on its exact head. Then the
deployment and the check of the public address: Home, one drive with STOP, one challenge, one chapter, Build, one research question, Real ROS 2 up to the button. Only after that the tag v8.0.0, the release with
[these notes](RELEASE_NOTES.md), and the repository's description, link and topics. The two pictures of VS Code were left out, as he decided.

## To look at it

    node lab_web/tools/v10/serve.mjs ~/coco_labs_ws/look_target/preview --lan --port 4443

It prints the address for a phone on the same Wi-Fi. The phone warns once, because the certificate is home-made: "Advanced", then "Proceed".

**The pictures of the second stop, as everything is now:** [second_stop/](second_stop/) (target left, now right; the phone; all chapters upright; the calm pages). Older ones from while it was built, page by page: [home](home/), [drive](drive/),
[learn](learn/), [chapters](chapters/), [build](build/), [research](research/), [real ROS 2](ros2/), [the rest](rest/), [first stop](first_stop/), [repairs](repairs/), [sideways](sideways/).
