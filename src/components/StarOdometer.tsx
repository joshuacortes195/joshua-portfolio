import { useEffect, useImperativeHandle, useState, useRef, type Ref } from 'react'

// what the map can call to show a new spot on the sky, ra in hours and dec in degrees
export type OdometerHandle = { set: (ra: number, dec: number) => void }

// the screen reader text changes at most this often, so it doesn't chatter
const SAY_EVERY = 500

// the odometer in the corner of the star map, each digit is a wheel that rolls to the right number
export default function StarOdometer({ ref }: { ref: Ref<OdometerHandle> }) {
  // each digit wheel's strip, so the strips can be slid to the new numbers
  const strips = useRef<(HTMLSpanElement | null)[]>([])
  // the sign for dec and the hidden text for screen readers
  const sign = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)
  // when the text last changed, the text waiting to show, and its timer
  const [clock] = useState(() => ({ at: 0, next: '', timer: 0 }))

  // one digit wheel: a strip of 0 to 9 that slides up to the digit
  const wheel = (i: number) => (
    <span className="star-odo-wheel">
      <span
        className="star-odo-strip"
        ref={el => {
          strips.current[i] = el
        }}
      >
        {Array.from({ length: 10 }, (_, n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  )

  // stops a waiting text change when the odometer leaves the page
  useEffect(() => () => window.clearTimeout(clock.timer), [clock])

  // the map calls set with a new spot, the wheels roll and the screen reader text follows
  useImperativeHandle(
    ref,
    () => {
      // writes the screen reader text and marks when it happened
      const flush = () => {
        clock.timer = 0
        clock.at = Date.now()
        if (text.current) text.current.textContent = clock.next
      }
      return {
        set(ra, dec) {
          // ra in hours becomes hours, minutes and seconds
          const total = Math.min(86399, Math.max(0, Math.floor(ra * 3600)))
          const h = Math.floor(total / 3600)
          const m = Math.floor((total % 3600) / 60)
          const s = total % 60
          // dec in degrees and arcminutes, north is plus
          const north = dec >= 0
          const abs = Math.min(90, Math.abs(dec))
          const deg = Math.floor(abs)
          const arc = Math.min(59, Math.floor((abs - deg) * 60))
          // ten digits in all, tens then ones for each number
          const digits = [h, m, s, deg, arc].flatMap(n => [Math.floor(n / 10), n % 10])
          // slides each wheel so its strip shows the right digit
          strips.current.forEach((strip, i) => {
            if (strip) strip.style.transform = `translate3d(0, ${-digits[i]}em, 0)`
          })
          if (sign.current) sign.current.textContent = north ? '+' : '-'
          // the text for screen readers, held back so it changes at most every SAY_EVERY ms
          clock.next = `Right ascension ${h} hours ${m} minutes ${s} seconds, declination ${north ? 'plus' : 'minus'} ${deg} degrees ${arc} arcminutes`
          const wait = SAY_EVERY - (Date.now() - clock.at)
          if (wait > 0) {
            if (!clock.timer) clock.timer = window.setTimeout(flush, wait)
          } else {
            flush()
          }
        },
      }
    },
    [clock],
  )

  return (
    <p className="star-odo">
      {/* the visible readout, hidden from screen readers since the text below says the same thing */}
      <span aria-hidden="true" className="star-odo-line">
        <span className="star-odo-label">RA</span>
        {wheel(0)}
        {wheel(1)}
        <span>h</span>
        {wheel(2)}
        {wheel(3)}
        <span>m</span>
        {wheel(4)}
        {wheel(5)}
        <span>s</span>
        <span className="star-odo-label">DEC</span>
        <span ref={sign} className="star-odo-sign">
          +
        </span>
        {wheel(6)}
        {wheel(7)}
        <span>°</span>
        {wheel(8)}
        {wheel(9)}
        <span>′</span>
      </span>
      {/* the same numbers as plain text for screen readers */}
      <span ref={text} className="sr-only" />
    </p>
  )
}
