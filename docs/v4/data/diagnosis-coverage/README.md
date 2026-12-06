# No-progress diagnosis review

The original cohort contains 109 public COCO-Bench control runs that recorded failure to make progress. The first rule matched 64 oscillations and left 45 unknown. Each of those 45 failures was replayed against its original chain. The [review](unknown-review.jsonl) records the full final progress window from each replay.

Each `patterns` row gives a tuple and its number of ticks. In order, the fields are the controller status, zero requested linear speed, zero requested angular speed, presence of a valid forward option, and whether every valid forward option scored worse than the selected one. The review also records the number of distinct controller decisions and the number of ticks where the robot's recorded linear and angular velocity were both zero.

In 20 of the 45, every decision in the window chose zero linear speed and nonzero angular speed, and every usable forward option scored worse. The rule also requires a single steering direction, fresh decisions throughout the model's progress window and zero measured displacement. These checks leave mixed steering, intermittent driving and unclear motion unexplained. The choices alone do not identify an obstacle or establish a recovery loop. The [browser replay](browser.json) shows the explanation for the Arena case s001.

| Cause | Before | After |
| --- | ---: | ---: |
| Oscillation | 64 | 64 |
| Turning in place | 0 | 16 |
| Unknown | 45 | 29 |
| Total with a cause | 64 of 109 (58.7%) | 80 of 109 (73.4%) |

[All 109 paired replay results](replay.jsonl) use each source run's original chain. The [33 focused tests](tests.txt) cover examples of the new diagnosis, unknown cases, the existing causes, model numerics and experiment goldens.
