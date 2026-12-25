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
