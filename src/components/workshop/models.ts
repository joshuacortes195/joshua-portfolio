import * as THREE from 'three'
import { mazePoster, nightSky, woodDark } from './textures'

// a project object in the room: its 3d model, where its name plate floats, and the screen its clip plays on
export type Thing = {
  group: THREE.Group
  // where the name plate sits, in the group's own space
  plate: THREE.Vector3
  // the flat screen that shows the project's picture, if it has one
  screen?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  // little loops that run while the room is on screen, t is seconds
  tick?: (t: number) => void
}

// a plain matte material
export const mat = (color: THREE.ColorRepresentation, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
// a material that glows on its own, for bulbs and lit screens
export const glow = (color: THREE.ColorRepresentation, strength = 1.5) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: strength })

// a box with its bottom middle at the given spot, so things sit on the floor or a shelf easily
export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  b.position.set(x, y + h / 2, z)
  b.castShadow = b.receiveShadow = true
  return b
}

// a cylinder standing up, its bottom at y
export function cyl(rTop: number, rBot: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 20) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), m)
  c.position.set(x, y + h / 2, z)
  c.castShadow = c.receiveShadow = true
  return c
}

// a ball, squashed or stretched by the scale
export function ball(r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m)
  s.position.set(x, y, z)
  s.scale.set(sx, sy, sz)
  s.castShadow = s.receiveShadow = true
  return s
}

// a screen that shows a picture without being darkened by the room light
export function screen(w: number, h: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
  m.material.color.setScalar(0.92)
  return m
}

// a stick between two points, for tripod legs, lamp arms and the mobile strings
export function stick(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const len = a.distanceTo(b)
  const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m)
  s.position.copy(a).add(b).multiplyScalar(0.5)
  s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  s.castShadow = true
  return s
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// ---------- the room's furniture ----------

// the desk against the back wall, wood top and four legs
export function desk() {
  const g = new THREE.Group()
  const wood = mat(0x7a5236, 0.6)
  wood.map = woodDark()
  g.add(box(1.7, 0.05, 0.72, wood, 0, 0.74, 0))
  for (const [x, z] of [[-0.8, -0.32], [0.8, -0.32], [-0.8, 0.32], [0.8, 0.32]]) g.add(box(0.05, 0.74, 0.05, wood, x, 0, z))
  // a drawer box on the right side
  g.add(box(0.45, 0.32, 0.66, wood, 0.55, 0.42, 0))
  g.add(box(0.12, 0.02, 0.02, mat(0xd9b27c, 0.3, 0.8), 0.55, 0.58, 0.34))
  return g
}

// the desk lamp: base, two arms and a shade with a warm bulb, its light is added by the room
export function lamp() {
  const g = new THREE.Group()
  const metal = mat(0x2b2622, 0.4, 0.6)
  g.add(cyl(0.09, 0.1, 0.03, metal))
  g.add(stick(v(0, 0.03, 0), v(0.05, 0.38, -0.04), 0.012, metal))
  g.add(stick(v(0.05, 0.38, -0.04), v(0.22, 0.5, 0.05), 0.012, metal))
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xc28a4a, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }))
  shade.position.set(0.26, 0.47, 0.07)
  shade.rotation.z = 0.5
  shade.castShadow = true
  g.add(shade)
  g.add(ball(0.035, glow(0xffc98a, 6), 0.25, 0.43, 0.07))
  return g
}

// the window on the back wall with the night outside and a sill the bird sits on
export function windowFrame() {
  const g = new THREE.Group()
  const frame = mat(0xe8dcc8, 0.6)
  const view = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), new THREE.MeshBasicMaterial({ map: nightSky(), toneMapped: false }))
  view.position.set(0, 1.75, 0.01)
  g.add(view)
  g.add(box(1.24, 0.07, 0.08, frame, 0, 1.12, 0.03))
  g.add(box(1.24, 0.07, 0.08, frame, 0, 2.32, 0.03))
  g.add(box(0.07, 1.27, 0.08, frame, -0.585, 1.12, 0.03))
  g.add(box(0.07, 1.27, 0.08, frame, 0.585, 1.12, 0.03))
  g.add(box(0.04, 1.2, 0.05, frame, 0, 1.15, 0.03))
  g.add(box(1.2, 0.04, 0.05, frame, 0, 1.73, 0.03))
  // the sill sticking out into the room
  g.add(box(1.4, 0.05, 0.26, frame, 0, 1.08, 0.12))
  return g
}

