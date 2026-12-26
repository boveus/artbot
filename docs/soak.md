# Ten simulated minutes with Artbot

All 108,000 frames completed with two ink paths per drawing and the full set of 36 families available. Each run finished 8–9 study changes and learned from 64–71 outcomes. The four runs included all three transitions, with one layer kept visible during each carry. Neither SVG path contained `NaN`, `Infinity` or `undefined`. The overall p95 for generating both paths stayed under 0.53 ms in each run.

## Frame costs and memory

Times are p50 / p95 in milliseconds for one scene step, frame composition and both SVG path strings. Heap readings are Node’s `heapUsed` in MiB after forced garbage collection at the start and at minutes 1, 5 and 10.

| Run | Frames | First minute | Last minute | Overall | Heap, 0 / 1 / 5 / 10 min |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 36,000 | 0.334 / 0.493 | 0.170 / 0.232 | 0.317 / 0.520 | 18.52 / 18.75 / 13.57 / 13.65 |
| Mobile, learner | 18,000 | 0.343 / 0.485 | 0.179 / 0.242 | 0.219 / 0.449 | 13.57 / 13.64 / 13.70 / 13.75 |
| Desktop, learner + Needle | 36,000 | 0.343 / 0.505 | 0.100 / 0.277 | 0.227 / 0.448 | 13.67 / 14.16 / 14.01 / 13.98 |
| Mobile, learner + Needle | 18,000 | 0.409 / 0.749 | 0.222 / 0.333 | 0.245 / 0.508 | 13.96 / 14.04 / 14.03 / 13.99 |

## Decisions

Peak counts the most simultaneous contours across both paths. Gestures count starts. Learning updates include completed gestures and transitions that qualified for feedback. Visitor input can invalidate advice or interrupt a gesture before it qualifies.

| Run | Peak | Gestures | Changes, carry / transform / fresh | Updates | Advice used / requested | Advice p50 / p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop, learner | 240 | 88 | 4 / 3 / 1 | 71 | — | — |
| Mobile, learner | 224 | 85 | 4 / 2 / 3 | 65 | — | — |
| Desktop, learner + Needle | 216 | 86 | 2 / 5 / 1 | 65 | 31 / 39 | 68.446 / 96.576 |
| Mobile, learner + Needle | 216 | 85 | 3 / 5 / 0 | 64 | 31 / 39 | 71.496 / 123.017 |

## Run the current simulation

Run from the repository root after installing dependencies. The first command populates the model cache if needed. The soak uses only that cache.

```sh
node tools/needle-smoke.mjs
node --expose-gc tools/soak.mjs
```

The current test bends the drawing on the right every 43 seconds starting at second 8 and on the left every 37 seconds starting at second 18. Each run starts with seed 1298 and a new in-memory learner. Desktop uses 60 steps per second and detail 90. Mobile uses 30 steps per second and detail 51. Discrete step sizes can shift decisions.

These runs used Node v24.24.0 on macOS arm64 and Needle revision `2ae11323dc000f5e70c49f7403efa6af12ba9e67`.

The simulated clock pauses for inference. The two Needle runs shared a model, so the desktop series includes initialization. All runs shared one Node process and can reflect warmup and different scene complexity. Heap figures exclude external and WebAssembly memory. The test skips DOM updates, SVG parsing, browser paint and actual device scheduling. Follow the [browser benchmark instructions](verification.md#ten-minute-browser-run) to measure live drawing updates.
