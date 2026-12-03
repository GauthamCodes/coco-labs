# Do more robots get stuck when they plan alone?

Number of robots in a deadlock per run. Independent A* (no coordination) had a median of 0 (middle half 0 to 0, 30 measured runs). It succeeded in 23 of 30 runs (95% interval 59.072% to 88.208%). CBS had a median of 0 (middle half 0 to 0, 30 measured runs). It succeeded in 30 of 30 runs (95% interval 88.649% to 100%). Across 30 matched routes, the estimated difference (Independent A* (no coordination) minus CBS) was 0, with rank-biserial effect size 1. The paired test found a significant difference (p = 0.015625).

MODEL · 60 runs · digest 7ff7902947f24f7f7b9588ea8d637fe1804424bbcad1d356fa02a5989d86e790

[Reproduce this experiment](http://127.0.0.1:4197/coco-labs/?view=workbench&exp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0&d=7ff7902947f24f7f7b9588ea8d637fe1804424bbcad1d356fa02a5989d86e790&intent=research&question=fleet-deadlocks)

## Success rates

| Method | Successful runs | 95% interval |
| --- | --- | --- |
| Independent A\* \(no coordination\) | 23 / 30 | 59.072%–88.208% |
| CBS | 30 / 30 | 88.649%–100% |

## Metric distribution

| Method | N | Min | Q1 | Median | Q3 | Max |
| --- | --- | --- | --- | --- | --- | --- |
| Independent A\* \(no coordination\) | 30 | 0 | 0 | 0 | 0 | 4 |
| CBS | 30 | 0 | 0 | 0 | 0 | 0 |

## Failures (7)

- deadlock · [Replay run 1](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=1#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 2](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=2#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 11](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=11#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 17](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=17#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 20](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=20#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 22](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=22#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
- deadlock · [Replay run 29](http://127.0.0.1:4197/coco-labs/?view=workbench&tab=fleet&xrun=29#xexp=eyJzY2hlbWEiOiJjb2NvLmV4cGVyaW1lbnQudjEiLCJzZWVkIjoxLCJ0aXRsZSI6IkRvIG1vcmUgcm9ib3RzIGdldCBzdHVjayB3aGVuIHRoZXkgcGxhbiBhbG9uZT8iLCJ3b3JsZCI6ImNvY29fZGVwb3RfdjEiLCJmYW1pbHkiOiJtdWx0aXJvYm90IiwiYWxnb3JpdGhtcyI6W3sibmFtZSI6ImluZGVwZW5kZW50In0seyJuYW1lIjoiY2JzIn1dLCJzY2VuYXJpb3MiOnsia2luZCI6InN1aXRlIiwiaWQiOiJtdWx0aS1kZXBvdC0zMCIsInZlcnNpb24iOjF9LCJsaW1pdHMiOnsibWF4X3RpY2tzIjo2MDAwfX0)
