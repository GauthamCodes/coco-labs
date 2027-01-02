# COCO Lab: how it looks and how it talks (V10)

One design for every page. The values live in `lab_web/src/design/design.css`; nothing outside it sets a font, size,
colour or corner of its own. `test/v10_design.test.ts` holds every stylesheet and component to that, and in CI
`tools/v9/one_design.mjs` opens every page at three sizes and reads what the browser really draws: a page that is not in the
design fails. This replaces [the design of V9](../v9/DESIGN.md), whose light pages are gone.

**The site is a simulator.** You are inside a dark warehouse, and the colour comes from what the robot measures and
computes.

## Dark, on every page

There is no light page and no light mode, also not while something loads or when it fails. The browser's own bar, its
fields and scroll bars are dark too.

| | | |
| --- | --- | --- |
| behind everything | `#05080C` | `--bg` |
| a panel, a field, a band where something runs | `#10161D` | `--board` |
| lines | `#263340` | `--line` |
| text · text to read for long · quieter text | `#F1F5F8` · `#CFD9E1` · `#9FB0BF` | `--text` · `--read` · `--soft` |
| COCO's orange, with dark text on it | `#FF7A1A`, `#170A02` | `--go`, `--on-go` |
| blue, for what is known and for links in code | `#2F7DFF`, `#7FB0FF` | `--blue-strong`, `--blue` |
| STOP, with white text | `#E0231C` | `--stop-red` |

**Orange is for COCO**, its path, the main button, the number of a chapter and the page one is on. The other strong
colours belong to the data and the racks. Red is for STOP, and for the near end of the scale.

## The data has one scale of colours

What COCO measures or computes is drawn in Turbo (`src/design/turbo.ts`), from blue to red, everywhere: laser beams and
their hits by distance, searched squares by what it cost to get there or by when they were checked, floor near walls by its
price, guesses by how well they fit, tried moves by their cost, a map by how sure COCO is, bays by how likely the rod is
there, tracks by speed, trails by time.

- Everything drawn is the real thing: the model's own scan, the planner's own squares, the filter's own guesses, or a
  recording's. Nothing is drawn for decoration.
- Where the scale first appears on a page, a legend says what it means, with numbers and units (`Scale`; `Key` in one line
  under a drawing). Colour never carries a meaning alone.
- A path is orange on the floor, and white with a dark edge on squares that have colours of their own.
- Where there is no value there is no scale: blue is what COCO knows or believes, an outline is where it believes it is, and
  COCO itself, walls and words have the colour of the text or a blue grey.
- Robots of a fleet have a colour each, and always their number beside it.

## Type

- **Barlow Condensed 600** for headings, signs and large numbers, with close line spacing. It grows with the window, up to
  156 px on Home. On a picture a heading may have a size of its own, never under 28 px.
- **Barlow** for everything one reads: 400 for text, 500 for links and labels, 600 for what is bold and for buttons.
- **IBM Plex Mono** for code, topics and link names.
- Text has 4 sizes: 16, 19, 21, 23. Text is 19; what stands beside a control or in a table is 16, and nothing is smaller.
  21 is for the words on a picture.

## Pictures

- They run to the edge of the screen, and are the world as the site itself draws it: the same renderer, models, light and
  Depot, or a moment of a recording. AVIF, and WebP beside it, in the sizes they are shown in.
- No text on top of COCO, a person or a lamp: the camera leaves room for the words. A gradient may darken a picture under
  its words, and nothing else has one.
- Where a live scene takes a picture's place it stands exactly where the picture did, and its colours stay the same.
- A page that opens with a picture has one for a screen held upright too, with all of its subject in it (`tools/v10/fit.mjs`).
- **Dark is not black.** Where no lamp reaches there is a least light (`LEAST` in `src/game/world/light.ts`): most on the floor, more on what moves than on the walls. In the darkest place COCO
  can go one sees the floor, every edge and every person. Nothing that stands beside COCO is hidden; what comes between it and the camera is seen through.
- The whole picture of a chapter or a challenge can be pressed. Its title is the link, without an underline; by keyboard and
  for a screen reader it is one link with one name.

## Layout

- The header, the title and the text start on **one left edge** (`--pad`), except the one column of a chapter, which stands in the middle.
- Structure comes from lines, space and alignment. No cards, no rounded boxes, no glow, no gradients as decoration, no
  small capitals above headings, no arrows behind links, nothing that slides in while one scrolls. Corners have 2 px at most; Drive's controls alone are round (see Drive).
- One obvious next action per screen, and it is the only one that is filled.
- The header has Drive, Learn, Build, Research and Real ROS 2; the footer About, Help and GitHub. Everything else is on
  "Everything on this site", which Help leads to.

## Pieces

`SiteHeader` (drawn by `main.tsx`, outside the page) · `SiteFooter` · `EvidenceLabel` and `Runs` (the only place that says
"Browser model", "Recorded ROS 2" or "Live ROS 2": at the top right of the game, of a page's head or of a chapter's band, on
every screen where COCO drives and only there, explained behind a tap; MODEL, STACK and LIVE only in data, downloads and docs) ·
`Picture`, `OpeningPicture` and `.cl-open` (a page that begins with a picture) · `.cl-go` (the main action on a picture) · `.cl-btn` (the main action) ·
`.cl-btn--line` (outlined) · `.cl-more`, `.cl-link` (a link with room for a thumb and a line in orange) · `Scale`, `LaserScale`, `Key` · `SearchHall` (two recorded searches live over the cut-open hall) ·
`SearchRace` (two recorded searches on a plan) · `Stage` (`src/game/stage.ts`: the one live world, which takes the place of a picture and flies on into the drive).

## Maps and charts

