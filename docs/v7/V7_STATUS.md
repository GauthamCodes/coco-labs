# COCO Lab V7 · status

[Prompt](V7_PROMPT.md) (Gautham, 2026-12-14). V6 history: [V6 status](../v6/V6_STATUS.md).

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V7.0 Record the prompt; free disk | **done** | this file; 487 MB of my own rebuildable scratch and builds freed (11 GB free) |
| V7.1 Honest labels ("Browser model, not ROS 2") | not started | |
| V7.2 Run real ROS 2 in a free GitHub Codespace | not started | |
| V7.3 Oracle Always Free investigation, arm64 image | not started | |
| V7.4 Built to last | not started | |
| V7.5 Finish V6.6; release v7.0.0 | not started | |

## Azure, as left at the start of V7 (no resource created in V7)

- V6.5's session host (`coco-lab-v6`, Malaysia West) is **parked**: deallocated, not deleted (`docs/v6/data/hosting/`).
  Its static IP and disk remain; `hosting/infra/deploy.sh destroy` removes all of it if Gautham decides.
- `leadscan`: VM deallocated; its static IP deleted at Gautham's request (2026-12-14), with the `protect-leadscan`
  lock removed for that one deletion and restored with the same note.
- The site still points at the parked host; while it is off the page says so within 8 s and stays in the browser model.
