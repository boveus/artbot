# Ten simulated minutes with Artbot

All 108,000 frames completed with two ink paths per drawing and the full set of 39 families available. Each run finished 7–8 study changes and learned from 68 outcomes. The four runs included all three transitions, with one layer kept visible during each carry. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The overall p95 for generating both paths stayed at or below 0.57 ms in each run.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.142 / 0.219 | 0.352 / 0.453 | 0.222 / 0.499 | 19.00 / 19.22 / 14.06 / 14.54 |
| Mobile, learner | 18,000 | 0.144 / 0.204 | 0.306 / 0.399 | 0.216 / 0.344 | 14.57 / 14.63 / 14.57 / 14.61 |
| Desktop, learner + Needle | 36,000 | 0.162 / 0.222 | 0.231 / 0.403 | 0.281 / 0.512 | 14.60 / 14.85 / 14.90 / 14.98 |
| Mobile, learner + Needle | 18,000 | 0.160 / 0.225 | 0.111 / 0.173 | 0.281 / 0.570 | 14.94 / 14.93 / 15.05 / 15.06 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 240 | 86 | 4 / 3 / 1 | 68 | — | — |
| Mobile, learner | 180 | 89 | 3 / 3 / 1 | 68 | — | — |
| Desktop, learner + Needle | 224 | 90 | 4 / 2 / 1 | 68 | 89 / 105 | 89.879 / 160.137 |
| Mobile, learner + Needle | 240 | 87 | 2 / 4 / 2 | 68 | 87 / 105 | 72.233 / 139.021 |

## Run the current simulation

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

The current test bends the drawing on the right every 43 seconds starting at second 8 and on the left every 37 seconds starting at second 18. Each run starts with seed 1298 and a new in-memory learner. Desktop uses 60 steps per second and detail 90. Mobile uses 30 steps per second and detail 51. Discrete step sizes can shift decisions.

These runs used Node v24.24.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Follow the [browser benchmark instructions](verification.md#ten-minute-browser-run) to measure live drawing updates.
