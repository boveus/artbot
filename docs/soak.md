# Ten simulated minutes with Artbot

All 108,000 frames completed with two ink paths per drawing. Each run finished 8–9 study changes and learned from 63–66 outcomes. The four runs included all three transitions, with one layer kept visible during each carry. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The overall p95 for generating both paths stayed under 0.45 ms in each run.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.181 / 0.300 | 0.164 / 0.378 | 0.225 / 0.399 | 17.97 / 18.15 / 12.98 / 13.03 |
| Mobile, learner | 18,000 | 0.183 / 0.295 | 0.320 / 0.428 | 0.212 / 0.404 | 13.04 / 12.99 / 13.13 / 13.10 |
| Desktop, learner + Needle | 36,000 | 0.182 / 0.314 | 0.342 / 0.475 | 0.270 / 0.439 | 13.10 / 13.40 / 13.38 / 13.30 |
| Mobile, learner + Needle | 18,000 | 0.184 / 0.281 | 0.220 / 0.305 | 0.220 / 0.375 | 13.26 / 13.31 / 13.29 / 13.32 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 208 | 86 | 5 / 3 / 0 | 65 | — | — |
| Mobile, learner | 200 | 84 | 5 / 3 / 1 | 63 | — | — |
| Desktop, learner + Needle | 208 | 87 | 4 / 2 / 2 | 66 | 33 / 35 | 69.163 / 95.939 |
| Mobile, learner + Needle | 192 | 86 | 6 / 0 / 2 | 65 | 33 / 34 | 68.108 / 96.377 |

## Run the current simulation

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

The current test bends the drawing on the right every 43 seconds starting at second 8 and on the left every 37 seconds starting at second 18. Each run starts with seed 1298 and a new in-memory learner. Desktop uses 60 steps per second and detail 90. Mobile uses 30 steps per second and detail 51. Discrete step sizes can shift decisions.

These runs used Node v24.24.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Follow the [browser benchmark instructions](verification.md#ten-minute-browser-run) to measure live drawing updates.
