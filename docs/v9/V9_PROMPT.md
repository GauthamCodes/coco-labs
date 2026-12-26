<!-- Gautham's message of 2026-12-22, word for word. Only heading and list marks were added. -->

# Claude Code prompt: V9 · One designed product

Run in ~/coco_labs_ws/src/coco-labs, Opus at the highest effort. To resume later, paste only: Continue COCO Lab V9: read docs/v9/V9_PROMPT.md and V9_STATUS.md, then carry on.

## 0. Finish V8 first (short)

- Merge PR #120.
- The 8 Hz LiDAR with a 0.25 s limit is approved as a trial. Run the same CI comparison (50 rounds) and one run of measure_10hz.sh adapted to 8 Hz (at most 1 core-hour, self-deleting).
- Adopt it if leg-3 aborts are 0/50, driving speed is at least 0.60, and the collision-monitor stops in the Codespace are fewer than the 84 measured at 10 Hz.
- Otherwise keep 10 Hz. Record the numbers and move on. No more speed tuning after this.

## 1. The goal

The features are there. The site does not look like one person designed it. V9 adds no features. It makes COCO Lab look and read like one carefully made product, and removes everything that looks generated or unfinished.

Branches v9/*. Save this prompt as docs/v9/V9_PROMPT.md and track progress in V9_STATUS.md. You may merge and deploy the PRs you open on v9/* once CI is green and the look check in section 6 passes. Everything else keeps its current rules: truthful labels, no invented numbers, no model or golden hash changes, STOP always reachable, no cost.

## 2. What is wrong today (seen on the live site, 22 December, 1440 × 900 and phone)

Fix every one of these. Reproduce each first and take a before screenshot.

### No shared layout

- The header moves from page to page. The "COCO Lab" wordmark starts at x = 90 on Home, 24 on Concepts, 12 on Learn, URDF Studio and Research, 288 on the algorithms page and 331 on Run real ROS 2. On the last two the header wraps to two rows (119 px instead of 63).
- Page titles use 28, 32, 52, 56 and 86 px, and rarely line up with the header above them.
- Play uses a different typeface, a different accent (orange) and different buttons from the rest (cream). It feels like another website.

### Generic look

- Home is a headline, a picture, three rounded cards, then five more rounded cards. Play appears in the header, in the first row and again in the second row.
- Nearly everything is a dark rounded box with a thin border, a small capitals label, a title and two grey lines.
- The hero clip is the weakest picture on the site: dark, blurry, with COCO tiny and washed out by its own headlight. The best picture, COCO in URDF Studio, does not appear on Home at all.

### Unfinished details

- Play says nothing-to-install ROS 2 sessions "are on the way", but the Codespace path is live. Remove the stale text and link to it.
- On Learn, the "How algorithms move the robot" button overlaps the line of text below it.
- On Research, "Run this experiment" touches the row of presets above it, and picking a question is a bare dropdown under an empty search box.
- The three world cards in Play share one picture.
- The challenge row in Play is cut off mid-card with no sign that it scrolls.
- "All tools" is a plain bulleted list of 19 links.
- The Play loading screen shows "COCO is awake", "Loading the world", "The robot is still loading" and "Try again" at the same time. The message box has no padding.
- In the game on a phone, nearly 20 separate things sit over the world, and four of them say the same thing (MODEL three times, plus "Browser model, not ROS 2").
- The Codespace guide's screenshot says usage is paid for by GauthamCodes. Visitors pay from their own free quota, so crop or caption it.

## 3. The direction

Take it from the subject: a warehouse robot, its drawings and its instruments. Not from other AI-made sites.

- Two surfaces. Reading pages (Home, Concepts, Learn, Research, guides) are light: a cool pale grey page, near-black text. Dark appears only where a simulator or viewer is running, so it means "this is live".
- One accent: the orange already on COCO's arm. Use it for the main action on a screen and for COCO's own path, nowhere else. Sensor, plan and danger colours keep their meaning inside the simulator only.
- One type family: Barlow, with Barlow Condensed for signs and large numerals. It comes from road and warehouse signage. IBM Plex Mono only for real code, topics and measured values. Self-host all of them. Remove Outfit, Manrope and Play's separate typeface.
- Real pictures only. COCO rendered large and well lit from its own model, the Depot, real scans, real plans, exploded views from the URDF. No stock icons as decoration, no gradients, no glow.
- Structure from lines, space and alignment, not boxes. A bordered card is allowed only when the thing is a separate object you can pick up, such as a level or a recording.

Do not use: rows of three or five matching cards; a small capitals label above every heading; an icon beside every title; pill badges as decoration; emoji; glowing buttons; arrows on every link; slogans.

Words. Plain and specific, as if explaining to a friend beside you. Say what happens when you press the button. Cut each page's text by about a third. Read every page aloud and rewrite whatever a person would not say.

Labels. Say MODEL, STACK or LIVE once per screen, in one fixed place in the header or HUD, with the explanation behind a tap. Keep it truthful, and stop repeating it.

## 4. The pages

- Home. COCO fills the first screen, large and turnable by hand, in good light. One sentence, one main button (Drive COCO), one quieter link (Run real ROS 2). Below, one scroll through what you can do, each part shown working with a real live or recorded piece of it, not described on a card. Each destination appears once.
- Header. Same position, height and width on every page. Four items at most: Drive, Learn, Build, Research. Run real ROS 2 is the button on the right. Everything else lives inside those four. Old links keep working.
- Drive. Choose a world from real pictures of each one, then you are in. Challenges appear inside the world. On a phone the world is the screen: stick, STOP, one action button, minimap, pause. Everything else goes behind pause or appears only when needed.
- Loading. One message at a time, one progress line, COCO visible.
- Learn. Concepts, the algorithms path and the course become one contents page, like a good textbook: numbered chapters, each with a small true picture of its idea.
- Build (URDF Studio). Already the strongest page. Keep the layout and give the robot more room. Fold the long joint names and the XML comment block by default.
- Research. Questions as a readable list you click. The answer is the page. Tools sit in one quiet index with a line on what each is for.
- Run real ROS 2. Three steps, one picture each, and an honest time (about 3 to 4 minutes).

## 5. How to work

- V9.1 Three screens first. Build Home, Drive on a phone, and one lesson for real, on a preview that is not the public site. Take screenshots at 1440 × 900, 915 × 412 and 412 × 915. Then stop and show Gautham. Do not restyle anything else until he approves. If he rejects it, change the direction, not just the colours.
- V9.2 The shared system. One set of spacing, type and colour values, one header, one button, one field, one panel. Delete the old styles instead of layering over them. A CI check fails when a page uses a font, size, colour or corner radius outside the system.
- V9.3 The remaining pages, one PR each.
- V9.4 The small things. Hover, focus, empty, error and loading states; keyboard; reduced motion; link previews; favicon; 404 page.
- V9.5 Release v8.0.0 with new screenshots, a new demo video and an updated README.

## 6. The look check, before every merge

- Screenshot every changed page at the three sizes, open the images, and look at them. Tests passing is not enough.
- Nothing overlaps, touches or is cut off. The header does not move between pages. The page has one obvious next action.
- Cover the logo: could this belong to any other product? If yes, it is not done.
- A fresh subagent with no history looks at the screenshots and lists what looks generated, crowded or unclear. Fix that, or say why not.
- Play stays at 60 fps, title loading is no slower than v7.1.0, and accessibility stays WCAG 2.2 AA.

## 7. Report

Before and after screenshots per page, the list in section 2 with each item fixed or not, what the subagent still disliked, measurements, what is not verified, PRs and deploys, questions for Gautham.

---

# Gautham's answer to V9.1 (2026-12-24, word for word)

Yes, this is the right direction. Give every other page the same design, with nothing public until all are done. Merge PR #123 into v9/site once CI is green.

Change these first:
1. Drive: add one always-visible button, "Sensors", that shows COCO's laser, map and planned path in the world (key V on a desktop). Drive must visibly be a robot simulator, not only a game. Nothing else is added to the screen.
2. Home: under the headline, add one plain sentence saying you can also learn how a robot finds its way and test your own ideas.
3. Label: show "Browser model", "Recorded ROS 2" or "Live ROS 2" to visitors, once per screen, with the explanation behind a tap. Keep MODEL, STACK and LIVE in Research, the data and the docs. Update AGENTS.md.
4. Pause: "Keep driving" instead of "Close".

8 Hz LiDAR: yes, one last Codespace run, at most 0.93 core-hours, deleted afterwards. First prove the script records data on a CI container. If this run also fails, keep 10 Hz and close the subject.

Next, build Research, URDF Studio and Run real ROS 2 before the simpler pages. They hold the most tools and are the hardest to keep clean. Show me those three at the three screen sizes and wait for my yes, then finish the rest. v8.0.0 still needs my yes before the tag.

---

# Gautham's answer to Research, URDF Studio and Run real ROS 2 (2026-12-24, evening, word for word)

Yes, I approve the three pages. Merge pull requests 124, 125 and 126 into v9/site, in that order, once CI is green on each. Nothing becomes public.

Fix these on the way:
1. Research: near the title, add one plain link to set up your own experiment and one to test your own method.
2. The experiment titled "Is A* always faster than Dijkstra?" compares squares checked. Make the title say what is measured. Check the other presets for the same fault.
3. Leaderboard: say what path length is relative to, or show metres.
4. Run real ROS 2: replace "nothing to pay" with "free within GitHub's monthly hours", and check the cost row says the same.

Footer: "COCO Lab, by Gautham Anil", linked to https://gauthamcodes.github.io/.
I will send the two VS Code screenshots, with any access code covered.

Now finish everything that is left without stopping page by page: Learn as one contents page, every concept and lesson, the algorithms path, the older games, All tools, Help, About, Privacy, Licences, 404. Then V9.2 and V9.4.
- The older games become challenges inside the two worlds, not separate games with their own look. Old links keep working.
- Every lesson gets the same care as "Two ways to find a path". If a lesson has nothing worth showing, merge it into another.
- No page of the old design may remain. Have CI fail if one does.

Stop once more before anything is public: give me the whole site on localhost, pictures of every page at the three sizes, a fresh reviewer's list, and what is not verified. Merging v9/site into main and tagging v8.0.0 both need my yes.

---

# Gautham's approval of V9, and the last round (2026-12-25, word for word)

COCO Lab: ship V9, then cut it down to what a stranger needs

V9 is approved. Good work. From here nothing new gets built. This is the last round: publish what is finished, remove what is too much, fix the few faults below, publish again, stop.

The site has to be finished and public before the year ends. Dates:

By    What
26 Dec    Step 1: V9 as it stands is public
28 Dec    Steps 2 to 4: the smaller site is public
29 Dec    I check it on my phone and in a real Codespace
30 Dec    v8.0.0, after I write "release"

If something in steps 2 to 4 is not finished and tested on 28 Dec, leave it out and tell me. A smaller finished site is better than a late one.

Your questions, answered
Merge v9/site into main and deploy: yes.
v8.0.0: not yet. Tag and release only when I write "release".
Corrected recordings (#135, branch v9/recordings-data): yes. You may change the one golden file of the converter that this needs, and no other. Say in the PR what changed and why.
Citation: "Gautham Anil", everywhere a citation is shown or stored, with given name and family name filled in properly.
Theta* first on the leaderboard: fine as it is. It is labelled as mine.
The two VS Code pictures: I will send them on 29 Dec. Step 2 of Run real ROS 2 must read well without them. No empty frames, no "picture to come".

What this message allows: merging #135; merging v9/site into main; merging your own PRs for steps 2 to 4 into main once CI is green; two deploys, one after step 1 and one after step 4. A third deploy only to repair something broken on the public site. Nothing else changes from the standing rules: no force-push, no git reset --hard, no git clean, nothing in the COCO robot repo, its worktrees or ~/ros2_ws(personal), no evidence deleted, no Codespace runs, nothing that costs money, no heavy jobs while my FR3 or Isaac work is running.

Step 1. Publish V9 now

Merge #135, then v9/site into main, then deploy. The public site still has faults you have already fixed, such as three exercises that can never finish and a page that stands still for 13 to 19 seconds, so this should not wait for the cuts.

Then open the public address, not the local build, and check: Home, one drive in the Depot, one chapter, one exercise that used to hang, Build, one research question, Run real ROS 2 up to the button. Tell me it is up in two lines and go on. Don't wait for me.

Step 2. Cut

The test for everything: a stranger from LinkedIn opens the site on a phone. Within ten seconds they should know what it is and what to press. The site now offers too many things side by side. The content is good; there are too many doors to it.

Two rules. Every old address keeps working. Nothing recorded is deleted: when a page leaves a list, the page and its data stay, and "All pages" still lists it.

Home

"Drive COCO" goes straight into the Depot. Choosing a world stays under Drive in the header.
Remove the section "Does the browser model get the same answer as ROS 2?". It is the most technical part of the page and it already has its own page. Put one sentence under the two clips instead, with the true numbers and a link to that page. For example: "The two agree on nearly every planned route, but often not on the drive itself."
The two clips only have "Pause". Give each one its action: "Drive the model" and "Run real ROS 2".
What remains is COCO, the two clips, the two searches, the robot taken apart. Each leads to one place in the header. Nothing takes the place of what you removed.

Drive

The list of challenges has eleven names plus variants, hidden behind Pause. Keep six: Fetch a coloured rod, Deliver, Dodge the forklifts, Where is COCO?, Park precisely, Race COCO's planner. The others leave the list; their links still open.
Show those six on the Drive page, under the two worlds, as plain links that start at once. They replace the two paragraphs of text there. Keep them under Pause too. Add nothing to the driving screen itself.
Pause has too many entries. Keep: Challenges, Start again, Camera, The view of a robot engineer, Drive real ROS 2, ROS 2 data, Settings, How to drive, Other worlds, Home. "Save this run" and "Download this world" move into ROS 2 data. "Let COCO drive to the goal" goes if Set goal already does the same; if it does something else, tell me what.

Learn

The 14 chapters stay. They are one path, not 14 choices.
The ten Python pages leave this list. Each is linked from its chapter, and one line at the end of the page, "Write it yourself", opens the list of ten.
"For teachers" moves to All pages and Help. "What the words mean" and "Your progress" stay.

Research

The page has eight questions, two links at the top, and eleven tools, and the two links repeat two of the tools. Remove the two links.
Put "narrow aisles" on the page of "Does A* check fewer squares than Dijkstra?". That leaves seven questions. Correct the heading and every place that says eight. The stored titles and records stay untouched.
Eleven tools become seven. Try things out: Look inside COCO, Compare, Set up an experiment, Test your own method. Look things up: Recordings, Leaderboard, The browser model against ROS 2.
Where the other four go: Benchmarks is reached from the Leaderboard, which already links to the routes. A fleet of COCOs is reached from chapter 12 and from its question. Draw a world is reached from Drive, which already links to it. Datasets becomes one line at the end of Research: "Download the data".
MODEL, STACK and LIVE on the pages become "Browser model", "Recorded ROS 2" and "Live ROS 2", as everywhere else. The short words stay in data files, downloads and docs. This replaces my earlier decision.

Footer

Nine entries become six: About, Help, All pages, Privacy, GitHub, Report a problem. Version and Licences go into About. Install app goes into Help. Settings stays under Pause, and Help links to it.

Afterwards delete code, styles and tests that nothing uses any more, but only where you are certain.

Step 3. Repair
/coco-labs/drive/ says "There is no page here". Drive is the first word in the header, so people will type it and share it. Make /drive/ the address of that page and let /play/ lead to it. Let /urdf/, /leaderboard/, /experiments/, /fleet/ and /studio/ open their pages too; they fail today.
Every first visit downloads about 12 MB in the background. Fifteen seconds after someone opens Home, the offline copy fetches 358 files, including all of Python and the research data, even if they only read one page on mobile data. I measured 13 MB in all on a phone-sized screen. Someone who only reads Home should download less than 1.5 MB in all. Fetch the offline copy once somebody drives, opens a page that needs Python, or installs the app, and leave the research data out of it. Correct Privacy and Help so they stay true. An open page must still survive a deploy (update_isolation_check.mjs). If this can't be made safe by 28 Dec, only leave out the research data and tell me.
The Depot once drew all its textures black, and once stood still for 0.23 s. Spend one short session on the black textures. If the cause does not show, write down what you tried and move on. Leave the 0.23 s alone.

Don't look for further things to improve. If you find a real fault, something wrong, broken or unreadable, fix it. If you find something that could be nicer, leave it.

Step 4. Check, then publish
All CI checks, the one-design check and the look check on the smaller site. Update them where a page was removed on purpose; never loosen one to make it pass.
Every address from before still opens the right page, including the shared links.
Home, first paint: no slower than now (704 ms on the computer, 780 ms on the emulated phone).
Give the finished site to one reviewer agent that knows nothing about the project, on a phone-sized screen, with real clicks. Ask it only: What is this? Who made it? What can you do here? Then let it drive, do one challenge, finish chapter 1, change one number of the robot, and find out how to run real ROS 2. Fix whatever it gets wrong or can't find. One round, not three.
Deploy, and repeat the checks of step 1 on the public address.

Then stop, and send me:

The address, and what is public now.
A short table: page, number of choices before, number after.
What you left out, and what is not verified. Plainly.
Pictures of Home, Drive, Learn and Research on the phone and on the computer.
A checklist of at most eight lines for my own test on 29 Dec, on the Nothing Phone and in a fresh Codespace. It must say when to take the two VS Code pictures, that the access code has to be covered, and how to delete the Codespace afterwards.

When I write "release": put my two pictures in, set the version to 8.0.0 everywhere it is shown, tag it, publish the release and deploy. After that COCO Lab is finished, and only real faults get touched.

# Gautham's order for the release v8.0.0 (2026-12-25, evening, word for word)

The smaller site is approved. I checked the public address too. The site is frozen: no new features, no redesign, no more cuts. Prepare v8.0.0 now, then wait. I am doing my test on the phone and in a Codespace meanwhile.

PREPARE, on a branch v9/release, one PR into main. Do not merge it yet.

1. CHANGELOG.md. "Unreleased" is out of date: it says the Codespace runs the LiDAR at 5 Hz, but it runs at 10 Hz, and V9 is missing completely. Write the v8.0.0 entry: what changed for a visitor first, then what was repaired, then what is still not good, such as real ROS 2 in a Codespace running at about half real time. Plain words, at most 25 lines, every number from a committed record. Leave the older entries alone.
2. The version: 8.0.0 everywhere it is shown or stored for citation. The release date is the day it goes out.
3. Release notes for GitHub: at most 15 lines, with the link to the site first.
4. README and user guide: read them once against the public site. Correct what is no longer true. Don't rewrite them.
5. "What the words mean": add Codespace and Docker, one sentence each.
6. The two VS Code pictures: prepare their places in step 2 of Run real ROS 2, so that I only have to send the files. Until then the page shows nothing there. Before you commit a picture, look at it yourself: no access code, no email address, no token may be readable. If one is, black it out in the picture itself.
7. GitHub's own page for the repository: tell me what the description, website link and topics say now, and what you suggest. Change them only with the release.
8. #137: leave it open. Make sure the automatic merge cannot take it, or any other update, while a check fails.
9. Upkeep: list everything that can stop working or cost something if nobody touches this repository for a year. For example scheduled workflows that GitHub switches off, the Codespace prebuild and its storage, the Docker image, links to other sites. One line each: what happens, and whether a visitor would notice. Only the list. Change nothing.

Leave these as they are: the large map on an upright phone, pressing Go again after STOP, the forklift in front of the camera.

Then stop and tell me in a few lines that the PR is ready and green, and show me the changelog entry and the list from point 9.

WHEN I REPORT FAULTS FROM MY TEST
Reproduce each one, repair it on the same branch, and add a test where one makes sense. Repair only what I name and what has the same cause.

WHEN I WRITE "release"
That is my yes for this and nothing more: merge the release PR once CI is green, deploy, check the public address (Home, one drive with STOP, one challenge, one chapter, Build, one research question, Run real ROS 2 up to the button), then tag v8.0.0, publish the release and set the description, website link and topics. If the check of the public address fails, don't tag. Repair it first, deploy once more and tell me.
If I haven't sent the two pictures by then, release without them.

After that, COCO Lab is finished. Report in five lines and stop.

The standing rules stay: no force-push, no git reset --hard, no git clean, nothing in the COCO robot repo or ~/ros2_ws(personal), no evidence deleted, no golden file changed, no Codespace runs by you, nothing that costs money, no heavy jobs while my FR3 or Isaac work runs.
