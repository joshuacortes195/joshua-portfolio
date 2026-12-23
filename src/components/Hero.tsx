import { useLayoutEffect, useRef, useState } from 'react'
import { site } from '../data/site'
import { projects, type Project } from '../data/projects'
import { flyIn as startFlyIn } from '../lib/flyIn'
import { safeLink, sitePath } from '../lib/links'
import { scrollToSection } from '../lib/scroll'
import CoverFlow from './CoverFlow'
import ProjectDetail from './ProjectDetail'

// links shown across the top of the page
const links = [
  { label: 'GitHub', href: safeLink(site.github) ?? '' },
  { label: 'LinkedIn', href: safeLink(site.linkedin) ?? '' },
  { label: 'Email', href: `mailto:${site.email}` },
].filter(l => l.href)

// the resume button only shows when the resume is a real file on this site
const resume = sitePath(site.resume)

// the projects in the hero's cover flow: the ones with a picture or a clip
const SHOWN = projects.filter(p => p.media)

// the opening screen: my name and pitch, with a 3d cover flow of my projects beside it
export default function Hero({ flyIn }: { flyIn: boolean }) {
  const root = useRef<HTMLElement>(null)
  // the project whose write-up is open from the cover flow, and the spot it grew from
  const [reading, setReading] = useState<{ project: Project; from: { x: number; y: number } } | null>(null)
  // the card that opened it, focus goes back there on close
  const opener = useRef<HTMLElement | null>(null)

  // flies through the star map and lands here, the page underneath works the whole time
  useLayoutEffect(() => {
    if (flyIn && root.current) return startFlyIn(root.current, projects, site.projects.categories ?? [])
  }, [flyIn])

  return (
    <section ref={root} id="top" className="relative min-h-svh flex flex-col px-4 md:px-8 pt-4 pb-10 overflow-hidden">
      {/* links across the top */}
      <nav aria-label="Links" className="hero-near relative z-10 min-h-11 pr-28 flex items-center">
        <ul className="flex items-center gap-4 md:gap-7 text-sm md:text-base font-medium">
          {links.map(l => (
            <li key={l.label}>
              <a
                href={l.href}
                className="link inline-block py-3 px-2 -mx-2"
                {...(l.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* the headline, pitch and buttons, in the middle of the screen on the left */}
      <div className="hero-near relative z-10 my-auto pt-12 pb-6 md:pb-10 max-w-6xl lg:max-w-[calc(52vw-2rem)]">
        <p className="eyebrow">
          {site.hero.subtitle.replace(/\.$/, '')}
        </p>
        <h1 className="mt-4">
          <span className="display hero-title block">
            {site.name}
          </span>
          <span className="display hero-title block gold-text pb-[0.08em]">
            {site.hero.title}
          </span>
        </h1>

        {site.hero.pitch && (
          <p className="mt-6 max-w-[52ch] text-lg md:text-xl leading-snug text-ink-soft">
            {site.hero.pitch}
          </p>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          {/* jumps down to the projects */}
          <a
            href="#projects"
            onClick={e => {
              e.preventDefault()
              scrollToSection('projects')
              history.replaceState(null, '', '#projects')
            }}
            data-press
            data-magnetic
            className="pill pill-accent min-h-13 px-7 text-base font-semibold"
          >
            See my projects
          </a>
          {resume && (
            <a href={resume} target="_blank" rel="noopener noreferrer" data-press data-magnetic className="pill glass min-h-13 px-7 text-base font-semibold">
              {site.hero.resumeButton}
            </a>
          )}
        </div>
      </div>
      {/* the cover flow of my projects: in its own glass panel on the right on wide screens, under the buttons on a phone */}
      {SHOWN.length > 0 && (
        <div className="hero-flow glass">
          <CoverFlow
            projects={SHOWN}
            onOpen={(project, from) => {
              opener.current = document.activeElement as HTMLElement | null
              setReading({ project, from })
            }}
          />
        </div>
      )}

      {/* the full write-up for a project picked in the flow */}
      {reading && (
        <ProjectDetail
          project={reading.project}
          from={reading.from}
          onClose={() => setReading(null)}
          onClosed={() => opener.current?.focus({ preventScroll: true })}
        />
      )}
    </section>
  )
}
