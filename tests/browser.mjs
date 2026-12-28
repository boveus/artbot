import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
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
  const activate = (control) => (mobile ? control.tap() : control.click())
  const press = (name) => activate(button(name))
  await page.locator('.brand img').evaluate((image) => image.decode())
  const drawing = page.locator('svg.drawing')
  await drawing.waitFor()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const paths = drawing.locator('path[stroke]')
  const graphics = drawing.locator(
    'path, circle, ellipse, line, polygon, polyline, rect, text, image, use',
  )
  const geometry = () => paths.evaluateAll((nodes) => nodes.map((path) => path.getAttribute('d')))
  const palette = () =>
    paths.evaluateAll((nodes) => nodes.map((path) => path.getAttribute('stroke')))
  const title = page.locator('.credit h1')
  const study = page.locator('.credit .number')
  const families = new Set()
  async function checkOpening() {
    await page.waitForFunction(() => {
      const paths = document.querySelectorAll('svg.drawing path[stroke]')
      return (
        paths.length === 2 && [...paths].every((p) => p.getAttribute('d')?.split('M').length > 5)
      )
    })
    assert.equal(await graphics.count(), 2, 'Expected only the two ink paths')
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
      'The artwork kept moving while frozen',
    )

  await moved(await contour.getAttribute('d'))
  await press('Performance settings')
  const gentle = page.getByRole('switch', { name: 'Gentle motion', exact: true })
  const needle = page.getByRole('switch', { name: 'Needle 3', exact: true })
  await gentle.waitFor()
  assert.equal(await page.getByRole('switch').count(), 2)
  assert.equal(await needle.isChecked(), false)
  assert.equal(await gentle.isChecked(), false)
  await activate(gentle)
  assert.equal(await gentle.isChecked(), true)
  await moved(await contour.getAttribute('d'))
  await activate(gentle)
  assert.equal(await gentle.isChecked(), false)
  assert.equal(await needle.isChecked(), false)
  await press('Performance settings')
  await gentle.waitFor({ state: 'hidden' })

  const palettes = (pressed) => page.getByRole('button', { name: /^Palette [0-9]+$/, pressed })
  const swatches = palettes()
  async function openPalette() {
    await press('Color palette')
    await swatches.first().waitFor()
    assert.equal(await page.locator(':modal').count(), 0)
    assert.equal(await swatches.count(), 16)
    assert.equal(await palettes(true).count(), 1)
    assert.equal(await palettes(false).count(), 15)
    await checkPaused()
  }
  await openPalette()
  const frozen = await contour.getAttribute('d')
  await press('Color palette')
  await swatches.first().waitFor({ state: 'hidden' })
  await moved(frozen)
  await activate(drawing)
  await press('Pause')
  await button('Play').waitFor()
  await checkPaused()
  assert.equal(await study.textContent(), 'Study 001')
  assert.equal(await button('Introduce a surprise').count(), 0)
  const oldDrawing = await drawing.innerHTML()
  await page.keyboard.press('?')
  await checkPaused()
  assert.equal(await drawing.innerHTML(), oldDrawing, 'The retired shortcut changed the drawing')

  const before = await geometry()
  const colors = await palette()
  const name = await title.textContent()
  await openPalette()
  const choice = swatches.nth(
    (await swatches.first().getAttribute('aria-pressed')) === 'true' ? 1 : 0,
  )
  await activate(choice)
  assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  assert.equal(await palettes(true).count(), 1)
  const selected = await palette()
  assert.notDeepEqual(selected, colors)
  assert.deepEqual(await geometry(), before)
  assert.equal(await title.textContent(), name)
  const choices = new Set()
  for (const group of ['Studio', 'Earth', 'Pop', 'Night']) {
    const active = await palette()
    await press(group)
    assert.deepEqual(await palette(), active, 'Browsing a collection changed the inks')
    assert.equal(await button(group).getAttribute('aria-pressed'), 'true')
    const labels = await swatches.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    )
    assert.equal(labels.length, 16)
    for (const label of labels) choices.add(label)
    await press(labels[0])
    assert.equal(await palettes(true).count(), 1)
    assert.deepEqual(await geometry(), before)
    assert.equal(await page.locator('main[data-dark]').count(), group === 'Night' ? 1 : 0)
  }
  assert.equal(choices.size, 64)
  const night = await palette()
  assert.deepEqual(night, ['#69e1ff', '#ff7456'])
  assert.equal(
    await page.locator('main').evaluate((e) => getComputedStyle(e).backgroundColor),
    'rgb(12, 23, 48)',
  )
  await page.keyboard.press('Escape')
  await swatches.first().waitFor({ state: 'hidden' })
  await button('Play').waitFor()
  await checkPaused()
  assert.deepEqual(await geometry(), before)
  assert.deepEqual(await palette(), night)

  if (!mobile) {
    await page.keyboard.press('c')
    await swatches.first().waitFor()
    await page.keyboard.press('c')
    await swatches.first().waitFor({ state: 'hidden' })
    await press('Save artwork')
    const file = page.waitForEvent('download')
    await press('Save as SVG')
    const svg = readFileSync(await (await file).path(), 'utf8')
    assert.equal(svg.match(/<path\b/g)?.length, 2)
    assert.equal(svg.match(/<rect\b/g)?.length, 1, 'Expected just the paper background')
    assert.doesNotMatch(svg, /<circle\b|<polygon\b|data-model=/)
    assert.match(svg, /<rect\b[^>]*fill="#0c1730"/)
    for (const [i, ink] of night.entries()) {
      assert(svg.includes(`stroke="${ink}"`))
      assert(svg.includes(`d="${before[i]}"`))
    }
    await button('Play').waitFor()
  }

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
  }
  await newSeed('Study 002')
  await button('Play').waitFor()
  await checkPaused()
  await press('About Artbot')
  const about = page.getByRole('dialog')
  await about.waitFor()
  assert.equal(await about.locator('input, [role="switch"]').count(), 0)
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

  // A link can deliberately revisit a recent family for the first study.
  for (const pattern of ['floral', 'geodes', 'inlay', 'mosaic']) {
    families.clear()
    url.searchParams.set('pattern', pattern)
    await page.goto(url.href)
    await checkOpening()
    assert.equal(await drawing.getAttribute('data-family'), pattern)
    assert.equal(await drawing.getAttribute('data-model'), 'off')
    assert.equal(new Set(await palette()).size, 2)
    await page.waitForFunction(
      (before) =>
        [...document.querySelectorAll('svg.drawing path[stroke]')].every(
          (path, i) => path.getAttribute('d') !== before[i],
        ),
      await geometry(),
    )
    await newSeed('Study 002')
  }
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