// a soft warm string of bulbs hanging along the top of the back wall
export function stringLights(width: number) {
  const g = new THREE.Group()
  const wire = mat(0x1a1410, 0.9)
  const bulbs: THREE.Mesh[] = []
  const n = 22
  let prev = v(-width / 2, 0, 0)
  for (let i = 0; i <= n; i++) {
    const x = -width / 2 + (width * i) / n
    // two sags across the wall
    const y = -Math.abs(Math.sin((i / n) * Math.PI * 2)) * 0.22
    const p = v(x, y, 0)
    if (i > 0) g.add(stick(prev, p, 0.004, wire))
    prev = p
    if (i % 2 === 1) {
      const b = ball(0.028, glow(i % 4 === 1 ? 0xffc46b : 0xffe2a8, 4), x, y - 0.04, 0.01)
      b.castShadow = false
      bulbs.push(b)
      g.add(b)
    }
  }
  return {
    group: g,
    // the bulbs breathe a little, each on its own beat
    tick: (t: number) => bulbs.forEach((b, i) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = 3.2 + Math.sin(t * 1.3 + i * 1.7) * 0.9)),
  }
}

// a potted plant: a clay pot and a bunch of leaves fanning out
export function plant(size = 1, seed = 1) {
  const g = new THREE.Group()
  g.add(cyl(0.16 * size, 0.12 * size, 0.28 * size, mat(0xb4643c, 0.9)))
  g.add(cyl(0.15 * size, 0.15 * size, 0.02 * size, mat(0x3a2618, 1), 0, 0.26 * size))
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3f7a45, roughness: 0.7, side: THREE.DoubleSide })
  const leaf2 = new THREE.MeshStandardMaterial({ color: 0x5c9a52, roughness: 0.7, side: THREE.DoubleSide })
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + seed
    const tilt = 0.35 + ((i * 37 + seed * 11) % 10) / 22
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11 * size, 12, 8), i % 2 ? leaf : leaf2)
    l.scale.set(0.45, 1.9, 0.12)
    l.position.set(Math.sin(a) * 0.1 * size, 0.42 * size + (i % 3) * 0.06 * size, Math.cos(a) * 0.1 * size)
    l.rotation.set(Math.cos(a) * tilt, a, Math.sin(a) * tilt)
    l.castShadow = true
    g.add(l)
  }
  return g
}

