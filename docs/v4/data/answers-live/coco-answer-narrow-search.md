# Does A\* check fewer places in narrow aisles?

Map cells checked before the search ends. A* had a median of 9523.5 (middle half 6034.3 to 15864, 30 measured runs). It succeeded in 30 of 30 runs (95% interval 88.649% to 100%). Dijkstra had a median of 89111 (middle half 65986 to 100120, 30 measured runs). It succeeded in 30 of 30 runs (95% interval 88.649% to 100%). Across 30 matched routes, the estimated difference (A* minus Dijkstra) was -70480, with rank-biserial effect size -1. The paired test found a significant difference (p = 1.8626e-9).

MODEL · 60 runs · digest 2df1d0bd96951082adee00ff9f1c61e1db206387ed9762d3fd5bf69e20953630

[Reproduce this experiment](https://gauthamcodes.github.io/coco-labs/?view=workbench&exp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvZXMgQSogY2hlY2sgZmV3ZXIgcGxhY2VzIGluIG5hcnJvdyBhaXNsZXM_Iiwid29ybGQiOiJjb2NvX2RlcG90X3YxIiwiZmFtaWx5IjoicGxhbm5pbmciLCJhbGdvcml0aG1zIjpbeyJuYW1lIjoiYXN0YXIifSx7Im5hbWUiOiJkaWprc3RyYSJ9XSwic2NlbmFyaW9zIjp7ImtpbmQiOiJzdWl0ZSIsImlkIjoiZGVwb3QtbmFycm93LTMwIiwidmVyc2lvbiI6MX19&d=2df1d0bd96951082adee00ff9f1c61e1db206387ed9762d3fd5bf69e20953630&intent=research&question=narrow-search)

## Success rates

| Method | Successful runs | 95% interval |
| --- | --- | --- |
| A\* | 30 / 30 | 88.649%–100% |
| Dijkstra | 30 / 30 | 88.649%–100% |

## Metric distribution

| Method | N | Min | Q1 | Median | Q3 | Max |
| --- | --- | --- | --- | --- | --- | --- |
| A\* | 30 | 103 | 6034.25 | 9523.5 | 15864 | 45847 |
| Dijkstra | 30 | 6003 | 65985.75 | 89111 | 100120.5 | 118650 |

## Failures (0)


## ROS 2 comparison

The MODEL results come from the browser simulation. Related STACK runs use ROS 2 in Gazebo and may use different implementations, sensors and motion rules. Treat them as a comparison of systems under recorded conditions.

[Recorded runs](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=gap#gap-depot-narrow-30-planning)
