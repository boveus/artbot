# Ten simulated minutes with Artbot

All 108,000 frames completed with two ink paths per drawing and the full set of 40 families available. Each run finished 7–8 study changes and learned from 66–67 outcomes. The four runs included all three transitions, with one layer kept visible during each carry. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The overall p95 for generating both paths stayed at or below 0.65 ms in each run.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.151 / 0.278 | 0.330 / 0.496 | 0.261 / 0.553 | 19.11 / 19.32 / 14.06 / 14.31 |
| Mobile, learner | 18,000 | 0.146 / 0.220 | 0.248 / 0.419 | 0.239 / 0.404 | 14.33 / 14.36 / 14.30 / 14.42 |
| Desktop, learner + Needle | 36,000 | 0.165 / 0.291 | 0.259 / 0.413 | 0.307 / 0.643 | 14.33 / 14.48 / 14.67 / 14.73 |
| Mobile, learner + Needle | 18,000 | 0.168 / 0.243 | 0.202 / 0.340 | 0.253 / 0.551 | 14.71 / 14.74 / 14.81 / 14.83 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 200 | 86 | 4 / 2 / 2 | 66 | — | — |
| Mobile, learner | 216 | 87 | 3 / 2 / 2 | 67 | — | — |
| Desktop, learner + Needle | 240 | 86 | 5 / 2 / 1 | 67 | 86 / 103 | 93.339 / 149.981 |
| Mobile, learner + Needle | 226 | 87 | 3 / 5 / 0 | 66 | 87 / 101 | 75.527 / 147.277 |

## Run the current simulation

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

The current test bends the drawing on the right every 43 seconds starting at second 8 and on the left every 37 seconds starting at second 18. Each run starts with seed 1298 and a new in-memory learner. Desktop uses 60 steps per second and detail 90. Mobile uses 30 steps per second and detail 51. Discrete step sizes can shift decisions.

These runs used Node v24.24.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Follow the [browser benchmark instructions](verification.md#ten-minute-browser-run) to measure live drawing updates.
