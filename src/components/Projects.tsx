import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { projects, type Project } from '../data/projects'
import { site } from '../data/site'
import { finePointer, reducedMotion } from '../lib/motion'
import { fetchGithubProjects } from '../lib/github'
import { safeLink } from '../lib/links'
import { useModal } from '../lib/modal'
import ProjectDetail from './ProjectDetail'
import StatLine from './StatLine'
import StarOdometer, { type OdometerHandle } from './StarOdometer'
import { FocusStage, GlidePill } from '../ui'

// the filter that shows every project
const ALL = 'all'
// the group for repos pulled from github that have no category
const GITHUB = 'github'

// a steady random number generator, so the same project always lands in the same spot
function seeded(text: string) {
  let seed = 0
  for (const ch of text) seed = (seed * 33 + ch.charCodeAt(0)) >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// a field of ascii noise that's always the same for the same project
function asciiField(id: string) {
  const chars = ' .:-=+*#%@'
  const rand = seeded(id)
  return Array.from({ length: 22 }, () => Array.from({ length: 80 }, () => chars[Math.floor(rand() * rand() * chars.length)]).join('')).join('\n')
}

// one star on the map, where it sits in percent of the map and how bright it is
type Star = { project: Project; x: number; y: number; size: number; group: string }
// one constellation: its name, where the name sits, and the lines between its stars
type Cluster = { id: string; label: string; x: number; y: number; cx: number; cy: number; lines: [Star, Star][] }

// works out the whole map from the list of projects, so a new project just shows up in its category's constellation
// maxCols sets how many constellations go across, the sky is bigger than the window so you drag around it
function layout(list: Project[], groups: { id: string; label: string }[], maxCols: number) {
  const used = groups.filter(g => list.some(p => (p.category ?? GITHUB) === g.id))
  const count = Math.max(used.length, 1)
  // constellations are laid out in a grid, fewer across when there aren't many categories
  const cols = Math.min(maxCols, count)
  const rows = Math.ceil(count / cols)
  const stars: Star[] = []
  const clusters: Cluster[] = []

  used.forEach((g, gi) => {
    const members = list.filter(p => (p.category ?? GITHUB) === g.id)
    const rand = seeded(g.id)
    // the middle of this constellation's cell, nudged a little so the grid doesn't look like a grid
    const col = gi % cols
    const row = Math.floor(gi / cols)
    // a short last row is centred, so there's no empty corner of the sky
    const shift = (cols - Math.min(cols, count - row * cols)) / 2
    const cx = ((col + shift + 0.5) / cols) * 100 + (rand() - 0.5) * (30 / cols)
    const cy = ((row + 0.5) / rows) * 100 + (rand() - 0.5) * (14 / rows)
    // how far the stars can spread inside the cell
    const rx = (100 / cols) * 0.3
    const ry = (100 / rows) * 0.3
    const turn = rand() * Math.PI * 2
    const own: Star[] = members.map((project, j) => {
      // spirals outward from the middle, one golden angle at a time, so any number of stars spreads evenly
      const r = members.length === 1 ? 0 : Math.sqrt((j + 0.6) / members.length)
      const a = turn + j * 2.39996
      const x = Math.min(94, Math.max(4, cx + Math.cos(a) * r * rx + (rand() - 0.5) * 3))
      const y = Math.min(92, Math.max(8, cy + Math.sin(a) * r * ry + (rand() - 0.5) * 3))
      // projects with numbers and a clip shine a bit brighter
      const size = 8 + (project.stat ? 3 : 0) + (project.media?.kind === 'video' ? 2 : 0)
      return { project, x, y, size, group: g.id }
    })
    // joins the stars left to right so each constellation reads as one shape
    const sorted = [...own].sort((a, b) => a.x - b.x)
    const lines = sorted.slice(1).map((s, i) => [sorted[i], s] as [Star, Star])
    // the name sits right above the highest star, so it reads as that constellation's label
    const top = own.reduce((t, s) => (s.y < t.y ? s : t), own[0])
    // the middle of the constellation, where the map flies to when its pill or filter is picked
    const mx = own.reduce((t, s) => t + s.x, 0) / own.length
    const my = own.reduce((t, s) => t + s.y, 0) / own.length
    clusters.push({ id: g.id, label: g.label, x: top.x, y: top.y, cx: mx, cy: my, lines })
    stars.push(...own)
  })

  return { stars, clusters, rows, cols }
}

// true on phones and tablets, where the map scrolls natively with touch and momentum
const coarse = () => window.matchMedia('(pointer: coarse)').matches

// arrow keys and the way each one moves the window
const PAN_KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
// how far one arrow key press moves the window, in px
const PAN_STEP = 120
// a box on the map window, its middle and its size, for the edge pills
type Box = { x: number; y: number; w: number; h: number }
// true when two boxes sit closer than the gap, the pills use it for each other and for the stars
const overlaps = (a: Box, b: Box, gap: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap
// how far in from the window edge an edge pill sits, in px
const PILL_INSET = 10

// the faint twinkling stars behind everything, always in the same places
const DUST = (() => {
  const rand = seeded('dust')
  return Array.from({ length: 120 }, () => ({
    x: rand() * 100,
    y: rand() * 100,
    size: rand() * 2 + 0.6,
    opacity: 0.2 + rand() * 0.6,
    delay: rand() * 3,
  }))
})()

// the clip or picture for a project, or ascii static when there's nothing yet
function Footage({ project, play, eager = false }: { project: Project; play: boolean; eager?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const field = useMemo(() => asciiField(project.id), [project.id])
  const media = project.media

  // plays only while asked to, and not for people who asked for less motion
  useEffect(() => {
    const el = video.current
    if (!el) return
    if (play && !reducedMotion()) el.play().catch(() => {})
    else el.pause()
  }, [play, project.id])

  if (!media)
    return (
      <div className="bay-nosignal">
        <pre aria-hidden="true">{field}</pre>
        <p>
          &gt; {project.id}_<span>no footage yet</span>
        </p>
      </div>
    )
  if (media.kind === 'video')
    return <video ref={video} src={media.src} poster={media.poster} aria-label={media.alt} muted loop playsInline preload={eager ? 'auto' : 'metadata'} />
  return <img src={media.src} alt={media.alt} decoding="async" />
}

// the small card that pops up next to a star while the mouse is on it, playing the project's clip
function Peek({ star }: { star: Star }) {
  // flips to the other side near the right edge, and above the star near the bottom
  const flipX = star.x > 66
  const flipY = star.y > 58
  return (
    <div
      className="star-peek"
      aria-hidden="true"
      style={{
        left: flipX ? undefined : `calc(${star.x}% + 26px)`,
        right: flipX ? `calc(${100 - star.x}% + 26px)` : undefined,
        top: flipY ? undefined : `calc(${star.y}% + 18px)`,
        bottom: flipY ? `calc(${100 - star.y}% + 18px)` : undefined,
      }}
    >
      <div className="star-peek-screen">
        <Footage project={star.project} play eager />
        <span className="bay-scan" />
      </div>
      <p className="mt-2 px-1 font-semibold leading-tight">{star.project.title}</p>
      <p className="mt-1 px-1 pb-1 text-sm leading-snug text-card-mute">{star.project.description}</p>
    </div>
  )
}

type FocusProps = {
  project: Project
  index: number
  // where on the screen the star was, the card grows out of that spot
  from: { x: number; y: number }
  label: string
  onClose: () => void
  onClosed: () => void
  // hands over the middle of the read more button, so the write-up grows out of it
  onReadMore: (from: { x: number; y: number }) => void
}

// the project pulled up big over the page: its clip with the scan line, what it is, and the buttons
function Focus({ project, index, from, label, onClose, onClosed, onReadMore }: FocusProps) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const demo = safeLink(project.demo)
  const code = project.fromGithub ? safeLink(project.github) : undefined
  const more = typeof project.details === 'string' && project.details.trim() !== ''

  // a real modal: escape closes, the page behind is frozen, focus goes in and comes back out
  useModal(true, {
    behind: 'main, footer, header, .skip-link',
    onEscape: onClose,
    focusIn: () => closeButton.current,
    focusOut: onClosed,
  })

  // the card grows out of the star that was clicked
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const box = el.getBoundingClientRect()
    el.style.transformOrigin = `${from.x - box.left}px ${from.y - box.top}px`
  }, [from])

  return createPortal(
    <>
    {/* blurs and dims the page behind the card, the card itself covers it */}
    <FocusStage target={null} active zIndex={59} />
    {/* the dark sheet over the page, clicking it goes back to the map */}
    <div className="focus-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={project.title} className="focus-panel glass">
        {/* the footage with the vision overlay: corners, the scan line and the camera label */}
        <div className="bay-cam">
          <Footage project={project} play eager />
          <div className="bay-overlay" aria-hidden="true">
            <span className="bay-corner tl" />
            <span className="bay-corner tr" />
            <span className="bay-corner bl" />
            <span className="bay-corner br" />
            <span className="bay-scan" />
            <span className="bay-hud top">
              <span>
                <i /> CAM {String(index + 1).padStart(2, '0')}
              </span>
            </span>
          </div>
        </div>

        {/* what the project is, its numbers and tags, and the buttons */}
        <div className="bay-info">
          <div className="min-w-0">
            <p className="eyebrow text-blue-soft">{label}</p>
            <h3 className="display mt-2 text-3xl md:text-4xl">{project.title}</h3>
            <p className="mt-3 max-w-[60ch] text-base leading-snug text-card-mute">{project.description}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {project.tags.map((tag, i) => (
                <li key={i} className="tag">
                  {tag}
                </li>
              ))}
            </ul>
          </div>
          <div className="bay-side">
            {project.stat && <StatLine stat={project.stat} className="bay-stat" />}
            <div className="mt-5 flex flex-wrap gap-3">
              {demo && (
                <a href={demo} target="_blank" rel="noopener noreferrer" data-press data-magnetic className="pill pill-accent" aria-label={`Live demo of ${project.title} (opens in new tab)`}>
                  Live demo
                </a>
              )}
              {more && (
                <button
                  type="button"
                  className="pill pill-on-ink"
                  aria-haspopup="dialog"
                  data-magnetic
                  onClick={e => {
                    // reads where the button sits so the write-up can grow out of it
                    const r = e.currentTarget.getBoundingClientRect()
                    onReadMore({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
                  }}
                >
                  Read more
                </button>
              )}
              {code && (
                <a href={code} target="_blank" rel="noopener noreferrer" data-press data-magnetic className="pill pill-on-ink" aria-label={`Code for ${project.title} (opens in new tab)`}>
                  View code
                </a>
              )}
            </div>
            {project.desktopOnly && <p className="meta mt-3 text-card-mute">Desktop only, needs a keyboard</p>}
          </div>
        </div>

        {/* the round close button on the corner */}
        <button ref={closeButton} type="button" onClick={onClose} className="focus-close" aria-label="Close">
          <X size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </div>
    </>,
    document.body,
  )
}

// projects as a star map: every project is a star, grouped into a constellation per category
export default function Projects() {
  const map = useRef<HTMLDivElement>(null)
  // the window onto the sky, it scrolls behind the stars
  const view = useRef<HTMLDivElement>(null)
  // the edge pills and their arrows, one of each per constellation
  const pills = useRef<Record<string, HTMLButtonElement | null>>({})
  const arrows = useRef<Record<string, HTMLSpanElement | null>>({})
  // the odometer, the paint pushes the spot in the middle of the window into it
  const odo = useRef<OdometerHandle>(null)
  // the hand-written projects, plus any repos tagged on github
  const [list, setList] = useState(projects)
  // the category picked in the filter row, or all of them
  const [filter, setFilter] = useState(ALL)
  // the star the mouse or keyboard is on, its clip plays in the little card
  const [hover, setHover] = useState<string | null>(null)
  // the project pulled up big, and the spot on screen it grew from
  const [focus, setFocus] = useState<{ id: string; x: number; y: number } | null>(null)
  // the project whose full write-up is open
  const [reading, setReading] = useState<Project | null>(null)
  // where the read more button was, the write-up grows out of that spot
  const [readFrom, setReadFrom] = useState<{ x: number; y: number } | null>(null)
  // the filter row, the glide pill measures its tabs from here
  const filterRow = useRef<HTMLDivElement>(null)
  // the star that opened things, focus goes back to it on close
  const opener = useRef<HTMLButtonElement | null>(null)
  // how big the map window is, wider screens get three constellations across
  const [size, setSize] = useState({ w: 1200, h: 675 })
  const wide = size.w >= 640
  // true once the map has been moved, the hint fades out then so it doesn't sit on the stars
  const [looked, setLooked] = useState(false)
  // set while the mouse is dragging the map, so letting go doesn't also open a star
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  // the frame that's waiting to repaint the readout and pills, so it only repaints once a frame
  const frame = useRef(0)

  // categories in the order set in the dashboard, plus one for github repos with no category
  const groups = useMemo(
    () => [...(site.projects.categories ?? []).filter(c => c.label.trim() !== ''), { id: GITHUB, label: 'GitHub' }],
    [],
  )
  const counted = groups.map(g => ({ ...g, count: list.filter(p => (p.category ?? GITHUB) === g.id).length })).filter(g => g.count > 0)
  const label = (id?: string) => groups.find(g => g.id === (id ?? GITHUB))?.label ?? 'GitHub'
  // the map is a window onto a bigger sky, three constellations across on wide screens and two on a phone
  const { stars, clusters, rows, cols } = useMemo(() => layout(list, groups, wide ? 3 : 2), [list, groups, wide])
  // the sky is about 1.3 times the window each way, with a floor so the grid of constellations always fits
  const sky = useMemo(
    () => ({ w: Math.max(Math.round(size.w * 1.3), cols * 240), h: Math.max(Math.round(size.h * 1.3), rows * 240) }),
    [size, cols, rows],
  )
  const hovered = stars.find(s => s.project.id === hover)
  const focused = focus ? list.find(p => p.id === focus.id) : undefined

  // adds the tagged github repos to the map, the page works fine without them
  useEffect(() => {
    let cancelled = false
    fetchGithubProjects()
      .then(extra => {
        if (!cancelled && extra.length) setList([...projects, ...extra])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // watches the map's size so the sky, the pills and the readout always fit the window
  useEffect(() => {
    const el = map.current
    if (!el) return
    const watcher = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  // pulls a project up big, growing out of its star
  function open(star: Star, button: HTMLButtonElement) {
    const box = button.getBoundingClientRect()
    opener.current = button
    setHover(null)
    setFocus({ id: star.project.id, x: box.left + box.width / 2, y: box.top + box.height / 2 })
  }

  // reads where the window sits, then moves the odometer and the edge pills to match
  const paint = useCallback(() => {
    const el = view.current
    const mapEl = map.current
    if (!el || !mapEl) return
    const vw = el.clientWidth
    const vh = el.clientHeight
    // the middle of the window, in px across the sky
    const mx = el.scrollLeft + vw / 2
    const my = el.scrollTop + vh / 2
    // the readout: across the sky is RA 0h to 24h, down it is DEC +90 to -90
    odo.current?.set((mx / sky.w) * 24, 90 - (my / sky.h) * 180)

    // everything is measured against the map window, so pills can keep off the readout and the star names
    const mapBox = mapEl.getBoundingClientRect()
    const toBox = (left: number, top: number, right: number, bottom: number): Box => ({
      x: (left + right) / 2 - mapBox.left,
      y: (top + bottom) / 2 - mapBox.top,
      w: right - left,
      h: bottom - top,
    })
    // the readout in the corner is one thing the pills keep off
    const readout = mapEl.querySelector<HTMLElement>('.star-odo')
    const placed: Box[] = []
    if (readout) {
      const r = readout.getBoundingClientRect()
      placed.push(toBox(r.left, r.top, r.right, r.bottom))
    }
    // each star with its name, the pills steer clear of these by a good gap
    const solid: Box[] = []
    el.querySelectorAll<HTMLElement>('.star').forEach(btn => {
      const name = btn.querySelector('b')
      const a = btn.getBoundingClientRect()
      const b = name ? name.getBoundingClientRect() : a
      solid.push(toBox(Math.min(a.left, b.left), Math.min(a.top, b.top), Math.max(a.right, b.right), Math.max(a.bottom, b.bottom)))
    })
    // how bad a spot for a pill is: sitting on another pill is worst, then each star or name it's close to
    const cost = (b: Box) => (placed.some(q => overlaps(b, q, 6)) ? 1000 : 0) + solid.filter(s => overlaps(b, s, 40)).length * 10

    clusters.forEach(c => {
      const pill = pills.current[c.id]
      const arrow = arrows.current[c.id]
      if (!pill || !arrow) return
      // where this constellation's middle sits inside the window, in px
      const x = (c.cx / 100) * sky.w - el.scrollLeft
      const y = (c.cy / 100) * sky.h - el.scrollTop
      // it's on screen, so no pill
      if (x >= 0 && x <= vw && y >= 0 && y <= vh) {
        pill.hidden = true
        return
      }
      pill.hidden = false
      const dx = x - vw / 2
      const dy = y - vh / 2
      const w = pill.offsetWidth
      const h = pill.offsetHeight
      // how far in from the edge the pill sits
      const insetX = w / 2 + PILL_INSET
      const insetY = h / 2 + PILL_INSET
      // walks from the middle toward the constellation until the pill would hit the inset edge
      const tx = dx ? Math.max(0, vw / 2 - insetX) / Math.abs(dx) : Infinity
      const ty = dy ? Math.max(0, vh / 2 - insetY) / Math.abs(dy) : Infinity
      const t = Math.min(tx, ty)
      const at: Box = { x: vw / 2 + dx * t, y: vh / 2 + dy * t, w, h }
      // on the left or right edge the pill can only slide up and down, on the top or bottom it slides across
      const sideways = tx < ty
      const lo = sideways ? insetY : insetX
      const hi = sideways ? vh - insetY : vw - insetX
      // tries spots along the edge and keeps the one with the fewest things under it, the original spot wins a tie
      let best = at
      let bestCost = cost(at)
      for (let p = lo; p <= hi && bestCost > 0; p += 12) {
        const cand: Box = sideways ? { ...at, y: p } : { ...at, x: p }
        const cc = cost(cand)
        if (cc < bestCost) {
          best = cand
          bestCost = cc
        }
      }
      placed.push(best)
      // moves the pill to its edge spot, transform only so it stays cheap
      pill.style.transform = `translate3d(${best.x}px, ${best.y}px, 0) translate(-50%, -50%)`
      // turns the arrow to face the constellation
      arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
    })
  }, [sky, clusters])

  // asks for one repaint on the next frame, extra asks in the same frame are dropped
  const schedule = useCallback(() => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      paint()
    })
  }, [paint])

  // paints on load and again whenever the sky or the constellations change
  useEffect(() => {
    schedule()
  }, [schedule])

  // glides the window so a spot on the sky (in percent) sits in the middle
  function glide(x: number, y: number) {
    const el = view.current
    if (!el) return
    el.scrollTo({
      left: (x / 100) * sky.w - el.clientWidth / 2,
      top: (y / 100) * sky.h - el.clientHeight / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    })
  }

  // glides the window over to a constellation
  function fly(id: string) {
    const c = clusters.find(k => k.id === id)
    if (c) glide(c.cx, c.cy)
  }

  // keyboard focus on a star that's off screen pulls the window over to it, a mouse click doesn't move anything
  function reveal(x: number, y: number) {
    const el = view.current
    if (!el) return
    const px = (x / 100) * sky.w - el.scrollLeft
    const py = (y / 100) * sky.h - el.scrollTop
    // already on screen, leave the map where it is
    if (px > 40 && px < el.clientWidth - 40 && py > 40 && py < el.clientHeight - 40) return
    glide(x, y)
  }

  // shift plus wheel, or a sideways swipe, pans the map. plain up and down goes to the page so the map never traps the scroll
  useEffect(() => {
    const el = view.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      // ctrl plus wheel is the browser zoom, leave that alone
      if (e.ctrlKey) return
      // a plain vertical wheel is left alone so the page scrolls under the map
      if (!e.shiftKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      // some browsers send lines instead of pixels, so scale those up
      const k = e.deltaMode === 1 ? 16 : 1
      el.scrollBy({ left: (e.shiftKey ? e.deltaY || e.deltaX : e.deltaX) * k, behavior: 'auto' })
    }
    // passive is off so the preventDefault above works
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // arrow keys pan the window while it or a star has focus
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const dir = PAN_KEYS[e.key]
    const el = view.current
    if (!dir || !el) return
    e.preventDefault()
    el.scrollBy({ left: dir[0] * PAN_STEP, top: dir[1] * PAN_STEP, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  // dragging with a mouse or pen moves the map too, phones already scroll it natively with touch
  function grab(e: PointerEvent<HTMLDivElement>) {
    const el = view.current
    if (!el || coarse() || e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
  }
  // moves the window by how far the pointer has come since the drag started
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = view.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true
    el.scrollLeft = d.left - dx
    el.scrollTop = d.top - dy
  }
  // a drag that moved swallows the click at the end of it
  function letGo(e: MouseEvent) {
    if (drag.current?.moved) {
      e.stopPropagation()
      e.preventDefault()
    }
    drag.current = null
  }

  const github = safeLink(site.github)

  return (
    <section id="projects" className="px-4 md:px-8 py-14 md:py-20">
      {/* headline with the github button next to it */}
      <div data-reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="eyebrow">{site.projects.eyebrow}</p>
          <h2 className="display section-title mt-3">{site.projects.title}</h2>
        </div>
        {github && (
          <a href={github} target="_blank" rel="noopener noreferrer" data-press className="pill glass" aria-label="My GitHub (opens in new tab)">
            GitHub
          </a>
        )}
      </div>

      {/* filter buttons: picking one lights up that constellation, dims the rest and flies the map there */}
      {counted.length > 1 && (
        <div ref={filterRow} data-reveal role="group" aria-label="Highlight projects by category" className="glide-host relative mt-8 flex flex-wrap gap-2">
          {/* the pill that slides to the picked category, the tabs keep only their text color change */}
          <GlidePill hostRef={filterRow} activeKey={filter} className="bg-ink" />
          {[{ id: ALL, label: 'All', count: list.length }, ...counted].map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setFilter(c.id)
                // picking a category also flies the map to it
                if (c.id !== ALL) fly(c.id)
              }}
              aria-pressed={filter === c.id}
              aria-label={`${c.label}, ${c.count} ${c.count === 1 ? 'project' : 'projects'}`}
              className="pill filter-pill"
            >
              {c.label}
              <span className="filter-count">{c.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* the map itself: a window you look through, the sky behind it is bigger than the window */}
      <div data-reveal ref={map} className="star-map mt-8">
        {/* the window onto the sky, drag it, or tab in and use the arrow keys */}
        <div
          ref={view}
          role="region"
          tabIndex={0}
          aria-label="Star map. Drag, or use the arrow keys, to look around"
          className="star-view"
          onScroll={() => {
            schedule()
            setLooked(true)
          }}
          onKeyDown={keys}
          onPointerDown={grab}
          onPointerMove={move}
          onPointerUp={() => drag.current && !drag.current.moved && (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
          onClickCapture={letGo}
        >
        <div className="star-sky" style={{ width: sky.w, height: sky.h }}>
        {/* faint background stars */}
        <div className="star-dust" aria-hidden="true">
          {DUST.map((d, i) => (
            <span
              key={i}
              style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.size, height: d.size, opacity: d.opacity, animationDelay: `-${d.delay}s` }}
            />
          ))}
        </div>

        {/* the lines joining each constellation */}
        <svg className="star-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {clusters.map(c =>
            c.lines.map(([a, b], i) => (
              <line
                key={`${c.id}-${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                vectorEffect="non-scaling-stroke"
                className={filter !== ALL && filter !== c.id ? 'is-dim' : ''}
              />
            )),
          )}
        </svg>

        {/* each constellation's name */}
        {clusters.map(c => (
          <p
            key={c.id}
            className={`star-group ${filter !== ALL && filter !== c.id ? 'is-dim' : ''}`}
            style={{ left: `${c.x}%`, top: `${c.y}%` }}
            aria-hidden="true"
          >
            {c.label}
          </p>
        ))}

        {/* the stars, one button per project */}
        <ul aria-label="Projects">
          {stars.map(s => {
            const dim = filter !== ALL && filter !== s.group
            return (
              <li key={s.project.id}>
                <button
                  type="button"
                  className={`star ${dim ? 'is-dim' : ''} ${s.x > 72 ? 'is-flipped' : ''}`}
                  style={{ left: `${s.x}%`, top: `${s.y}%` }}
                  onClick={e => open(s, e.currentTarget)}
                  onPointerEnter={() => finePointer() && setHover(s.project.id)}
                  onPointerLeave={() => setHover(h => (h === s.project.id ? null : h))}
                  onFocus={e => {
                    setHover(s.project.id)
                    // tabbing onto a star that's off screen brings it into view
                    if (e.currentTarget.matches(':focus-visible')) reveal(s.x, s.y)
                  }}
                  onBlur={() => setHover(h => (h === s.project.id ? null : h))}
                  aria-label={`${s.project.title}, ${label(s.project.category)}`}
                  aria-haspopup="dialog"
                >
                  <span className="star-ring" aria-hidden="true" />
                  <i style={{ width: s.size, height: s.size }} aria-hidden="true" />
                  <b aria-hidden="true">{s.project.title}</b>
                </button>
              </li>
            )
          })}
        </ul>

        {/* the little playing preview next to the star the mouse is on */}
        {hovered && !focus && <Peek key={hovered.project.id} star={hovered} />}
        </div>
        </div>

        {/* one pill per constellation, hidden while its constellation is on screen, tapping one flies there */}
        {clusters.map(c => (
          <button
            key={c.id}
            ref={el => {
              pills.current[c.id] = el
            }}
            type="button"
            className="star-pill"
            hidden
            onClick={() => fly(c.id)}
          >
            <span
              className="star-pill-arrow"
              aria-hidden="true"
              ref={el => {
                arrows.current[c.id] = el
              }}
            >
              <ArrowRight size={10} strokeWidth={2.2} aria-hidden="true" />
            </span>
            {c.label}
          </button>
        ))}

        <p className={`star-hint ${looked ? 'is-gone' : ''}`} aria-hidden="true">
          {wide ? 'drag to look around, hover a star to watch it' : 'drag to look around, tap a star to pull it up'}
        </p>

        {/* the coordinate readout in the corner, it follows the middle of the window */}
        <StarOdometer ref={odo} />
      </div>

      {/* the project pulled up big */}
      {focused && focus && (
        <Focus
          project={focused}
          index={list.indexOf(focused)}
          from={focus}
          label={label(focused.category)}
          onClose={() => setFocus(null)}
          onClosed={() => opener.current?.focus({ preventScroll: true })}
          onReadMore={from => {
            setFocus(null)
            setReadFrom(from)
            setReading(focused)
          }}
        />
      )}

      {/* the full write-up for one project, on top of the page */}
      {reading && <ProjectDetail project={reading} from={readFrom ?? undefined} onClose={() => setReading(null)} onClosed={() => opener.current?.focus({ preventScroll: true })} />}
    </section>
  )
}
