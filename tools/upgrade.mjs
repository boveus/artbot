// Rehearse a GitHub Pages release on one loopback origin, without a checkout or a push.
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const base = '/artbot/'
const worker = 'service-worker.js'
const retirement = readFileSync(join(root, 'public', worker))
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const ref = process.argv[2] ?? '9c4570a76f0e6f474b4ddd38bab6540e125f49d1'
const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
  .toString()
  .trim()
const old = new Map()
const entries = git(
  'ls-tree',
  '-rz',
  '--name-only',
  commit,
  '--',
  'index.html',
  'asset-manifest.json',
  'manifest.json',
  worker,
  'frank.png',
  'favicon.ico',
  'static/',
)
for (const name of entries.toString().split('\0')) {
  if (name) old.set(name, git('show', commit + ':' + name))
}
if (!old.has('index.html') || !old.get(worker)?.includes('sw-precache-v3')) {
  throw new Error('Expected the original Artbot build. Try node tools/upgrade.mjs 9c4570a')
}

// Read snapshots before switching so a failed build leaves the current site intact.
function nextBuild() {
  const files = new Map()
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set(relative(dist, path).split(sep).join('/'), readFileSync(path))
  }
  if (!files.has('index.html') || !files.get(worker)?.equals(retirement)) {
    throw new Error('Missing index.html or stale service-worker.js in dist. Run npm run build.')
  }
  return files
}

const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}
let mode = 'old'
let files = old
const server = createServer((request, response) => {
  const path = request.url.split('?')[0]
  const name = path === base ? 'index.html' : path.slice(base.length)
  const body = path.startsWith(base) && files.get(name)
  if (!body) {
    response.writeHead(404).end()
    return
  }
  if (name === worker || name === 'index.html') console.log(mode, request.method, request.url)
  response.writeHead(200, {
    'Content-Type': mime[extname(name)] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Artbot-Rehearsal': mode,
  })
  response.end(body)
})

server.listen(4174, '127.0.0.1', () => {
  console.log('Serving old build', commit.slice(0, 7), 'at http://127.0.0.1:4174' + base)
  console.log('Type old, new, rollback or quit and press Enter.')
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  terminal.on('line', (line) => {
    const command = line.trim()
    try {
      switch (command) {
        case 'old':
          files = old
          break
        case 'new':
          files = nextBuild()
          break
        case 'rollback':
          files = new Map(old).set(worker, retirement)
          break
        case 'quit':
          terminal.close()
          return
        default:
          console.log('Choose old, new, rollback or quit.')
          return
      }
      mode = command
      console.log('Serving', mode)
    } catch (error) {
      console.error(error.message, 'Still serving', mode)
    }
  })
  terminal.on('close', () => server.close())
})
