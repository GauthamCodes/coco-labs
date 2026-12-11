#80 (docs and evidence only) merged as cd3c2a46. The gate's deploy run 48747852183 failed its first attempt on the
CI update isolation stall (trace: ../v57-live/update-isolation-stall-48747852183.json). Deploy site was skipped and
production stayed on the identical V5.8 build. smoke-gate-closed-tab.json is the pre-deploy tab the gate closed
when the deploy failed; it is not a site result. After rerunning the failed job, Deploy site succeeded (build 52a032b6),
and a fresh live smoke passed 8/8 (smoke.json). The 9th step, the tab opened before the deploy, needs the gate. The V5.8
verify passed: production browsers, home 3/3, core archive acaf2d79, root preload present, and frame-precise desktop Learn
in 1.175 s (one sample, minutes after the deploy, on newly hashed files).
