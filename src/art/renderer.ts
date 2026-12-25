import { contours, lineStyle, sin, cos, TAU, type Mark, type Point } from './geometry'
import { clamp, ease } from './random'
import type { Frame } from './performance'

const ns = 'http://www.w3.org/2000/svg'
export const paper = '#faf8f1'

function create<K extends keyof SVGElementTagNameMap>(
  parent: SVGElement,
  tag: K,
  attrs: Record<string, string | number> = {},
) {
  const node = document.createElementNS(ns, tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  parent.append(node)
  return node
}
function locate(node: SVGElement, p: Point) {
  node.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')')
}

function drawMark(mark: Mark) {
  const size = mark.size * (1 + 0.18 * sin(mark.age * 2))
  switch (mark.type) {
    case 'orb':
      return (
        'M-' +
        size +
        ' 0a' +
        size +
        ' ' +
        size +
        ' 0 1 0 ' +
        2 * size +
        ' 0a' +
        size +
        ' ' +
        size +
        ' 0 1 0 -' +
        2 * size +
        ' 0'
      )
    case 'triangle':
      return 'M0 -' + size + 'L' + size + ' ' + size + 'H-' + size + 'Z'
    case 'square':
      return 'M-' + size + ' -' + size + 'h' + size * 2 + 'v' + size * 2 + 'h-' + size * 2 + 'Z'
    case 'line':
      return 'M -' + size * 3 + ' 0h' + size * 6 + 'v4h-' + size * 6 + 'Z'
  }
}

