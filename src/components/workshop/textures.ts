import * as THREE from 'three'

// draws on a fresh canvas and hands it back as a texture
function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// a steady random number generator so the wood grain is the same every visit
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// warm wooden floor planks with a little grain and a gap between boards
export function woodFloor() {
  const rand = seeded(7)
  const t = paint(1024, 1024, g => {
    const rows = 8
    const h = 1024 / rows
    for (let r = 0; r < rows; r++) {
      // each row is split into boards of different lengths, offset like a real floor
      let x = -rand() * 400
      while (x < 1024) {
        const len = 300 + rand() * 360
        const tone = 0.82 + rand() * 0.3
        g.fillStyle = `rgb(${Math.round(118 * tone)} ${Math.round(78 * tone)} ${Math.round(50 * tone)})`
        g.fillRect(x, r * h, len, h)
        // grain lines along the board
        for (let i = 0; i < 14; i++) {
          g.strokeStyle = `rgba(40 22 10 / ${0.05 + rand() * 0.08})`
          g.lineWidth = 1 + rand() * 1.5
          const y = r * h + rand() * h
          g.beginPath()
          g.moveTo(x, y)
          g.bezierCurveTo(x + len * 0.3, y + (rand() - 0.5) * 8, x + len * 0.7, y + (rand() - 0.5) * 8, x + len, y)
          g.stroke()
        }
        // the seam at the end of the board
        g.fillStyle = 'rgba(25 14 8 / 0.7)'
        g.fillRect(x + len - 2, r * h, 2, h)
        x += len
      }
      // the seam between rows
      g.fillStyle = 'rgba(25 14 8 / 0.8)'
      g.fillRect(0, r * h, 1024, 3)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 3)
  return t
}

// darker wood for the desk and shelves
export function woodDark() {
  const rand = seeded(21)
  const t = paint(512, 512, g => {
    g.fillStyle = '#5a3a24'
    g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(30 16 8 / ${0.06 + rand() * 0.1})`
      g.lineWidth = 1 + rand() * 2
      const y = rand() * 512
      g.beginPath()
      g.moveTo(0, y)
      g.bezierCurveTo(170, y + (rand() - 0.5) * 14, 340, y + (rand() - 0.5) * 14, 512, y)
      g.stroke()
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// the round woven rug in the middle of the floor, rings of warm colors
export function rug() {
  return paint(512, 512, g => {
    const rings = ['#7a3b2e', '#c98a4b', '#5a2a22', '#d9b27c', '#6d3528', '#b5703f', '#4a2620']
    rings.forEach((color, i) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(256, 256, 256 - i * 34, 0, Math.PI * 2)
      g.fill()
    })
    // little stitch marks so it reads as woven
    g.strokeStyle = 'rgba(255 240 220 / 0.12)'
    for (let r = 30; r < 256; r += 12) {
      g.setLineDash([3, 5])
      g.beginPath()
      g.arc(256, 256, r, 0, Math.PI * 2)
      g.stroke()
    }
  })
}

// the night outside the window: deep blue, a moon and a few stars
export function nightSky() {
  const rand = seeded(3)
  return paint(512, 512, g => {
    const sky = g.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0, '#0b1633')
    sky.addColorStop(1, '#22345e')
    g.fillStyle = sky
    g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255 255 255 / ${0.3 + rand() * 0.7})`
      g.fillRect(rand() * 512, rand() * 380, 2, 2)
    }
    // the moon with a soft glow
    const glow = g.createRadialGradient(370, 130, 10, 370, 130, 110)
    glow.addColorStop(0, 'rgba(255 244 214 / 0.6)')
    glow.addColorStop(1, 'rgba(255 244 214 / 0)')
    g.fillStyle = glow
    g.fillRect(250, 10, 240, 240)
    g.fillStyle = '#fff4d6'
    g.beginPath()
    g.arc(370, 130, 40, 0, Math.PI * 2)
    g.fill()
    // rooftops along the bottom
    g.fillStyle = '#060a16'
    g.fillRect(0, 430, 512, 82)
    g.fillRect(40, 390, 90, 60)
    g.fillRect(300, 370, 70, 80)
    g.fillStyle = '#ffcf7a'
    g.fillRect(70, 410, 10, 12)
    g.fillRect(325, 395, 10, 12)
  })
}

// the pacman maze poster: blue walls, a path of dots and pacman chasing them
export function mazePoster() {
  return paint(360, 512, g => {
    g.fillStyle = '#05070f'
    g.fillRect(0, 0, 360, 512)
    g.strokeStyle = '#3d7bff'
    g.lineWidth = 10
    g.lineJoin = 'round'
    g.strokeRect(24, 24, 312, 400)
    const walls = [
      [70, 70, 220, 70], [70, 70, 70, 170], [290, 120, 290, 260], [130, 130, 230, 130], [130, 130, 130, 220],
      [190, 190, 290, 190], [70, 240, 180, 240], [70, 300, 70, 380], [140, 310, 290, 310], [220, 350, 220, 380],
    ]
    walls.forEach(([a, b, c, d]) => {
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(c, d)
      g.stroke()
    })
    // the dots pacman is following, the path the search found
    g.fillStyle = '#ffe8b0'
    for (let x = 110; x <= 260; x += 25) {
      g.beginPath()
      g.arc(x, 275, 5, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#f2c14e'
    g.beginPath()
    g.moveTo(95, 275)
    g.arc(95, 275, 20, 0.6, Math.PI * 2 - 0.6)
    g.closePath()
    g.fill()
    g.fillStyle = '#f2c14e'
    g.font = 'bold 40px monospace'
    g.textAlign = 'center'
    g.fillText('A* SEARCH', 180, 480)
  })
}

// soft round glow used behind lights and screens
export function glowDot() {
  return paint(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    r.addColorStop(0, 'rgba(255 255 255 / 1)')
    r.addColorStop(0.25, 'rgba(255 255 255 / 0.45)')
    r.addColorStop(1, 'rgba(255 255 255 / 0)')
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
  })
}
