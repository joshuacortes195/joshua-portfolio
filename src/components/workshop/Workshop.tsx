import { useEffect, useMemo, useRef, useState } from 'react'
import type { Project } from '../../data/projects'
import { reducedMotion } from '../../lib/motion'
import { CAT_COLOR, SHORT, THING } from './ids'
import type { Room, RoomMedia } from './room'
import './workshop.css'

// one category and its projects, in dashboard order
export type Group = { id: string; label: string; projects: Project[] }

type Props = {
  groups: Group[]
  // a project was picked, with the spot it was picked from and the element focus goes back to
  onOpen: (project: Project, from: { x: number; y: number }, el: HTMLElement) => void
}

// the middle of an element on screen, the project card grows out of it
const middle = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

// the cozy room with every project in it, name plates over each object and an index to find them
export default function Workshop({ groups, onOpen }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const index = useRef<HTMLElement>(null)
  const room = useRef<Room | null>(null)
  // the name plate elements, moved every frame by the room
  const plates = useRef<Record<string, HTMLButtonElement | null>>({})
  // loading the 3d room, showing it, or falling back to the index alone when webgl isn't there
  const [status, setStatus] = useState<'idle' | 'ready' | 'failed'>('idle')
  // the project the pointer is on in the room, and the one the index is pointing at
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)

  // each plate's measured width, cleared when the window resizes
  const widths = useRef<Record<string, number>>({})
  // how much of the room's left side the index covers, plates stay clear of it
  const insetRef = useRef(0)
  // the plate that's lit up, the overlap nudging leaves it in place
  const litRef = useRef<string | null>(null)
  useEffect(() => {
    litRef.current = hover ?? picked
  })

  const all = useMemo(() => groups.flatMap(g => g.projects.map(p => ({ p, group: g.id }))), [groups])
  // only projects that have an object in the room get a plate
  const inRoom = all.filter(({ p }) => p.id in THING)
  const byId = (id: string) => all.find(x => x.p.id === id)?.p
  // the latest open handler, the room keeps the one it was built with
  const openRef = useRef(onOpen)
  useEffect(() => {
    openRef.current = onOpen
  })

  // keeps the lookup fresh for the room's click handler
  const byIdRef = useRef(byId)
  useEffect(() => {
    byIdRef.current = byId
  })

  // builds the room once the section gets close, so the 3d code only loads for people who scroll here
  useEffect(() => {
    const host = stage.current
    if (!host || room.current) return
    let cancelled = false
    let shown = false
    // pictures and clips for every project that has an object
    const media: Record<string, RoomMedia> = {}
    for (const { p } of all) {
      if (!(p.id in THING)) continue
      const m = p.media
      media[p.id] = m ? { poster: m.kind === 'video' ? m.poster : m.src, video: m.kind === 'video' ? m.src : undefined } : {}
    }
    // starts the room, watches whether it's on screen
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || cancelled) return
        near.disconnect()
        import('./room')
          .then(({ createRoom }) => {
            if (cancelled) return
            const r = createRoom(
              host,
              media,
              {
                onHover: id => {
                  setHover(id)
                  room.current?.playFor(id)
                },
                onOpen: (id, x, y) => {
                  const p = byIdRef.current(id)
                  if (p) openRef.current(p, { x, y }, plates.current[id] ?? host)
                },
                // moves each name plate onto its object, nudging it up when it would sit on another one
                onFrame: spots => {
                  const placed: { x: number; y: number; w: number }[] = []
                  // the pointed-at plate keeps its spot, the others make room for it
                  const order = Object.keys(spots).sort((a, b) => Number(b === litRef.current) - Number(a === litRef.current) || spots[b].y - spots[a].y)
                  for (const id of order) {
                    const el = plates.current[id]
                    const s = spots[id]
                    if (!el) continue
                    // plate widths are measured once and kept, reading them every frame is slow
                    const w = (widths.current[id] ??= el.offsetWidth + 6)
                    // keeps the plate inside the room and clear of the index panel
                    const lo = insetRef.current + w / 2 + 4
                    const hi = host.clientWidth - w / 2 - 4
                    const x = Math.min(hi, Math.max(lo, s.x))
                    let y = Math.max(40, s.y)
                    // on a phone there's no room to stack plates, so one that would land on another waits until you turn toward it
                    const small = host.clientWidth < 700
                    const gap = small ? 28 : 34
                    let on = s.on
                    for (let tries = 0; on && tries < (small ? 1 : 4); tries++) {
                      const hit = placed.find(q => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < gap)
                      if (!hit) break
                      if (small && id !== litRef.current) on = false
                      else y = hit.y - gap
                    }
                    if (on) placed.push({ x, y, w })
                    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
                    el.style.opacity = on ? '1' : '0'
                    el.style.visibility = on ? 'visible' : 'hidden'
                  }
                },
              },
              { still: reducedMotion() },
            )
            room.current = r
            insetRef.current = wideInset()
            r.setInset(insetRef.current)
            r.setVisible(shown)
            setStatus('ready')
          })
          .catch(() => !cancelled && setStatus('failed'))
      },
      { rootMargin: '800px 0px' },
    )
    near.observe(host)
    // only animates while it's actually on screen
    const seen = new IntersectionObserver(([entry]) => {
      shown = entry.isIntersecting
      room.current?.setVisible(shown)
    })
    seen.observe(host)
    return () => {
      cancelled = true
      near.disconnect()
      seen.disconnect()
      room.current?.dispose()
      room.current = null
    }
    // the room is built once, later list changes only add index entries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // how much of the room the index covers on wide screens, zero when it sits underneath on phones
  function wideInset() {
    const el = index.current
    if (!el || window.matchMedia('(max-width: 767px)').matches) return 0
    return el.offsetWidth + 16
  }
  useEffect(() => {
    // a resize re-measures the index and the plates
    const onSize = () => {
      widths.current = {}
      insetRef.current = wideInset()
      room.current?.setInset(insetRef.current)
    }
    window.addEventListener('resize', onSize)
    return () => window.removeEventListener('resize', onSize)
  }, [])

  // the index pointing at a project turns the room to it and lights it up
  function point(id: string | null) {
    setPicked(id)
    room.current?.highlight(id && id in THING ? id : null)
  }

  return (
    <div data-reveal className={`room ${status === 'failed' ? 'is-flat' : ''}`}>
      {/* the 3d room, drag it to look around */}
      <div ref={stage} className="room-stage">
        {status === 'idle' && (
          <div className="room-loading" aria-hidden="true">
            <span>Opening the workshop</span>
          </div>
        )}
      </div>

      {/* a name plate over every object, tapping one opens its project */}
      {status === 'ready' && (
        <div className="room-plates" aria-hidden="true">
          {inRoom.map(({ p, group }) => (
            <button
              key={p.id}
              ref={el => {
                plates.current[p.id] = el
              }}
              type="button"
              tabIndex={-1}
              className={`room-plate ${hover === p.id || picked === p.id ? 'is-on' : ''}`}
              onClick={e => onOpen(p, middle(e.currentTarget), e.currentTarget)}
              onPointerEnter={() => {
                setHover(p.id)
                room.current?.playFor(p.id)
              }}
              onPointerLeave={() => {
                setHover(null)
                room.current?.playFor(null)
              }}
            >
              <i style={{ background: CAT_COLOR[group] ?? '#A9B4C6' }} />
              {SHORT[p.id] ?? p.title}
            </button>
          ))}
        </div>
      )}

      {status === 'ready' && <p className="room-hint">Drag to look around · tap anything with a name</p>}

      {/* the index: every project by category, pointing at one finds it in the room */}
      <nav ref={index} aria-label="Projects in the workshop" className="room-index">
        <p className="room-index-title">The workshop</p>
        <p className="room-index-note">Every object in the room is a project. Point at a name to find it.</p>
        {groups.map(g => (
          <div key={g.id} className="room-index-group">
            <p className="room-index-cat">
              <i style={{ background: CAT_COLOR[g.id] ?? '#A9B4C6' }} aria-hidden="true" />
              {g.label}
            </p>
            <ul>
              {g.projects.map(p => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    className={`room-index-item ${picked === p.id || hover === p.id ? 'is-on' : ''}`}
                    onPointerEnter={() => point(p.id)}
                    onPointerLeave={() => point(null)}
                    onFocus={() => point(p.id)}
                    onBlur={() => point(null)}
                    onClick={e => onOpen(p, middle(e.currentTarget), e.currentTarget)}
                  >
                    <span>{p.title}</span>
                    <span className="room-index-thing">{THING[p.id] ?? 'on github'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}
