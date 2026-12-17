import { IconSwap } from '../ui'
import { useId, useRef, useState } from 'react'
import { jobs, type Job } from '../data/experience'
import JobScene from './JobScene'
import { site } from '../data/site'
import { gsap, ScrollTrigger, useGSAP, reducedMotion } from '../lib/motion'

// one job: a glass card on the timeline, short summary up front, its animated scene, full breakdown behind read more
function JobCard({ job, startOpen }: { job: Job; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const detailsId = useId()

  return (
    <article data-reveal className="job">
      {/* the glowing point on the timeline */}
      <span className="job-node" aria-hidden="true" />
      <div className="job-card glass">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div>
            <h3 className="text-2xl md:text-3xl font-semibold tracking-tight leading-tight">{job.role}</h3>
            <p className="mt-1 text-lg text-blue-soft">{job.company}</p>
          </div>
          <p className="meta text-ink-soft md:text-right">
            {job.dates}
            <br />
            {job.location}
          </p>
        </div>

        <p className="mt-5 max-w-[70ch] text-base md:text-lg leading-snug">{job.summary}</p>

        {/* the little animated scene for this job, picked in the dashboard */}
        <JobScene kind={job.scene} />

        {/* the full breakdown, slides open, page animations re-measure once it's done */}
        <div id={detailsId} inert={!open} onTransitionEnd={() => ScrollTrigger.refresh()} className={`more ${open ? 'is-open' : ''}`}>
          <ul className="space-y-4 text-base md:text-lg leading-snug max-w-[72ch]">
            {job.bullets.map((b, i) => (
              <li key={i} className="relative pl-6 first:pt-6 before:content-['>'] before:absolute before:left-0 before:font-mono before:text-[0.85em] before:text-accent first:before:top-6">
                {b}
              </li>
            ))}
          </ul>
        </div>

        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={detailsId} className="pill glass mt-6">
          <IconSwap swapKey={open ? 'less' : 'more'}>{open ? 'Show less' : 'Read more'}</IconSwap>
        </button>
      </div>
    </article>
  )
}

export default function Experience() {
  const root = useRef<HTMLElement>(null)

  // the gold line down the timeline fills in as you scroll past the jobs
  useGSAP(
    () => {
      if (reducedMotion()) return
      gsap.fromTo(
        '.timeline-fill',
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.timeline',
            start: 'top 70%',
            end: 'bottom 60%',
            scrub: true,
          },
        },
      )
    },
    { scope: root },
  )

  return (
    <section ref={root} id="experience" className="px-4 md:px-8 py-24 md:py-36">
      {/* keeps the section contents in a centered column */}
      <div className="mx-auto max-w-[1200px] lg:max-w-none">
        <p data-reveal className="eyebrow">
          {site.experience.eyebrow}
        </p>
        <h2 data-reveal className="display section-title mt-3">
          {site.experience.title}
        </h2>

        {/* the jobs down a timeline, newest first */}
        <div className="timeline mt-10 md:mt-14">
          <span className="timeline-line" aria-hidden="true">
            <span className="timeline-fill" />
          </span>
          {jobs.map((job, i) => (
            <JobCard key={i} job={job} startOpen={false} />
          ))}
        </div>
      </div>
    </section>
  )
}
