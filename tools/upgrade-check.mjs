// Exercise both real scripts with a simulated worker host. No HTTP or browser needed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const root = new URL('../', import.meta.url)
const scope = 'http://127.0.0.1:4174/artbot/'
const previous = (name) => execFileSync('git', ['show', '9c4570a:' + name], { cwd: root })
const retirement = readFileSync(new URL('public/service-worker.js', root), 'utf8')
const stores = new Map([['unrelated', new Map()]])
const caches = {
  async open(name) {
    if (!stores.has(name)) stores.set(name, new Map())
    const data = stores.get(name)
    return {
      async keys() {
        return Array.from(data.keys(), (url) => ({ url }))
      },
      async put(key, response) {
        data.set(key, response)
      },
      async match(key) {
        return data.get(key)
      },
      async delete(key) {
        return data.delete(key)
      },
    }
  },
  async delete(name) {
    return stores.delete(name)
  },
}

async function activate(source, storage) {
  const events = {}
  const self = {
    location: scope + 'service-worker.js',
    registration: {
      scope,
      async unregister() {
        self.retired = true
      },
    },
    clients: { async claim() {} },
    async skipWaiting() {
      self.immediate = true
    },
    addEventListener(name, listener) {
      events[name] = listener
    },
  }
  const fetch = async (request) => {
    assert.ok(request.url.startsWith(scope))
    return new Response(previous(new URL(request.url).pathname.slice('/artbot/'.length)))
  }
  runInNewContext(source, { self, caches: storage, fetch, URL, Request, Response })
  for (const stage of ['install', 'activate']) {
    let lifetime
    events[stage]({
      waitUntil(promise) {
        lifetime = promise
      },
    })
    assert.ok(lifetime, 'Expected waitUntil during ' + stage)
    await lifetime
  }
  assert.ok(self.immediate)
  return { events, retired: self.retired }
}

const old = await activate(previous('service-worker.js').toString(), caches)
assert.equal(stores.get('sw-precache-v3-sw-precache-webpack-plugin-' + scope).size, 4)
let page
old.events.fetch({
  request: { method: 'GET', mode: 'navigate', url: scope },
  respondWith(response) {
    page = response
  },
})
assert.equal(await (await page).text(), previous('index.html').toString())

// Exercise the initial upgrade, an already clean browser and a blocked cache.
for (const storage of [
  caches,
  caches,
  {
    delete() {
      throw Error('Cache unavailable')
    },
  },
]) {
  const current = await activate(retirement, storage)
  assert.equal(current.events.fetch, undefined)
  assert.ok(current.retired)
  assert.deepEqual([...stores.keys()], ['unrelated'])
}
console.log(
  'Artbot worker rehearsal passed. Cached navigation, retirement and cache isolation verified.',
)
