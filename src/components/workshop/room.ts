import * as THREE from 'three'
import { arcade, bird, blackHoleFrame, bookshelf, box, desk, drone, laptop, lamp, mat, mazeFrame, mobile, monitor, plant, schnauzer, stringLights, tileBoard, tripodCamera, wallScreen, windowFrame, type Thing } from './models'
import { glowDot, rug, woodFloor } from './textures'

// what the room needs to know about each project: its picture and its clip
export type RoomMedia = { poster?: string; video?: string }
// where a name plate lands on the screen this frame, or hidden when it's off to the side
type PlateSpot = { x: number; y: number; on: boolean }

type Events = {
  // the pointer moved onto a project object, or off all of them
  onHover: (id: string | null) => void
  // a project object was clicked, with where on screen it was
  onOpen: (id: string, x: number, y: number) => void
  // every drawn frame, where each name plate should sit
  onFrame: (spots: Record<string, PlateSpot>) => void
}

// each project's object, where it stands in the room and which way it faces
const PLACES: { id: string; make: () => Thing; at: [number, number, number]; turn?: number; scale?: number }[] = [
  { id: 'tinygpt', make: monitor, at: [-1.05, 0.765, -2.2], turn: 0.08 },
  { id: 'resumefit', make: laptop, at: [-0.4, 0.765, -1.92], turn: -0.35 },
  { id: 'event-horizon', make: blackHoleFrame, at: [-1.0, 2.38, -2.48] },
  { id: 'stock-predictor', make: wallScreen, at: [0.55, 2.28, -2.48] },
  { id: 'wordle-clone', make: tileBoard, at: [1.62, 2.22, -2.48] },
  { id: 'book-app', make: bookshelf, at: [2.95, 0, -2.3] },
  { id: 'pacman-ai', make: mazeFrame, at: [4.18, 2.15, -0.7], turn: -Math.PI / 2 },
  { id: 'gravity-sandbox', make: mobile, at: [2.05, 3.2, -1.05] },
  { id: 'drone-sim', make: drone, at: [0.75, 1.72, -0.35], turn: -0.5, scale: 1.6 },
  { id: 'bird-identifier', make: bird, at: [-2.55, 1.105, -2.28], turn: -0.6 },
  { id: 'asteroids', make: arcade, at: [2.9, 0, 0.45], turn: -0.65 },
  { id: 'photography-portfolio', make: tripodCamera, at: [-2.15, 0, -0.1], turn: 0.55 },
]

// where the camera stands and what it looks at before you turn it
const EYE = new THREE.Vector3(0, 1.5, 4.1)
const LOOK = new THREE.Vector3(0, 1.22, -1)

// fits a picture onto a screen like css cover, cropping the long side instead of stretching
function cover(t: THREE.Texture, aspect: number) {
  const img = t.image as { width: number; height: number } | undefined
  if (!img?.width) return
  const a = img.width / img.height
  t.repeat.set(1, 1)
  t.offset.set(0, 0)
  if (a > aspect) {
    t.repeat.x = aspect / a
    t.offset.x = (1 - t.repeat.x) / 2
  } else {
    t.repeat.y = a / aspect
    t.offset.y = (1 - t.repeat.y) / 2
  }
}

