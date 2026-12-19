# COCO · real ROS 2 in your own Codespace

This Codespace **is** COCO's ROS 2 stack: Jazzy, Gazebo Harmonic (headless), Nav2, `cmd_vel_arbiter`, a
read-only `foxglove_bridge` on port 8765 and the code-protected `coco.v1` control gateway on port 8766.
It is a simulation; no physical robot exists.

1. If VS Code asks whether you trust this folder, choose Trust. As soon as the container starts, VS Code opens
   **COCO Lab** in a new tab by itself (if it asks whether to open the website, choose Open), while the stack is still
   starting (2 min 47 s in a real Codespace, 2026-12-16). The terminal below prints the same link, in case no tab opens.
2. The page carries this Codespace's name and its control code; COCO Lab shows each stage and lets you drive the
   browser model (MODEL) meanwhile, then switches to **LIVE · ROS 2 in Gazebo** by itself.
3. Drive, set a Nav2 goal, press STOP, or spawn your own robot from URDF Studio.

Driving needs the control code; watching does not. STOP always wins. The stack starts with STOP latched.

The Codespace runs on **your** GitHub account's free Codespaces hours and stops after your idle timeout
(30 minutes by default). Stop or delete it at <https://github.com/codespaces> when you are done.
Lost the link? Run `coco-codespace` in the terminal.
