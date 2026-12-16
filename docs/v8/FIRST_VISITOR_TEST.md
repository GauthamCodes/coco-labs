# First-visitor test: real ROS 2 in 5 minutes (for one friend)

Gautham sends this to one friend who has a **free GitHub account** and has never used COCO Lab. It costs the friend
nothing (it uses a little of GitHub's free Codespaces hours on their own account) and costs Gautham nothing.
Gautham runs this test himself; the agent does not contact anyone.

---

**Hi! Could you try something for me? It takes about 5–10 minutes, and you need only a browser and your GitHub
account. You do not need to install anything.**

1. On a laptop or desktop, open **https://gauthamcodes.github.io/coco-labs/?view=ros2**
2. Click **Open a Codespace**. GitHub opens in a new tab: click **Create codespace** (keep the 2-core machine).
   Your first tab turns into a waiting screen. Press **PLAY** there and drive the little robot with **W A S D**
   while you wait. That is a browser model, labelled **MODEL**.
3. In the GitHub tab, VS Code opens. If it asks whether you trust the folder, choose **Trust**. After a short while
   its terminal prints a link starting with `https://gauthamcodes.github.io/...`: click it.
4. Go back to your first tab. When it says **LIVE · ROS 2 in Gazebo**, you are driving the real ROS 2 stack:
   - press **R** to release the safety stop, then drive with **W A S D**;
   - tap the floor to place a goal, then press **AUTO** (or F) to send it to Nav2;
   - press **Space** for STOP.
5. Tell me how it went with this short form (no personal details, and please do **not** paste the code or link):
   **https://github.com/GauthamCodes/coco-labs/issues/new?template=first-visit.yml**
6. When you are done, delete the Codespace at **https://github.com/codespaces** (… menu, **Delete**), so it stops
   using your free hours.

Thank you!

---

Notes for Gautham (not for the friend):
- It is a simulation (Gazebo), never a physical robot.
- The friend's Codespace is billed to the friend's own free quota; with no payment method GitHub blocks, never
  charges, when the quota runs out. One test uses roughly 0.2–0.8 core-hours of 120 (measured: at most 0.79 in
  the 2026-12-15 test, which included waiting and three test runs).
- The answers arrive as a GitHub issue on this repository; nothing else is collected.