export function createRenderer(svg: SVGSVGElement) {
  svg.replaceChildren()
  const field = create(svg, 'g', { fill: '#191815' })
  const orbits = create(field, 'g', { fill: 'none', stroke: '#211f1a', 'stroke-width': 0.78 })
  const arc = create(orbits, 'path')
  const thread = create(orbits, 'path')
  const ink = create(field, 'g', { 'stroke-linejoin': 'round' })
  const layers = [create(ink, 'path'), create(ink, 'path')]
  const accents = create(field, 'g')
  const dots = [3.1, 1.9, 6.8, 2.9, 3.7, 2.3, 4.5].map((r) => create(accents, 'circle', { r }))
  const keeper = create(field, 'circle', { r: 8.6 })
  const surprise = create(field, 'path')
  let width = 0,
    height = 0
  let detail = 88
  let size = { w: 1120, h: 700, angle: 0 }
  let lastFrame: Frame | undefined

  function resize() {
    width = Math.max(1, svg.clientWidth)
    height = Math.max(1, svg.clientHeight)
    const aspect = width / height
    const portrait = aspect < 0.92
    const angle = portrait ? -88 : aspect < 1.2 ? -12 : 0
    const w = Math.max(portrait ? 715 : 1130, (portrait ? 1270 : 800) * aspect)
    size = { w, h: w / aspect, angle }
    svg.setAttribute('viewBox', [-w / 2, -size.h / 2, w, size.h].join(' '))
    field.setAttribute('transform', 'rotate(' + angle + ')')
    detail = width < 620 ? 51 : width < 900 ? 65 : 90
    if (lastFrame) render(lastFrame)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(svg)

  function point(clientX: number, clientY: number) {
    const rect = svg.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width - 0.5) * size.w
    const y = ((clientY - rect.top) / rect.height - 0.5) * size.h
    const theta = (-size.angle * TAU) / 360
    return { x: x * cos(theta) - y * sin(theta), y: x * sin(theta) + y * cos(theta) }
  }

  function render(frame: Frame) {
    lastFrame = frame
    const { shape, time, colors, growth, opacity, satellite, mark, ripple } = frame
    const style = lineStyle(shape, detail)
    if (svg.dataset.family !== shape.family) svg.dataset.family = shape.family
    ink.setAttribute('stroke-width', String(style.width))
    for (const side of [0, 1]) {
      const path = layers[side]
      path.setAttribute('stroke', colors[side])
      const opacity = side ? style.fill : style.underlay
      path.setAttribute('fill-opacity', String(opacity))
      path.setAttribute('fill', opacity ? colors[side] : 'none')
      path.setAttribute(
        'd',
        contours(
          shape,
          side,
          time,
          detail,
          clamp(growth + (1 - side) * 0.055 * sin(growth * Math.PI)),
          ripple,
        ),
      )
    }
    ink.setAttribute('opacity', String(opacity))
    const alpha = String(ease(growth) * opacity * style.guides)
    orbits.setAttribute('opacity', alpha)
    accents.setAttribute('opacity', alpha)
    if (style.guides) drawOrbits(time)
    locate(keeper, satellite)
    keeper.setAttribute('opacity', String(frame.satelliteOpacity))
    if (mark) {
      surprise.setAttribute('d', drawMark(mark))
      surprise.setAttribute(
        'transform',
        'translate(' + mark.x + ' ' + mark.y + ') rotate(' + mark.age * 27 + ')',
      )
      surprise.setAttribute('opacity', String(1 - ease((mark.age - 5) / 3)))
    } else surprise.removeAttribute('d')
  }

  function drawOrbits(time: number) {
    const ax = 18 * sin(time * 0.071)
    const ay = 24 * sin(time * 0.12)
    arc.setAttribute(
      'd',
      'M -467 ' + (-12 + ay) + ' C -402 -354 153 -182 380 ' + (62 + ax) + ' S 337 302 270 276',
    )
    thread.setAttribute('d', 'M -318 282 Q ' + (70 + ax) + ' ' + (180 + ay) + ' 421 -239')
    const u = 0.225 + 0.124 * sin(time * 0.095)
    const v = 1 - u
    const mid = 0.77 + 0.1 * cos(time * 0.074)
    const pts = [
      { x: -467, y: -12 + ay },
      { x: 421, y: -239 },
      {
        x: -467 * v ** 3 - 402 * 3 * u * v ** 2 + 153 * 3 * v * u ** 2 + 380 * u ** 3,
        y: (ay - 12) * v ** 3 - 354 * 3 * u * v ** 2 - 182 * 3 * v * u ** 2 + (62 + ax) * u ** 3,
      },
      {
        x: -318 * (1 - mid) ** 2 + 2 * (70 + ax) * (1 - mid) * mid + 421 * mid ** 2,
        y: 282 * (1 - mid) ** 2 + 2 * (180 + ay) * (1 - mid) * mid - 239 * mid ** 2,
      },
      { x: 330 + ax * 1.5, y: 201 + ay * 0.3 },
      { x: -330 + ay, y: -207 + ax },
      { x: 270, y: 276 },
    ]
    dots.forEach((dot, i) => locate(dot, pts[i]))
    dots[4].setAttribute('fill', '#df8c16')
  }

  return { render, point, destroy: () => observer.disconnect() }
}

export function snapshot(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const box = svg.viewBox.baseVal
  const scale = 3200 / Math.max(box.width, box.height)
  const width = Math.round(box.width * scale),
    height = Math.round(box.height * scale)
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.removeAttribute('class')
  const bg = create(clone, 'rect', {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    fill: paper,
  })
  clone.prepend(bg)
  return {
    width,
    height,
    data: new Blob([new XMLSerializer().serializeToString(clone)], {
      type: 'image/svg+xml;charset=utf-8',
    }),
  }
}

export async function download(
  image: ReturnType<typeof snapshot>,
  filename: string,
  type: 'png' | 'svg',
) {
  let blob = image.data
  if (type === 'png') {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const source = new Image()
    const url = URL.createObjectURL(blob)
    try {
      source.src = url
      await source.decode()
      canvas.getContext('2d')!.drawImage(source, 0, 0)
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((data) => (data ? resolve(data) : reject(new Error('No image')))),
      )
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const a = document.createElement('a')
  a.download = filename + '.' + type
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
