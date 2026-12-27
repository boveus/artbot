# Ten simulated minutes with Artbot

All 108,000 frames completed with two ink paths per drawing and the full set of 36 families available. Each run finished 8–9 study changes and learned from 65–71 outcomes. The four runs included all three transitions, with one layer kept visible during each carry. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The overall p95 for generating both paths stayed under 0.57 ms in each run.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.337 / 0.484 | 0.165 / 0.224 | 0.318 / 0.502 | 18.57 / 18.82 / 13.58 / 13.64 |
| Mobile, learner | 18,000 | 0.338 / 0.466 | 0.176 / 0.237 | 0.217 / 0.448 | 13.65 / 13.64 / 13.80 / 13.82 |
| Desktop, learner + Needle | 36,000 | 0.375 / 0.505 | 0.474 / 0.628 | 0.321 / 0.564 | 13.73 / 14.07 / 14.07 / 14.19 |
| Mobile, learner + Needle | 18,000 | 0.354 / 0.519 | 0.266 / 0.390 | 0.223 / 0.483 | 14.07 / 14.19 / 14.14 / 14.18 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 240 | 88 | 4 / 3 / 1 | 71 | — | — |
| Mobile, learner | 224 | 85 | 4 / 2 / 3 | 65 | — | — |
| Desktop, learner + Needle | 240 | 88 | 3 / 4 / 1 | 67 | 88 / 101 | 91.074 / 143.446 |
| Mobile, learner + Needle | 216 | 85 | 2 / 5 / 2 | 69 | 85 / 98 | 90.387 / 142.729 |

## Run the current simulation

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

The current test bends the drawing on the right every 43 seconds starting at second 8 and on the left every 37 seconds starting at second 18. Each run starts with seed 1298 and a new in-memory learner. Desktop uses 60 steps per second and detail 90. Mobile uses 30 steps per second and detail 51. Discrete step sizes can shift decisions.

These runs used Node v24.24.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Follow the [browser benchmark instructions](verification.md#ten-minute-browser-run) to measure live drawing updates.
