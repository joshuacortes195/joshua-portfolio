import { BookOpen, GraduationCap } from 'lucide-react'
import { education } from '../data/experience'
import { site } from '../data/site'

// splits "B.S. Computer Science, Specialization in ..." into the degree and the line under it
function splitDetail(detail: string) {
  const at = detail.indexOf(', ')
  return at === -1 ? [detail, ''] : [detail.slice(0, at), detail.slice(at + 2)]
}

// schools as their own section, stacked big cards, the newest one lit up in gold
export default function Education() {
  return (
    <section id="education" className="px-4 md:px-8 py-24 md:py-36">
      {/* keeps the section contents in a centered column */}
      <div className="mx-auto max-w-[1200px] lg:max-w-none">
        <p data-reveal className="eyebrow">
          {site.experience.educationEyebrow}
        </p>
        <h2 data-reveal className="display section-title mt-3">
          {site.experience.educationTitle}
        </h2>

        {/* one wide card per school, top to bottom */}
        <div className="mt-10 md:mt-14 grid gap-5">
          {education.map((s, i) => {
            const [degree, more] = splitDetail(s.detail)
            const Icon = i === 0 ? GraduationCap : BookOpen
            return (
              <article key={i} data-reveal className={`school glass ${i === 0 ? 'is-current' : ''}`}>
                {/* the little badge on the left */}
                <span className="school-icon" aria-hidden="true">
                  <Icon size={40} strokeWidth={1.6} />
                </span>
                {/* school name and what I study there */}
                <div className="min-w-0">
                  <h3 className="school-name">{s.school}</h3>
                  <p className="mt-2 text-lg md:text-xl leading-snug">{degree}</p>
                  {more && <p className="mt-1 text-base md:text-lg leading-snug text-blue-soft">{more}</p>}
                  {/* the dates, right under what I study */}
                  <p className="school-dates">{s.dates}</p>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
