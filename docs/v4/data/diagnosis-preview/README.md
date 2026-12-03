# V4.3 preview

Reuse inventory includes experiment descriptors, their exact run chains, the existing per-tick callback, planner and controller outputs, world cost layers, fleet wait detection, and the Fleet and Compare replay links. The worker checks the replay's chain before returning an explanation. Planning records search events. Drive records supply an observed tick, scan readings and velocities.

The deterministic rules cover blocked planning after inflation, an occupied goal, repeated steering reversals without progress, measured localisation divergence, a fleet wait cycle, and a run reaching its tick limit. Evidence that matches none of the rules is reported as unknown.

The browser probe used the same narrow-aisle case as the native run and saw the inflation diagnosis. [Browser record](browser.json) · [benchmark run](inflation-native.json). The package tests include recorded COCO-Bench cases and a controlled probe that puts a goal in an occupied cell on the Arena benchmark map. Coverage and release verification follow the completed runs.
