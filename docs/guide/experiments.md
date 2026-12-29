# Experiments that others can repeat

An experiment is a short description: which world, which methods with which settings, which routes. Every run follows from it, so the same description gives
the same numbers in every browser, and outside a browser too.

## Set it up and run it

**[Set up an experiment](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=experiments)**, or press **change something and run your own version** under an answer in Research. Start from one of the questions, or choose the kind, the methods and the routes yourself. You can also let one
setting take several values: then the answer is a line, or with two settings a coloured grid.

For driving and for knowing the place you can make the model less perfect: a laser that misses, wheels that slip as we measured it, commands that come late.
When that is on, every result says so.

## Share it

**Copy link** puts the whole description into the address. Whoever opens it runs the experiment and reads whether every number is the same, or which runs
differ. **Run a random 10% again** checks a finished one on the spot.

## Take it with you

**Download the results** gives a zip file: the description (`spec.json`), every run (`runs.jsonl`, `results.csv`), the summary (`summary.json`) and the
checksums (`manifest.json`). The command line makes and checks the same files. It needs a clone of this repository with `coco_lab` installed, which are the first
two lines of the [quick start without ROS](../../README.md#quick-starts). In that folder:

```bash
.venv/bin/python -m coco_lab.experiments run spec.json --worlds worlds --out results/
.venv/bin/python -m coco_lab.experiments verify results/ --worlds worlds
```

`verify` compares the files with their checksums, repeats every run, and says which outcomes, hash chains and counts differ.

A notebook under **[Download the data](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=datasets)** loads such a download, checks it, computes the summary again from the runs and draws the main figures.

## Look at one run

**Replay**, at the end of a run's row, shows that very run in Compare, or with a fleet in A fleet of COCOs. It is not a similar one: its numbers are the
table's.
