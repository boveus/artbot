# Ten simulated minutes with Artbot

All 108,000 frames completed with the geometry that lets Artbot switch between fans, ribbons and rosettes. Every run finished 7–9 study changes, used all three transition types and learned from 66–69 outcomes. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The last minute’s p95 fell in three runs and rose from 0.374 to 0.503 ms on desktop with Needle.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.195 / 0.372 | 0.253 / 0.323 | 0.237 / 0.369 | 15.96 / 11.97 / 11.57 / 11.56 |
| Mobile, learner | 18,000 | 0.109 / 0.220 | 0.150 / 0.205 | 0.130 / 0.204 | 11.56 / 11.60 / 11.60 / 11.67 |
| Desktop, learner + Needle | 36,000 | 0.260 / 0.374 | 0.249 / 0.503 | 0.236 / 0.361 | 11.66 / 12.09 / 11.85 / 12.01 |
| Mobile, learner + Needle | 18,000 | 0.149 / 0.231 | 0.126 / 0.188 | 0.137 / 0.210 | 11.87 / 11.91 / 11.89 / 11.90 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 208 | 88 | 3 / 2 / 2 | 66 | — | — |
| Mobile, learner | 118 | 85 | 4 / 1 / 4 | 69 | — | — |
| Desktop, learner + Needle | 208 | 87 | 5 / 1 / 3 | 66 | 32 / 42 | 66.319 / 117.056 |
| Mobile, learner + Needle | 118 | 88 | 3 / 3 / 2 | 69 | 32 / 41 | 67.356 / 92.917 |

## Reproduce

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

This run used Node v25.9.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`. Each run started with seed 1298 and a new in-memory learner. The desktop setting used 60 steps per second and detail 90, mobile used 30 and detail 51. A surprise occurred every 43 seconds starting at second 2 and a ripple every 37 seconds starting at second 18. Discrete step sizes can shift decisions.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Use the [browser benchmark](../tools/benchmark.html) alongside a production build to measure live drawing updates.
