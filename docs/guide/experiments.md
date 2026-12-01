# Experiments, links and exports

An **experiment** is a spec: a world, a family (global planning, local control, localisation, full task or
multi-robot), algorithms with parameters, scenarios (a benchmark suite, a seeded sample, hand-placed pairs) and
limits. Every run is a pure function of the spec and its index, so the same spec gives the same counts in every
browser and natively.

## Run

Build it in **Workbench → Experiments** and press **Run**. Optional: a parameter sweep (one parameter: a line with
its IQR band; two: a heatmap), and for control and localisation the **fidelity knobs** (LiDAR dropout, measured
odometry presets, command latency, acceleration limits). When a knob is on, every result says so.

## Link

**Copy link** puts the whole spec in the URL. Opening it runs the experiment again and compares the digest (a hash
over every run's status, chain and counts): *Reproduced exactly*, or which runs differ. **Verify** re-runs a random
10 % of a finished experiment and checks them.

## Export

**Export results (zip)**: `spec.json`, `runs.jsonl`, `results.csv`, `summary.json` and `manifest.json` (with
checksums). The same export comes from the command line:

```bash
python -m coco_lab.experiments run spec.json --out results/
python -m coco_lab.experiments verify results/
```

## The notebook

**Workbench → Datasets** links a Jupyter notebook that loads an export, checks its checksums, recomputes the
summary from `results.csv` and compares it with `summary.json`, then draws the main figures.

## Open a run

Each row of the results opens that very run in Compare (or, for a fleet, in the Fleet view): the replay is the
experiment's own run, so its numbers are the table's.
