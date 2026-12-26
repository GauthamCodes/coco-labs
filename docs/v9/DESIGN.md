# COCO Lab: how it looks and how it talks

**This is the design of V9, kept as a record. The pages follow [the design of V10](../v10/DESIGN.md) now.**

One design for every page. The values live in `lab_web/src/design/design.css`; nothing outside it sets a font, size,
colour or corner. `test/v9_design.test.ts` holds every stylesheet and component to that, and in CI
`tools/v9/one_design.mjs` opens every page at three sizes and reads what the browser really draws: a page that is not in the
design fails. Home (`lab_web/src/home/`) is the reference for how the pieces go together, and a chapter of Learn
(`lab_web/src/lesson/Chapter.tsx`) for a page that teaches.

**The subject is a warehouse robot, its drawings and its instruments.** Every choice comes from that.

## Two surfaces

- **Reading pages are light**: page `#E9EDEF`, near-black text `#14191D`, quiet text `#4A555D`.
- **Dark means something is running or being replayed**: the simulator, a viewer, a recording (`.cl-live`, `#12171B`).
  Never dark as decoration. Around it the page stays light.

## Orange

`#E6731A` is the colour of COCO's arm. It is used for two things only: the **one main action** on a screen (filled,
near-black text) and **COCO's own path**, wherever it is drawn. Never as text on the pale page (2.6:1), never for
headings, icons, borders or hover effects. Sensor, plan, search and danger colours exist only inside the simulator.
Red is for STOP.

## Type

- **Barlow** for everything you read: 400 for text, 500 for links and labels, 600 for headings and buttons.
- **Barlow Condensed 600** for the wordmark, signs and large numerals only.
- **IBM Plex Mono** for code, topic and link names, and measured values on a drawing. Not for looks.
- Text is drawn with `text-rendering: geometricPrecision`: without it the gaps between letters are a pixel off on an ordinary screen.
- Sizes: 14, 16, 18, 22, 28, 40, 64. One page title, 40 (28 on a phone). Section headings 28. Reading text 18.

## Layout

- The header, the title and the text start on **one left edge** (`--edge`), on every page.
- Structure comes from **lines, space and alignment**. A 1 px rule separates; it does not surround.
- A box is allowed only when the thing is an object you can pick up (a level, a recording).
- Corners are square. Buttons and fields have 4 px.
- Neighbouring sections are laid out differently, because they show different things. No rows of matching cards.
- One obvious next action per screen.

## Pieces

`SiteHeader` (drawn by `main.tsx`, outside the page) · `SiteFooter` · `EvidenceLabel` (the only place that says
"Browser model", "Recorded ROS 2" or "Live ROS 2", once per screen, explained behind a tap; MODEL, STACK and LIVE only in data, downloads and docs) · `.cl-btn` (the main action) · `.cl-btn--line` (outlined) ·
`.cl-link` (a plain underlined link with room for a thumb) · `SearchRace` (two recorded searches) · `CocoStage` (COCO
in 3D on the pale page, in its true colours).

## Maps, charts and changes

- On every flat map a **dot is where COCO starts, a ring is where it has to go**, with "Start" and "Goal" beside them where there is room.
- On every plan the same colours: blue is floor that was checked, yellow what is checked now or next, **slate is where COCO does not fit or
  what its map does not know** (the inside of a ramp), near-white a wall, orange the path.
- Two methods are shown **on the same route, side by side**, from the stored runs. The caption says which route, and the chart below
  marks the same one.
- Who did better how often is a bar with its names and numbers beside it, never only a colour. A chart says which way is good.
- A change to a file reads as people who write code expect it: the old line, then the new one, and only what differs is marked.
- A chosen part changes colour. No frames or corner marks round it.
- Nothing in a still picture may look as if it could be pressed: hide the controls when it is taken.
- A line drawn against time says how high it can go, and a robot keeps the colour it has in the picture beside it.
- Code: most lines fit on one line, and one that does not goes on two letters further in.

## Drive

- The world is the screen. Over it stand five things that never move: the map with speed and Sensors, the label with Pause, the
  stick, STOP, and **one button** that offers what COCO can do here and now (Go there, Grab, Drop, Set goal, Point to it). It is
  orange only then.
- Everything that is driven uses this one screen. A challenge adds **one line at the top**: in bold what to do, then how it stands,
  then End. When it is over, the same line says how it went, what there was to learn, and which chapter says more.
- What is waiting to be reached has a pin, in the world and on the map. A second COCO is blue and see-through, and the line says
  what it is.

## A chapter of Learn

- The **question comes first**. The rest opens when it is answered or skipped, and who was right is said when it has been seen, not before.
- A **dark band** across the page is where something runs. The light parts around it say why, give the reader something to do, and end
  with the same thing in ROS 2. What the reader has to do is one bold sentence that begins with "Your task".
- On every plan **orange is where COCO goes, blue is what it knows**, and COCO, walls and words have the colour of the text.
- Every number that was measured is an exported constant beside its text, and a test holds it to the recording.

## A recording, a comparison, a live robot

- What runs or was recorded lies in **one dark band** from edge to edge (`.tl-band.cl-live`). Beside the picture stands what to do or what was
  measured, never on it. The rest of the page is read.
- A recording says **who recorded it and where** in one sentence, and its result in plain words before any number.
- A comparison keeps everything the same but one thing, and says which. The panes are drawn by one hand, at one scale.
- A tool that is one large picture begins as high on the screen as it can (`data-bench`), its introduction beside its name.
- **STOP** is there whenever something can be stopped, always as the red sign with cut corners: beside the picture with a keyboard, in a bar of its own at the bottom of the screen
  on a touch screen (`.cl-stop-bar`). Nobody sees a STOP that would not work.
- A page about a visitor's own robot sends nothing until they allow it, and says so.
- Whoever only watches sees no controls, and how to get them.

## Pictures

Only real ones: COCO from its own 3D file, the worlds as the simulator draws them, recorded scans, searches and plans,
links from the URDF. No stock pictures, no decorative icons, no gradients, no glow.

## Words

- Plain and specific, as if explaining to a friend beside you. Read it aloud; rewrite what a person would not say.
- Say what happens when you press the button: "Drive COCO", "Pull it apart", "Start again".
- Short sentences. No slogans, no "Explore", "Discover", "Unlock", "Dive in", no exclamation marks, no dashes as drama.
- Say a thing once. If the picture shows it, the text does not repeat it.
- Name robotics things by their real names, and explain each one the first time in a few everyday words.
- True always: a model is a model, a recording is a recording, a failure is shown. No invented numbers.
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

## Do not use

Rows of three or five matching cards · a small capitals label above a heading · an icon beside every title · pills or
badges as decoration · emoji · glowing or gradient buttons · arrows on links · rounded boxes with a thin border around
everything · centred paragraphs.

## Where a rule goes

Every stylesheet lies in one of three cascade layers, so the order in which files load does not matter: `base` (the values and the
plain elements), `parts` (what several pages share: `design/*.css`, `workbench/tools.css`), `pages` (one page or a family of them). A
page's rule always wins over a shared one. No `!important`, no prefixes to win a fight. A new colour gets a name and a meaning in
`design.css` first; only the colour of a thing itself, such as the rods COCO fetches, stands beside the thing, and the test lists it.

## The look check, before every merge

Screenshots at 1440 × 900, 915 × 412 and 412 × 915, opened and looked at. Nothing overlaps, touches or is cut off. The
header does not move. One obvious next action. Cover the wordmark: if this could be any other product, it is not done.
Then someone with no history lists what looks generated, crowded or unclear.
