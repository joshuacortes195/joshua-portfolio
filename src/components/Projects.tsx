import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { projects, type Project } from '../data/projects'
import { site } from '../data/site'
import { finePointer, reducedMotion } from '../lib/motion'
import { fetchGithubProjects } from '../lib/github'
import { safeLink } from '../lib/links'
import { useModal } from '../lib/modal'
import ProjectDetail from './ProjectDetail'
import StatLine from './StatLine'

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
// fixed sets the number of columns, the phone uses it to lay a bigger sky out in a grid you drag around
function layout(list: Project[], groups: { id: string; label: string }[], wide: boolean, fixed?: number) {
  const used = groups.filter(g => list.some(p => (p.category ?? GITHUB) === g.id))
  const count = Math.max(used.length, 1)
  // constellations are laid out in a grid, stacked one under another on a phone
  const cols = fixed ? Math.min(fixed, count) : wide ? (count <= 3 ? count : Math.ceil(count / 2)) : 1
  const rows = Math.ceil(count / cols)
  const stars: Star[] = []
  const clusters: Cluster[] = []

  used.forEach((g, gi) => {
    const members = list.filter(p => (p.category ?? GITHUB) === g.id)
    const rand = seeded(g.id)
    // the middle of this constellation's cell, nudged a little so the grid doesn't look like a grid
    const col = gi % cols
    const row = Math.floor(gi / cols)
    // on a phone the stars stay on the left so every name has room to its right
    const cx = wide ? ((col + 0.5) / cols) * 100 + (rand() - 0.5) * (30 / cols) : 30
    const cy = ((row + 0.5) / rows) * 100 + (rand() - 0.5) * (14 / rows)
    // how far the stars can spread inside the cell
    const rx = wide ? (100 / cols) * 0.3 : 22
    const ry = (100 / rows) * (wide ? 0.3 : 0.36)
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
    // the name floats above the highest star
    const top = Math.min(...own.map(s => s.y))
    const left = Math.min(...own.map(s => s.x))
    // the middle of the constellation, where the map flies to when its marker is tapped
    const mx = own.reduce((t, s) => t + s.x, 0) / own.length
    const my = own.reduce((t, s) => t + s.y, 0) / own.length
    clusters.push({ id: g.id, label: g.label, x: Math.max(2, left - 2), y: Math.max(2, top - 9), cx: mx, cy: my, lines })
    stars.push(...own)
  })

  return { stars, clusters, rows }
}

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
  onReadMore: () => void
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
    // the dark sheet over the page, clicking it goes back to the map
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
                <a href={demo} target="_blank" rel="noopener noreferrer" className="pill pill-accent" aria-label={`Live demo of ${project.title} (opens in new tab)`}>
                  Live demo
                </a>
              )}
              {more && (
                <button type="button" className="pill pill-on-ink" aria-haspopup="dialog" onClick={onReadMore}>
                  Read more
                </button>
              )}
              {code && (
                <a href={code} target="_blank" rel="noopener noreferrer" className="pill pill-on-ink" aria-label={`Code for ${project.title} (opens in new tab)`}>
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
    </div>,
    document.body,
  )
}

