<!-- Gautham's message of 2026-12-25, 22:12 IST, word for word. The zip was in his downloads folder; it is unpacked in ~/coco_labs_ws/look_target, outside the repository. -->

COCO Lab: a dark simulator look, fewer choices, much faster

v8.0.0 waits. #139 stays open and unmerged. The site works, but it looks like documentation: one flat grey on every page, small type, empty space, underlined links. Nothing in it says robotics at first glance. It also takes too long until you can drive.

This replaces the V9 look completely. The model, its results and the recorded data do not change. No new features.

The target

coco_lab_look.zip is attached. Unpack it outside the repository and look at all of it before you plan anything.

pages/: pictures of the target. Home, Drive, driving, Learn, Build and Research on a computer, Home and driving on a phone.
*.html, look.css, img/: those pages as plain HTML. Type, sizes, spacing and colours are in look.css.
light/relight.ts, light/shots_final.json, light/grid.py: how the pictures were made. It is your own GameRenderer, the same models and the same Depot. The light, the paint, the camera and the drawn data are different.

Build the real site to that standard. It is a target, not code to paste in. Where it has a flaw, do better. The ones I know of: the chevrons on the Proving Ground's ramp flicker, the small map on the driving screen is a placeholder, some people don't stand on their own routes, and all numbers and paths in the search pictures come from my own quick search, not from your planner.

The idea in one sentence: the site is a simulator. You are inside the dark warehouse, and the colour comes from what the robot measures and computes, the way RViz, Gazebo and Isaac Sim show it.

Step 1. The world

Light. Today one even white light falls on everything. Instead: lamps where the ceiling lamps hang, pools of light with darkness between and above them, shadows under racks, pallets, people and COCO, a dark polished floor that reflects lamps and racks softly, filmic tone mapping (ACES).

Paint. Racks get the colours real pallet racks have: blue uprights #1763e6, orange beams #ff6a13. Dark blue-grey floor #2a333d, yellow lanes. Values are in shots_final.json.

The robot's data, in colour. This is what makes the site look like robotics. One colour scale for all of it, Turbo, as in RViz-style tools:

laser rays and hits, coloured by distance
the squares a search has checked, lying on the real floor, coloured by their distance from the start
the cost of squares near walls
the particle filter's guesses, coloured by weight
red, green and blue axes on COCO's joints in Build, on a blue grid

Everything drawn must be the real thing: the model's own scan with its own number of rays, the planner's own squares and path, the filter's own guesses. Nothing is drawn for decoration. Where a scale of colours first appears on a page, a small legend says what it means, with numbers and units. Never let colour alone carry the meaning.

On a phone too. relight.ts uses real shadow maps, GTAO and a mirrored render, which is far too expensive. Bake it. The lamps and the hall never move, so compute the light once on this laptop: a light map for the floor and a coarse 3D volume of light that everything else reads, COCO, people and forklifts as well. At most 500 KB for each world. Live on every device: a soft shadow under whatever moves, the rays, the squares. The mirrored floor only on fast devices, a baked reflection of the lamps elsewhere. If you know a better way with the same result, take it.

Driving must stay easy to read. In the darkest spot where COCO can go you still see the floor, the edge of every obstacle and every person, on a phone at half brightness.

Step 2. The pages

Dark everywhere. There is no light page and no light mode, also not in chapters, Help, About, error pages or while loading. The browser's own bar, form fields and scroll bars are dark too.

Background #05080c, panels #10161d, lines #263340, text #f1f5f8, quieter text #9fb0bf, orange #ff7a1a, blue #2f7dff. Text in chapters needs a comfortable contrast for long reading.
Pictures run to the edge of the screen. No text on top of COCO, a person or a lamp: choose the camera so that there is room for the words.
Barlow Condensed 600 for headings, up to 150 px, close line spacing. Barlow at 19 px for text. Nothing below 16 px.
Orange is for COCO, its path, the main button and the number of a chapter. The other strong colours belong to the data and the racks.
Titles of chapters and challenges are links without an underline; the whole picture can be pressed. It must stay clear by keyboard and screen reader what can be pressed.
No cards, no rounded boxes, no glow around buttons, no gradients as decoration, no small capitals above headings, no arrows behind links, nothing that slides in while you scroll.

Page by page:

Home: four scenes as in the target. The first is the live 3D world as soon as it is ready, with COCO's laser running. The second is the two searches, running live over the floor of the cut-open hall, from their real records, with the true numbers. The picture beside "Then run its real software" must come from a drive that was really recorded with ROS 2, and say so. Mine is only a stand-in.
Driving: as in the target, laser on from the start. The keys (W A S D, Space, G) stay visible on a computer.
Learn: the 14 chapters as large pictures in pairs of uneven width, in their five parts, in order. One new picture per chapter that shows its own subject as data in the world. A chapter opens with its picture across the full width, then one comfortable column.
Build: the viewer fills the window, with the grid and the axes, and the file beside it.
Research: opens with one question in large type, its answer and the two searches. The other six follow as rows.
Real ROS 2, About, Help and the rest: the same type and colours, calm.

