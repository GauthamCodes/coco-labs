# V4.2 preview

Reuse inventory: Workbench's validated experiment specs, Pyodide worker pool, native statistics, chart components, single-run replay links, experiment links with digests, and browser download helper. The templates select a metric before running. The report uses the existing medians, middle-half ranges, success-rate intervals, paired tests and effect sizes. A tied pair set has an undefined test. The report prints that case without claiming a p-value.

The browser probe selected the narrow-aisle template, ran all 60 planned runs, inspected the two figures, downloaded the Markdown and reproduced the digest in a fresh context. [Probe record](browser.json) · [report](coco-answer-narrow-search.md) · [screenshot](answer.jpg).

The eight-template native check and review of the remaining failure replay paths are in progress. This branch follows V4.1's merge, deployment and live smoke.
