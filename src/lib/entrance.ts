import { reducedMotion } from './motion'

const KEY = 'jc-entered'
// how long a skip takes to run the rest of the entrance, in ms
const RUSH = 160
// anything that means the visitor wants the page now
const SKIPS = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'] as const

// true once per tab session, never with reduced motion, and never for a link that opens a section
export function shouldEnter() {
  try {
    const seen = sessionStorage.getItem(KEY) !== null
    // marked up front, so a refresh halfway through doesn't start it over
    sessionStorage.setItem(KEY, '1')
    return !seen && !reducedMotion() && window.location.hash.length < 2 && document.visibilityState === 'visible'
  } catch {
    // storage blocked, so there's no way to know if it already played
    return false
  }
}

// runs an entrance: draw gets 0 to 1, clean puts everything back. returns a way to stop it early
export function runEntrance(ms: number, draw: (t: number) => void, clean: () => void) {
  let t = 0
  let last = 0
  let raf = 0
  let over = false
  let rush = 0
  // recent frame time, used to spot a machine that can't keep up
  let slow = 16
  let frames = 0

  // takes it all down, only ever once
  function stop() {
    if (over) return
    over = true
    cancelAnimationFrame(raf)
    clearTimeout(limit)
    SKIPS.forEach(name => window.removeEventListener(name, skip, true))
    document.removeEventListener('visibilitychange', stop)
    clean()
  }

  // any input plays the rest in a blink, the input itself still goes to the page
  function skip() {
    if (!rush) rush = (1 - t) / RUSH
  }

  function frame(now: number) {
    // a long frame while the page loads only moves it a little, so nothing jumps
    const gap = last ? now - last : 0
    last = now
    t = Math.min(1, t + Math.min(gap, 50) * (rush || 1 / ms))
    // ends early when the frames stay slow
    slow += (gap - slow) * 0.12
    if (++frames > 12 && slow > 45) skip()
    try {
      draw(t)
    } catch {
      // whatever broke, the page matters more
      t = 1
    }
    if (t >= 1) stop()
    else raf = requestAnimationFrame(frame)
  }

  // the hard limit, in case the frames never come
  const limit = window.setTimeout(stop, ms + 1200)
  SKIPS.forEach(name => window.addEventListener(name, skip, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', stop)
  raf = requestAnimationFrame(frame)
  return stop
}
