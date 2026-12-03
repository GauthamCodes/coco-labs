# Researcher: experiments, benchmarks, the leaderboard

The **Workbench** runs experiments in your browser (MODEL), on COCO-Bench's frozen suites or on scenarios you
draw, and reports honest statistics: success rates with Wilson 95 % intervals, medians with interquartile ranges,
every failure listed.

## A first experiment on depot-nav-100

1. Choose **Answer a research question** on the home page. The first experiment compares A* and Dijkstra on depot-nav-100. Open **Change the experiment** to edit it.
2. Press **Run this experiment**. The results appear as each route finishes.
3. **Copy link.** The link carries the whole experiment. Anyone who opens it runs it again and sees
   *Reproduced exactly* when every count matches (a hash over every run).
4. **Export results (zip):** the spec, every run, a CSV, the summary and a manifest.
5. **The notebook** (Workbench → Datasets) recomputes the summary from the CSV and checks it against the export.

Details: [Experiments, links and exports](experiments.md).

![An experiment's results](img/workbench-results.png)

## Benchmarks and the leaderboard

- **Benchmarks**: COCO-Bench v1, 12 frozen suites with difficulty tiers and a datasheet each.
- **Leaderboard**: verified entries per suite. Each entry says how it is re-verified: fully on each change, or
  "sample-verified (k of n runs)" on each change and every run weekly.
- **Model vs ROS 2**: the same scenarios run on COCO's full ROS 2 stack in Gazebo (STACK) beside the model.
- To submit an algorithm, write it in the [Algorithm Studio](algorithm-api.md) and follow the leaderboard's
  CONTRIBUTING guide in the repository.