// builds the room in the host element and runs it, the page talks to it through what this returns
export function createRoom(host: HTMLElement, media: Record<string, RoomMedia>, events: Events, opts: { still: boolean }) {
  const narrow = () => host.clientWidth < 700
  // shadows and full sharpness only on bigger screens with a real mouse
  const rich = window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 900

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, rich ? 1.75 : 1.35))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.3
  renderer.shadowMap.enabled = rich
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.domElement.className = 'room-canvas'
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  // a warm dark haze so the far corners melt away
  scene.background = new THREE.Color(0x0e0a08)
  scene.fog = new THREE.Fog(0x0e0a08, 8, 15)

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 40)
  camera.position.copy(EYE)

  // ---------- the room itself ----------
  const wallPaint = mat(0x3e3833, 0.95)
  const floorWood = mat(0xffffff, 0.75)
  floorWood.map = woodFloor()
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 6.4), floorWood)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0, 0.7)
  floor.receiveShadow = true
  scene.add(floor)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.2), wallPaint)
  back.position.set(0, 1.6, -2.5)
  back.receiveShadow = true
  scene.add(back)
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), wallPaint)
    wall.position.set(side * 4.2, 1.6, 0.7)
    wall.rotation.y = -side * (Math.PI / 2)
    wall.receiveShadow = true
    scene.add(wall)
    scene.add(box(0.03, 0.12, 6.4, mat(0x2c211b, 0.8), side * 4.18, 0, 0.7))
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 6.4), mat(0x2a201a, 1))
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 3.2, 0.7)
  scene.add(ceiling)
  // the baseboard along the back wall and a wooden beam across the ceiling
  scene.add(box(8.4, 0.12, 0.03, mat(0x2c211b, 0.8), 0, 0, -2.48))
  scene.add(box(8.4, 0.16, 0.22, mat(0x3b281c, 0.8), 0, 3.04, -0.9))

  // the round rug, the window and the furniture
  const rugMesh = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), new THREE.MeshStandardMaterial({ map: rug(), roughness: 1 }))
  rugMesh.rotation.x = -Math.PI / 2
  rugMesh.position.set(-0.1, 0.006, 0.45)
  rugMesh.receiveShadow = true
  scene.add(rugMesh)
  const win = windowFrame()
  win.position.set(-2.55, 0, -2.49)
  scene.add(win)
  const table = desk()
  table.position.set(-0.85, 0, -2.08)
  scene.add(table)
  const lampObj = lamp()
  lampObj.position.set(-1.68, 0.765, -2.2)
  lampObj.rotation.y = -0.15
  scene.add(lampObj)
  const bigPlant = plant(1.7, 5)
  bigPlant.position.set(-3.75, 0, -2.05)
  scene.add(bigPlant)
  const sillPlant = plant(0.45, 9)
  sillPlant.position.set(-2.95, 1.105, -2.32)
  scene.add(sillPlant)
  const sidePlant = plant(1.1, 2)
  sidePlant.position.set(3.75, 0, 1.6)
  scene.add(sidePlant)
  const lights = stringLights(7.8)
  lights.group.position.set(0, 2.95, -2.44)
  scene.add(lights.group)
  const dog = schnauzer()
  dog.group.position.set(-0.3, 0, 0.55)
  dog.group.rotation.y = -1.2
  scene.add(dog.group)

  // ---------- light: a warm lamp on the desk, warm fill in the room, cool moonlight from the window ----------
  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x2a1d14, 0.6))
  const lampLight = new THREE.SpotLight(0xffb066, 30, 5, 0.95, 0.7, 2)
  lampLight.position.set(-1.42, 1.22, -2.12)
  lampLight.target.position.set(-0.9, 0.76, -1.95)
  lampLight.castShadow = rich
  lampLight.shadow.mapSize.set(1024, 1024)
  lampLight.shadow.bias = -0.0005
  scene.add(lampLight, lampLight.target)
  const fill = new THREE.PointLight(0xffc690, 12, 9, 2)
  fill.position.set(0.4, 2.7, 0.6)
  scene.add(fill)
  const glowLights = new THREE.PointLight(0xffc27a, 4, 4, 2)
  glowLights.position.set(0, 2.6, -2.0)
  scene.add(glowLights)
  const moon = new THREE.SpotLight(0x8fb0ff, 12, 7, 0.5, 0.8, 1.5)
  moon.position.set(-2.55, 2.2, -2.6)
  moon.target.position.set(-1.6, 0, 0.4)
  scene.add(moon, moon.target)
  // soft glows that make the lamp and screens bloom a little
  const halo = new THREE.SpriteMaterial({ map: glowDot(), color: 0xffb36b, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
  const lampHalo = new THREE.Sprite(halo)
  lampHalo.position.set(-1.43, 1.2, -2.12)
  lampHalo.scale.setScalar(0.7)
  scene.add(lampHalo)
  // the warm light that follows whatever the pointer is on
  const spot = new THREE.PointLight(0xffd08a, 0, 2.2, 2)
  scene.add(spot)

  // ---------- the projects ----------
  const loader = new THREE.TextureLoader()
  // each project's picture once loaded, a screen goes back to it when its clip stops
  const posters = new Map<string, THREE.Texture>()
  // set once the room is torn down, late loads clean up after themselves
  let gone = false
  const things = new Map<string, { thing: Thing; plate: THREE.Vector3 }>()
  const pickables: THREE.Object3D[] = []
  for (const p of PLACES) {
    if (!(p.id in media)) continue
    const thing = p.make()
    thing.group.position.set(...p.at)
    thing.group.rotation.y = p.turn ?? 0
    if (p.scale) thing.group.scale.setScalar(p.scale)
    thing.group.traverse(o => (o.userData.id = p.id))
    scene.add(thing.group)
    pickables.push(thing.group)
    things.set(p.id, { thing, plate: thing.plate.clone() })
    // the project's picture goes on its screen
    const poster = media[p.id].poster
    const s = thing.screen
    if (s && poster) {
      const aspect = (s.geometry.parameters.width || 1) / (s.geometry.parameters.height || 1)
      loader.load(poster, t => {
        // the room may have closed while the picture was loading
        if (gone) return t.dispose()
        t.colorSpace = THREE.SRGBColorSpace
        cover(t, aspect)
        posters.set(p.id, t)
        // a clip already playing keeps the screen, the picture comes back when it stops
        if (playing?.id !== p.id) {
          s.material.map = t
          s.material.needsUpdate = true
        }
        dirty = true
      }, undefined, () => {
        // a missing picture just leaves the screen blank
      })
    }
  }
  // the dog can be patted too, it isn't a project
  dog.group.traverse(o => (o.userData.id = 'dog'))
  pickables.push(dog.group)

  // ---------- the clip that plays on the object you're pointing at ----------
  let playing: { id: string; video: HTMLVideoElement; tex: THREE.VideoTexture } | null = null
  function play(id: string | null) {
    if (playing?.id === id) return
    if (playing) {
      const s = things.get(playing.id)?.thing.screen
      playing.video.pause()
      playing.video.removeAttribute('src')
      playing.video.load()
      playing.tex.dispose()
      if (s) {
        s.material.map = posters.get(playing.id) ?? null
        s.material.needsUpdate = true
      }
      playing = null
    }
    const src = id ? media[id]?.video : undefined
    const s = id ? things.get(id)?.thing.screen : undefined
    if (!id || !src || !s || opts.still) return
    const video = document.createElement('video')
    video.src = src
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.crossOrigin = 'anonymous'
    const tex = new THREE.VideoTexture(video)
    tex.colorSpace = THREE.SRGBColorSpace
    const aspect = s.geometry.parameters.width / s.geometry.parameters.height
    // crops the clip to the screen's shape once its size is known
    video.addEventListener('loadedmetadata', () => {
      const a = video.videoWidth / video.videoHeight
      tex.repeat.set(1, 1)
      tex.offset.set(0, 0)
      if (a > aspect) {
        tex.repeat.x = aspect / a
        tex.offset.x = (1 - tex.repeat.x) / 2
      } else {
        tex.repeat.y = a / aspect
        tex.offset.y = (1 - tex.repeat.y) / 2
      }
    })
    playing = { id, video, tex }
    video.play().then(
      () => {
        if (playing?.video !== video) return
        s.material.map = tex
        s.material.needsUpdate = true
      },
      () => {},
    )
  }

  // ---------- looking around ----------
  // the turn the camera eases toward, and where it is now
  const aim = { yaw: 0, pitch: 0 }
  const now = { yaw: 0, pitch: 0 }
  const yawMax = () => (narrow() ? 0.75 : 0.42)
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  let hovered: string | null = null
  let highlighted: string | null = null
  let dirty = true

  // points the camera so it faces a spot in the room
  function face(p: THREE.Vector3) {
    const d = p.clone().sub(camera.position)
    const base = LOOK.clone().sub(camera.position)
    aim.yaw = clamp(Math.atan2(-d.x, -d.z) - Math.atan2(-base.x, -base.z), -yawMax(), yawMax())
    aim.pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) - Math.atan2(base.y, Math.hypot(base.x, base.z)), -0.15, 0.2)
    if (opts.still) Object.assign(now, aim)
    dirty = true
  }

  // the world spot a project's name plate floats at
  function plateAt(id: string) {
    const t = things.get(id)
    return t ? t.thing.group.localToWorld(t.plate.clone()) : null
  }

  // ---------- pointer: drag to look, point to light things up, click to open ----------
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let press: { x: number; y: number; yaw: number; pitch: number; moved: boolean; id: number } | null = null

  // which project object is under a screen point
  function pick(x: number, y: number): string | null {
    const r = renderer.domElement.getBoundingClientRect()
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(pickables, true)[0]
    return (hit?.object.userData.id as string | undefined) ?? null
  }

  // marks what the pointer is on, the cursor and the page's highlight follow
  function setHover(id: string | null) {
    if (id === hovered) return
    hovered = id
    renderer.domElement.style.cursor = id ? 'pointer' : press ? 'grabbing' : 'grab'
    events.onHover(id && id !== 'dog' ? id : null)
    dirty = true
  }

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    press = { x: e.clientX, y: e.clientY, yaw: aim.yaw, pitch: aim.pitch, moved: false, id: e.pointerId }
  }
  const move = (e: PointerEvent) => {
    if (press && e.pointerId === press.id) {
      const dx = e.clientX - press.x
      const dy = e.clientY - press.y
      if (!press.moved && Math.hypot(dx, dy) > 6) {
        press.moved = true
        renderer.domElement.style.cursor = 'grabbing'
      }
      if (press.moved) {
        // dragging right turns you to look left, like grabbing the room and pulling it
        aim.yaw = clamp(press.yaw + dx * 0.0032, -yawMax(), yawMax())
        aim.pitch = clamp(press.pitch + dy * 0.0018, -0.15, 0.2)
        if (opts.still) Object.assign(now, aim)
        dirty = true
      }
      return
    }
    if (e.pointerType === 'mouse' && e.target === renderer.domElement) setHover(pick(e.clientX, e.clientY))
  }
  const up = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return
    const tap = !press.moved
    press = null
    renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab'
    if (!tap || e.type === 'pointercancel') return
    const id = pick(e.clientX, e.clientY)
    if (id === 'dog') dog.pat()
    else if (id) events.onOpen(id, e.clientX, e.clientY)
  }
  // leaving the canvas clears the highlight
  const leave = () => setHover(null)
  renderer.domElement.addEventListener('pointerdown', down)
  renderer.domElement.addEventListener('pointerleave', leave)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)

  // ---------- size ----------
  // how much of the left side the index panel covers, the room's middle shifts right by half of it
  let inset = 0
  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    if (inset) camera.setViewOffset(w, h, -inset / 2, 0, w, h)
    else camera.clearViewOffset()
    // narrow screens step back and widen the lens so the room still fits around you
    camera.fov = w / h < 1 ? 64 : 48
    camera.position.z = EYE.z + (w / h < 1 ? 1.1 : 0)
    camera.updateProjectionMatrix()
    dirty = true
  }
  const sizer = new ResizeObserver(resize)
  sizer.observe(host)
  resize()

  // ---------- the frame loop: runs while the room is on screen ----------
  let visible = false
  let raf = 0
  const clock = new THREE.Timer()
  const look = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  const lit = new THREE.Vector3()
  let spotLevel = 0

  function frame() {
    raf = 0
    clock.update()
    const dt = Math.min(clock.getDelta(), 0.05)
    const t = clock.getElapsed()
    // eases the camera toward the turn it was given
    const k = 1 - Math.exp(-dt * 7)
    now.yaw += (aim.yaw - now.yaw) * k
    now.pitch += (aim.pitch - now.pitch) * k
    const turning = Math.abs(aim.yaw - now.yaw) + Math.abs(aim.pitch - now.pitch) > 0.0005
    look.copy(LOOK).sub(camera.position)
    look.applyAxisAngle(new THREE.Vector3(0, 1, 0), now.yaw)
    const flat = Math.hypot(look.x, look.z)
    const pitch0 = Math.atan2(look.y, flat) + now.pitch
    look.set((look.x / flat) * Math.cos(pitch0), Math.sin(pitch0), (look.z / flat) * Math.cos(pitch0)).add(camera.position)
    camera.lookAt(look)

    // the little loops: drone, mobile, bird, dog, string lights
    if (!opts.still) {
      things.forEach(({ thing }) => thing.tick?.(t))
      dog.tick(t)
      lights.tick(t)
    }

    // the warm light glides to whatever is pointed at or picked in the index
    const target = hovered && hovered !== 'dog' ? hovered : highlighted
    const p = target ? plateAt(target) : null
    if (p) lit.lerp(p.add(tmp.set(0, -0.15, 0.45)), spotLevel < 0.05 ? 1 : k)
    spot.position.copy(lit)
    spotLevel += ((p ? 1 : 0) - spotLevel) * k
    spot.intensity = spotLevel * 3.5
    const lightMoving = Math.abs((p ? 1 : 0) - spotLevel) > 0.01

    renderer.render(scene, camera)

    // tells the page where every name plate goes
    const w = host.clientWidth
    const h = host.clientHeight
    const spots: Record<string, PlateSpot> = {}
    things.forEach((_, id) => {
      const q = plateAt(id)!
      q.project(camera)
      const x = (q.x * 0.5 + 0.5) * w
      const y = (-q.y * 0.5 + 0.5) * h
      spots[id] = { x, y, on: q.z < 1 && x > -40 && x < w + 40 && y > -20 && y < h + 20 }
    })
    events.onFrame(spots)

    dirty = false
    // keeps going while something moves, otherwise waits for the next change
    if (visible && (!opts.still || turning || lightMoving || playing)) raf = requestAnimationFrame(frame)
  }
  // starts the frame loop again if it had stopped
  function kick() {
    if (visible && !raf) {
      clock.update()
      raf = requestAnimationFrame(frame)
    }
  }
  // repaints the next frame after any change made from outside
  const poll = window.setInterval(() => dirty && kick(), 100)

  // ---------- what the page can call ----------
  return {
    // the page scrolled the room on or off screen
    setVisible(on: boolean) {
      visible = on
      if (on) kick()
      else {
        cancelAnimationFrame(raf)
        raf = 0
        play(null)
      }
    },
    // the index is pointing at a project: turn to face it and light it up, its clip plays
    highlight(id: string | null) {
      highlighted = id
      const p = id ? plateAt(id) : null
      if (p) face(p.add(tmp.set(0, -0.3, 0)))
      play(id ?? hovered)
      dirty = true
      kick()
    },
    // the pointer is on a project in the room, its clip plays
    playFor(id: string | null) {
      play(id ?? highlighted)
      kick()
    },
    // the index panel covers this many pixels on the left
    setInset(px: number) {
      inset = px
      resize()
      kick()
    },
    // turns back to the starting view
    reset() {
      aim.yaw = 0
      aim.pitch = 0
      if (opts.still) Object.assign(now, aim)
      dirty = true
      kick()
    },
    dispose() {
      gone = true
      cancelAnimationFrame(raf)
      window.clearInterval(poll)
      sizer.disconnect()
      play(null)
      renderer.domElement.removeEventListener('pointerdown', down)
      renderer.domElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      scene.traverse(o => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
        ms.forEach(x => {
          ;(x as THREE.MeshStandardMaterial).map?.dispose()
          x.dispose()
        })
      })
      renderer.dispose()
      // hands the webgl context back right away instead of waiting for cleanup
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}

export type Room = ReturnType<typeof createRoom>
