import type { Project } from '../data/projects'

// the star map's sky: where every project sits, the dust around them and the camera math
// the map and the fly in both draw from this, so it's one sky

// the group for repos pulled from github that have no category
export const GITHUB = 'github'

// a steady random number generator, so the same project always lands in the same spot
export function seeded(text: string) {
  let seed = 0
  for (const ch of text) seed = (seed * 33 + ch.charCodeAt(0)) >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// a point in the sky, in sky units
export type P = { x: number; y: number; z: number }
// where the camera is turned to, and how far it sits from the middle of the sky
export type Cam = { yaw: number; pitch: number; dist: number }
// one star: its project, where it sits in the sky, its size and its constellation
export type Star = { project: Project; p: P; size: number; group: string }
// one constellation: its name, its middle, and the star its name sits above
export type Cluster = { id: string; label: string; centre: P; anchor: Star }
// a line joining two stars of the same constellation
export type Link = { a: Star; b: Star; group: string }
// everything on the sky, rebuilt whenever the projects change
export type Scene = { stars: Star[]; clusters: Cluster[]; links: Link[] }

// the sky is a ball this big, the constellation middles sit on its surface
export const SKY_R = 1000
// how far a constellation's stars spread out from its middle
export const CLUSTER_R = 330
// the dust fills a ball this big, with this many specks
export const DUST_R = 1400
export const DUST_COUNT = 340

// anything closer than this to the camera is behind it and hidden
export const NEAR = 60
// the same blue as the flash color in the css, the dust is drawn on a canvas so it can't read css
export const FLASH = '#CFE0FF'

// half the field of view, the window height over this sets how big the sky looks
export const TAN_HALF = Math.tan((25 * Math.PI) / 180)

// keeps a number between a low and a high
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// how bright something is at a depth, the near ones are full strength and the far ones fade. push moves the fade back when the chart opens from further out
export const bright = (z: number, push = 0) => clamp(1.3 - (z - push - 800) / 1800, 0.22, 1)
// how big a star or speck is drawn at a depth, far ones shrink
export const grow = (z: number) => clamp(1800 / z, 0.5, 1.5)

// spreads the constellation middles over the ball with a golden spiral, so any number of them lands evenly
export function ballPoint(i: number, n: number, radius: number): P {
  const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n
  const r = Math.sqrt(1 - y * y)
  const a = i * 2.39996
  return { x: Math.cos(a) * r * radius, y: y * radius, z: Math.sin(a) * r * radius }
}

// works out the whole sky from the list of projects, so a new project just shows up in its category's constellation
export function layout(list: Project[], groups: { id: string; label: string }[]): Scene {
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
    const place = (turn: number, rand: () => number): Star[] => members.map((project, j) => {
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
    // a crowded constellation gets turned until no two of its stars sit on top of each other in the opening view
    let own = place(turn, rand)
    if (members.length > 4 && clusters[0]) {
      const c = clusters[0].centre
      const { right, up } = basis({ yaw: Math.atan2(c.x, c.z), pitch: Math.asin(clamp(c.y / Math.hypot(c.x, c.y, c.z), -1, 1)), dist: SKY_R })
      const flat = (s: Star) => [s.p.x * right.x + s.p.y * right.y + s.p.z * right.z, s.p.x * up.x + s.p.y * up.y + s.p.z * up.z]
      const gap = (all: Star[]) => {
        const on = all.map(flat)
        // names run sideways, so stars need more room above and below each other
        return Math.min(...on.flatMap((a, i) => on.slice(i + 1).map(b => Math.hypot((a[0] - b[0]) * 0.6, a[1] - b[1]))))
      }
      for (let k = 0; k < 60; k++) {
        const tried = place(turn + (k / 60) * Math.PI * 2, seeded(`${g.id}${k}`))
        if (gap(tried) > gap(own)) own = tried
      }
    }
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
export const DUST = (() => {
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
export type Basis = { dir: P; eye: P; fwd: P; right: P; up: P }
// turns the yaw, pitch and distance into the camera's axes, the horizon always stays level
export function basis(cam: Cam): Basis {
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
export type Spot = { x: number; y: number; z: number; sx: number; sy: number; front: boolean }
// projects a sky point onto the window with a simple perspective, behind the camera it's not drawn
export function spot(p: P, b: Basis, focal: number, w: number, h: number): Spot {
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
