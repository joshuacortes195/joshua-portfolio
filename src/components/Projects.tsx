import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboard, type MouseEvent as ReactMouse, type PointerEvent as ReactPointer } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { projects, type Project } from '../data/projects'
import { site } from '../data/site'
import { finePointer, reducedMotion } from '../lib/motion'
import { fetchGithubProjects } from '../lib/github'
import { safeLink } from '../lib/links'
import { useModal } from '../lib/modal'
import ProjectDetail from './ProjectDetail'
import StatLine from './StatLine'
import StarOdometer, { type OdometerHandle } from './StarOdometer'
import { FocusStage, GlidePill } from '../ui'

// the filter that shows every project
const ALL = 'all'
// the group for repos pulled from github that have no category
const GITHUB = 'github'

// a steady random number generator, so the same project always lands in the same spot
function seeded(text: string) {
  let seed = 0
  for (const ch of text) seed = (seed * 33 + ch.charCodeAt(0)) >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// a point in the sky, in sky units
type P = { x: number; y: number; z: number }
// where the camera is turned to, and how far it sits from the middle of the sky
type Cam = { yaw: number; pitch: number; dist: number }
// one star: its project, where it sits in the sky, its size and its constellation
type Star = { project: Project; p: P; size: number; group: string }
// one constellation: its name, its middle, and the star its name sits above
type Cluster = { id: string; label: string; centre: P; anchor: Star }
// a line joining two stars of the same constellation
type Link = { a: Star; b: Star; group: string }
// everything on the sky, rebuilt whenever the projects change
type Scene = { stars: Star[]; clusters: Cluster[]; links: Link[] }

// the sky is a ball this big, the constellation middles sit on its surface
const SKY_R = 1000
// how far a constellation's stars spread out from its middle
const CLUSTER_R = 330
// the dust fills a ball this big, with this many specks
const DUST_R = 1400
const DUST_COUNT = 340
// the readout reads the sky point the view looks at, on a ball this big
const LOOK_R = 1000
// anything closer than this to the camera is behind it and hidden
const NEAR = 60
// the same blue as the flash color in the css, the dust is drawn on a canvas so it can't read css
const FLASH = '#CFE0FF'
// half the field of view, the window height over this sets how big the sky looks
const TAN_HALF = Math.tan((25 * Math.PI) / 180)
// zoom limits, in sky units from the middle of the sky, the min is close enough that one constellation can fill the window
const DIST_MIN = 1000
const DIST_START = 1750
const DIST_MAX = 3800
// the camera can't tip past this pitch, so the sky never flips over
const PITCH_MAX = 1.36
// radians the sky turns for each pixel dragged
const DRAG_TURN = 0.0027
// how fast the inertia after a drag or key slows down, per second
const FRICTION = 3
// how hard an arrow key pushes, in radians per second, and how far it moves for people who ask for less motion
const KEY_KICK = 0.8
const KEY_STEP = 0.12
// radians the sky turns for each unit of sideways wheel scroll
const WHEEL_TURN = 0.0017
// how fast the zoom eases toward where the wheel or keys set it
const ZOOM_RATE = 8
// how long a fly to a constellation or star takes, in ms
const FLY_MS = 900
// how far back from a constellation the camera sits when it flies there
const FLY_GAP = 900
// how far in from the window edge an edge pill sits, in px
const PILL_INSET = 10
// arrow keys and the way each one turns the sky, yaw first then pitch
const TURN_KEYS: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
// a box on the map window, its middle and its size, for the edge pills
type Box = { x: number; y: number; w: number; h: number }
// true when two boxes sit closer than the gap, the pills use it for each other and for the stars
const overlaps = (a: Box, b: Box, gap: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap

// keeps a number between a low and a high
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
// turns any angle into one between minus pi and pi, so turns go the short way round
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// how bright something is at a depth, the near ones are full strength and the far ones fade
const bright = (z: number) => clamp(1.3 - (z - 800) / 1800, 0.22, 1)
// how big a star or speck is drawn at a depth, far ones shrink
const grow = (z: number) => clamp(1800 / z, 0.5, 1.5)

// spreads the constellation middles over the ball with a golden spiral, so any number of them lands evenly
function ballPoint(i: number, n: number, radius: number): P {
  const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n
  const r = Math.sqrt(1 - y * y)
  const a = i * 2.39996
  return { x: Math.cos(a) * r * radius, y: y * radius, z: Math.sin(a) * r * radius }
}

// works out the whole sky from the list of projects, so a new project just shows up in its category's constellation
function layout(list: Project[], groups: { id: string; label: string }[]): Scene {
  const used = groups.filter(g => list.some(p => (p.category ?? GITHUB) === g.id))
  const count = Math.max(used.length, 1)
  const stars: Star[] = []
  const clusters: Cluster[] = []
  const links: Link[] = []

  used.forEach((g, gi) => {
    const members = list.filter(p => (p.category ?? GITHUB) === g.id)
    const rand = seeded(g.id)
    // the middle of this constellation on the ball, nudged a little so the sky doesn't look too neat
    const base = ballPoint(gi, count, SKY_R)
    const centre = { x: base.x + (rand() - 0.5) * 90, y: base.y + (rand() - 0.5) * 90, z: base.z + (rand() - 0.5) * 90 }
    const turn = rand() * Math.PI * 2
    const own: Star[] = members.map((project, j) => {
      // spirals out from the middle one golden angle at a time, and each star gets a random depth so the cluster has some depth
      const r = members.length === 1 ? 0 : Math.sqrt((j + 0.6) / members.length)
      const a = turn + j * 2.39996
      const p = {
        x: centre.x + Math.cos(a) * r * CLUSTER_R + (rand() - 0.5) * 40,
        y: centre.y + Math.sin(a) * r * CLUSTER_R + (rand() - 0.5) * 40,
        z: centre.z + (rand() - 0.5) * CLUSTER_R * 1.2,
      }
      // projects with numbers and a clip shine a bit brighter
      const size = 8 + (project.stat ? 3 : 0) + (project.media?.kind === 'video' ? 2 : 0)
      return { project, p, size, group: g.id }
    })
    // joins the stars left to right so each constellation reads as one shape
    const sorted = [...own].sort((a, b) => a.p.x - b.p.x)
    sorted.slice(1).forEach((s, i) => links.push({ a: sorted[i], b: s, group: g.id }))
    // the name sits above the highest star, so it reads as that constellation's label
    const top = own.reduce((t, s) => (s.p.y < t.p.y ? s : t), own[0])
    clusters.push({ id: g.id, label: g.label, centre, anchor: top })
    stars.push(...own)
  })

  return { stars, clusters, links }
}

// the faint specks filling the whole sky, always in the same places
const DUST = (() => {
  const rand = seeded('dust')
  return Array.from({ length: DUST_COUNT }, () => {
    // picks a spot inside the ball, retrying until it lands inside
    let x: number
    let y: number
    let z: number
    do {
      x = rand() * 2 - 1
      y = rand() * 2 - 1
      z = rand() * 2 - 1
    } while (x * x + y * y + z * z > 1)
    return { x: x * DUST_R, y: y * DUST_R, z: z * DUST_R, size: rand() * 0.8 + 0.35, opacity: 0.15 + rand() * 0.45 }
  })
})()

// the camera's own axes: where it sits, which way it looks, and which way is right and up
type Basis = { dir: P; eye: P; fwd: P; right: P; up: P }
// turns the yaw, pitch and distance into the camera's axes, the horizon always stays level
function basis(cam: Cam): Basis {
  const cp = Math.cos(cam.pitch)
  // the way from the middle of the sky out to the camera
  const dir = { x: cp * Math.sin(cam.yaw), y: Math.sin(cam.pitch), z: cp * Math.cos(cam.yaw) }
  const eye = { x: dir.x * cam.dist, y: dir.y * cam.dist, z: dir.z * cam.dist }
  // the camera looks back at the middle
  const fwd = { x: -dir.x, y: -dir.y, z: -dir.z }
  // right is forward crossed with straight up, then up is right crossed with forward
  const rl = Math.hypot(fwd.z, fwd.x) || 1
  const right = { x: -fwd.z / rl, y: 0, z: fwd.x / rl }
  const up = { x: right.y * fwd.z - right.z * fwd.y, y: right.z * fwd.x - right.x * fwd.z, z: right.x * fwd.y - right.y * fwd.x }
  return { dir, eye, fwd, right, up }
}

// where a point lands on the window: its depth, its px spot, and whether it's in front of the camera
type Spot = { x: number; y: number; z: number; sx: number; sy: number; front: boolean }
// projects a sky point onto the window with a simple perspective, behind the camera it's not drawn
function spot(p: P, b: Basis, focal: number, w: number, h: number): Spot {
  const vx = p.x - b.eye.x
  const vy = p.y - b.eye.y
  const vz = p.z - b.eye.z
  // how far along the view, how far right and how far up from the middle of the screen
  const z = vx * b.fwd.x + vy * b.fwd.y + vz * b.fwd.z
  const x = vx * b.right.x + vy * b.right.y + vz * b.right.z
  const y = vx * b.up.x + vy * b.up.y + vz * b.up.z
  const front = z > NEAR
  return { x, y, z, front, sx: w / 2 + (front ? (x * focal) / z : 0), sy: h / 2 - (front ? (y * focal) / z : 0) }
}

// the camera angles that face a sky point from the front, a bit back so it reads at a comfy depth
function aimAt(p: P): Cam {
  const len = Math.hypot(p.x, p.y, p.z) || 1
  return {
    yaw: Math.atan2(p.x, p.z),
    pitch: clamp(Math.asin(clamp(p.y / len, -1, 1)), -PITCH_MAX, PITCH_MAX),
    dist: clamp(len + FLY_GAP, DIST_MIN, DIST_MAX),
  }
}

// the state of the sky, kept outside react so a frame never has to wait for a render
type Fly = { from: Cam; to: Cam; t0: number }
type Sky = {
  // where the camera is right now
  cam: Cam
  // inertia speed in radians per second
  vel: { yaw: number; pitch: number }
  // the distance the zoom eases toward
  zoom: number
  // a camera flight in progress, or null
  fly: Fly | null
  // the frame that's waiting to run, zero when the loop is asleep
  raf: number
  last: number
  // the stars and constellations the paint draws
  scene: Scene | null
  // every element the paint touches, by key
  els: Record<string, Element | null>
  // writes the readout, set once the odometer is on the page
  readout: (x: number, y: number, z: number) => void
  // the star the mouse or keyboard is on, its peek card follows it
  hover: string | null
  // every pointer down on the map, for dragging and pinching
  pts: Map<number, { x: number; y: number }>
  // measured name widths, kept so the label check doesn't measure every frame
  widths: Record<string, number>
  // true once the camera has been pointed at the first constellation
  framed: boolean
  // what the current press is doing, and how fast it was moving
  gest: { x: number; y: number; moved: boolean; at: number; vyaw: number; vpitch: number; gap: number; dist: number }
}

// a fresh sky looking at the middle from the front
function createSky(): Sky {
  return {
    cam: { yaw: 0.4, pitch: 0.18, dist: DIST_START },
    vel: { yaw: 0, pitch: 0 },
    zoom: DIST_START,
    fly: null,
    raf: 0,
    last: 0,
    scene: null,
    els: {},
    readout: () => {},
    hover: null,
    pts: new Map(),
    widths: {},
    framed: false,
    gest: { x: 0, y: 0, moved: false, at: 0, vyaw: 0, vpitch: 0, gap: 1, dist: DIST_START },
  }
}

// the width of a name, measured the first time and kept after that
function widthOf(sky: Sky, key: string, el: HTMLElement) {
  if (sky.widths[key] === undefined) sky.widths[key] = el.offsetWidth
  return sky.widths[key]
}

// the projection for the sky as it is now, used by things that need one spot in the middle of the frame
function spotOf(sky: Sky, p: P): { sp: Spot; w: number; h: number } | null {
  const view = sky.els.view as HTMLElement | null | undefined
  if (!view) return null
  const w = view.clientWidth
  const h = view.clientHeight
  return { sp: spot(p, basis(sky.cam), h / 2 / TAN_HALF, w, h), w, h }
}

// faces the first constellation and backs the camera off so the sky ball spills past the window edges
function frameFirst(sky: Sky, centre: P) {
  const view = sky.els.view as HTMLElement | null | undefined
  if (!view || !view.clientHeight) return
  const w = view.clientWidth
  const h = view.clientHeight
  const m = Math.min(w, h)
  const focal = h / 2 / TAN_HALF
  // the sky ball should project to about 1.2 times the smaller side so the whole chart reads at once, a ball of radius R at distance d spans f * R / sqrt(d^2 - R^2)
  const back = (focal * LOOK_R) / (0.6 * m)
  const ball = Math.sqrt(LOOK_R * LOOK_R + back * back)
  // the first constellation keeps fitting inside the smaller side, so on a phone the camera never starts too close
  const len = Math.hypot(centre.x, centre.y, centre.z) || 1
  const fit = len + (CLUSTER_R * focal) / (0.6 * m)
  Object.assign(sky.cam, aimAt(centre))
  sky.cam.dist = sky.zoom = clamp(Math.max(ball, fit), DIST_MIN, DIST_MAX)
  sky.framed = true
}

// asks for one frame of the sky, the loop only runs while something is moving so an idle map costs nothing
function kick(sky: Sky) {
  if (sky.raf) return
  sky.last = performance.now()
  sky.raf = requestAnimationFrame(function frame(now: number) {
    sky.raf = 0
    // time since the last frame, capped so a slow tab doesn't jump
    const dt = clamp((now - sky.last) / 1000, 0, 0.05)
    sky.last = now
    const moving = advance(sky, dt, now)
    paint(sky)
    // keeps going only while the sky still has somewhere to go
    if (moving) sky.raf = requestAnimationFrame(frame)
  })
}

// moves the camera one step: a flight, the inertia after a drag, and the zoom easing. returns true while it still moves
function advance(sky: Sky, dt: number, now: number): boolean {
  const c = sky.cam
  if (sky.fly) {
    // a flight eases out so it slows as it lands
    const { from, to, t0 } = sky.fly
    const p = clamp((now - t0) / FLY_MS, 0, 1)
    const e = 1 - Math.pow(1 - p, 3)
    c.yaw = from.yaw + wrap(to.yaw - from.yaw) * e
    c.pitch = from.pitch + (to.pitch - from.pitch) * e
    c.dist = from.dist + (to.dist - from.dist) * e
    if (p >= 1) sky.fly = null
  } else {
    // a flick keeps turning and slows by friction, nothing turns while a finger or the mouse is down
    if (sky.pts.size === 0) {
      c.yaw += sky.vel.yaw * dt
      c.pitch += sky.vel.pitch * dt
      const k = Math.exp(-FRICTION * dt)
      sky.vel.yaw *= k
      sky.vel.pitch *= k
      if (Math.abs(sky.vel.yaw) < 1e-4) sky.vel.yaw = 0
      if (Math.abs(sky.vel.pitch) < 1e-4) sky.vel.pitch = 0
    }
    // zoom eases toward where the wheel, pinch or keys put it
    c.dist += (sky.zoom - c.dist) * (1 - Math.exp(-ZOOM_RATE * dt))
    if (Math.abs(sky.zoom - c.dist) < 0.5) c.dist = sky.zoom
  }
  // the pitch stops at its limit and the inertia stops with it, the yaw wraps round
  const pitch = clamp(c.pitch, -PITCH_MAX, PITCH_MAX)
  if (pitch !== c.pitch) sky.vel.pitch = 0
  c.pitch = pitch
  c.yaw = wrap(c.yaw)
  c.dist = clamp(c.dist, DIST_MIN, DIST_MAX)
  return sky.fly !== null || sky.pts.size > 0 || sky.vel.yaw !== 0 || sky.vel.pitch !== 0 || sky.zoom !== c.dist
}

// starts a flight to a camera angle, people who ask for less motion jump straight there
function flyTo(sky: Sky, to: Cam) {
  sky.vel = { yaw: 0, pitch: 0 }
  sky.zoom = to.dist
  if (reducedMotion()) {
    sky.fly = null
    Object.assign(sky.cam, to)
  } else {
    sky.fly = { from: { ...sky.cam }, to, t0: performance.now() }
  }
  kick(sky)
}

// sets where the zoom eases to, keys and the wheel use it
function setZoom(sky: Sky, dist: number) {
  sky.fly = null
  sky.zoom = clamp(dist, DIST_MIN, DIST_MAX)
  if (reducedMotion()) sky.cam.dist = sky.zoom
  kick(sky)
}

// a key press nudges the sky, it coasts a little after like a flick
function nudge(sky: Sky, yaw: number, pitch: number) {
  sky.fly = null
  if (reducedMotion()) {
    sky.cam.yaw += yaw * KEY_STEP
    sky.cam.pitch = clamp(sky.cam.pitch + pitch * KEY_STEP, -PITCH_MAX, PITCH_MAX)
  } else {
    sky.vel.yaw += yaw * KEY_KICK
    sky.vel.pitch += pitch * KEY_KICK
  }
  kick(sky)
}

// turns the star to face the camera, unless it's already near the middle of the window
function faceStar(sky: Sky, s: Star) {
  const at = spotOf(sky, s.p)
  if (at && at.sp.front) {
    const { sp, w, h } = at
    if (sp.sx > w * 0.3 && sp.sx < w * 0.7 && sp.sy > h * 0.3 && sp.sy < h * 0.7) return
  }
  flyTo(sky, aimAt(s.p))
}

// draws the whole sky: the dust, the stars, their lines and names, the edge pills, the peek card and the readout
function paint(sky: Sky) {
  const { els, scene } = sky
  const view = els.view as HTMLElement | null | undefined
  if (!view || !scene) return
  const w = view.clientWidth
  const h = view.clientHeight
  const b = basis(sky.cam)
  const focal = h / 2 / TAN_HALF
  const at = (p: P) => spot(p, b, focal, w, h)

  // the dust, drawn as small dots on the canvas
  const canvas = els.dust as HTMLCanvasElement | null | undefined
  if (canvas) {
    // the canvas is sized to the window, sharp on high density screens
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = FLASH
      for (const d of DUST) {
        const s = at(d)
        if (!s.front) continue
        // far specks are smaller and dimmer, and none grow past a pin prick so the project stars stay the focus
        ctx.globalAlpha = d.opacity * bright(s.z)
        ctx.beginPath()
        ctx.arc(s.sx, s.sy, Math.min(1.6, d.size * grow(s.z)), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }

  // every star: hidden when it's behind the camera, otherwise moved, sized and dimmed by its depth
  const spots = new Map<string, Spot>()
  // the stars in front that the labels are checked against, and the constellations with a star on screen
  const shown: { el: HTMLElement; sp: Spot; id: string }[] = []
  const lit = new Set<string>()
  for (const s of scene.stars) {
    const sp = at(s.p)
    spots.set(s.project.id, sp)
    const el = els[`star:${s.project.id}`] as HTMLElement | null | undefined
    if (!el) continue
    // hidden also takes it out of the tab order
    el.hidden = !sp.front
    if (!sp.front) continue
    if (sp.sx >= 0 && sp.sx <= w && sp.sy >= 0 && sp.sy <= h) lit.add(s.group)
    shown.push({ el, sp, id: s.project.id })
    el.style.transform = `translate3d(${sp.sx}px, ${sp.sy}px, 0) translate(-50%, -50%)`
    // nearer stars sit on top of farther ones
    el.style.zIndex = String(Math.round(4000 - sp.z))
    el.style.setProperty('--k', grow(sp.z).toFixed(3))
    el.style.setProperty('--a', bright(sp.z).toFixed(3))
  }

  // the lines joining each constellation, faded by the depth of their two ends
  const svg = els.lines as SVGSVGElement | null | undefined
  if (svg && svg.getAttribute('viewBox') !== `0 0 ${w} ${h}`) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  scene.links.forEach((l, i) => {
    const line = els[`link:${i}`] as SVGLineElement | null | undefined
    if (!line) return
    const a = spots.get(l.a.project.id)
    const c = spots.get(l.b.project.id)
    if (!a || !c || !a.front || !c.front) {
      line.style.opacity = '0'
      return
    }
    line.setAttribute('x1', String(a.sx))
    line.setAttribute('y1', String(a.sy))
    line.setAttribute('x2', String(c.sx))
    line.setAttribute('y2', String(c.sy))
    line.style.opacity = String((bright(a.z) + bright(c.z)) / 2)
  })

  // each constellation's name sits above its top star, hidden when that star is behind the camera
  scene.clusters.forEach(c => {
    const name = els[`name:${c.id}`] as HTMLElement | null | undefined
    const anchor = spots.get(c.anchor.project.id)
    if (!name || !anchor) return
    name.hidden = !anchor.front
    if (!anchor.front) return
    name.style.transform = `translate3d(${anchor.sx}px, ${anchor.sy}px, 0) translate(-50%, calc(-100% - 26px))`
    name.style.setProperty('--a', bright(anchor.z).toFixed(3))
  })

  // the name labels: a name too close to the window edge fades out, and project names come before constellation names
  // a constellation name that would collide nudges up to find a clear spot, and only hides when none is free
  const labels: { el: HTMLElement; box: Box; depth: number; edge: boolean }[] = []
  const gap = w < 640 ? 28 : 34
  const EDGE = 24
  const edgeNear = (sp: Spot) => !sp.front || sp.sx < EDGE || sp.sx > w - EDGE || sp.sy < EDGE || sp.sy > h - EDGE
  for (const { el, sp, id } of shown) {
    const nameEl = el.querySelector<HTMLElement>('b')
    if (!nameEl) continue
    const nw = widthOf(sky, `star:${id}`, nameEl)
    // a name that would run past the right edge flips to the left of its star
    const flip = sp.sx + gap + nw > w - 8
    el.classList.toggle('is-flipped', flip)
    const left = flip ? sp.sx - gap - nw : sp.sx + gap
    labels.push({ el, box: { x: left + nw / 2, y: sp.sy, w: nw, h: 16 }, depth: sp.z, edge: edgeNear(sp) })
  }
  // project names, nearest first, each one keeps its spot
  labels.sort((a, b) => a.depth - b.depth)
  const placedNames: Box[] = []
  for (const l of labels) {
    const quiet = l.edge || placedNames.some(q => overlaps(l.box, q, 2))
    if (!quiet) placedNames.push(l.box)
    l.el.classList.toggle('is-quiet', quiet)
  }
  // constellation names go after, each one tries lifting up in steps of 8px, up to 40px
  for (const c of scene.clusters) {
    const name = els[`name:${c.id}`] as HTMLElement | null | undefined
    const anchor = spots.get(c.anchor.project.id)
    if (!name || !anchor || !anchor.front) continue
    const cw = widthOf(sky, `name:${c.id}`, name)
    const edge = edgeNear(anchor)
    let lift = -1
    for (let up = 0; up <= 40 && lift < 0 && !edge; up += 8) {
      const box: Box = { x: anchor.sx, y: anchor.sy - 33 - up, w: cw, h: 14 }
      if (!placedNames.some(q => overlaps(box, q, 2))) {
        lift = up
        placedNames.push(box)
      }
    }
    name.style.transform = `translate3d(${anchor.sx}px, ${anchor.sy - Math.max(lift, 0)}px, 0) translate(-50%, calc(-100% - 26px))`
    name.classList.toggle('is-quiet', lift < 0)
  }

  // the edge pills: one per constellation that's off screen or behind the camera
  const mapEl = els.map as HTMLElement | null | undefined
  if (mapEl) {
    // everything is measured against the map window, so pills can keep off the readout and the star names
    const mapBox = mapEl.getBoundingClientRect()
    const toBox = (left: number, top: number, right: number, bottom: number): Box => ({
      x: (left + right) / 2 - mapBox.left,
      y: (top + bottom) / 2 - mapBox.top,
      w: right - left,
      h: bottom - top,
    })
    // the readout in the corner is one thing the pills keep off
    // the readout and the hint in the corner are things the pills keep off, the hint only counts until the sky is turned
    const placed: Box[] = []
    const readout = mapEl.querySelector<HTMLElement>('.star-odo')
    if (readout) {
      const r = readout.getBoundingClientRect()
      placed.push(toBox(r.left, r.top, r.right, r.bottom))
    }
    const hint = mapEl.querySelector<HTMLElement>('.star-hint:not(.is-gone)')
    if (hint) {
      // measures just the words, the hint itself is as wide as the window
      const range = document.createRange()
      range.selectNodeContents(hint)
      const r = range.getBoundingClientRect()
      placed.push(toBox(r.left, r.top, r.right, r.bottom))
    }
    // each star that's showing with its name, the pills steer clear of these by a good gap
    const solid: Box[] = []
    view.querySelectorAll<HTMLElement>('.star:not([hidden])').forEach(btn => {
      const name = btn.querySelector('b')
      const a = btn.getBoundingClientRect()
      const bb = name ? name.getBoundingClientRect() : a
      solid.push(toBox(Math.min(a.left, bb.left), Math.min(a.top, bb.top), Math.max(a.right, bb.right), Math.max(a.bottom, bb.bottom)))
    })
    // how bad a spot for a pill is: sitting on another pill is worst, then each star or name it's close to
    const cost = (box: Box) => (placed.some(q => overlaps(box, q, 6)) ? 1000 : 0) + solid.filter(s => overlaps(box, s, 40)).length * 10

    scene.clusters.forEach(c => {
      const pill = els[`pill:${c.id}`] as HTMLElement | null | undefined
      const arrow = els[`arrow:${c.id}`] as HTMLElement | null | undefined
      if (!pill || !arrow) return
      const s = at(c.centre)
      // one of its stars is on screen, so no pill
      if (lit.has(c.id)) {
        pill.hidden = true
        return
      }
      pill.hidden = false
      // the way to turn: from the middle of the window toward the constellation, this also works when it's behind the camera
      const dx = s.x
      const dy = -s.y
      const pw = pill.offsetWidth
      const ph = pill.offsetHeight
      // how far in from the edge the pill sits
      const insetX = pw / 2 + PILL_INSET
      const insetY = ph / 2 + PILL_INSET
      // walks from the middle toward the constellation until the pill would hit the inset edge
      const tx = dx ? Math.max(0, w / 2 - insetX) / Math.abs(dx) : Infinity
      const ty = dy ? Math.max(0, h / 2 - insetY) / Math.abs(dy) : Infinity
      const t = Math.min(tx, ty)
      const start: Box = { x: w / 2 + dx * t, y: h / 2 + dy * t, w: pw, h: ph }
      // on the left or right edge the pill can only slide up and down, on the top or bottom it slides across
      const sideways = tx < ty
      const lo = sideways ? insetY : insetX
      const hi = sideways ? h - insetY : w - insetX
      // tries spots along the edge and keeps the one with the fewest things under it, the first spot wins a tie
      let best = start
      let bestCost = cost(start)
      for (let p = lo; p <= hi && bestCost > 0; p += 12) {
        const cand: Box = sideways ? { ...start, y: p } : { ...start, x: p }
        const cc = cost(cand)
        if (cc < bestCost) {
          best = cand
          bestCost = cc
        }
      }
      placed.push(best)
      // moves the pill to its edge spot, transform only so it stays cheap
      pill.style.transform = `translate3d(${best.x}px, ${best.y}px, 0) translate(-50%, -50%)`
      // turns the arrow to face the constellation
      arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`
    })
  }

  // the card next to the hovered star follows it, and hides when the star is behind the camera
  const peek = els.peek as HTMLElement | null | undefined
  if (peek) {
    const hs = sky.hover ? spots.get(sky.hover) : undefined
    if (!hs || !hs.front) {
      peek.hidden = true
    } else {
      peek.hidden = false
      // flips to the other side near the right edge, and above the star near the bottom
      const flipX = hs.sx > w * 0.66
      const flipY = hs.sy > h * 0.58
      peek.style.transform = `translate3d(${hs.sx}px, ${hs.sy}px, 0) translate(${flipX ? 'calc(-100% - 26px)' : '26px'}, ${flipY ? 'calc(-100% - 18px)' : '18px'})`
    }
  }

  // the readout shows the sky point the camera looks at, on the near side of the ball
  sky.readout(b.dir.x * LOOK_R, b.dir.y * LOOK_R, b.dir.z * LOOK_R)
}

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

// the small card that pops up next to a star while the mouse is on it, playing the project's clip
// the paint moves it to the star, so it only needs the ref
function Peek({ star, peek }: { star: Star; peek: (el: HTMLDivElement | null) => void }) {
  return (
    <div ref={peek} className="star-peek" aria-hidden="true">
      <div className="star-peek-screen">
        <Footage project={star.project} play eager />
        <span className="bay-scan" />
      </div>
      <p className="mt-2 px-1 font-semibold leading-tight">{star.project.title}</p>
      <p className="mt-1 px-1 pb-1 text-sm leading-snug text-card-mute">{star.project.description}</p>
    </div>
  )
}

type FocusProps = {
  project: Project
  index: number
  // where on the screen the star was, the card grows out of that spot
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

  // the card grows out of the star that was clicked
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
    {/* the dark sheet over the page, clicking it goes back to the map */}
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

// projects as a 3d star chart: every project is a star, grouped into a constellation per category, and you turn the sky to look around
export default function Projects() {
  // the sky state, the camera and the element refs live in a ref so the frames never wait on a render
  const skyRef = useRef<Sky>(createSky())
  // the odometer, the paint pushes the look point into it
  const odo = useRef<OdometerHandle>(null)
  // the hand-written projects, plus any repos tagged on github
  const [list, setList] = useState(projects)
  // the category picked in the filter row, or all of them
  const [filter, setFilter] = useState(ALL)
  // the star the mouse or keyboard is on, its clip plays in the little card
  const [hover, setHover] = useState<string | null>(null)
  // the project pulled up big, and the spot on screen it grew from
  const [focus, setFocus] = useState<{ id: string; x: number; y: number } | null>(null)
  // the project whose full write-up is open
  const [reading, setReading] = useState<Project | null>(null)
  // where the read more button was, the write-up grows out of that spot
  const [readFrom, setReadFrom] = useState<{ x: number; y: number } | null>(null)
  // the filter row, the glide pill measures its tabs from here
  const filterRow = useRef<HTMLDivElement>(null)
  // the star that opened things, focus goes back to it on close
  const opener = useRef<HTMLButtonElement | null>(null)
  // how big the map window is, wider screens get the longer hint
  const [size, setSize] = useState({ w: 1200, h: 675 })
  const wide = size.w >= 640
  // true once the sky has been turned, the hint fades out then so it doesn't sit on the stars
  const [looked, setLooked] = useState(false)

  // categories in the order set in the dashboard, plus one for github repos with no category
  const groups = useMemo(
    () => [...(site.projects.categories ?? []).filter(c => c.label.trim() !== ''), { id: GITHUB, label: 'GitHub' }],
    [],
  )
  const counted = groups.map(g => ({ ...g, count: list.filter(p => (p.category ?? GITHUB) === g.id).length })).filter(g => g.count > 0)
  const label = (id?: string) => groups.find(g => g.id === (id ?? GITHUB))?.label ?? 'GitHub'
  // the whole sky from the projects, rebuilt only when the list changes
  const scene = useMemo(() => layout(list, groups), [list, groups])
  const { stars, clusters, links } = scene
  const hovered = stars.find(s => s.project.id === hover)
  const focused = focus ? list.find(p => p.id === focus.id) : undefined

  // adds the tagged github repos to the map, the page works fine without them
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

  // hands the odometer to the sky, the paint writes the look point through it
  useLayoutEffect(() => {
    const sky = skyRef.current
    sky.readout = (x, y, z) => odo.current?.set(x, y, z)
  }, [])

  // a new set of stars hands the sky its scene and asks for a frame
  useLayoutEffect(() => {
    const sky = skyRef.current
    sky.scene = { stars, clusters, links }
    // the first time the sky has its stars, the camera opens on the first constellation
    if (!sky.framed && clusters[0]) frameFirst(sky, clusters[0].centre)
    kick(sky)
  }, [stars, clusters, links])

  // a new hover or filter asks for a frame, so the peek card and the dimmed stars repaint
  useEffect(() => {
    const sky = skyRef.current
    sky.hover = hover
    kick(sky)
  }, [hover, filter])

  // watches the map's size so the sky, the pills and the readout always fit the window
  useEffect(() => {
    const sky = skyRef.current
    const el = sky.els.map as HTMLElement | null | undefined
    if (!el) return
    const watcher = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
      // the name font can change with the window, so the widths get measured again
      sky.widths = {}
      kick(sky)
    })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  // the wheel, the pointer drag and the pinch: listened to on the window so a drag that leaves the map keeps going
  useEffect(() => {
    const sky = skyRef.current
    const el = sky.els.view as HTMLElement | null | undefined
    if (!el) return
    // a ctrl plus wheel zooms (a trackpad pinch sends it too), a sideways swipe turns the sky, and a plain up and down wheel is left alone so the page scrolls under the map
    const onWheel = (e: WheelEvent) => {
      // some browsers send lines instead of pixels, so scale those up
      const k = e.deltaMode === 1 ? 16 : 1
      if (e.ctrlKey) {
        // stops the browser from zooming the whole page
        e.preventDefault()
        setZoom(sky, sky.zoom * Math.exp(e.deltaY * k * 0.0016))
        return
      }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        sky.fly = null
        sky.vel = { yaw: 0, pitch: 0 }
        sky.cam.yaw -= e.deltaX * k * WHEEL_TURN
        setLooked(true)
        kick(sky)
      }
    }
    // a finger or mouse moving: one pointer turns the sky, two pointers pinch the zoom
    const onMove = (e: PointerEvent) => {
      // a mouse with no button held has let go somewhere we didn't hear about, so the drag ends
      if (e.pointerType === 'mouse' && e.buttons === 0) return onUp(e)
      const prev = sky.pts.get(e.pointerId)
      if (!prev) return
      sky.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (sky.pts.size >= 2) {
        // the gap between the two fingers sets the zoom against where the pinch began
        const [a, b] = [...sky.pts.values()]
        const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
        sky.fly = null
        sky.zoom = sky.cam.dist = clamp(sky.gest.dist * (sky.gest.gap / gap), DIST_MIN, DIST_MAX)
        sky.gest.moved = true
        kick(sky)
        return
      }
      // dragging right turns the sky right, dragging down tips it toward you
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      const now = performance.now()
      const secs = Math.max(now - sky.gest.at, 1) / 1000
      sky.fly = null
      sky.cam.yaw -= dx * DRAG_TURN
      sky.cam.pitch = clamp(sky.cam.pitch + dy * DRAG_TURN, -PITCH_MAX, PITCH_MAX)
      // remembers how fast the pointer was moving, so a flick keeps going on release
      sky.gest.vyaw = (-dx * DRAG_TURN) / secs * 0.5 + sky.gest.vyaw * 0.5
      sky.gest.vpitch = (dy * DRAG_TURN) / secs * 0.5 + sky.gest.vpitch * 0.5
      sky.gest.at = now
      if (Math.hypot(e.clientX - sky.gest.x, e.clientY - sky.gest.y) > 5) sky.gest.moved = true
      setLooked(true)
      kick(sky)
    }
    // a lifted finger or mouse: the last flick carries on for a moment, unless it had stopped before letting go
    const onUp = (e: PointerEvent) => {
      if (!sky.pts.delete(e.pointerId)) return
      if (sky.pts.size === 0) {
        const quiet = reducedMotion() || performance.now() - sky.gest.at > 90
        sky.vel = quiet ? { yaw: 0, pitch: 0 } : { yaw: clamp(sky.gest.vyaw, -8, 8), pitch: clamp(sky.gest.vpitch, -8, 8) }
        kick(sky)
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      cancelAnimationFrame(sky.raf)
      sky.raf = 0
    }
  }, [])

  // a press on the map starts a drag, or the second finger starts a pinch
  function grab(e: ReactPointer<HTMLDivElement>) {
    const sky = skyRef.current
    if (e.button !== 0) return
    // a new press stops any flight or coast, the hand takes over
    sky.fly = null
    sky.vel = { yaw: 0, pitch: 0 }
    sky.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (sky.pts.size === 1) sky.gest = { x: e.clientX, y: e.clientY, moved: false, at: performance.now(), vyaw: 0, vpitch: 0, gap: 1, dist: sky.cam.dist }
    // a second finger remembers the spread and the zoom it started from, and turns off the coast
    if (sky.pts.size === 2) {
      const [a, b] = [...sky.pts.values()]
      sky.gest.gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      sky.gest.dist = sky.cam.dist
      sky.gest.vyaw = 0
      sky.gest.vpitch = 0
      sky.gest.moved = true
    }
  }

  // a drag that moved swallows the click at the end of it, so letting go doesn't also open a star
  function letGo(e: ReactMouse) {
    const sky = skyRef.current
    if (sky.gest.moved) {
      e.stopPropagation()
      e.preventDefault()
      sky.gest.moved = false
    }
  }

  // arrow keys turn the sky, plus and minus zoom it
  function keys(e: ReactKeyboard<HTMLDivElement>) {
    const sky = skyRef.current
    // a key press is never a drag, so the next click isn't swallowed
    sky.gest.moved = false
    const turn = TURN_KEYS[e.key]
    if (turn) {
      e.preventDefault()
      setLooked(true)
      nudge(sky, turn[0], turn[1])
      return
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      setZoom(sky, sky.zoom * 0.87)
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      setZoom(sky, sky.zoom / 0.87)
    }
  }

  // pulls a project up big, growing out of its star
  function open(star: Star, button: HTMLButtonElement) {
    const box = button.getBoundingClientRect()
    opener.current = button
    setHover(null)
    setFocus({ id: star.project.id, x: box.left + box.width / 2, y: box.top + box.height / 2 })
  }

  // flies the camera to face a constellation
  function fly(id: string) {
    const c = clusters.find(k => k.id === id)
    if (c) flyTo(skyRef.current, aimAt(c.centre))
  }

  const github = safeLink(site.github)

  return (
    <section id="projects" className="px-4 md:px-8 py-24 md:py-36">
      {/* keeps the projects in the same centered column as the other sections */}
      <div className="mx-auto max-w-[1200px] lg:max-w-none">
        {/* headline with the github button next to it */}
        <div data-reveal className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="eyebrow">{site.projects.eyebrow}</p>
            <h2 className="display section-title mt-3">{site.projects.title}</h2>
          </div>
          {github && (
            <a href={github} target="_blank" rel="noopener noreferrer" data-press className="pill glass" aria-label="My GitHub (opens in new tab)">
              GitHub
            </a>
          )}
        </div>

        {/* filter buttons: picking one lights up that constellation, dims the rest and flies the camera to it */}
        {counted.length > 1 && (
          <div ref={filterRow} data-reveal role="group" aria-label="Highlight projects by category" className="glide-host relative mt-8 flex flex-wrap gap-2">
            {/* the pill that slides to the picked category, the tabs keep only their text color change */}
            <GlidePill hostRef={filterRow} activeKey={filter} className="bg-ink" />
            {[{ id: ALL, label: 'All', count: list.length }, ...counted].map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setFilter(c.id)
                  // picking a category also flies the camera to it
                  if (c.id !== ALL) fly(c.id)
                }}
                aria-pressed={filter === c.id}
                aria-label={`${c.label}, ${c.count} ${c.count === 1 ? 'project' : 'projects'}`}
                className="pill filter-pill"
              >
                {c.label}
                <span className="filter-count">{c.count}</span>
              </button>
            ))}
          </div>
        )}

        {/* the map itself: a window onto the 3d sky, drag it to turn, zoom with ctrl and the wheel or a pinch */}
        <div data-reveal ref={el => { skyRef.current.els['map'] = el }} className="star-map mt-8">
          {/* the window onto the sky, drag it, or tab in and use the arrow keys and plus and minus */}
          <div
            ref={el => { skyRef.current.els['view'] = el }}
            role="region"
            tabIndex={0}
            aria-label="Star map. Drag, or use the arrow keys, to look around"
            className="star-view"
            onKeyDown={keys}
            onPointerDown={grab}
            onClickCapture={letGo}
          >
            {/* faint background specks, drawn on a canvas by the paint */}
            <canvas ref={el => { skyRef.current.els['dust'] = el }} className="star-dust" aria-hidden="true" />

            <div className="star-sky">
              {/* the lines joining each constellation, moved and faded by the paint */}
              <svg ref={el => { skyRef.current.els['lines'] = el }} className="star-lines" aria-hidden="true">
                {links.map((l, i) => (
                  <line
                    key={i}
                    ref={el => { skyRef.current.els[`link:${i}`] = el }}
                    className={filter !== ALL && filter !== l.group ? 'is-dim' : ''}
                  />
                ))}
              </svg>

              {/* each constellation's name, moved above its top star by the paint */}
              {clusters.map(c => (
                <p
                  key={c.id}
                  ref={el => { skyRef.current.els[`name:${c.id}`] = el }}
                  className={`star-group ${filter !== ALL && filter !== c.id ? 'is-dim' : ''}`}
                  aria-hidden="true"
                >
                  {c.label}
                </p>
              ))}

              {/* the stars, one button per project, moved and sized by the paint */}
              <ul aria-label="Projects">
                {stars.map(s => {
                  const dim = filter !== ALL && filter !== s.group
                  return (
                    <li key={s.project.id}>
                      <button
                        type="button"
                        ref={el => { skyRef.current.els[`star:${s.project.id}`] = el }}
                        className={`star ${dim ? 'is-dim' : ''}`}
                        onClick={e => open(s, e.currentTarget)}
                        onPointerEnter={() => finePointer() && setHover(s.project.id)}
                        onPointerLeave={() => setHover(h => (h === s.project.id ? null : h))}
                        onFocus={e => {
                          setHover(s.project.id)
                          // tabbing onto a star turns the sky so it faces you, a mouse click doesn't move anything
                          if (e.currentTarget.matches(':focus-visible')) faceStar(skyRef.current, s)
                        }}
                        onBlur={() => setHover(h => (h === s.project.id ? null : h))}
                        aria-label={`${s.project.title}, ${label(s.project.category)}`}
                        aria-haspopup="dialog"
                      >
                        <span className="star-ring" aria-hidden="true" />
                        <i style={{ width: s.size, height: s.size }} aria-hidden="true" />
                        <b aria-hidden="true">{s.project.title}</b>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>

            {/* the little playing preview next to the star the mouse is on, placed by the paint */}
            {hovered && !focus && <Peek key={hovered.project.id} star={hovered} peek={el => { skyRef.current.els['peek'] = el }} />}
          </div>

          {/* one pill per constellation, hidden while its constellation is on screen, tapping one flies there */}
          {clusters.map(c => (
            <button
              key={c.id}
              ref={el => { skyRef.current.els[`pill:${c.id}`] = el }}
              type="button"
              className="star-pill"
              hidden
              onClick={() => fly(c.id)}
            >
              <span className="star-pill-arrow" aria-hidden="true" ref={el => { skyRef.current.els[`arrow:${c.id}`] = el }}>
                <ArrowRight size={10} strokeWidth={2.2} aria-hidden="true" />
              </span>
              {c.label}
            </button>
          ))}

          <p className={`star-hint ${looked ? 'is-gone' : ''}`} aria-hidden="true">
            {wide ? 'drag to look around, hover a star to watch it' : 'drag to look around, tap a star to pull it up'}
          </p>

          {/* the coordinate readout in the corner, it follows the spot the camera looks at */}
          <StarOdometer ref={odo} />
        </div>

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
