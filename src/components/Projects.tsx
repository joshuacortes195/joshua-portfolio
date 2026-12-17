import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { projects, type Project } from '../data/projects'
import { site } from '../data/site'
import { reducedMotion } from '../lib/motion'
import { fetchGithubProjects } from '../lib/github'
import { safeLink } from '../lib/links'
import { useModal } from '../lib/modal'
import ProjectDetail from './ProjectDetail'
import StatLine from './StatLine'
import Workshop, { type Group } from './workshop/Workshop'
import { FocusStage } from '../ui'

// the group for repos pulled from github that have no category
const GITHUB = 'github'

// the clip or picture for a project, or a quiet placeholder when there's nothing yet
function Footage({ project, play, eager = false }: { project: Project; play: boolean; eager?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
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
        <p>
          {project.title}
          <span>clip coming soon</span>
        </p>
      </div>
    )
  if (media.kind === 'video')
    return <video ref={video} src={media.src} poster={media.poster} aria-label={media.alt} muted loop playsInline preload={eager ? 'auto' : 'metadata'} />
  return <img src={media.src} alt={media.alt} decoding="async" />
}

type FocusProps = {
  project: Project
  index: number
  // where on the screen the object was, the card grows out of that spot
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

  // the card grows out of the object that was clicked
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
    {/* the dark sheet over the page, clicking it goes back to the room */}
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


// projects as a cozy 3d workshop: every object in the room is a project, with an index beside it to find them by name
export default function Projects() {
  // the hand-written projects, plus any repos tagged on github
  const [list, setList] = useState(projects)
  // the project pulled up big, and the spot on screen it grew from
  const [focus, setFocus] = useState<{ id: string; x: number; y: number } | null>(null)
  // the project whose full write-up is open
  const [reading, setReading] = useState<Project | null>(null)
  // where the read more button was, the write-up grows out of that spot
  const [readFrom, setReadFrom] = useState<{ x: number; y: number } | null>(null)
  // the button that opened things, focus goes back to it on close
  const opener = useRef<HTMLElement | null>(null)

  // categories in the order set in the dashboard, plus one for github repos with no category
  const groups = useMemo<Group[]>(() => {
    const all = [...(site.projects.categories ?? []).filter(c => c.label.trim() !== ''), { id: GITHUB, label: 'GitHub' }]
    return all.map(g => ({ ...g, projects: list.filter(p => (p.category ?? GITHUB) === g.id) })).filter(g => g.projects.length > 0)
  }, [list])
  // a category's name from its id
  const label = (id?: string) => groups.find(g => g.id === (id ?? GITHUB))?.label ?? 'GitHub'
  // the project that's pulled up, if any
  const focused = focus ? list.find(p => p.id === focus.id) : undefined

  // adds the tagged github repos to the index, the page works fine without them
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

  // the github button only shows for a real link
  const github = safeLink(site.github)

  return (
    <section id="projects" className="px-4 md:px-8 py-24 md:py-36">
      <div className="mx-auto max-w-[1200px]">
        {/* headline with the github button next to it */}
        <div data-reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="eyebrow">{site.projects.eyebrow}</p>
            <h2 className="display section-title mt-3">{site.projects.title}</h2>
            <p className="mt-4 max-w-[56ch] text-base md:text-lg leading-snug text-ink-soft">Welcome to my workshop. Everything in the room is something I built, so look around and click anything with a name on it.</p>
          </div>
          {github && (
            <a href={github} target="_blank" rel="noopener noreferrer" data-press className="pill glass" aria-label="My GitHub (opens in new tab)">
              GitHub
            </a>
          )}
        </div>

        {/* the room and its index */}
        <Workshop
          groups={groups}
          onOpen={(project, from, el) => {
            opener.current = el
            setFocus({ id: project.id, ...from })
          }}
        />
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
