COCO Lab v5.0.0 is for anyone curious about robots. Play with a robot, explore eleven interactive robotics concepts, learn with graded lessons, run reproducible research, or connect your own ROS 2. Everything runs in the browser on the MODEL. No physical robot exists. Recorded ROS 2 runs in Gazebo are labelled STACK.

**What's new since v4.0.0** ([changelog](https://github.com/GauthamCodes/coco-labs/blob/main/CHANGELOG.md))

- **Explore robotics concepts.** Eleven playgrounds cover motion, sensing, maps, localisation, planning, control, moving obstacles, exploration, grasping, multi-robot routes and ROS 2 messages. Each runs the shipped model and links to a lesson, a game and an experiment.
- **One home for every visitor:** Play, Explore concepts, Learn, Research and Connect ROS 2, with help, a glossary and tours.
- **Installable and offline:** Play, Concepts and Learn work offline after one visit. Missing WebGL, WebAssembly or workers fall back to something that still works. Pages for privacy, credits and problem reports are included, and a daily live smoke test runs.
- **Trustworthy research answers:** paired tests treat floating-point rounding as a tie. An independent audit found a v5 build calling a 1.4e-14 cost difference "significant".
- **Faster first clicks:** the home preloads its own code, and Learn fetches its first question alongside its code.

**Measured on the live site** (RTX 4050, AC power, quiet machine; details in [V5 status](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v5/V5_STATUS.md))

- Web Vitals: 12 of 12 areas pass on desktop and an emulated phone. LCP 0.936–1.384 s, INP 8–104 ms, CLS ≤ 0.018.
- Play: 60.13 fps median (minimum 59.21).
- First-time visitors: five fresh-session personas finished their goals, each first "aha" came in under 60 s, and 60 of 60 scripted journeys passed.
- Against v4.0.0, measured the same day on the same CDN with frame-precise timing: over 8 alternating rounds, no first goal showed a statistically significant regression attributable to V5's code. Learn and Research were level or faster. Play was level once the identical WASM download is set aside: the one significant gap, landscape Play at +14% (p = 0.004), is that download. Develop's first click was +8% to +32% slower; at n = 8 this is not significant (p ≥ 0.21), but it is unresolved, not shown equal.

**Known limitations**

- Not yet verified on a physical phone, in native Safari, driving a local container, or forwarding a remote ROS 2. Full WCAG 2.2 AA is not verified; automated axe checks report no violations across ten routes.
- A CI check that reloads a page across a deploy stalls intermittently. It now carries a service-worker trace. The cause is unresolved.
- Across 26 scripted-persona timing endpoints (median of three rounds), 9 were more than 10% slower than V4. The goal-level frame-precise comparison above did not attribute a slowdown to V5's code.
- Recorded ROS 2 runs are simulations in Gazebo, not hardware.
