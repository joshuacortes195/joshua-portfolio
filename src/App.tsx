import { useEffect, useState } from 'react'
import Header from './components/Header'
import Hero from './components/Hero'
import Projects from './components/Projects'
import Experience from './components/Experience'
import Education from './components/Education'
import Footer from './components/Footer'
import CvCursor from './components/CvCursor'
import { gsap, ScrollTrigger, useGSAP, reducedMotion } from './lib/motion'
import { startSmoothScroll, scrollToSection } from './lib/scroll'
import { shouldEnter } from './lib/entrance'

export default function App() {
  // the fly in plays on the first visit of a session, worked out once
  const [flyIn] = useState(shouldEnter)

  // smooth scrolling for the whole page
  useEffect(() => startSmoothScroll(), [])

  // a shared link like /#projects opens at that section
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) scrollToSection(id, true)
  }, [])

  // anything marked data-reveal un-blurs into place when scrolled to
  useGSAP(() => {
    if (reducedMotion()) return
    gsap.set('[data-reveal]', { opacity: 0, y: 12, filter: 'blur(4px)' })
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 90%',
      once: true,
      onEnter: els =>
        gsap.to(els, {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          duration: 0.5,
          ease: 'power3.out',
          stagger: 0.06,
          clearProps: 'opacity,filter,transform',
        }),
    })
  })

  return (
    <>
      {/* lets keyboard users jump past the menu */}
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <Header />

      {/* every section of the page, top to bottom */}
      <main id="main-content" tabIndex={-1}>
        <Hero flyIn={flyIn} />
        <Experience />
        <Education />
        <Projects />
      </main>

      <Footer />

      {/* custom cursor on desktop, tap detection boxes on phones */}
      <CvCursor />
    </>
  )
}
