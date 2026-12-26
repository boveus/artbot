import { contours, lineStyle, sin, cos, TAU } from './geometry'
import { clamp } from './random'
import type { Frame } from './performance'

const ns = 'http://www.w3.org/2000/svg'

// The live drawing, review stills and simulations share the same reveal.
export function inkLayer(
  frame: Frame,
  side: number,
  detail: number,
  style = lineStyle(frame.shape, detail),
) {
  const { shape, time, colors, growth, opacity, carry, ripple } = frame
  const keep = carry && side === 0
  const progress = keep ? 1 : clamp(growth + (1 - side) * 0.055 * sin(growth * Math.PI))
  const fillOpacity = side ? style.fill : style.underlay
  return {
    stroke: colors[side],
    opacity: keep ? 1 : opacity,
    fillOpacity,
    fill: fillOpacity ? colors[side] : 'none',
    d: contours(shape, side, time, detail, progress, ripple),
  }
}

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

export function createRenderer(svg: SVGSVGElement, surface: HTMLElement | SVGSVGElement = svg) {
  svg.replaceChildren()
  const ink = create(svg, 'g', { 'stroke-linejoin': 'round' })
  const layers = [create(ink, 'path'), create(ink, 'path')]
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
    ink.setAttribute('transform', 'rotate(' + angle + ')')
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
    if (lastFrame?.paper !== frame.paper) {
      svg.dataset.paper = frame.paper
      surface.style.setProperty('--paper', frame.paper)
    }
    if (lastFrame?.dark !== frame.dark) surface.toggleAttribute('data-dark', frame.dark)
    lastFrame = frame
    const { shape } = frame
    const style = lineStyle(shape, detail)
    if (svg.dataset.family !== shape.family) svg.dataset.family = shape.family
    ink.setAttribute('stroke-width', String(style.width))
    for (const side of [0, 1]) {
      const path = layers[side]
      const layer = inkLayer(frame, side, detail, style)
      path.setAttribute('stroke', layer.stroke)
      path.setAttribute('opacity', String(layer.opacity))
      path.setAttribute('fill-opacity', String(layer.fillOpacity))
      path.setAttribute('fill', layer.fill)
      path.setAttribute('d', layer.d)
    }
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
  clone.removeAttribute('data-model')
  clone.removeAttribute('data-paper')
  const bg = create(clone, 'rect', {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    fill: svg.dataset.paper ?? '#faf8f1',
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
