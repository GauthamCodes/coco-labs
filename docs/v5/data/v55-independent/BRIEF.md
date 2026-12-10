Independently audit the live COCO Lab at https://gauthamcodes.github.io/coco-labs/ as five first-time visitors. Form your conclusions from the live site and your own evidence only. Do not read earlier audits, STATUS files or this repository's V5 evidence before you finish. Do not edit, commit, push or deploy anything.

## Visitors

Use a fresh Chromium context with no storage for each journey. Profiles: desktop 1280×900, and the emulated Nothing Phone (1) from `lab_web/tools/phone/nothing-phone-1.mjs` in landscape 915×412 and portrait 412×915 (`nothingPhone1(true|false)`). Label every phone result **emulated**.

1. **Curious kid or teen (phone landscape):** arrives with no goal. Find something fun, make the robot do something, and understand one thing about why it behaves that way.
2. **Student (desktop):** wants to understand how a robot finds a path. Use Concepts or Learn to get a real explanation, then check that understanding with a graded lesson.
3. **Researcher (desktop):** wants an answer, not a toy. Find a comparison of two planners on a fixed map, run it, find failures or limits, and export something reproducible. Reproduce it from the export in a fresh context.
4. **ROS developer (desktop):** wants to know how this relates to real ROS 2. Find what is MODEL and what is STACK, get the starter ROS 2 package, and find how to connect their own ROS 2. Do not start Docker or any container.
5. **Phone-only visitor (phone portrait):** wants to learn one robotics concept on a phone. Complete one playground and one lesson step entirely on the phone.

## What to record per visitor

- The time of the first "aha": the first moment the visitor sees a cause and its effect explained. Target: under 60 s from the first page load.
- Whether the goal was finished without outside help (no URL typing, no reading source code), and the full action list with timestamps.
- The build ID (`meta[name=coco-build]`) at the start and end; it must not change.
- Defects with severity (P0 blocks the goal, P1 a serious problem, P2 friction, P3 polish), exact reproduction steps and a screenshot.
- Unclear wording a curious 14-year-old would trip on, quoted exactly.
- Every claim the site makes that you could not check, or that seemed to overreach the labels MODEL, STACK and LIVE.

## Conditions

- Launch Chromium through `lab_web/tools/v5/audit_browser.mjs` (`launchAudit(chromium)`), with `G1_GPU=nvidia`. Record the renderer it returns. Stop and report if it is not the NVIDIA RTX 4050.
- Run with cwd `/home/gautham/coco_labs_ws/worktrees/v5-home/lab_web`, which has Playwright installed. Write scripts and evidence only under the output directory you are given.
- Before starting, check for FR3, Isaac and Gazebo processes (`ps aux | grep -Ei 'gz|gazebo|isaac|fr3'`) and stop if any are running. Check AC power (`/sys/class/power_supply/ACAD/online` is 1) and keep at least 8 GB free.
- Timings are indicative: one sample each, on a public CDN.

## Output

Write `REPORT.md` to the output directory, with one section per visitor and a defect table sorted by severity, plus raw JSON and screenshots beside it. End with the three changes that would most help a curious first-time visitor.
