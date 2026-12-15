# COCO · real ROS 2 in your own Codespace

This Codespace **is** COCO's ROS 2 stack: Jazzy, Gazebo Harmonic (headless), Nav2, `cmd_vel_arbiter`, a
read-only `foxglove_bridge` on port 8765 and the code-protected `coco.v1` control gateway on port 8766.
It is a simulation; no physical robot exists.

1. Wait for the terminal below to say **ready** (the first start took about 8 minutes on 2026-12-15). If VS Code asks
   whether you trust this folder, choose Trust.
2. Click the **Open COCO Lab** link it prints. It carries this Codespace's name and its control code, so the
   page connects by itself and shows **LIVE · ROS 2 in Gazebo**.
3. Drive, set a Nav2 goal, press STOP, or spawn your own robot from URDF Studio.

Driving needs the control code; watching does not. STOP always wins. The stack starts with STOP latched.

The Codespace runs on **your** GitHub account's free Codespaces hours and stops after your idle timeout
(30 minutes by default). Stop or delete it at <https://github.com/codespaces> when you are done.
Lost the link? Run `coco-codespace` in the terminal.
