# V3 Part B · performance re-check (2026-12-01/02)

**Conditions.** Laptop: i5-13420H, 12 threads, RTX 4050 (driver 580.178.04), Chromium through ANGLE on the NVIDIA GPU
(the `G1_GPU=nvidia` launch) unless noted. Power profile balanced, on AC (`conditions_*.txt`).
- **Not a quiet machine:** the owner's desktop browser was open, and the load average was 1.9–5 during the runs.
- **"Phone"** is the emulated Nothing Phone (1): 412×915 / 915×412, DPR 2.625, 4× CPU throttle. It runs on the
  laptop's GPU, so it is **emulated, not a phone measurement**. `adb devices` listed no phone.
- **Local** means the PR's build served from `lab_web/dist` on 127.0.0.1. **Live** means
  <https://gauthamcodes.github.io/coco-labs/> after PR #53, which adds network time.

## Results

| Metric | Reference | V3 before the fix | V3 after the fix | Verdict |
| --- | --- | --- | --- | --- |
| Title-critical JS (`check_dist`, app + worker, gzip) | M5 271,801 B; G1 284,510 B (no G2 record) | **311,452 B** (+14.6 % vs M5) | **282,716 B** (+4.0 % vs M5, −0.6 % vs G1) | regression **fixed** |
| JS transferred by the time the title shows (`perf_play`) | G1.13 276,742 B | 295,559 B local, 296,772 B live | **266,823 B** local | fixed |
| Title visible, warm (`perf_play`, desktop) | G1.13 155 ms (local) | 452–494 ms local (4 runs); 1,590 ms live first load | 474 ms local | see note 1 |
| Model ready, warm (M5's own `m59_cache_check.mjs`, emulated 4G) | M5 2,680.5 / 2,620.5 / 2,694 ms (desktop / landscape / portrait) | 2,795 / 2,586 / 2,658 and 2,673 / 2,636 / 2,686 ms | — | **no regression** (≤ +4.3 %) |
| Menu → PLAY ready (`perf_play`) | G1.13 2,875 ms desktop | 3,022–3,059 ms desktop (+5–6 %), 2,546 ms phone | 2,978 ms desktop, 2,503 ms phone | no regression ≥ 10 % |
| Play, drawn frames per second (median / minimum) | G1.13 and G2: 60 | 60.0 / 58.9 desktop, 60.0 / 57.3 phone | 60.1 / 59.3 desktop, 60.0 / 55.5 phone | unchanged |
| Studio: one A\* starter run, including the sandbox's first boot | R2 5.74 s | 5.79–5.90 s over 5 runs (`studio_split.mjs`, headless; the second run takes 3.10–3.18 s) | (same code path) | **no regression** (+1–3 %) |
| Studio "Benchmark it" (100 runs, 4 sandboxes) | R2 29.1 s | 31.1–47.1 s over 6 runs | 42.2 s | best +7 %; the spread is load |

## The regression and its fix

The title-critical JavaScript was 14.6 % above M5. A source-mapped build attributed the growth:
- **Lazy add-ons in the eager chunk.** The `three` code-splitting group pulled every `three/*` module into the
  title-critical engine chunk, including the post-processing passes that `post.ts` loads lazily.
- **GLTF loading on the title path.** The GLTF loader and the meshopt decoder were statically imported by
  `GameRenderer`, but only used inside an async model load.

The fix:
- **Narrower group.** `vite.config.ts` keeps post-processing, its shaders, the GLTF loader and meshopt out of the
  group.
- **Load on first use.** `src/game/render/gltf_loader.ts` loads the GLTF loader and decoder the first time a
  model loads (Play, Compare's 3D view, the Fleet's 3D SIM view).
- **Result:** the title-critical JS fell to 282,716 B. The `post` (10,042 B), `GLTFLoader` (12,937 B) and meshopt
  (7,111 B) chunks load after the title.

Model ready and Play are unchanged after the fix (rows above). The browser checks all pass on the fixed build:
screenshots, chase HUD, saved view, replays (5/5), the Fleet's 3D at 60 fps, and v1 links (50/50).

## Notes

1. **Title visible.** `perf_play`'s title time is `performance.now()` when the title element is found. It includes
   the harness's own WebGL wrapper, so it is not comparable to G1.13's 155 ms. That figure came from another
   session's harness state, and its first-contentful-paint field was null.
   - A plain probe (no wrapper) shows the title at **215–225 ms** locally (3 runs). Every title script had arrived by
     48 ms; the rest is React rendering the title and the Depot world description (`coco_depot_v1.json` at 209 ms).
   - Live: 407 and 668 ms warm, 2,540 ms on a first load from the CDN.
   - **Not established:** whether title-visible regressed since G1. No like-for-like measurement of G1's build was
     made in this session.
2. **M5's warm check, first try.** On the first try at load 3.6, its simulated-deploy hard reload timed out after
   30 s (`m5_warm_check_run1_reload_timeout.json`). Two reruns passed. The update path is also checked by the
   suites' `update_isolation` step, which passed.
3. **The Studio's earlier spread.** `perf_studio.mjs` measured 6.9–23.2 s for one run (`local_studio*.json`,
   `live_studio.log`, at load 3–5). Measured alone, the same build takes 5.8–5.9 s. The spread is the machine, not
   the code.
