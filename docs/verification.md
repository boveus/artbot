# Artbot verification

## Decision

The local learner draws by default. Open **Performance settings** to enable Needle 3 or change the motion setting, which follows the system preference initially. Use the palette picker to change the inks.

The results below come from earlier builds, before the palette picker and the change to carrying one drawing layer into the next study. Needle ran smoothly on the test Mac and favored keeping two forms close together, which made it less likely to break a pattern. The `artbot-live` branch started at `6f935fb`. The original release checks used loopback servers and the 2018 Pages snapshot at `9c4570a`.

## What the model contributes

The initial tool-calling trial returned no action for ten neutral descriptions. Artbot now uses Needle 3 as a text encoder. Its WebAssembly worker embeds a short scene description and four example descriptions. Artbot uses cosine similarity to assign one of four intentions to the scene. The artist supplies the examples, available actions and reward function. Needle has no access to pixels, prompts from visitors or saved preferences.

The learner chooses gestures, evaluates outcomes and chooses transitions in both modes. It discards suggestions that no longer match the current scene revision. The worker handles one decision at a time and has no backlog. Only the small local preference table changes with experience. The model weights stay fixed.

The browser adapter is [cactus-needle 0.3.0](https://github.com/afshinm/cactus-needle). The [pinned model](https://huggingface.co/Cactus-Compute/needle3/tree/2ae11323dc000f5e70c49f7403efa6af12ba9e67) is 35,335,380 bytes. The worker and WebAssembly runtime come from the site. Model downloads go to Hugging Face and may use its distribution network. Enabling the experiment exposes ordinary download metadata to that host. The default performance makes no model request. The SDK checks the weights and can reuse a cached copy when allowed.

## Matched comparison

Run `npm run review` and open `review/index.html`. Each of twelve seeds has two 45-second performances. Both begin with an empty profile and get the same timed input. Four pairs have no intervention, four have a bend on the left at 18 seconds, and four have a bend on the right at 8 seconds.

The player replays the recorded intentions without captions and works offline. Pick A, B or Tie and go to the next pair. The player reveals the identities after all twelve choices. A new run replaces and reshuffles the pairs.

### Earlier comparisons

These runs used a mystery mark at 2 seconds in place of the current bend on the right.

In a first blind visual review of **stills at second 40**, the assistant preferred six compositions with Needle, five with the learner alone and called one a tie. The review emphasized the gap between the shapes, balance and negative space. This was one initial screening before later changes to the geometry and how the artist measures gaps. It did not meet the proposed eight-win threshold. No independent human viewing of the full clips has been recorded.

The following counts come from a second run after the gap measurement changed. All 42 model requests returned a valid intention, 36 reached a decision boundary, and 11 of 12 pairs differed at the 40-second capture. Both versions repeated the previous gesture 10 times across 73 adjacent gestures.

| Intention adopted | Learner alone | With Needle |
| --- | ---: | ---: |
| Hold a narrow gap | 12 | 23 |
| Echo a curve | 5 | 8 |
| Open space | 8 | 5 |
| Break symmetry | 11 | 0 |

A cached first request took 397 ms in Node 24.24.0. The next 41 requests had a median of 46.2 ms and p95 of 91.4 ms. The simulation clock waits for each response to isolate the effect of the decision. The live artist keeps moving during inference. Use `review/key.json` for per-request timings and intentions. The separate `node tools/needle-smoke.mjs` check returned all four possible intentions across twelve deliberately varied examples.

## Ten-minute browser run

Two production performances ran concurrently in the Mac in-app browser. Each had a 1280 × 800 CSS-pixel viewport, scaled to fit the comparison window. The two performances drew different, randomly initialized studies. The second confirmed that Needle was running locally. Each used two compound paths for the fans. Both reached a sampled peak of 208 contours.

| Mode | Drawing updates | Updates/s | Median interval | p95 interval | First / last minute p95 | Intervals over 33.3 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Learner alone | 35,999 | 60.0 | 16.7 ms | 17.6 ms | 17.7 / 17.7 ms | 0 |
| With Needle | 35,999 | 60.0 | 16.7 ms | 17.7 ms | 17.7 / 17.7 ms | 0 |

The [benchmark](../tools/benchmark.html) counts batches of SVG path mutations. Both frames share a browser scheduler. It measures drawing updates and cannot establish how many frames reached the display. Browser heap measurements were unavailable. The [separate ten-minute simulations](soak.md) check geometry, Node heap and decisions across 108,000 frames at desktop and phone detail.

To test the current build in a disposable preview, run the following commands and open the printed base URL with `benchmark.html` appended. The default comparison requests Needle for the second drawing. Append `?solo` for the learner alone or `?solo&needle=1` for a single drawing with Needle requested.

Keep the tab visible until the report freezes. The benchmark reads `data-model` on each drawing. Check for **Needle ready** before treating a run as a model test. The learner handles the drawing when the state is `off`, `loading` or `failed`. Rebuild before publishing to remove the test page.

```sh
npm run build
cp tools/benchmark.html dist/
npm run preview -- --host 127.0.0.1
```

## Other checks on the earlier build

- A clean install from the lockfile with Node 24.24.0 and npm 11.12.1 passed all 39 tests, strict TypeScript checks, production build and generation of notices. The main JavaScript bundle was about 80 kB gzipped. The optional worker, runtime and model load separately.
- Simulations covered deterministic replays, saved and damaged profiles, blocked storage, interrupted actions, movement near a curve, cancellation, mark expiry, captions, all three transitions, stale answers, worker failure and bounded path sizes. Under `npm run dev`, open `/artbot/tools/studies.html` to inspect nine reproducible studies from seed 1298.
- The in-app browser showed the drawing at desktop, tablet and phone sizes including 320 × 568, 347 × 760, 390 × 844, 568 × 320 and 768 × 1024. Checks included Space, pausing, rotation, pointer drag, the mystery button, gentler motion and both export actions. The UI reported successful exports. File contents were not independently inspected.
- A separate copy of the production page with a policy blocking workers showed the fallback message while the drawing continued. The regular production run loaded the module worker and WebAssembly under `/artbot/assets/`.
- During the [upgrade rehearsal](upgrade.md), the old app reported successful offline caching. The server logged the old precache request and subsequent cached navigations. After switching to the new build, a worker update followed by a normal reload reached the live drawing without clearing storage. Rolling back restored Random Art and Clear Canvas, and switching forward worked again. The simulated worker check separately verified cache isolation and unregistration.

## Before publication

Check a physical phone for sustained drawing, touch handling and battery impact. Check Firefox and Safari/WebKit independently, including fullscreen, background suspension and downloaded files. The phone and tablet checks here used resized desktop viewports. The local rehearsal does not reproduce GitHub Pages cache timing or confirm its current publishing settings.