// projects as a star map: every project is a star, grouped into a constellation per category
export default function Projects() {
  const map = useRef<HTMLDivElement>(null)
  // the window you drag around on a phone
  const view = useRef<HTMLDivElement>(null)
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
  // the star that opened things, focus goes back to it on close
  const opener = useRef<HTMLButtonElement | null>(null)
  // how wide the map is, wider screens spread the constellations out more
  const [width, setWidth] = useState(1200)
  const wide = width >= 640
  // on a phone the sky is bigger than its window and you drag around it like a map
  const pan = !wide
  // the constellation closest to the middle of the window, its marker lights up
  const [here, setHere] = useState<string | null>(null)
  // true once the phone map has been moved, the hint fades out then so it doesn't sit on the stars
  const [looked, setLooked] = useState(false)
  // set while the mouse is dragging the map, so letting go doesn't also open a star
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)

  // categories in the order set in the dashboard, plus one for github repos with no category
  const groups = useMemo(
    () => [...(site.projects.categories ?? []).filter(c => c.label.trim() !== ''), { id: GITHUB, label: 'GitHub' }],
    [],
  )
  const counted = groups.map(g => ({ ...g, count: list.filter(p => (p.category ?? GITHUB) === g.id).length })).filter(g => g.count > 0)
  const label = (id?: string) => groups.find(g => g.id === (id ?? GITHUB))?.label ?? 'GitHub'
  const { stars, clusters, rows } = useMemo(() => layout(list, groups, wide || pan, pan ? 2 : undefined), [list, groups, wide, pan])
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

  // watches the map's width to pick the phone or desktop layout
  useEffect(() => {
    const el = map.current
    if (!el) return
    const watcher = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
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

  const github = safeLink(site.github)
  // about 4 by 3 on wide screens so the sky has room
  const height = Math.max(rows * 310, Math.round(width * 0.75))
  // on a phone the sky is two constellations across and a bit under two screens wide, the window shows part of it
  const sky = { w: Math.max(Math.round(width * 1.85), 620), h: rows * 300 }

  // works out which constellation is nearest the middle of the window
  function track() {
    const el = view.current
    if (!el || !pan || !clusters.length) return
    const mx = ((el.scrollLeft + el.clientWidth / 2) / sky.w) * 100
    const my = ((el.scrollTop + el.clientHeight / 2) / sky.h) * 100
    const near = clusters.reduce((a, b) => (Math.hypot(a.cx - mx, a.cy - my) <= Math.hypot(b.cx - mx, b.cy - my) ? a : b))
    setHere(near.id)
  }

  // glides the window over to a constellation
  function fly(id: string) {
    const el = view.current
    const c = clusters.find(k => k.id === id)
    if (!el || !c) return
    el.scrollTo({
      left: (c.cx / 100) * sky.w - el.clientWidth / 2,
      top: (c.cy / 100) * sky.h - el.clientHeight / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    })
  }

  // lights up the first marker once the phone sky is drawn
  useEffect(() => {
    if (pan) track()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pan, sky.w, sky.h, clusters])

  // dragging with a mouse moves the map too, touch already scrolls it on its own
  function grab(e: PointerEvent<HTMLDivElement>) {
    const el = view.current
    if (!pan || !el || e.pointerType !== 'mouse') return
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
  }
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

  return (
    <section id="projects" className="px-4 md:px-8 py-14 md:py-20">
      {/* headline with the github button next to it */}
      <div data-reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="eyebrow">{site.projects.eyebrow}</p>
          <h2 className="display section-title mt-3">{site.projects.title}</h2>
        </div>
        {github && (
          <a href={github} target="_blank" rel="noopener noreferrer" className="pill glass" aria-label="My GitHub (opens in new tab)">
            GitHub
          </a>
        )}
      </div>

      {/* filter buttons: picking one lights up that constellation and dims the rest */}
      {counted.length > 1 && (
        <div data-reveal role="group" aria-label="Highlight projects by category" className="mt-8 flex flex-wrap gap-2">
          {[{ id: ALL, label: 'All', count: list.length }, ...counted].map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setFilter(c.id)
                // on a phone picking a category also flies the map to it
                if (pan && c.id !== ALL) fly(c.id)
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

      {/* the map itself */}
      <div data-reveal ref={map} className={`star-map mt-8 ${pan ? 'is-pan' : ''}`} style={pan ? undefined : { height }}>
        {/* the window onto the sky, you drag it around on a phone */}
        <div
          ref={view}
          className="star-view"
          onScroll={() => {
            track()
            setLooked(true)
          }}
          onPointerDown={grab}
          onPointerMove={move}
          onPointerUp={() => drag.current && !drag.current.moved && (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
          onClickCapture={letGo}
        >
        <div className="star-sky" style={pan ? { width: sky.w, height: sky.h } : undefined}>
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
                  onFocus={() => setHover(s.project.id)}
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

        <p className={`star-hint ${pan && looked ? 'is-gone' : ''}`} aria-hidden="true">
          {wide ? 'hover a star to watch it, click to pull it up' : 'drag to look around, tap a star to pull it up'}
        </p>

        {/* one marker per constellation on a phone, the one you're looking at is lit and tapping one flies there */}
        {pan && clusters.length > 1 && (
          <nav className="star-nav" aria-label="Jump to a category">
            {clusters.map(c => (
              <button key={c.id} type="button" onClick={() => fly(c.id)} aria-current={here === c.id ? 'location' : undefined} className={here === c.id ? 'is-here' : ''}>
                <span aria-hidden="true" />
                {c.label}
              </button>
            ))}
          </nav>
        )}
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
          onReadMore={() => {
            setFocus(null)
            setReading(focused)
          }}
        />
      )}

      {/* the full write-up for one project, on top of the page */}
      {reading && <ProjectDetail project={reading} onClose={() => setReading(null)} onClosed={() => opener.current?.focus({ preventScroll: true })} />}
    </section>
  )
}