Then go through every other page that the one-design check knows. No page may still look like the old site. Change that check to the new rules.

Step 3. Fewer choices

Pages and old links stay, and "All pages", reached from Help, still lists everything. They only leave the lists.

    Now    Then
Header    4 pages, "Browser model", Run real ROS 2    Drive, Learn, Build, Research, Real ROS 2
Home    12 things to press    4: Drive COCO, Learn, COCO's file, real ROS 2
Challenges    6    3: Fetch a coloured rod, Dodge the forklifts, Race COCO's planner
Driving screen    5    4: stick, STOP, Set goal, Pause. Sensors is on, its switch moves under Pause, V still works
Pause    10    6: Keep driving, Challenges, Start again, Camera, Sensors, Home. Settings and How to drive become one line at the bottom. The robot engineer's view becomes one of the cameras. Real ROS 2 and its data leave Pause and stay on their own page
Build    everything at once    Bigger wheels, Longer arm, Open your own robot, Download. The tree of parts opens when you press a part
Research tools    7    2: Test your own method, Compare two methods. Recordings, the leaderboard and the comparison with ROS 2 are linked from the questions they belong to
Footer    6    About, Help, GitHub

"Browser model", "Recorded ROS 2" and "Live ROS 2" stay on every screen where COCO drives, and only there.

Step 4. Speed

I measured the public site with a phone-sized window and a line of 10 Mbit/s with 60 ms delay, drawn without a graphics chip. From pressing "Drive COCO" to driving took 9.2 s: 4.5 s for downloading Python, about 2.5 s for starting it, and only then about 2 s for building the Depot. On a fast line it was still 7 s. It all happens one after the other, and only after the press.

Prepare while people read. This replaces my rule of 1.5 MB for Home, which made driving slower. The picture of the first scene appears first. Then, when the page is quiet, load the renderer and the Depot, and after that Python in its worker. With data saving switched on, or a slow line, wait for the press.
Side by side. Never wait for Python before building the world.
No loading page. Press "Drive COCO" and the camera flies from the first scene to behind COCO within about a second, while the controls appear. If the model is not ready yet, you are already in the warehouse and one line says what is still loading, with true progress. The same for links straight into a drive: the picture of that place first, then the live world in the same frame.
Make Python start faster. Leave out of the standard library what the model never uses, ship compiled files, and try Pyodide's memory snapshot for at most half a day. The results of the model must stay identical.
Everything else: pictures as AVIF or WebP in the size they are shown, fonts only in the cuts we use, code per page. Second visits come from the cache.

Targets, measured the way I did, before and after, five times each, middle value:

    Now    Target
Home, the first scene is there    text 0.7 s    complete picture in 1.2 s
Press on Home after 10 s of reading, until you can drive    9.2 s (I waited 6 s)    1.5 s
Direct link into a drive, first visit    not measured    world visible in 2.5 s, driving in 6 s
Second visit, press until you can drive    not measured    2.5 s
While driving, on this laptop and an emulated mid-range phone    60 fps median    60 fps, no pause longer than 50 ms

If a target can't be met, tell me the number you reached and what holds it back. Don't adjust the measurement.

Step 5. Two small things from before
In the README, everything from "# COCO Lab v2 — Master Plan" to the end moves word for word into PLAN.md in the root, with your note that it is a record. One line in the README links to it. AGENTS.md, docs/STATUS.md and every check that needs the plan point there. Don't touch coco_lab for this, because the hashes must not change. New pictures in the README and for shared links, in the new look.
Switch off the hourly job of coco-labs-staging. Delete nothing there.
How we work

Branch v10/look from v9/release. The version stays 8.0.0. The changelog entry changes to match.

First stop: 26 December. Build only this: the Depot's light and paint, the laser in colour, the first scene of Home, driving, and the flight between them. Then send me pictures beside the target, on a computer and a phone, a short screen recording of the flight, and the times for that path. Tell me how I can open it on my phone. Wait for my "go on". If it doesn't come close to the target, say so then, and not on the last day.

Second stop: 29 December. Everything built and checked. Before you send it:

Put each page beside its target and look at both. Ask yourself what a designer and a robotics engineer would still object to, repair it, and look again.
Check all pages at 1440 × 900, 915 × 412 and 412 × 915: nothing cut off, nothing overlapping, readable contrast on pictures, keyboard and reduced motion.
One reviewer agent without history looks at Home for ten seconds and says what this site is and what to press. Then it drives, does one challenge and finishes chapter 1 on an emulated phone.
All CI checks. Old links still open. An open page survives a deploy.

Then send me the pictures, the table of times with the reached values, the choices per page before and after, and what is not verified. Wait.

When I write "release": merge into main, deploy, check the public address, tag v8.0.0 and publish, as agreed before. Until then nothing is merged into main and nothing is deployed. The public site stays as it is.

If time gets short, cut in this order: the mirrored floor, the memory snapshot, new pictures for chapters 8 to 14 (use the old scenes in the new light). Never cut the light, the colour of the data, Home, driving or the times.

