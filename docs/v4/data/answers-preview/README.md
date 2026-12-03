# V4.2 preview

Reuse inventory: Workbench's validated experiment specs, Pyodide worker pool, native statistics, chart components, single-run replay links, experiment links with digests, and browser download helper. The templates select a metric before running. The report uses the existing medians, middle-half ranges, success-rate intervals, paired tests and effect sizes. A tied pair set has an undefined test. The report prints that case without claiming a p-value.

The browser probe selected the narrow-aisle template, ran all 60 planned runs, inspected the two figures, downloaded the Markdown and reproduced the digest in a fresh context. [Probe record](browser.json) · [report](coco-answer-narrow-search.md) · [screenshot](answer.jpg).

All eight templates ran to completion natively. The narrow-aisle and fleet templates reproduced their native digests and finding text in Chromium. The fleet report listed seven failed runs. The first failure link opened run 1 and replayed its deadlock. [Native records](native-eight-templates.json) · [fleet browser record](fleet/browser.json) · [fleet report](fleet/coco-answer-fleet-deadlocks.md).

[Failure replay record](fleet/replay.json). The web suite passed all 704 tests.
