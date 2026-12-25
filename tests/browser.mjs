import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Run after npm run build, or set BASE_URL to a running site including /artbot/.
let server, browser
const errors = []

async function check(base, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
    locale: 'en-US',
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => errors.push(error.stack))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!/^https?:$/.test(url.protocol)) return
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname))
      errors.push('Request outside Artbot ' + url.href)
  })

  // A shared link's fragment must survive navigation without opting in to Needle.
  const url = new URL(base)
  if (mobile) url.hash = 'needle=1'
  await page.goto(url.href)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const press = (name) => (mobile ? button(name).tap() : button(name).click())
  await page.locator('.brand img').evaluate((image) => image.decode())
  const drawing = page.locator('svg.drawing')
  await drawing.waitFor()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const paths = drawing.locator('path[stroke]')
  const families = new Set()
  async function checkOpening() {
    await page.waitForFunction(() => {
      const paths = document.querySelectorAll('svg.drawing path[stroke]')
      return (
        paths.length === 2 && [...paths].every((p) => p.getAttribute('d')?.split('M').length > 5)
      )
    })
    const family = await drawing.getAttribute('data-family')
    assert.match(family ?? '', /^[a-z]+(?:-[a-z]+)*$/, 'Missing or invalid drawing family')
    assert(!families.has(family), `Repeated family ${family} after ${[...families].join(', ')}`)
    families.add(family)
  }
  await checkOpening()
  const contour = paths.first()
  const moved = (before) =>
    page.waitForFunction(
      (d) => document.querySelector('svg.drawing path[stroke]').getAttribute('d') !== d,
      before,
    )
  await moved(await contour.getAttribute('d'))
  if (mobile) await drawing.tap()
  else await drawing.click()
  await press('Pause')
  await button('Play').waitFor()
  // Compare actual geometry across multiple repaint opportunities.
  const checkPaused = async () =>
    assert(
      await contour.evaluate(async (path) => {
        const frame = () => new Promise(requestAnimationFrame)
        await frame()
        const d = path.getAttribute('d')
        for (let i = 0; i < 6; i++) await frame()
        return d === path.getAttribute('d')
      }),
      'The artwork kept moving after Pause',
    )
  await checkPaused()

  const mark = drawing.locator('path[transform][d]')
  const palette = () =>
    paths.evaluateAll((nodes) => nodes.map((path) => path.getAttribute('stroke')))
  const title = page.locator('.credit h1')
  const study = page.locator('.credit .number')
  async function newSeed(expected) {
    const oldTitle = await title.textContent()
    const oldColors = await palette()
    const oldShape = await contour.getAttribute('d')
    if (mobile) await press('New seed')
    else await page.keyboard.press('n')
    await study.filter({ hasText: expected }).waitFor()
    await checkOpening()
    assert.notEqual(await title.textContent(), oldTitle)
    assert.notDeepEqual(await palette(), oldColors)
    assert((await contour.getAttribute('d')) !== oldShape, 'New seed kept the old geometry')
    assert.equal(await mark.count(), 0)
  }
  assert.equal(await study.textContent(), 'Study 001')
  assert.equal(await mark.count(), 0)
  if (mobile) await press('Introduce a surprise')
  else await page.keyboard.press('?')
  await mark.waitFor()
  await newSeed('Study 002')
  await button('Play').waitFor()
  await checkPaused()
  await press('About Artbot')
  const about = page.getByRole('dialog')
  await about.waitFor()
  assert.equal(await about.getByRole('checkbox', { name: /Needle/ }).isChecked(), false)
  if (mobile) await press('Close')
  else await page.keyboard.press('Escape')
  await about.waitFor({ state: 'hidden' })
  const paused = await contour.getAttribute('d')
  await press('Play')
  await moved(paused)
  await newSeed('Study 003')
  await button('Pause').waitFor()
  await moved(await contour.getAttribute('d'))
  const lastColors = await palette()
  await page.reload()
  await checkOpening()
  assert.notDeepEqual(await palette(), lastColors, 'Reload repeated the last manual palette')
  assert.equal(new URL(page.url()).hash, url.hash)
  // Only families need to stay distinct across all seven openings.
  await newSeed('Study 002')
  await page.reload()
  await checkOpening()
  await newSeed('Study 002')
  assert.equal(new URL(page.url()).hash, url.hash)
  await page.close()
}

try {
  if (!process.env.BASE_URL) {
    assert(existsSync('dist/index.html'), 'Run npm run build first or set BASE_URL')
    server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  }
  const base = new URL(process.env.BASE_URL || server.resolvedUrls.local[0])
  assert.equal(base.pathname, '/artbot/')
  browser = await chromium.launch()
  await check(base, false)
  await check(base, true)
  assert.deepEqual(errors, [])
  console.log('Desktop and mobile Artbot browser checks passed')
} finally {
  await browser?.close()
  await server?.close()
}