// the round dog bed and the miniature schnauzer asleep in it, chin on his paws, facing forward along +x
export function schnauzer() {
  const g = new THREE.Group()
  // the bed: a fat oatmeal bolster with a softer cushion inside
  const bolster = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 16, 40), mat(0xcdb894, 1))
  bolster.rotation.x = Math.PI / 2
  bolster.position.y = 0.12
  bolster.castShadow = bolster.receiveShadow = true
  g.add(bolster)
  g.add(cyl(0.4, 0.4, 0.08, mat(0x9c8a70, 1), 0, 0.02))

  // salt and pepper coat with a darker saddle, a light beard, brows and legs
  const coat = mat(0x9a9ca3, 0.95)
  const saddle = mat(0x55575e, 0.95)
  const light = mat(0xe9e6df, 1)
  const dark = mat(0x34353a, 0.9)
  const dog = new THREE.Group()
  dog.position.set(-0.04, 0.1, 0)
  g.add(dog)

  // the body lying flat, breathing moves it
  const body = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 8, 16), coat)
  trunk.rotation.z = Math.PI / 2
  trunk.position.set(-0.02, 0.11, 0)
  trunk.scale.set(1, 1, 1.1)
  trunk.castShadow = true
  body.add(trunk)
  body.add(ball(0.1, saddle, -0.03, 0.17, 0, 2.1, 0.55, 1.05))
  // the back leg tucked in on the near side and the little tail nub
  body.add(ball(0.08, coat, -0.17, 0.08, 0.09, 1.3, 0.9, 0.7))
  body.add(ball(0.025, dark, -0.27, 0.2, 0, 1, 1.8, 1))
  dog.add(body)

  // front legs stretched out, light like a real schnauzer's
  dog.add(ball(0.035, light, 0.25, 0.035, 0.055, 3.2, 0.9, 1))
  dog.add(ball(0.035, light, 0.25, 0.035, -0.055, 3.2, 0.9, 1))

  // the head resting on the paws
  const head = new THREE.Group()
  head.position.set(0.25, 0.12, 0)
  head.add(ball(0.085, coat, 0, 0.03, 0, 1.15, 1, 0.95))
  // the long square muzzle, then the big beard hanging under it
  head.add(ball(0.06, coat, 0.1, 0.0, 0, 1.6, 0.85, 0.85))
  head.add(ball(0.06, light, 0.12, -0.05, 0, 1.55, 0.9, 1.05))
  head.add(ball(0.02, mat(0x0c0c0d, 0.35), 0.2, 0.02, 0))
  // the bushy white brows over closed eyes
  head.add(ball(0.032, light, 0.065, 0.075, 0.035, 1.5, 0.75, 0.8))
  head.add(ball(0.032, light, 0.065, 0.075, -0.035, 1.5, 0.75, 0.8))
  head.add(box(0.028, 0.004, 0.014, dark, 0.07, 0.05, 0.042))
  head.add(box(0.028, 0.004, 0.014, dark, 0.07, 0.05, -0.042))
  // folded v ears, they flick now and then
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 3), saddle)
  const earR = earL.clone()
  earL.position.set(0.0, 0.1, 0.06)
  earR.position.set(0.0, 0.1, -0.06)
  earL.rotation.set(0.6, 0, -1.9)
  earR.rotation.set(-0.6, 0, -1.9)
  earL.scale.z = earR.scale.z = 0.35
  head.add(earL, earR)
  dog.add(head)

  let twitchAt = 4
  let clock = 0
  return {
    group: g,
    tick: (t: number) => {
      clock = t
      // slow sleepy breathing
      const b = Math.sin(t * 1.7) * 0.5 + 0.5
      body.scale.set(1, 1 + b * 0.05, 1 + b * 0.035)
      head.position.y = 0.12 + b * 0.004
      // an ear flicks every few seconds
      if (t > twitchAt) {
        const k = t - twitchAt
        earL.rotation.x = 0.6 + Math.sin(k * 30) * 0.3 * Math.max(0, 1 - k * 3)
        if (k > 0.4) twitchAt = t + 5 + ((t * 7) % 4)
      }
    },
    // a pat makes the ears flick right away
    pat: () => {
      twitchAt = clock
    },
  }
}

// ---------- the project objects ----------

// tinygpt: a monitor on the desk
export function monitor(): Thing {
  const g = new THREE.Group()
  const shell = mat(0x1d1f24, 0.35, 0.4)
  g.add(box(0.22, 0.015, 0.16, shell))
  g.add(box(0.04, 0.2, 0.03, shell, 0, 0.015, -0.03))
  g.add(box(0.68, 0.42, 0.035, shell, 0, 0.2, -0.04))
  const s = screen(0.64, 0.38)
  s.position.set(0, 0.41, -0.021)
  g.add(s)
  return { group: g, plate: v(0, 0.72, 0), screen: s }
}

// resumefit: an open laptop on the desk
export function laptop(): Thing {
  const g = new THREE.Group()
  const alu = mat(0xb9bcc2, 0.35, 0.7)
  g.add(box(0.36, 0.015, 0.25, alu))
  g.add(box(0.3, 0.002, 0.13, mat(0x222428, 0.8), 0, 0.015, -0.03))
  const lid = new THREE.Group()
  lid.position.set(0, 0.015, -0.125)
  lid.rotation.x = -0.25
  lid.add(box(0.36, 0.24, 0.01, alu, 0, 0, 0))
  const s = screen(0.33, 0.21)
  s.position.set(0, 0.12, 0.006)
  lid.add(s)
  g.add(lid)
  return { group: g, plate: v(0, 0.4, 0), screen: s }
}

// event horizon: a framed print of the black hole render above the desk
export function blackHoleFrame(): Thing {
  const g = new THREE.Group()
  const wood = mat(0x3a2418, 0.5)
  g.add(box(0.86, 0.6, 0.04, wood, 0, -0.3, 0))
  g.add(box(0.78, 0.52, 0.01, mat(0xf1e9da, 0.9), 0, -0.26, 0.02))
  const s = screen(0.68, 0.42)
  s.position.set(0, 0, 0.032)
  g.add(s)
  return { group: g, plate: v(0, 0.42, 0.05), screen: s }
}

