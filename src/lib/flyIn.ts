import type { Project } from '../data/projects'
import { basis, bright, clamp, DUST, FLASH, layout, spot, TAN_HALF, type Spot } from './sky'
import { runEntrance } from './entrance'

// how long the flight takes, in ms
const MS = 2300
// where the camera starts and stops, in sky units from the middle of the star map
const FAR = 3100
const STOP = 240
// the links across the top take up this much, in px
const LINKS = 64
// the cover flow's perspective, same number as .flow-stage in the css
const DEPTH = 1100

// how far along something is between two moments, 0 before and 1 after
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from), 0, 1)
const smooth = (x: number) => x * x * (3 - 2 * x)
// fast at first, then a long slow down, like easing off the throttle
const brake = (x: number) => 1 - Math.pow(1 - x, 2.6)

// the map's dust three times over, each copy turned a different way, so there's plenty to fly through
const SPECKS = [...DUST, ...DUST.map(d => ({ ...d, x: d.z, y: -d.x, z: d.y })), ...DUST.map(d => ({ ...d, x: -d.y, y: d.z, z: -d.x }))]

// a soft round glow, drawn once and stamped for every project star
function glow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgb(255 255 255 / 1)')
  g.addColorStop(0.07, 'rgb(238 244 255 / 0.95)')
  g.addColorStop(0.2, 'rgb(143 182 255 / 0.36)')
  g.addColorStop(0.5, 'rgb(74 141 255 / 0.09)')
  g.addColorStop(1, 'rgb(74 141 255 / 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return c
}

