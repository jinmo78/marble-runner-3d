import * as T from 'three'

// Paint the distant skyline once at the viewport aspect ratio.
export function backdrop(aspect, index, title = false) {
  const canvas = document.createElement('canvas')
  const H = canvas.height = 1200
  const W = canvas.width = Math.round(H * aspect)
  const ctx = canvas.getContext('2d')
  let seed = 94
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function gradient(...stops) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    for (const [t, color] of stops) g.addColorStop(t, color)
    return g
  }
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function glow(x, y, r, rgb, opacity) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    for (const t of [0, 0.25, 0.6, 1]) g.addColorStop(t, `rgba(${rgb},${opacity * (1 - t) ** 3})`)
    rect(g, x - r, y - r, r * 2, r * 2)
  }
  function polygon(color, ...points) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
  }
  if (index === 1) {
    rect(gradient([0, '#05276c'], [0.31, '#28b4ef'], [0.45, '#fff5cc'], [0.7, '#80dff4'], [1, '#25569e']), 0, 0, W, H)
    glow(W * 0.68, 350, 485, '255,253,208', 1)
    ctx.fillStyle = '#ffffe5'
    ctx.beginPath()
    ctx.arc(W * 0.68, 350, 73, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 140; i++) {
      const x = W * rand(), y = 480 + 640 * rand() ** 2
      ctx.fillStyle = '#f3fbff35'
      ctx.beginPath()
      ctx.ellipse(x, y, 90 + rand() * 220, 5 + 0.1 * (y - 430), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const side of [-1, 1]) {
      const origin = W * (0.5 + 0.09 * side)
      for (let i = 0; i < 3; i++) {
        const edge = W * (0.5 + side * 0.52)
        const h = 290 + i * 210
        polygon('#25528099', [origin, 495], [edge, h], [edge, h + 35])
        polygon('#8bffff', [origin, 495], [edge, h], [edge, h + 5])
        for (let t = 0.1; t < 1; t *= 1.65) rect('#39679780', origin + (edge - origin) * t, 495 + (h - 495) * t, 25 * t, H)
      }
    }
    return canvas
  }
  if (index === 2 || index === 3) {
    const ice = index === 3
    rect(gradient([0, ice ? '#021133' : '#130921'], [0.3, ice ? '#1686bc' : '#a72810'],
      [0.44, ice ? '#b8ffff' : '#ffac21'], [0.75, ice ? '#194f98' : '#c52107'], [1, '#080921']), 0, 0, W, H)
    const layers = ice ? ['#398bba', '#194f8c', '#0c225a'] : ['#a63523', '#601320', '#280f1e']
    layers.forEach((color, layer) => {
      for (let x = -200; x < W; x += 80 + 100 * rand()) {
        const base = 630 + layer * 170, y = base - 100 - rand() * (250 + 470 * Math.abs(x / W - 0.5))
        const peak = x + 130
        polygon(color, [x - 100, H], [peak, y], [x + 380, H])
        polygon(ice ? '#8cfcff55' : '#ff5b2644', [peak, y], [x + 200, H], [x + 380, H])
        if (ice) {
          polygon(color, [x, 0], [peak, y * 0.56], [x + 240, 0])
          polygon('#98faff55', [x + 150, 0], [peak, y * 0.56], [x + 240, 0])
        } else {
          polygon('#ff6618', [peak, y], [peak - 28, y + 120], [peak - 11, y + 98], [x + 55, y + 300])
          glow(peak, y, 125, '255,71,9', 0.9)
        }
      }
    })
    for (let i = 0; i < 400; i++) {
      const x = rand() * W, y = rand() * H
      rect(ice ? '#aaffffb0' : '#ffac3a', x, y, 1 + rand() * 3, 1 + rand() * 5)
    }
    return canvas
  }
  if (index === 4) {
    rect(gradient([0, '#020316'], [0.55, '#24164f'], [1, '#040417']), 0, 0, W, H)
    glow(W * 0.73, 410, 680, '116,59,247', 0.9)
    for (let i = 0; i < 2200; i++) rect('#ffffffab', W * rand(), H * rand(), rand() * 3, rand() * 3)
    const x = W * 0.26, y = 385, r = Math.min(210, W * 0.2)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.3)
    for (let i = 0; i < 2; i++) {
      ctx.beginPath()
      ctx.ellipse(0, 0, r * 1.85, r * 0.27, 0, Math.PI * i, Math.PI * (1 + i))
      ctx.strokeStyle = '#bcaff4b8'
      ctx.lineWidth = 18
      ctx.stroke()
      if (!i) {
        const body = ctx.createRadialGradient(-30, 65, r * 0.5, 0, 0, r)
        body.addColorStop(0, '#110a2d')
        body.addColorStop(0.88, '#7c45cb')
        body.addColorStop(1, '#bbdeff')
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fillStyle = body
        ctx.fill()
      }
    }
    ctx.restore()
    return canvas
  }
  rect(gradient([0, '#05041a'], [0.15, '#1b0c50'], [0.3, '#6621a1'],
    [0.426, '#ff579c'], [0.62, '#320f69'], [1, '#06071d']), 0, 0, W, H)
  const sx = W * (title ? 0.79 : 0.305), sy = title ? 340 : 383, r = Math.min(title ? 195 : 151, W * 0.15)
  glow(sx, sy, 720, '255,61,117', 1)
  glow(W * 0.82, 365, 620, '42,72,249', 0.75)
  for (let i = 0; i < W * 0.65; i++) {
    const x = rand() * W, y = rand() * 440, size = rand() ** 5 * 2 + 0.6
    rect(`rgba(235,224,255,${rand() * 0.9})`, x, y, size, size)
    if (size > 2.48) {
      glow(x, y, 14, '135,169,255', 0.9)
      rect('#fff9', x - 4, y + 0.5, 10, 1)
      rect('#fff9', x + 0.5, y - 4, 1, 10)
    }
  }
  for (let i = 0; i < 110; i++) {
    const x = rand() * W, y = 255 + rand() * 235
    rect('#ffa4dc18', x, y, 6 + rand() * 155, rand() * 2)
  }
  glow(sx, sy, r * 2.5, '255,137,54', 1)
  ctx.save()
  ctx.beginPath()
  ctx.arc(sx, sy, r, 0, Math.PI * 2)
  ctx.clip()
  const disk = ctx.createLinearGradient(0, sy - r, 0, sy + r)
  disk.addColorStop(0, '#fffdb7')
  disk.addColorStop(0.34, '#ffb457')
  disk.addColorStop(0.66, '#ff506a')
  disk.addColorStop(1, '#ff1392')
  rect(disk, sx - r, sy - r, 2 * r, 0.82 * r)
  for (let i = 0; i < 10; i++) {
    rect(disk, sx - r, sy + r * (-0.17 + 0.12 * i), 2 * r, r * (0.108 - i * 0.009))
  }
  ctx.restore()

  function tower(x, y, w, layer) {
    const dark = ['#852d87', '#491b78', '#241353', '#0a0b29'][layer]
    const accent = ['#36e5ff', '#fc3dab', '#8762ff', '#416dff'][Math.floor(rand() * 4)]
    const side = Math.ceil(w * 0.28)
    const litEdge = x < W / 2 ? x + w : x
    if (rand() > 0.35) {
      rect(dark, x + w * 0.15, y - w * 0.21, w * 0.7, w)
      rect(dark, x + w * 0.35, y - w * 0.32, w * 0.32, w)
    }
    if (rand() > 0.42) {
      const tip = y - w * (0.4 + rand() * 0.68)
      rect(dark, x + w / 2, tip, w * 0.028, y - tip)
      rect('#ff549e', x + w / 2, tip, 3, 4)
      glow(x + w / 2, tip, 15, '255,37,99', 0.9)
    }
    rect(dark, x, y, w, H)
    rect('#02022154', x, y, side, H)
    rect('#fe73fc5c', litEdge, y, 1.5, H)
    if (!layer) return
    const dx = 2 + layer * 2, dy = 5 + layer * 2
    const cols = Math.floor(w / dx)
    for (let j = y + 7; j < 1070; j += dy) {
      if (rand() > 0.79) continue
      const hue = rand() > 0.75 ? '#ffacdd' : accent
      for (let k = 1; k < cols; k++) {
        if (rand() > 0.44) continue
        ctx.globalAlpha = 0.12 + rand() * 0.72
        rect(hue, x + k * dx, j, dx * 0.54, dy * 0.32)
      }
    }
    ctx.globalAlpha = 1
    if (layer >= 2) {
      ctx.shadowBlur = 12
      ctx.shadowColor = accent
      if (rand() < 0.5) {
        rect(accent, x + side, y + 2, 3, w * (0.8 + rand() * 3))
        rect(accent, x + side + 5, y + 2, 1, w * 0.9)
      } else {
        for (let j = 0; j < 3; j++) rect(accent, x, y + 5 + j * 6, w, 2)
      }
      ctx.shadowBlur = 0
    }
  }
  for (let layer = 0; layer < 4; layer++) {
    for (let x = -40; x < W;) {
      const w = (21 + rand() * 35) * (1 + layer ** 2 * 0.19)
      const edge = Math.abs((x + w / 2) / W - 0.5) * 2
      const height = (layer + 1) * 92 * edge ** 1.7 * rand()
      const y = 432 + layer * 66 + rand() * 122 - height
      tower(x, y, w, layer)
      x += w * (0.79 + rand() * 0.46)
    }
    rect(gradient([0.26, '#40007900'], [0.57, '#b22bfd35'], [0.86, '#080833']), 0, 0, W, H)
  }
  glow(W / 2, 535, 540, '255,48,203', 0.55)
  return canvas
}

export function skyline(aspect, index, title) {
  const canvas = backdrop(aspect, index, title)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