- On every flat map a **dot or COCO is where it starts, a ring is where it has to go**, with their names beside them where there is room.
- Two methods are shown **on the same route, side by side**, from the stored runs, on one scale. The caption says which route, and the
  chart below marks the same one.
- Who did better how often is a bar with its names and numbers beside it, never only a colour. A chart says which way is good.
- A change to a file reads as people who write code expect it: the old line, then the new one, and only what differs is marked.
- A chosen part changes colour. No frames or corner marks round it.
- A line drawn against time says how high it can go, and a robot keeps the colour it has in the picture beside it.
- Code: most lines fit on one line, and one that does not goes on two letters further in.

## Drive

- The world is the screen. On a phone it is driven sideways. Over it stand the map with its scale and COCO's instruments (its
  speed on a dial, who drives, yaw (with a keyboard) and how far the goal is and which way), the label with ROS 2 and Pause, the stick, STOP, View and Map, and
  **one main button** that offers what COCO can do here and now (Set goal, Go, Grab, Drop, Point to it). On a computer the keys stand beside them, and light up while they are held.
- Whatever stands over the world leaves COCO and the way ahead of it free.
- **Owner decision, 2026-12-29 (Gautham):** Drive has the game look of G1 again (v4 to v7.1.0, `docs/v2/g1/ART_DIRECTION.md`), in
  this design's colours and type: glass panels over the world with rounded corners (`--round`, Drive alone), the speed as a
  dial beside the map, a pill at the top with the world's name while no line is there, round buttons under the right thumb
  (the main one, View and Map) below STOP, a ROS 2 button beside Pause, and Pause as a game's menu in the middle of the
  screen, the world dimmed behind it. A phone is held sideways to drive; held upright, the page asks to turn it. Nothing
  glows and there is no gradient: a press darkens. `test/v10_design.test.ts` and `tools/v9/one_design.mjs` allow
  `--round` inside Drive only.
- Everything that is driven uses this one screen. A challenge adds **one line at the top**: in bold what to do, then how it stands,
  then End. When it is over, the same line says how it went, what there was to learn, and which chapter says more.
- What is waiting to be reached has a pin, in the world and on the map. A second COCO is violet and see-through, and the line says
  what it is.
- **STOP** is there whenever something can be stopped, always as the red sign with cut corners: beside the picture with a keyboard, in a bar of its own at the bottom of the screen
  on a touch screen (`.cl-stop-bar`). Nobody sees a STOP that would not work.

## A chapter of Learn

- It opens with its picture across the full width, with its orange number and its title on it. Directly under the picture stand what its
  colours mean and what one sees there. Then one comfortable column of 720 px.
- The **question comes first**. The rest opens when it is answered or skipped, and who was right is said when it has been seen, not before.
- A **band** from edge to edge is where something runs. The parts around it say why, give the reader something to do, and end
  with the same thing in ROS 2. What the reader has to do is one bold sentence that begins with "Your task".
- Every number that was measured is an exported constant beside its text, and a test holds it to the recording.

## A recording, a comparison, a live robot

- What runs or was recorded lies in **one band** (`.tl-band`). Beside the picture stands what to do or what was
  measured, never on it. The rest of the page is read.
- A recording says **who recorded it and where** in one sentence, and its result in plain words before any number.
- A comparison keeps everything the same but one thing, and says which. The panes are drawn by one hand, at one scale.
- A tool that is one large picture begins as high on the screen as it can (`data-bench`), its introduction beside its name.
- A page about a visitor's own robot sends nothing until they allow it, and says so.
- Whoever only watches sees no controls, and how to get them.

## Words

- Plain and specific, as if explaining to a friend beside you. Read it aloud; rewrite what a person would not say.
- Say what happens when you press the button: "Drive COCO", "Bigger wheels", "Start again".
- Short sentences. No slogans, no "Explore", "Discover", "Unlock", "Dive in", no exclamation marks, no dashes as drama.
- Say a thing once. If the picture shows it, the text does not repeat it.
- Name robotics things by their real names, and explain each one the first time in a few everyday words.
- True always: a model is a model, a recording is a recording, a failure is shown. No invented numbers.
- Gazebo, RViz and Isaac Sim are other people's: no logo, and never their name as if this site were theirs. The likeness is in the grid, the
  axes and the colours of the data.
- **One word for one thing**, on every page:

| Say | For | Not |
| --- | --- | --- |
| path | the line a planner found, and COCO follows | way, route, plan |
| route | a start and a goal | trip in Research, path |
| checked · next to check | squares of a search | looked at, visited, expanded (Research may add "expansions") |
| world, the Depot, the Proving Ground | where it drives | arena, level, map |
| rod, object | what COCO carries | the thing |
| Hold to drive · Let it drive again | after STOP | release, reset |
| Deliver · Fetch a coloured rod | the rounds, in Research too | Fetch Rush, Fetch by colour |
| Regulated Pure Pursuit, DWA, MPPI, A* | the methods, by their real names | "the steering", RPP |

## Where a rule goes

Every stylesheet lies in one of three cascade layers, so the order in which files load does not matter: `base` (the values and the
plain elements), `parts` (what several pages share: `design/*.css`, `workbench/tools.css`), `pages` (one page or a family of them). A
page's rule always wins over a shared one. No `!important`, no prefixes to win a fight. A new colour gets a name and a meaning in
`design.css` first; only the colour of a thing itself, such as the rods COCO fetches, stands beside the thing, and the test lists it.

## The look check, before every merge

Screenshots at 1440 × 900, 915 × 412 and 412 × 915, opened and looked at. Nothing overlaps, touches or is cut off. The
header does not move. One obvious next action. Cover the wordmark: if this could be any other product, it is not done.
Then someone with no history lists what looks generated, crowded or unclear.
