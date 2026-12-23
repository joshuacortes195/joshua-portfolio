import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointer } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Project } from '../data/projects'
import { site } from '../data/site'
import { reducedMotion } from '../lib/motion'

type Props = {
  projects: Project[]
  // the front card was clicked, with the spot it was clicked from so the write-up grows out of it
  onOpen: (project: Project, from: { x: number; y: number }) => void
}

// how long each card stays in front before the flow turns on its own, and how long it waits after you touch it
const HOLD = 3600
const REST = 7000
// how many cards show on each side of the front one
const SIDE = 3

// the shortest signed step from a to b around a loop of n, so the flow always turns the near way
const near = (d: number, n: number) => (((d % n) + n + n / 2) % n) - n / 2

// a project's picture for the cards: the clip's poster, or the image itself
const posterOf = (p: Project) => (p.media?.kind === 'video' ? p.media.poster : p.media?.src)

// a 3d cover flow of the projects: it turns on its own, and you can drag, swipe, click or use the arrow keys
export default function CoverFlow({ projects, onOpen }: Props) {
  const n = projects.length
  // where the flow is, as a card index, fractional while dragging
  const [pos, setPos] = useState(0)
  // true while a finger or mouse is dragging, the cards follow it with no easing
  const [dragging, setDragging] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  // the drag in progress: where it started, where the flow was, and how fast it's moving
  const drag = useRef<{ x: number; start: number; moved: boolean; at: number; v: number; id: number } | null>(null)
  // set by any touch so the next auto turn waits longer
  const rested = useRef(false)
  // true while the pointer or keyboard focus is on the flow
  const [holding, setHolding] = useState(false)

  // how wide the flow is, kept fresh so the card spacing fits the space
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  // the card spacing in pixels, wider on big screens
  const step = () => Math.min(220, width * 0.28)
  const front = ((Math.round(pos) % n) + n) % n

  // turns to the next card every few seconds, unless someone is using it or asked for less motion
  useEffect(() => {
    if (n < 2 || reducedMotion() || holding || dragging) return
    // waits longer right after someone moved it
    const wait = rested.current ? REST : HOLD
    rested.current = false
    const t = window.setTimeout(() => setPos(p => Math.round(p) + 1), wait)
    return () => clearTimeout(t)
  }, [pos, n, holding, dragging])

  // moves to a card and pauses the auto turn
  function go(to: number) {
    rested.current = true
    setPos(to)
  }

  // a press starts a drag, the click that ends a real drag is ignored
  function down(e: ReactPointer<HTMLDivElement>) {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, start: pos, moved: false, at: performance.now(), v: 0, id: e.pointerId }
  }
  function move(e: ReactPointer<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (!d.moved) return
    const now = performance.now()
    const next = d.start - dx / step()
    // remembers the speed so a flick carries on to the next card or two
    d.v = (next - pos) / Math.max(1, now - d.at)
    d.at = now
    setPos(next)
  }
  function up(e: ReactPointer<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    if (d.moved) {
      const fling = reducedMotion() ? 0 : Math.max(-2, Math.min(2, d.v * 180))
      go(Math.round(pos + fling))
      setDragging(false)
      // keeps the moved flag for the click that fires right after this, then clears it
      window.setTimeout(() => (drag.current = null), 0)
    } else drag.current = null
  }

  // arrow keys turn the flow one card at a time
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(Math.round(pos) - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(Math.round(pos) + 1)
    }
  }

  // the label each card's category shows
  const label = (id?: string) => site.projects.categories?.find(c => c.id === id)?.label ?? ''

  return (
    <div className="flow">
      {/* the cards, drag or swipe sideways to turn them */}
      <div
        ref={stage}
        className={`flow-stage ${dragging ? 'is-dragging' : ''}`}
        role="group"
        aria-roledescription="carousel"
        aria-label="Projects"
        tabIndex={0}
        onKeyDown={keys}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerEnter={() => setHolding(true)}
        onPointerLeave={() => setHolding(false)}
        onFocus={() => setHolding(true)}
        onBlur={() => setHolding(false)}
      >
        {projects.map((p, i) => {
          const d = near(i - pos, n)
          const a = Math.abs(d)
          if (a > SIDE + 0.5) return null
          const side = Math.sign(d)
          // the front card faces you, the rest turn away and step back on each side
          const x = d * step() * (a < 1 ? 1 : 0.55) + side * (a < 1 ? 0 : step() * 0.45)
          const turn = -side * Math.min(a, 1) * 52
          const depth = -Math.min(a, 1) * 180 - Math.max(0, a - 1) * 40
          const isFront = i === front
          const poster = posterOf(p)
          return (
            <button
              key={p.id}
              type="button"
              // the fly in finds each project's card by this
              data-project={p.id}
              className={`flow-card ${isFront ? 'is-front' : ''}`}
              style={{
                transform: `translateX(${x.toFixed(1)}px) translateZ(${depth.toFixed(1)}px) rotateY(${turn.toFixed(1)}deg)`,
                zIndex: 100 - Math.round(a * 10),
                opacity: a > SIDE ? Math.max(0, SIDE + 0.5 - a) * 2 : 1,
              }}
              tabIndex={isFront ? 0 : -1}
              aria-label={isFront ? `${p.title}, open the write-up` : `Show ${p.title}`}
              aria-haspopup={isFront ? 'dialog' : undefined}
              onClick={e => {
                if (drag.current?.moved) return
                if (!isFront) return go(Math.round(pos) + Math.round(near(i - pos, n)))
                const r = e.currentTarget.getBoundingClientRect()
                onOpen(p, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
              }}
            >
              {/* the picture, the front card plays its clip */}
              <span className="flow-shot">
                {isFront && p.media?.kind === 'video' && !reducedMotion() ? (
                  <video src={p.media.src} poster={p.media.poster} muted loop playsInline autoPlay preload="none" aria-hidden="true" />
                ) : poster ? (
                  <img src={poster} alt="" decoding="async" draggable={false} />
                ) : (
                  <span className="flow-blank">{p.title}</span>
                )}
              </span>
              <span className="flow-meta">
                <span className="flow-cat">{label(p.category)}</span>
                <span className="flow-title">{p.title}</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* step buttons and where you are in the list */}
      <div className="flow-controls">
        <button type="button" className="flow-arrow" aria-label="Previous project" onClick={() => go(Math.round(pos) - 1)}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <p className="flow-count" aria-live="polite">
          <span>{String(front + 1).padStart(2, '0')}</span> / {String(n).padStart(2, '0')} · {projects[front]?.title}
        </p>
        <button type="button" className="flow-arrow" aria-label="Next project" onClick={() => go(Math.round(pos) + 1)}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