// stock predictor: a wall-mounted screen with the chart on it
export function wallScreen(): Thing {
  const g = new THREE.Group()
  g.add(box(0.98, 0.6, 0.04, mat(0x15171b, 0.3, 0.5), 0, -0.3, 0))
  const s = screen(0.92, 0.54)
  s.position.set(0, 0, 0.022)
  g.add(s)
  return { group: g, plate: v(0, 0.42, 0.05), screen: s }
}

// wordle: a felt letter board with the colored tiles of a solved game
export function tileBoard(): Thing {
  const g = new THREE.Group()
  g.add(box(0.72, 0.58, 0.03, mat(0x2a211c, 0.9), 0, -0.29, 0))
  const green = mat(0x4f8f53, 0.6)
  const yellow = mat(0xc9a43b, 0.6)
  const gray = mat(0x55524d, 0.7)
  const rows = [
    [gray, yellow, gray, gray, green],
    [yellow, green, gray, yellow, green],
    [green, green, green, green, green],
  ]
  rows.forEach((row, r) =>
    row.forEach((m, c) => {
      const t = box(0.1, 0.1, 0.025, m, -0.24 + c * 0.12, 0.08 - r * 0.15 - 0.05, 0.02)
      g.add(t)
    }),
  )
  return { group: g, plate: v(0, 0.36, 0.05) }
}

// pacman ai: a poster of the maze on the side wall
export function mazeFrame(): Thing {
  const g = new THREE.Group()
  g.add(box(0.56, 0.78, 0.03, mat(0x14161c, 0.6), 0, -0.39, 0))
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.71), new THREE.MeshBasicMaterial({ map: mazePoster(), toneMapped: false }))
  art.material.color.setScalar(0.85)
  art.position.set(0, 0, 0.017)
  g.add(art)
  return { group: g, plate: v(0, 0.5, 0.05) }
}

// gravity sandbox: a planet mobile hanging from the ceiling, slowly turning
export function mobile(): Thing {
  const g = new THREE.Group()
  const wire = mat(0xd9b27c, 0.3, 0.9)
  const arm = new THREE.Group()
  arm.position.y = -0.35
  g.add(stick(v(0, 0, 0), v(0, -0.35, 0), 0.004, wire))
  arm.add(stick(v(-0.42, 0, 0), v(0.42, 0, 0), 0.006, wire))
  arm.add(stick(v(0, 0, -0.32), v(0, 0, 0.32), 0.006, wire))
  const planets: [number, number, number, number, number][] = [
    // x, z, how far down, size, color
    [-0.42, 0, 0.3, 0.1, 0x4a8dff],
    [0.42, 0, 0.42, 0.13, 0xe9b949],
    [0, 0.32, 0.22, 0.07, 0xc8573b],
    [0, -0.32, 0.36, 0.09, 0x7fb0a0],
  ]
  planets.forEach(([x, z, drop, r, color]) => {
    arm.add(stick(v(x, 0, z), v(x, -drop, z), 0.003, wire))
    arm.add(ball(r, new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, emissive: color, emissiveIntensity: 0.12 }), x, -drop - r, z))
  })
  // the gold one has a ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 8, 48), wire)
  ring.position.set(0.42, -0.55, 0)
  ring.rotation.x = 1.2
  arm.add(ring)
  arm.add(ball(0.05, glow(0xfff1c8, 2.5), 0, -0.05, 0))
  g.add(arm)
  return {
    group: g,
    plate: v(0, -0.25, 0),
    tick: t => {
      arm.rotation.y = t * 0.25
      arm.rotation.z = Math.sin(t * 0.6) * 0.04
    },
  }
}

