# Artbot

[Watch the live performance](https://brandonsstewart.com/artbot/) · [Direct GitHub Pages build](https://boveus.github.io/artbot/)

Artbot is Brandon Stewart’s experiment in autonomous drawing. One visit might open with a flock in flight, another with a grid of turning tiles or a pair of interlocking towers. Watch the two inks when a study ends. Sometimes one keeps moving while the other disappears and returns in a new form.

Artbot can open with any of 40 shape families and 64 palettes. That gives it 2,560 combinations before it varies the motifs, movement and spacing. Six patterns also choose a separate motif for each ink. A ring of crescents and stars might become a field of lozenges and teardrops on another visit.

The original Studio inks sit on warm white paper. Earth pairs natural tones with muted backgrounds, Pop uses bright colored paper and Night puts luminous inks on dark backgrounds. The paper travels with the inks when you save a drawing.

## How the patterns grow

Four studies share a [layout generator](src/art/layout.ts) adapted from [Lingdong Huang’s procedural floral patterns at MIT Media Lab](https://www.media.mit.edu/projects/non-overlapping-floral-patterns/overview/). Artbot spaces out a set of points, reserves more room around a few of them and divides the sheet into Voronoi cells. A second Voronoi diagram helps even out the corners while keeping neighbors connected. Each study then uses that space differently.

- [Floral](https://brandonsstewart.com/artbot/?pattern=floral) follows shared edges to grow vines. Leaves point toward distant corners and each petal grows into the space available along its ray.
- [Geodes](https://brandonsstewart.com/artbot/?pattern=geodes) nests alternating contours around drifting centers, like bands of agate.
- [Inlay](https://brandonsstewart.com/artbot/?pattern=inlay) cuts each cell into paired facets. Moving seams trade space between the two inks.
- [Mosaic](https://brandonsstewart.com/artbot/?pattern=mosaic) fits miniature versions of 14 existing patterns into eight to ten cells. Two different fractals take the largest cells. Smaller folds, circles and geometric patterns repeat around them, turning and trading inks. Reload the link for a fresh mix.

[Flocks](https://brandonsstewart.com/artbot/?pattern=shoal) use the same candidate sampling to leave room for wings. [Spiral seeds](https://brandonsstewart.com/artbot/?pattern=phyllotaxis) fit their width to the moving boundaries between neighbors. A touch or a change of study can still bring shapes across each other.

The optional `?pattern=` parameter chooses only the opening family. The seed and palette still vary. New seed and automatic transitions resume the regular rotation.

## Run locally

Use [Node.js 24](.nvmrc). Installation, tests, build and preview passed with Node.js 24.24 and npm 11.12.1.

```sh
npm ci
npm run dev
```

Open the `/artbot/` URL printed by Vite, usually [http://localhost:5173/artbot/](http://localhost:5173/artbot/). The drawing starts on its own.

To compare all 40 families, open [the study sheet](tools/studies.html) at `/artbot/tools/studies.html` on the development server. Add `?portrait&seed=42&time=12` to see a phone layout twelve seconds into a different set of openings.

## Influence the drawing

| Control | What happens |
| --- | --- |
| Move the pointer over a curve or touch it | Nearby lines bend. Artbot may echo the bend elsewhere. |
| Press N or choose the shuffle button | Start a new drawing with a different geometry and palette. Pause and learning carry over. |
| Press `C` or choose the two-tone circle | Browse four collections of 16 ink pairs while the drawing holds still. Choose a swatch to change both inks and the paper. |
| Press Space or use Play / Pause | Pause or resume. Space activates a focused button. |
| Choose **Save artwork** | Freeze the frame and download a still SVG or a PNG with a 3,200-pixel long edge. |
| Press `F` or use Fullscreen | Toggle the immersive view. |
| Open **Performance settings** beside **About** | Switch **Gentle motion** or **Needle 3** on or off. Motion starts with your system’s reduced motion preference. |

Press Escape to dismiss a panel or leave fullscreen. Closing the palette restores the previous playback state. You can pause first to keep the same frame for an export.

## What Artbot learns

The [performance engine](src/art/performance.ts) measures gaps, overlap, motion and repetition. The [local learner](src/learning/index.ts) chooses an intention and tries a gesture. If turning helps two forms pass close together without touching, Artbot may favor that move in similar scenes.

At the end of a study, Artbot chooses whether to keep one ink moving, transform the whole drawing or start fresh. Occasionally it picks a caption from a set of observations written for the gesture or transition it just completed.

Artbot saves numeric preferences under `artbot.personality` in this browser’s local storage. Under `artbot.lastStudy` it keeps up to 24 recent family names and palette numbers. It avoids these choices and changes color collection when you return, shuffle or let it move to the next study. You can always choose a favorite swatch yourself. The seed, drawing and pointer coordinates stay in memory. If storage is blocked, learning and history last for the visit.

### Optional Needle 3 experiment

Turn on **Needle 3** in **Performance settings**. The first use downloads about 35 MB of [model weights](https://huggingface.co/Cactus-Compute/needle3) from Hugging Face. The [advisor](src/needle/scene.ts) runs on your device. It compares a short description of the current scene with examples before each gesture. Your artwork and scene descriptions stay in the browser.

Leave settings open to see each decision as the drawing applies it, typically every 5–7 seconds at normal speed. **Hold** gathers the forms and slows their motion. **Open** spreads them apart. **Echo** sends a wave through both inks and can answer a touch across the drawing. **Break** twists the pattern around an off-center point.

The learner chooses how to carry out each direction. It keeps drawing during loading and takes the next gesture if Needle is off, unavailable or late. Switching off lets the current gesture finish smoothly.

## Check a change

```sh
npm test
npm run build
npm run preview
```

The build checks TypeScript and writes the site and third-party notices to `dist/`. Preview the result at the `/artbot/` URL printed by Vite.

After building, run `npx playwright install chromium` and `npm run test:browser` to check the animation, controls and asset paths at desktop and phone sizes. Set `BASE_URL=https://brandonsstewart.com/artbot/` to check the deployed site instead.

Run `npm run review` to compare the learner with and without Needle. The [review tool](tools/needle-pilot.mjs) downloads the model if needed and generates 12 pairs of 45-second studies with matching starting conditions. Each run reshuffles the sides and replaces the previous review.

Open `review/compare.html` for a labeled, synchronized replay with Needle on the right. For a blind comparison, open `review/index.html` and pick A, B or Tie for each performance. After all twelve votes, the player reveals the totals and labels each side. Scores stay in the tab until you reload or close it. Check `review/key.json` to inspect the decisions. With the weights cached, run `node tools/needle-impact.mjs` for a 128-seed comparison.

- [Verification notes](docs/verification.md) describe what was tested and what remains open.
- [Ten-minute simulations](docs/soak.md) cover drawing costs, memory and transitions.
- [Upgrade and rollback rehearsal](docs/upgrade.md) covers the original service worker and returning visitors.

## Project history and publishing

The [2018 React source](https://github.com/boveus/artbot/tree/6f935fb) lives in the history of `development`. The [2018 Pages snapshot](https://github.com/boveus/artbot/tree/9c4570a) contains the original static build and roadmap. The [archive](archive/) preserves the original favicon and `frank.png`.

Source lives on `master`. Pushing a commit does not publish it.

1. Open [Publish Artbot](https://github.com/boveus/artbot/actions/workflows/pages.yml), choose **Run workflow** and select `master`.
2. The workflow installs locked dependencies, tests the project, builds it and runs the browser checks. It deploys only `dist/` to [GitHub Pages](https://boveus.github.io/artbot/) and checks the live files against the tested build.
3. The [photography site's workflow](https://github.com/boveus/blog/actions/workflows/deploy.yml) checks for successful manual releases every 15 minutes. It rebuilds the exact released commit under `/artbot/`. Check [the deployed versions](https://brandonsstewart.com/site-releases.json) for the run number and commit.

To roll back, revert the change on `master` and run **Publish Artbot** again. Keep the `/artbot/` base and [replacement worker](public/service-worker.js) through release and rollback.
