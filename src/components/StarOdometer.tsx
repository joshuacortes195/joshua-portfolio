import { useImperativeHandle, useRef, useState, useEffect, type Ref } from 'react'

// what the map can call to show a new spot on the sky, x y and z in sky units
export type OdometerHandle = { set: (x: number, y: number, z: number) => void }

// the screen reader text changes at most this often, so it doesn't chatter
const SAY_EVERY = 500
// the names of the three axes, in the order they show
const AXES = ['X', 'Y', 'Z']

// the odometer in the corner of the star map, each digit is a wheel that rolls to the right number
export default function StarOdometer({ ref }: { ref: Ref<OdometerHandle> }) {
  // each digit wheel's strip, four per axis, so the strips can be slid to the new numbers
  const strips = useRef<(HTMLSpanElement | null)[]>([])
  // the plus or minus sign for each axis
  const signs = useRef<(HTMLSpanElement | null)[]>([])
  // the hidden text for screen readers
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

  // one axis: its sign, then four digit wheels
  const axis = (a: number) => (
    <>
      <span
        className="star-odo-sign"
        ref={el => {
          signs.current[a] = el
        }}
      >
        +
      </span>
      {wheel(a * 4)}
      {wheel(a * 4 + 1)}
      {wheel(a * 4 + 2)}
      {wheel(a * 4 + 3)}
    </>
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
        set(x, y, z) {
          const vals = [x, y, z]
          // the number on each axis, rounded and capped so it always fits four digits
          const nums = vals.map(v => Math.min(9999, Math.round(Math.abs(v))))
          // a value that rounds to zero shows a plus, so there's no stray minus
          const negs = vals.map((v, a) => v < 0 && nums[a] > 0)
          nums.forEach((n, a) => {
            // four digits, each one slides its own wheel to the right number
            const digits = String(n).padStart(4, '0')
            for (let d = 0; d < 4; d++) {
              const strip = strips.current[a * 4 + d]
              if (strip) strip.style.transform = `translate3d(0, ${-Number(digits[d])}em, 0)`
            }
            // the real minus sign for negative spots
            const sign = signs.current[a]
            if (sign) sign.textContent = negs[a] ? '−' : '+'
          })
          // the text for screen readers, held back so it changes at most every SAY_EVERY ms
          clock.next = `Sky position, ${AXES.map((name, a) => `${name} ${negs[a] ? 'minus' : 'plus'} ${nums[a]}`).join(', ')}`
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
        X {axis(0)} · Y {axis(1)} · Z {axis(2)}
      </span>
      {/* the same numbers as plain text for screen readers */}
      <span ref={text} className="sr-only" />
    </p>
  )
}
