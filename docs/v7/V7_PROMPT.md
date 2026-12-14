# COCO Lab V7 · Free and long-lived (Gautham, 2026-12-14, verbatim)

Gautham's decisions:
- No paid hosting. Don't create Azure resources; V6.5's Azure plan is parked, not deleted. Gautham will check his Azure credit himself.
- The goal: real ROS 2 with nothing to install, at zero cost to Gautham, maintainable for years.

All earlier rules and authority hold (merge, deploy, release, revert; reuse first; verify by running; done means shown working; an honest "not verified" list; MODEL/STACK/LIVE labels; never invent numbers). Disk: free space first, by removing only rebuildable caches you created, and report how much was freed.

1. Honest labels everywhere: whenever the browser model drives the robot, show a clear, friendly line: "Browser model, not ROS 2", with one tap to "Run real ROS 2". Audit every page for wording that implies ROS 2 is running when it isn't, and fix it.

2. "Run real ROS 2 in a free GitHub Codespace" (the main zero-cost path):
   - A devcontainer that starts the published coco-ros2 image (Gazebo headless, Nav2, the arbiter, the bridge) automatically.
   - A button on the site that opens the visitor's own Codespace. Once it's up, the site connects to its forwarded port over wss:// and LIVE works with no install, no Docker and no permission prompt. Keep the access-code protection.
   - Verify the current Codespaces free quota and the machine sizes on GitHub's own docs, cite them, and state how long a session lasts on the free tier. Measure the real-time factor and the time to drive on the smallest machine that works.
   - A step-by-step on-screen guide with screenshots, plus clear error states.
   - Test it end to end from a fresh browser with a real GitHub account (Gautham's, with his OK). Drive, set a Nav2 goal, STOP, and spawn a URDF in Gazebo.

3. Investigate only (don't create anything): Oracle Cloud Always Free as an optional shared demo server. Check the current terms, the ARM capacity, the idle reclamation and whether signup needs a card, and whether Gazebo Harmonic and Nav2 run on arm64 (build a multi-arch image in CI to prove it). Write docs/v7/FREE_HOSTING.md with a recommendation. Gautham decides.

4. Built to last (each item verified):
   - Pin every dependency, and use Dependabot (or Renovate) for grouped monthly update PRs that are auto-merged only when CI is green.
   - A daily live smoke test that opens a GitHub issue when it fails, and a monthly check that the Codespace and Docker paths still start.
   - Make sure nothing depends on a paid service, an expiring token or the laptop. List every external dependency in docs/v7/DEPENDENCIES.md, with what happens if it disappears.
   - Keep the CI run time inside the free tier and record the monthly usage.
   - Write docs/MAINTAINING.md: how anyone can release, roll back or fix the site in an afternoon.

5. Finish V6.6 (look and feel), then release v7.0.0 with the changelog, an updated citation, and a refreshed demo video showing the Codespace path.

Stop and ask Gautham before anything that costs money, needs a card, or uses his accounts beyond the Codespaces test he approves.

Final report: honest-label audit results; Codespace path (quota and sources, RTF, time to drive, tested features); the Oracle findings and recommendation; long-life checks in place; dependencies list; not verified; PRs/deploys/smoke; questions for Gautham.
