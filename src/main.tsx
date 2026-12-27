import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './style.css'
import { createRenderer, download, snapshot } from './art/renderer'
import { intentions, Performance } from './art/performance'
import type { Intention } from './learning'
import { rememberStudy } from './art/studies'
import { collections, inks, type Palette } from './art/palettes'

type Advisor = ReturnType<typeof import('./needle').createAdvisor>
type ModelState = 'off' | 'loading' | 'ready' | 'failed'
const directions: Record<Intention, string> = {
  hold: 'Gather the forms and slow down.',
  open: 'Spread the forms to reveal more paper.',
  echo: 'Send a wave through both inks.',
  break: 'Twist the pattern off center.',
}
type Panel = { kind: 'settings' | 'colors' } | { kind: 'save'; image: ReturnType<typeof snapshot> }

function Swatch({ palette: { colors, paper } }: { palette: Palette }) {
  const background = `linear-gradient(135deg, ${colors[0]} 49%, ${colors[1]} 51%)`
  return <span className="swatch" style={{ background, borderColor: paper }} aria-hidden="true" />
}

function PalettePicker({ palette, onPick }: { palette: Palette; onPick: (i: number) => void }) {
  const [group, setGroup] = useState(palette.collection)
  return (
    <div className="popover colors" id="colors" role="group" aria-label="Color palette">
      <div className="collections" role="group" aria-label="Collections">
        {collections.map((name) => (
          <button key={name} aria-pressed={group === name} onClick={() => setGroup(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="swatches">
        {inks.map(
          (pair, i) =>
            pair.collection === group && (
              <button
                key={i}
                aria-label={'Palette ' + (i + 1)}
                aria-description={pair.name}
                title={pair.name}
                aria-pressed={pair === palette}
                autoFocus={pair === palette}
                onClick={() => onPick(i)}
              >
                <Swatch palette={pair} />
              </button>
            ),
        )}
      </div>
      <p aria-live="polite">{group === palette.collection ? palette.name : 'Choose an ink pair'}</p>
    </div>
  )
}

function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

const storage = browserStorage()
function createPerformance(previous?: Performance) {
  const pattern = previous
    ? undefined
    : new URLSearchParams(location.search).get('pattern') ?? undefined
  return new Performance(crypto.getRandomValues(new Uint32Array(1))[0], storage, previous, pattern)
}

const format = (n: number) => String(n).padStart(2, '0')
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.65"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

function App() {
  const [engine, setEngine] = useState(createPerformance)
  const [paused, setPaused] = useState(false)
  const [full, setFull] = useState(false)
  const [study, setStudy] = useState(engine.study)
  const [time, setTime] = useState(0)
  const elapsed = useRef(0)
  const [caption, setCaption] = useState('')
  const [about, setAbout] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const [notice, setNotice] = useState('')
  const [needle, setNeedle] = useState(
    () => new URLSearchParams(location.search).get('needle') === '1',
  )
  const [model, setModel] = useState<ModelState>('off')
  const [direction, setDirection] = useState<{ goal: Intention; number: number }>()
  const [gentle, setGentle] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const host = useRef<SVGSVGElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const painter = useRef<ReturnType<typeof createRenderer> | null>(null)
  const advisor = useRef<Advisor | null>(null)
  const requested = useRef<Performance['request']>(undefined)
  const settings = panel?.kind === 'settings'
  const colors = panel?.kind === 'colors'
  const saving = panel?.kind === 'save'
  const stopped = paused || about || saving || colors

  useEffect(() => {
    if (storage) rememberStudy(study, storage)
  }, [study])

  useLayoutEffect(() => {
    const renderer = createRenderer(host.current!, host.current!.parentElement!)
    painter.current = renderer
    renderer.render(engine.frame())
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setGentle(query.matches)
    query.addEventListener('change', change)
    const fullscreen = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', fullscreen)
    const persist = () => engine.learner.save()
    window.addEventListener('pagehide', persist)
    return () => {
      query.removeEventListener('change', change)
      document.removeEventListener('fullscreenchange', fullscreen)
      window.removeEventListener('pagehide', persist)
      renderer.destroy()
    }
  }, [engine])

  useEffect(() => {
    if (!needle) {
      setModel('off')
      return
    }
    let active = true
    setModel('loading')
    const timer = window.setTimeout(() => {
      import('./needle')
        .then(async ({ createAdvisor }) => {
          if (!active) return
          const worker = createAdvisor()
          advisor.current = worker
          const ready = await worker.prepare(intentions)
          if (active) setModel(ready ? 'ready' : 'failed')
        })
        .catch(() => {
          if (active) setModel('failed')
        })
    }, 400)
    return () => {
      active = false
      clearTimeout(timer)
      advisor.current?.dispose()
      advisor.current = null
    }
  }, [needle])

  useEffect(() => {
    if (stopped) {
      engine.invalidate()
      engine.learner.save()
      return
    }
    let last = 0,
      animation = 0,
      saved = engine.learned
    let seconds = -1,
      text = engine.caption?.text ?? '',
      currentStudy = engine.study,
      gesture = engine.gesture
    function draw(now: number) {
      animation = requestAnimationFrame(draw)
      if (last && now - last < (gentle ? 1000 / 25 : 1000 / 66)) return
      const dt = last ? (now - last) / 1000 : 0
      elapsed.current += dt
      last = now
      engine.step(Math.min(0.1, dt) * (gentle ? 0.35 : 1))
      painter.current?.render(engine.frame())
      if (seconds !== Math.floor(elapsed.current)) {
        seconds = Math.floor(elapsed.current)
        setTime(seconds)
      }
      if (currentStudy !== engine.study) {
        currentStudy = engine.study
        setStudy(currentStudy)
      }
      if (text !== (engine.caption?.text ?? '')) {
        text = engine.caption?.text ?? ''
        setCaption(text)
      }
      if (saved !== engine.learned) {
        saved = engine.learned
        window.setTimeout(() => engine.learner.save(), 0)
      }
      if (gesture !== engine.gesture) {
        gesture = engine.gesture
        setDirection(
          gesture?.directed ? { goal: gesture.goal, number: engine.suggestionsUsed } : undefined,
        )
      }
      const worker = advisor.current
      const pending = worker?.available && engine.request
      if (worker && pending && pending !== requested.current) {
        requested.current = pending
        void worker.suggest(pending.text, pending.options).then((goal) => {
          if (advisor.current !== worker) return
          if (goal) engine.advise(pending.revision, goal)
          if (!worker.available) setModel('failed')
        })
      }
    }
    const visibility = () => {
      cancelAnimationFrame(animation)
      last = 0
      if (document.hidden) {
        engine.invalidate()
        engine.learner.save()
      } else animation = requestAnimationFrame(draw)
    }
    visibility()
    document.addEventListener('visibilitychange', visibility)
    return () => {
      cancelAnimationFrame(animation)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [engine, stopped, gentle])

  useEffect(() => {
    if (about) dialog.current?.showModal()
    else dialog.current?.close()
  }, [about])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 2600)
    return () => window.clearTimeout(id)
  }, [notice])

  function pickPalette(index: number) {
    engine.setPalette(index)
    painter.current?.render(engine.frame())
    setStudy(engine.study)
  }

  function newSeed() {
    const next = createPerformance(engine)
    engine.invalidate()
    setDirection(undefined)
    elapsed.current = 0
    setTime(0)
    setEngine(next)
    setStudy(next.study)
    setCaption('')
    setNotice('')
    setPanel(undefined)
  }

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
      else setFull(!full)
    } catch {
      setFull(!full)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey || about || e.repeat) return
      if (e.key === 'Escape' || (colors && e.key.toLowerCase() === 'c')) {
        if (panel) {
          popup.current?.querySelector('button')?.focus()
          setPanel(undefined)
        } else if (!document.fullscreenElement) setFull(false)
        return
      }
      if (panel) return
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        setPaused((p) => !p)
      }
      if (e.key.toLowerCase() === 'c') setPanel({ kind: 'colors' })
      if (e.key.toLowerCase() === 'n') newSeed()
      if (e.key.toLowerCase() === 'f') void toggleFull()
    }
    const dismiss = (e: Event) => {
      if (panel && !popup.current?.contains(e.target as Node)) setPanel(undefined)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  })

  async function capture(type: 'svg' | 'png') {
    if (panel?.kind !== 'save') return
    const name = 'Artbot-' + study.title.replaceAll(' ', '-') + '-' + time
    try {
      await download(panel.image, name, type)
      setNotice('Saved as ' + type.toUpperCase())
    } catch {
      setNotice('Download failed. Try again.')
    }
    setPanel(undefined)
  }

  function touch(e: PointerEvent<SVGSVGElement>) {
    if (!painter.current || panel || stopped || !e.isPrimary) return
    const p = painter.current.point(e.clientX, e.clientY)
    if (!engine.nearDrawing(p)) return
    engine.disturb(p, e.buttons || e.pointerType === 'touch' ? 0.68 : 0.28)
  }

  return (
    <main className={full ? 'stage immersive' : 'stage'}>
      <svg
        ref={host}
        className="drawing"
        data-model={model}
        role="img"
        aria-label="Live generative art. Moving contours respond to your touch."
        onPointerMove={touch}
        onPointerDown={touch}
        onPointerCancel={() => engine.release()}
      />
      <div className="grain" aria-hidden="true" />
      <header className="mast">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" />
          Artbot
        </div>
        <div className="status">
          <span className={'pulse' + (stopped ? ' still' : '')} />
          <span>{stopped ? 'Paused' : 'Live'}</span>
          <time>
            {format(Math.floor(time / 60))}:{format(time % 60)}
          </time>
          <span className="rule" />
          <button className="about" onClick={() => setAbout(true)} aria-label="About Artbot">
            About
          </button>
          <div ref={settings ? popup : null} className="popup">
            <button
              className="settings-button"
              aria-label="Performance settings"
              title="Performance settings"
              aria-expanded={settings}
              aria-controls={settings ? 'settings' : undefined}
              onClick={() => setPanel(settings ? undefined : { kind: 'settings' })}
            >
              <Icon>
                <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
                <circle cx="8.5" cy="7" r="2.5" />
                <circle cx="15.5" cy="17" r="2.5" />
              </Icon>
            </button>
            {settings && (
              <div
                className="popover settings"
                id="settings"
                role="group"
                aria-label="Performance settings"
              >
                <button role="switch" aria-checked={gentle} onClick={() => setGentle(!gentle)}>
                  Gentle motion
                </button>
                <button
                  role="switch"
                  aria-checked={needle}
                  aria-describedby="needle-detail"
                  onClick={() => {
                    engine.invalidate()
                    setDirection(undefined)
                    setNeedle(!needle)
                  }}
                >
                  Needle 3
                </button>
                <p id="needle-detail" role="status">
                  {!needle ? (
                    'Guides each gesture on this device. First use downloads 35 MB from Hugging Face.'
                  ) : model === 'failed' ? (
                    'Needle is unavailable. The local learner is drawing.'
                  ) : model !== 'ready' ? (
                    'Preparing Needle on this device…'
                  ) : direction ? (
                    <>
                      <strong>
                        Decision {format(direction.number)} · {direction.goal}
                      </strong>
                      {directions[direction.goal]}
                    </>
                  ) : paused ? (
                    'Press Play for the next decision.'
                  ) : (
                    'Needle is ready for the next gesture.'
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      </header>
      <footer>
        <div className="credit" key={study.number}>
          <span className="number">Study {String(study.number).padStart(3, '0')}</span>
          <h1>{study.title}</h1>
        </div>
        <div role="status" className="words">
          {notice ? (
            <span>{notice}</span>
          ) : (
            caption && (
              <em key={caption} className={stopped ? 'hold' : ''}>
                {caption}
              </em>
            )
          )}
        </div>
        <div className="tools" role="group" aria-label="Performance controls">
          <button
            className="control play"
            aria-label={paused ? 'Play' : 'Pause'}
            data-tip={paused ? 'Play' : 'Pause'}
            onClick={() => setPaused(!paused)}
          >
            <Icon>
              {paused ? (
                <path
                  fill="currentColor"
                  stroke="none"
                  d="M6 3.9Q6 3 7 3.5L20 11.2Q21 12 20 12.8L7 20.5Q6 21 6 20.1Z"
                />
              ) : (
                <path
                  fill="currentColor"
                  stroke="none"
                  d="M5.8 5h4.1v14H5.8zM14.1 5h4.1v14h-4.1z"
                />
              )}
            </Icon>
          </button>
          <button
            className="control"
            aria-label="New seed"
            data-tip="New seed (N)"
            onClick={newSeed}
          >
            <Icon>
              <path d="M3 6h2.5c5.8 0 7.2 12 13 12H21m-3-3 3 3-3 3M3 18h2.5c2 0 3.4-1.4 4.7-3.2M14 9.2C15.3 7.4 16.6 6 18.5 6H21m-3-3 3 3-3 3" />
            </Icon>
          </button>
          <div ref={colors ? popup : null} className="popup">
            <button
              className="control"
              aria-label="Color palette"
              aria-expanded={colors}
              aria-controls={colors ? 'colors' : undefined}
              aria-keyshortcuts="C"
              data-tip="Color palette (C)"
              onClick={() => setPanel(colors ? undefined : { kind: 'colors' })}
            >
              <Swatch palette={study.palette} />
            </button>
            {colors && <PalettePicker palette={study.palette} onPick={pickPalette} />}
          </div>
          <div ref={saving ? popup : null} className="popup">
            <button
              className="control"
              aria-label="Save artwork"
              aria-expanded={saving}
              data-tip="Save artwork"
              onClick={() =>
                setPanel(saving ? undefined : { kind: 'save', image: snapshot(host.current!) })
              }
            >
              <Icon>
                <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
              </Icon>
            </button>
            {saving && (
              <div className="popover formats">
                <button onClick={() => void capture('png')}>Save as PNG</button>
                <button onClick={() => void capture('svg')}>Save as SVG</button>
              </div>
            )}
          </div>
          <button
            className="control"
            aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
            data-tip={full ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={() => void toggleFull()}
          >
            <Icon>
              <path
                d={
                  full ? 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6' : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5'
                }
              />
            </Icon>
          </button>
        </div>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="about-title"
        onCancel={() => setAbout(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setAbout(false)
        }}
      >
        <section>
          <button className="close" aria-label="Close" onClick={() => setAbout(false)}>
            <Icon>
              <path d="M5 5l14 14M19 5 5 19" />
            </Icon>
          </button>
          <div className="number">About Artbot</div>
          <h2 id="about-title">Living geometry</h2>
          <p>
            Artbot is an artist that lives in your browser. It draws, watches how the shapes meet,
            and learns which movements to try again. Each visit starts a new drawing with the habits
            it picked up here.
          </p>
          <p>
            Move your pointer or touch a curve to bend it. Choose the two-tone circle or press
            <strong> C</strong> to try other colors on the same drawing. Use the shuffle button or
            press <strong>N</strong> for a new drawing.
          </p>
          <p>
            Use the sliders next to About to slow the motion or let Needle 3 guide each gesture.
            Leave settings open to see what it chooses.
          </p>
          <div className="signature">An experiment by Brandon Stewart</div>
        </section>
      </dialog>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