// drone sim: a little quadcopter hovering over the room, props spinning
export function drone(): Thing {
  const g = new THREE.Group()
  const body = new THREE.Group()
  const shell = mat(0x23262d, 0.35, 0.5)
  const accent = mat(0xe9b949, 0.4, 0.3)
  body.add(box(0.2, 0.06, 0.13, shell, 0, -0.03, 0))
  body.add(box(0.08, 0.02, 0.02, accent, 0, 0.0, 0.066))
  const props: THREE.Mesh[] = []
  for (const [x, z] of [[-0.17, -0.12], [0.17, -0.12], [-0.17, 0.12], [0.17, 0.12]]) {
    body.add(stick(v(0, 0, 0), v(x, 0.01, z), 0.009, shell))
    body.add(cyl(0.02, 0.02, 0.03, shell, x, 0, z))
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.003, 0.018), new THREE.MeshStandardMaterial({ color: 0xbfd2ff, transparent: true, opacity: 0.55 }))
    p.position.set(x, 0.035, z)
    props.push(p)
    body.add(p)
  }
  body.add(ball(0.015, glow(0x6bff9a, 4), 0.1, -0.03, 0))
  // the camera under its nose
  body.add(ball(0.025, mat(0x0d0e10, 0.2, 0.6), 0.08, -0.07, 0))
  g.add(body)
  return {
    group: g,
    plate: v(0, 0.22, 0),
    tick: t => {
      body.position.y = Math.sin(t * 1.6) * 0.05
      body.rotation.z = Math.sin(t * 0.8) * 0.05
      body.rotation.x = Math.sin(t * 1.1) * 0.04
      props.forEach((p, i) => (p.rotation.y = t * 40 * (i % 2 ? 1 : -1)))
    },
  }
}

// bird identifier: a little bluebird sitting on the windowsill
export function bird(): Thing {
  const g = new THREE.Group()
  const blue = mat(0x3d6fd1, 0.6)
  const belly = mat(0xd98a4a, 0.7)
  const body = new THREE.Group()
  body.add(ball(0.07, blue, 0, 0.07, 0, 1.25, 0.95, 0.9))
  body.add(ball(0.055, belly, 0.03, 0.055, 0, 1, 0.9, 0.85))
  body.add(ball(0.045, blue, 0.07, 0.14, 0))
  body.add(ball(0.008, mat(0x050505, 0.3), 0.105, 0.155, 0.03))
  body.add(ball(0.008, mat(0x050505, 0.3), 0.105, 0.155, -0.03))
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 8), mat(0xe9b949, 0.5))
  beak.position.set(0.13, 0.14, 0)
  beak.rotation.z = -Math.PI / 2
  body.add(beak)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.01, 0.05), blue)
  tail.position.set(-0.11, 0.09, 0)
  tail.rotation.z = 0.5
  body.add(tail)
  for (const z of [-0.02, 0.02]) body.add(stick(v(0, 0, z), v(0.005, 0.03, z), 0.004, mat(0x6b4a2a, 0.8)))
  g.add(body)
  return {
    group: g,
    plate: v(0, 0.3, 0),
    // a little head tilt now and then, like it's listening
    tick: t => {
      body.rotation.y = Math.sin(t * 0.7) * 0.25
      body.position.y = Math.abs(Math.sin(t * 0.35)) > 0.995 ? 0.01 : 0
    },
  }
}

// book app: the bookshelf, one book glows and sits pulled out a little, a tablet shows the app
export function bookshelf(): Thing {
  const g = new THREE.Group()
  const wood = mat(0x6e4a30, 0.7)
  wood.map = woodDark()
  const w = 1.0
  const h = 1.9
  const d = 0.34
  g.add(box(w, 0.03, d, wood, 0, 0, 0))
  g.add(box(w, 0.03, d, wood, 0, h - 0.03, 0))
  g.add(box(0.03, h, d, wood, -w / 2 + 0.015, 0, 0))
  g.add(box(0.03, h, d, wood, w / 2 - 0.015, 0, 0))
  g.add(box(w, h, 0.02, mat(0x3a2a20, 0.9), 0, 0, -d / 2 + 0.01))
  const shelves = [0.45, 0.9, 1.35]
  shelves.forEach(y => g.add(box(w - 0.04, 0.025, d - 0.02, wood, 0, y, 0)))
  // rows of books in warm colors, different heights and thicknesses
  const colors = [0x7a2e26, 0x2f4a6b, 0xb98b3e, 0x445a3a, 0x8c5a3c, 0x5a3a5e, 0xd1c2a3, 0x2b3a4a]
  let k = 0
  ;[0.03, 0.475, 0.925].forEach((y, row) => {
    let x = -w / 2 + 0.05
    while (x < w / 2 - 0.12) {
      const bw = 0.03 + ((k * 7) % 5) * 0.008
      const bh = 0.26 + ((k * 13) % 6) * 0.025
      if (row === 1 && k % 9 === 4) {
        // a gap with a leaning book
        const lean = box(bw, bh, 0.2, mat(colors[k % colors.length], 0.8), x + 0.05, y, 0)
        lean.rotation.z = -0.35
        g.add(lean)
        x += 0.12
      } else {
        g.add(box(bw, bh, 0.22, mat(colors[k % colors.length], 0.8), x + bw / 2, y, 0.02))
        x += bw + 0.004
      }
      k++
    }
  })
  // the glowing gold book, pulled out toward you
  const gold = box(0.06, 0.34, 0.24, new THREE.MeshStandardMaterial({ color: 0xe9b949, roughness: 0.4, metalness: 0.3, emissive: 0xe9b949, emissiveIntensity: 0.35 }), -0.25, 0.475, 0.09)
  g.add(gold)
  // a tablet leaning on the top shelf showing the app
  const tab = new THREE.Group()
  tab.position.set(0.18, 1.38, 0.02)
  tab.rotation.x = -0.18
  tab.add(box(0.24, 0.34, 0.012, mat(0x1a1b1f, 0.3, 0.4)))
  const s = screen(0.21, 0.3)
  s.position.set(0, 0.17, 0.007)
  tab.add(s)
  g.add(tab)
  // a little plant on top
  const p = plant(0.6, 3)
  p.position.set(-0.28, h, 0)
  g.add(p)
  return { group: g, plate: v(0, h + 0.2, 0.1), screen: s }
}

