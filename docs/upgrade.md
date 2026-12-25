# Rehearse an Artbot upgrade and rollback

The rehearsal serves the 2018 site and the new production build at the same address on this computer. It reads Git objects without changing branches, writing to Git or publishing anything.

## Check the retirement script

Run `node tools/upgrade-check.mjs` from the repository root. This offline check executes the original worker from commit `9c4570a` and the replacement in a simulated worker environment. It verifies cached navigation, removal of the old cache, preservation of an unrelated cache and unregistration even when cache storage is unavailable. Browser update timing still needs the rehearsal below.

## Start the server

Install the project dependencies with `npm ci` if needed. Retain the local history containing the original site. Then run the following commands.

```sh
npm run build
node tools/upgrade.mjs
```

The server starts with the 2018 site at `9c4570a` even after the publishing branch advances. It prints the commit it read. To rehearse a different legacy build, pass its commit as the first argument.

Use [http://127.0.0.1:4174/artbot/](http://127.0.0.1:4174/artbot/) throughout. Switching hostnames or ports changes the origin and invalidates the returning visitor test. Use a regular test profile with service workers enabled. Keep the normal browser cache settings.

## Exercise the upgrade

Type each command in the server terminal and press Enter. The terminal logs requests for the page and worker that reach the server. Each successful network response carries an `X-Artbot-Rehearsal` header with the current mode.

1. **Prime the old cache.** Open the link in `old` mode. Look for **Random Art** and **Clear Canvas**. Wait for the worker request and the request for `index.html?_sw-precache=…`. Reload normally. The old worker should serve the page without a new request for the index in the terminal. The original page also references an absent `styles/main.css`. Its actual styles come from `static/css/`.
2. **Switch to the new build.** Type `new`. The server takes a snapshot of `dist/` and checks that it contains the replacement worker. The open page should stay intact. Reload normally. The first navigation may still use the old cache while the browser updates the worker. After the terminal logs `new GET /artbot/service-worker.js`, reload normally again. The live drawing should begin without manual cache clearing. Check that the original cache and registration disappear.
3. **Check a first visit.** With the server still in `new` mode, open the same link in another browser profile. Check the art, fonts, controls and assets under `/artbot/`. If the optional model request fails, the drawing should continue. In the original profile, let the artist learn and check that the `artbot.personality` entry survives an ordinary reload.
4. **Roll back.** Type `rollback` and reload. The 2018 controls should return. Test **Random Art** and **Clear Canvas**. This mode serves the original assets with the retirement worker from `public/`. The old script may request it again, but the old cache should stay gone.
5. **Recover.** Type `new` and reload. Verify the live drawing starts again and the saved personality remains. Type `quit` to stop. To repeat from an installed legacy worker, type `old` before step 1.

## Why the worker stays in the release

The [2018 worker](https://github.com/boveus/artbot/blob/9c4570a/service-worker.js) serves a cached index on navigation. The [replacement](../public/service-worker.js) must remain available at `/artbot/service-worker.js`, including during rollback, so dormant browsers can update when they return. It activates immediately, removes only the old Artbot cache for its scope, unregisters itself and leaves current tabs alone. It has no fetch handler. The new app has no dependency on an offline cache. See the [service worker retirement guidance](https://developer.chrome.com/docs/workbox/remove-buggy-service-workers).

## If a public release is approved

Record the [Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), its settings and the exact published snapshot before releasing. Use the tested contents of `dist/` at the existing `/artbot/` path. Check fresh and returning visits again. This local server disables HTTP caching to isolate worker behavior, so it cannot reproduce the host’s cache timing.

If the release fails, restore the previous published files through the same publishing process, retaining the replacement `service-worker.js` at the site root. Verify the old controls load and the worker no longer serves a cached page. Leave browser storage intact. Rehearse the corrected build before releasing again.