// flies through the star map and lands in the hero: the project stars open up into the cover flow's cards
export function flyIn(hero: HTMLElement, projects: Project[], groups: { id: string; label: string }[]) {
  const flow = hero.querySelector<HTMLElement>('.hero-flow')
  const stage = hero.querySelector<HTMLElement>('.flow-stage')
  const text = hero.querySelector<HTMLElement>('h1')?.parentElement
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  // nothing to fly into, or the browser came back halfway down the page
  if (!flow || !stage || !text || !ctx || window.scrollY > 10) return () => {}

  const scene = layout(projects, groups)
  const stamp = glow()
  // the sky sits behind the words and the cards, and nothing can click or read it
  canvas.className = 'fly-sky'
  canvas.setAttribute('aria-hidden', 'true')
  hero.prepend(canvas)
  hero.classList.add('is-flying')

  // where each speck and star was last frame, for the streaks and for stars that slip behind the camera
  const before = new Map<object, Spot>()
  const cards = new Map<string, HTMLElement>()

  function draw(t: number) {
    const w = hero.clientWidth
    const h = Math.min(hero.clientHeight, window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.height = `${h}px`
    }
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx!.clearRect(0, 0, w, h)

    // the camera dives into the map, turning a little as it slows
    const s = brake(t)
    const b = basis({ yaw: 0.95 - 0.55 * s, pitch: 0.3 - 0.22 * s, dist: FAR + (STOP - FAR) * s })
    const focal = Math.max(w, h) / 2.4 / TAN_HALF
    const fade = 1 - smooth(part(t, 0.62, 1))

    // the headline, pitch and top links. the sky keeps clear of them so they read right away:
    // 0 on the words, up to 1 a little way off
    const top = hero.getBoundingClientRect()
    const box = text!.getBoundingClientRect()
    const words = { left: box.left - top.left, right: box.right - top.left, top: box.top - top.top, bottom: box.bottom - top.top }
    const clear = (x: number, y: number, room = 60) => {
      const out = Math.max(words.left - x, x - words.right, words.top - y, y - words.bottom)
      return smooth(clamp(Math.min(out, y - LINKS) / room, 0, 1))
    }

    // the dust, each speck stretched along the way it moved
    ctx!.strokeStyle = FLASH
    ctx!.lineCap = 'round'
    for (const d of SPECKS) {
      const at = spot(d, b, focal, w, h)
      const was = before.get(d)
      before.set(d, at)
      if (!at.front) continue
      const near = was?.front ? was : at
      ctx!.globalAlpha = Math.min(1, d.opacity * 2.2 * bright(at.z)) * fade * (0.2 + 0.8 * clear(at.sx, at.sy, 30))
      ctx!.lineWidth = Math.min(2.4, d.size * clamp(1900 / at.z, 0.9, 2.8))
      ctx!.beginPath()
      ctx!.moveTo(near.sx, near.sy)
      ctx!.lineTo(at.sx + 0.01, at.sy)
      ctx!.stroke()
    }

    // where every project star is right now, one that slips past the camera keeps its last spot
    const spots = new Map<string, Spot>()
    for (const star of scene.stars) {
      const at = spot(star.p, b, focal, w, h)
      const was = before.get(star)
      spots.set(star.project.id, at.front || !was ? at : { ...was, front: false })
      if (at.front) before.set(star, at)
    }

    // the constellation lines, gone by the time the stars open
    ctx!.strokeStyle = '#8FB6FF'
    ctx!.lineWidth = 1
    ctx!.globalAlpha = 0.34 * (1 - smooth(part(t, 0.2, 0.5)))
    ctx!.beginPath()
    for (const l of scene.links) {
      const from = spots.get(l.a.project.id)!
      const to = spots.get(l.b.project.id)!
      if (!from.front || !to.front || clear(from.sx, from.sy) + clear(to.sx, to.sy) < 1.5) continue
      ctx!.moveTo(from.sx, from.sy)
      ctx!.lineTo(to.sx, to.sy)
    }
    ctx!.stroke()

    // the cards that are showing, found fresh each frame since the flow can turn or resize
    const home = stage!.getBoundingClientRect()
    const mid = { x: home.left - top.left + home.width / 2, y: home.top - top.top + home.height / 2 }
    ctx!.font = "500 12px 'JetBrains Mono', ui-monospace, monospace"
    ctx!.textAlign = 'center'
    cards.clear()
    stage!.querySelectorAll<HTMLElement>('.flow-card').forEach(el => cards.set(el.dataset.project ?? '', el))

    for (const star of scene.stars) {
      const at = spots.get(star.project.id)!
      const card = cards.get(star.project.id)
      let { sx: x, sy: y } = at
      let light = at.front ? Math.max(0.7, bright(at.z)) * fade : 0
      let size = clamp((star.size * 9000) / at.z, 40, 170)
      if (card) {
        // the outside cards leave first and the front one lands last
        const z = Number(card.style.zIndex) || 100
        const start = 0.1 + part(z, 70, 100) * 0.24
        const u = part(t, start, start + 0.62)
        const go = smooth(1 - Math.pow(1 - u, 1.7))
        // a star near the edge or behind us still starts from somewhere you can see
        x = clamp(x, -w * 0.05, w * 1.05)
        y = clamp(y, -h * 0.05, h * 1.05)
        x += (mid.x - x) * go
        y += (mid.y - y) * go
        // grows the way things do when you fly at them
        const grown = 1 / (1 + 26 * Math.pow(1 - go, 2.2))
        const open = smooth(part(u, 0.12, 0.42))
        card.style.setProperty('--fly-x', `${(x - mid.x).toFixed(2)}px`)
        card.style.setProperty('--fly-y', `${(y - mid.y).toFixed(2)}px`)
        card.style.setProperty('--fly-k', grown.toFixed(4))
        const turn = (1 - go) * (x < mid.x ? -0.85 : 0.85)
        card.style.setProperty('--fly-turn', `${turn.toFixed(4)}rad`)
        // the star's light opens up with its card, then lets go of it
        light = (u > 0 ? 1 : at.front ? Math.max(0.7, bright(at.z)) : 0) * (1 - smooth(part(u, 0.2, 0.55)))
        size = Math.max(size, 620 * grown)
        // the card's own slot is off to the side and turned, so this works out where it really shows up
        const slot = /translateX\((-?[\d.]+)px\) translateZ\((-?[\d.]+)px/.exec(card.style.transform)
        const sx = Number(slot?.[1] ?? 0) * grown
        const sz = Number(slot?.[2] ?? 0) * grown
        const near = DEPTH / (DEPTH - (sz * Math.cos(turn) - sx * Math.sin(turn)))
        x = mid.x + (x - mid.x + sx * Math.cos(turn) + sz * Math.sin(turn)) * near
        y = mid.y + (y - mid.y) * near
        card.style.setProperty('--fly-in', (open * Math.max(clear(x, y), part(u, 0.6, 0.8))).toFixed(3))
      }
      if (light <= 0.01) continue
      ctx!.globalAlpha = light * clear(x, y)
      ctx!.drawImage(stamp, x - size / 2, y - size / 2, size, size)
      // its name, the way the map writes it, unless it would land on the words
      const named = (1 - smooth(part(t, 0.3, 0.42))) * smooth(part(t, 0.02, 0.1))
      const half = star.project.title.length * 3.7
      const fits = clear(x - half, y) * clear(x + half, y) * (x > half + 8 && x < w - half - 8 ? 1 : 0)
      if (named * fits <= 0.01 || !at.front) continue
      ctx!.globalAlpha = named * fits * Math.max(0.55, bright(at.z))
      ctx!.fillStyle = '#EEF2F8'
      ctx!.fillText(star.project.title, x, y + 24)
    }
    ctx!.globalAlpha = 1

    // the words settle to full size early on, well before the cards land, so nothing moves under anyone reading
    hero.style.setProperty('--fly-near', (1 - 0.035 * Math.pow(1 - part(t, 0, 0.45), 3)).toFixed(4))
    // the glass closes in around the cards
    const shut = smooth(part(t, 0.6, 0.96))
    hero.style.setProperty('--fly-glass', shut.toFixed(3))
    hero.style.setProperty('--fly-room', `${(-(1 - shut) * Math.max(w, h)).toFixed(1)}px`)
  }

  // everything back to how the page has it
  function clean() {
    canvas.remove()
    hero.classList.remove('is-flying')
    for (const name of ['--fly-near', '--fly-glass', '--fly-room']) hero.style.removeProperty(name)
    hero.querySelectorAll<HTMLElement>('.flow-card').forEach(el => {
      for (const name of ['--fly-x', '--fly-y', '--fly-k', '--fly-turn', '--fly-in']) el.style.removeProperty(name)
    })
  }

  // the first frame is drawn before the page paints, so the cards never show in place and then jump
  try {
    draw(0)
  } catch {
    clean()
    return () => {}
  }
  return runEntrance(MS, draw, clean)
}
