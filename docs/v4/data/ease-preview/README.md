# V4.4 preview checks

The run used Chromium on the laptop. Phone measurements used the recorded Nothing Phone (1) viewport sizes in emulation.

- [Presets and guided tools](thorough.json) records 20 and 100 completed experiment runs in landscape, an A* starter run, the three reachable world templates, drag and undo, the local gateway fixture, the portrait Compare controls and the Free Drive title link.
- [Polish checks](polish.json) records seven Workbench tab titles, the first four choices and the Recordings route, the opaque code gutter, the phone Check table and its scrolling hint, both benchmark versions and the masked control code.
- [Learn before](learn-before.json) and [Learn after](learn-parallel.json) time the same scripted lesson from a cold browser context on local builds.

## Remaining V3 polish

V3 recorded its remaining list in `docs/v3/V3_STATUS.md`, §A3. This covers the issues identified there.

| V3 issue | V4 check |
| --- | --- |
| R-P2-1 and R-P2-15 | The onboarding overlay and old tiles have been replaced. All four choices were visible in the first landscape screen. |
| R-P2-2 | Workbench tabs name the page. The script checked the seven affected tab titles and the Recordings title. |
| R-P2-3 | The home directory links to Recordings, and the shared navigation remains on that view. The guided paths can all return to the title. Learn and Compare keep their distinct activities. |
| R-P2-4 and R-P2-5 | The portrait chooser exposes the Free Drive title as a link. The Compare toolbar is above its canvas and has a visible camera toggle. |
| R-P2-7 and R-P2-8 | The portrait Check table offers a swipe hint and removes raw metric IDs from its results. The phone code editor gutter is opaque. |
| R-P2-14 | The selector distinguishes legacy v0 and COCO-Bench v1. Both versions of suites with the same ID appear separately. Existing v0 links retain their experiment IDs. |
| R-P2-17 | The Live Stack page describes the visitor's local simulation. The checklist verified each connection stage against a local gateway fixture. |
| R-P2-18 and R-P2-19 | The default desktop SIM image shows obstacles, laser returns and the cost overlay. The control code is an empty password field when the sheet opens. |

The physical phone and a full run through a COCO container on this laptop remain unverified. The V4.4 PR adds a hosted check against the pinned container image. The independent V4.7 timing check remains due.

[The print preview](print-preview.json) ran the 60-run narrow-aisle question in Chromium. Its single A4 page preserved the digest, finding, charts and the clickable links for reproduction and the Gazebo comparison. This run had zero failures. The browser failure links were tested separately using the fleet template.

## Researcher task timing

The live V4.2 desktop rehearsal took 120.90 s from home through export and reproduction, compared with the V3 audit’s 115.3 s. On local builds of the same candidate, the task took 111.41 s before worker startup changes, 106.10 s with startup overlapping spec preparation, and 99.86 s with eight workers. Each run reproduced `637199ac68f3e433`. The last run reported 12 logical cores and 16 GB of memory. Phone layouts and devices with at most 4 GB still get at most two workers. The local runs use different hosting conditions from the live site and the independent timing gate remains open. [Raw timings](research/).

The [COCO container wizard](real-container.json) passed against the pinned ROS 2 release image in GitHub Actions. The [update check](update-isolation.json) confirmed that Play's prewarmed worker used the page build for both its interpreter and model downloads.