// asteroids: an arcade cabinet with the game on its screen and a gold marquee
export function arcade(): Thing {
  const g = new THREE.Group()
  const shell = mat(0x1c2233, 0.6)
  const trim = mat(0xe9b949, 0.4, 0.4)
  g.add(box(0.72, 1.0, 0.7, shell, 0, 0, 0))
  g.add(box(0.72, 0.8, 0.48, shell, 0, 1.0, -0.11))
  // the slanted control panel with a stick and two buttons
  const panel = box(0.72, 0.05, 0.3, mat(0x2a3350, 0.5), 0, 0.98, 0.2)
  panel.rotation.x = 0.35
  g.add(panel)
  g.add(cyl(0.012, 0.012, 0.09, mat(0x111111, 0.4), -0.14, 1.02, 0.2))
  g.add(ball(0.03, mat(0xc8372b, 0.4), -0.14, 1.12, 0.2))
  g.add(cyl(0.03, 0.03, 0.02, mat(0xc8372b, 0.4), 0.08, 1.02, 0.18))
  g.add(cyl(0.03, 0.03, 0.02, mat(0x4a8dff, 0.4), 0.18, 1.02, 0.18))
  // the screen sits back at an angle under a hood
  const s = screen(0.56, 0.44)
  s.position.set(0, 1.42, 0.135)
  s.rotation.x = -0.12
  g.add(s)
  // the lit marquee on top
  g.add(box(0.72, 0.18, 0.3, shell, 0, 1.8, -0.05))
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.13), glow(0xe9b949, 2.2))
  marquee.position.set(0, 1.89, 0.101)
  g.add(marquee)
  g.add(box(0.74, 0.02, 0.72, trim, 0, 0.98 - 0.01, 0))
  return { group: g, plate: v(0, 2.15, 0), screen: s }
}

// photography portfolio: a camera on a tripod, its back screen shows the site
export function tripodCamera(): Thing {
  const g = new THREE.Group()
  const leg = mat(0x2a2a2e, 0.4, 0.6)
  const top = v(0, 1.25, 0)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    g.add(stick(top, v(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38), 0.012, leg))
  }
  g.add(cyl(0.03, 0.03, 0.1, leg, 0, 1.22))
  const cam = new THREE.Group()
  cam.position.set(0, 1.4, 0)
  cam.add(box(0.2, 0.13, 0.09, mat(0x18191c, 0.5)))
  cam.add(box(0.06, 0.04, 0.06, mat(0x18191c, 0.5), -0.05, 0.13, 0))
  // the lens points into the room, away from you
  const lens = cyl(0.045, 0.05, 0.12, mat(0x0e0f11, 0.3, 0.5))
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0.065, -0.1)
  cam.add(lens)
  cam.add(ball(0.04, new THREE.MeshStandardMaterial({ color: 0x223355, roughness: 0.05, metalness: 0.9 }), 0, 0.065, -0.162, 1, 1, 0.3))
  const s = screen(0.15, 0.1)
  s.position.set(0, 0.065, 0.046)
  cam.add(s)
  g.add(cam)
  return { group: g, plate: v(0, 1.78, 0), screen: s }
}
