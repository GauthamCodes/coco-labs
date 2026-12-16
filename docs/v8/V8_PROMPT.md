# COCO Lab V8 · Faster real ROS 2 (Gautham, 2026-12-16)

Recorded verbatim from Gautham's message (2026-12-16).

> Answers: merge #106; merge Dependabot #103 if every check is green; move the Codespace to the 7.0.0 image (verify it with one Codespace test on Gautham's account, deleted afterwards).
>
> Goal: make the free Codespace path feel good for a first-time visitor, still on the 2-core machine, still at zero cost to Gautham.
>
> 1. Start time (target: under 2 minutes from click to driving):
>    - Codespaces prebuilds: check GitHub's docs for what they cost the repo owner (Actions minutes and storage), and enable them only if they stay inside Gautham's free allowance. Show the numbers before enabling. If they would cost anything, stop and ask.
>    - Make the image start faster: a smaller final image, only the layers and worlds the Codespace needs, and parallel startup of Gazebo, Nav2 and the bridge where it's safe. Measure each change.
> 2. Simulation speed (target: ≥ 0.8 real time while driving on 2 cores):
>    - Profile where the CPU goes. Use a lighter headless Gazebo setup (physics rate, sensor update rates, no rendering, only the sensors COCO uses), lighter Nav2 settings that keep behaviour equivalent, and fewer bridge topics.
>    - Measure while driving, not only idle. Every change must keep the 40/40-style round gate passing on at least one level.
> 3. While you wait: the waiting screen shows real progress (Codespace creating → container starting → Gazebo → Nav2 → connected) and lets the visitor play the browser-model version of the same world meanwhile, then switches over automatically when real ROS 2 is ready (clearly labelled MODEL until it switches to LIVE).
> 4. First-visitor check: write a 5-minute test script Gautham can send to one friend with a free GitHub account, and add a "How did it go?" link to a prefilled GitHub issue. Gautham runs this test himself.
>
> Ship each part as a PR under the gate; deploy and live smoke. Release v7.1.0 when 1–3 are done.
>
> Stop and ask before anything that could cost money.
>
> Final report: start time before → after (each stage), RTF while driving before → after, round gate result, prebuild cost check, waiting experience, not verified, PRs/deploys/smoke, questions.