The standing rules stay: the model and its results do not change, no golden file changed, no evidence deleted, no force-push, no git reset --hard, no git clean, nothing in the COCO robot repo or ~/ros2_ws(personal), no Codespace runs, nothing that costs money, no heavy jobs while my FR3 or Isaac work runs. Don't use the names, logos or interface of Gazebo, RViz or Isaac Sim as if this site were theirs: the likeness is in the grid, the axes and the colours of the data.

[His note under it:] coco lab look is inside the downloads folder

---

## 26 December 2026: "Go on", after the first stop (his words)

Go on. The first stop is approved: the light, the racks, the flight, Pause and the times are what I wanted. The forklift that really crosses is better than my target. The new start for the free drive, the greyer floor and looking east are fine.

FIRST, repair these in the first scene and in driving. Put each beside the target again.

1. Laser colour. On the floor it turns into a brown-grey haze; in the target it is a clear rainbow. In an aisle most distances are 1 to 2 m, so nearly everything lands in orange and brown. Choose the range of the scale so that one view in an aisle shows the whole scale from blue to red, change the legend to match, and draw the beams stronger and more saturated. Single beams should be visible further in towards COCO, as far as they don't flicker. Racks and people must stay readable through them. When the live scene replaces the picture, the colours must not get duller, also not on the low setting.
2. COCO on Home. It shows its back and its arm is hidden. Show it more from the side, larger, with the arm raised and turned so that you see the whole orange arm in profile, as in the target. COCO itself keeps facing down the aisle. During the flight the arm folds into its driving pose. The flight may take up to 1.4 s.
3. Tyres and base. The tyres are black, with soft highlights and no white specks. The open box at the back must not shine white.
4. Home on a phone. COCO larger and nearer the middle. No lamp behind the headline or the text.
5. The path on the floor begins at COCO, not beside its arm. Its course stays exactly the planner's.

DECIDED
- Direct link, first visit: about 7 s until driving is accepted. Keep the world visible within 2.5 s.
- Second visit: 3.0 s is accepted. No memory snapshot. Don't spend time on it.
- The 13 tests that hold the old look: change them to the new rules. Don't delete any without a replacement, and don't weaken one that checks behaviour.

THEN everything else from the prompt: the other pages, the Proving Ground's light, fewer choices, the README with PLAN.md, the staging job. In this order, because the first ones matter most: the rest of Home, Drive, Learn with its chapter pictures, Build, Research, Real ROS 2, chapter pages, all remaining pages.

Dark on every page and strong colour from the data, as in the target. The two searches on Home and in Research are the second most important picture of the site: the whole cut-open hall from above, the squares spreading live over its floor in full colour, from the planner's real records and with the true numbers.

Push to v10/look after each page that is done, with its picture beside the target in docs/v10/, so I can look in between. Don't wait for me there. If I send remarks, take them in.

The second stop on 29 December stays as described. Nothing is merged into main and nothing is deployed until I write "release".

---

## 26 December 2026, 01:50: one more repair, before the other pages (his message, word for word)

One more repair, before the other pages: on a phone, driving is sideways again, as it was in v7.1.0. Upright it looks wrong: the view is narrow, COCO is small and the buttons sit on top of the world.

1. "Drive COCO", and every other button that starts a drive or a challenge, goes to full screen and locks the screen sideways, in the same tap. enterPhonePlay() in lab_web/src/play/phone.ts still does this; V9 calls it with { landscape: false } in drive/start.ts and game/PlayGame.tsx. The same for driving the live ROS 2.

2. The flight. Home is upright, so the screen turns first and then the camera flies in behind COCO, in the wide view. No stretched picture, no jump, no black flash while it turns. Preparing the world on Home stays as it is, and so do the times.

3. The sideways view is now the main one on a phone. Design it for 915 x 412 and for the Nothing Phone in a Chrome tab, 710 x 269.
   - COCO at least as large as on the public site today (about 195 px wide at 915 x 412; now it is about 130), whole, with floor visible below it.
   - The stick under the left thumb, STOP and Set goal under the right one. Nothing covers COCO or the way ahead of it.
   - The small map, the scale and the speed stay in the top left corner and take less room than now.
   - Pause, the goal map, challenges and their results fit without scrolling where that is possible.

4. If the browser refuses to turn the screen, as on an iPhone, or somebody opens a link straight into a drive: the picture of the place, "Turn your phone sideways", and one button that tries again. Below it a small link, "Drive upright". When the phone is turned, driving starts by itself.

5. Home, Pause > Home and the back button release the lock and leave full screen, so that every page to read can be held upright again. Going back must never leave the phone stuck sideways.

6. Tablets and computers stay as they are.

Test it at 915 x 412, 710 x 269 and 412 x 915: from Home into a drive, out again, a challenge, Pause, the goal map, a direct link. An emulator can't prove the screen lock, so tell me in one line what I have to try on my own phone. Push it to v10/look with pictures, then go on with the rest.

---

## 26 December 2026, evening: "release", after the second stop (his message, word for word)

My phone test is fine: the screen turns, driving is smooth, and it goes back upright.

Keep the raised arm, the dark deck and the red as they are. Release without the two VS Code pictures. Set the release date to the day it goes out, everywhere it is stored or shown. The changelog may only say what was really tested.

release
