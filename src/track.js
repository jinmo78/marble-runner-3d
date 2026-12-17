import * as T from 'three'
import { roadPoint, thickness } from './course.js'

function paint(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export const glow = paint(128, 128, ctx => {
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [[0, 1], [0.19, 0.56], [0.5, 0.14], [1, 0]]) {
    g.addColorStop(t, `rgba(255,255,255,${a})`)
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
})

const halos = new Map()
export function halo(color, size, opacity = 1) {
  const key = `${color}:${opacity}`
  if (!halos.has(key)) halos.set(key, new T.SpriteMaterial({
    color, map: glow, blending: T.AdditiveBlending, transparent: true, opacity, depthWrite: false,
  }))
  const sprite = new T.Sprite(halos.get(key))
  sprite.scale.setScalar(size)
  return sprite
}

const deck = paint(1024, 768, ctx => {
  const g = ctx.createLinearGradient(0, 0, 1024, 0)
  const colors = [[0, '#ff25ac'], [0.016, '#991567'], [0.04, '#43215a'],
    [0.075, '#183065'], [0.18, '#17183b'], [0.38, '#151731'], [0.5, '#22204a']]
  for (const [offset, color] of colors) {
    g.addColorStop(offset, color)
    g.addColorStop(1 - offset, color)
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 768)
  for (let x = 0; x < 1024; x += 128) {
    for (let y = 0; y < 768; y += 128) {
      ctx.strokeStyle = '#718fff49'
      ctx.strokeRect(x, y, 128, 128)
      ctx.fillStyle = `rgba(92,123,255,${Math.random() * 0.045})`
      ctx.fillRect(x, y, 128, 128)
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = i * 192
    ctx.fillStyle = '#100e29'
    ctx.fillRect(0, y, 1024, 3)
    ctx.fillStyle = '#5769a4'
    ctx.fillRect(0, y + 3, 1024, 1)
  }
  for (let side = 0; side < 2; side++) {
    ctx.save()
    ctx.translate(1024 * side, 0)
    ctx.scale(side ? -1 : 1, 1)
    ctx.fillStyle = '#10112e'
    ctx.fillRect(28, 0, 30, 768)
    ctx.fillStyle = '#a539bb'
    ctx.fillRect(30, 0, 2, 768)
    ctx.shadowColor = '#00cbff'
    ctx.shadowBlur = 15
    ctx.fillStyle = '#61edff'
    ctx.fillRect(58, 0, 3, 768)
    for (let i = 0; i < 768; i += 192) {
      ctx.fillRect(39, i + 10, 10, 116)
      ctx.fillRect(39, i + 140, 10, 16)
      ctx.fillRect(39, i + 169, 10, 9)
    }
    ctx.shadowBlur = 0
    for (let i = 0; i < 768; i += 48) {
      ctx.fillStyle = '#6373b1'
      ctx.fillRect(72, i + 12, 11, 2)
    }
    ctx.restore()
  }
})

const arrows = paint(256, 384, ctx => {
  ctx.shadowColor = '#00ccff'
  ctx.shadowBlur = 24
  ctx.fillStyle = '#64faff'
  for (let y = 32; y < 300; y += 102) {
    ctx.beginPath()
    ctx.moveTo(32, y + 51)
    ctx.lineTo(128, y)
    ctx.lineTo(224, y + 51)
    ctx.lineTo(224, y + 98)
    ctx.lineTo(128, y + 51)
    ctx.lineTo(32, y + 98)
    ctx.fill()
  }
})

const unit = new T.BoxGeometry()
const plane = new T.PlaneGeometry()
const neon = color => new T.MeshBasicMaterial({ color })
const dark = new T.MeshStandardMaterial({ color: 0x191734, metalness: 0.4 })
const cyan = neon(0x57faff), white = neon(0xffcefa)
const red = new T.MeshStandardMaterial({ color: 0xff173c, emissive: 0xff0033, emissiveIntensity: 0.7 })
const floorMaterials = new Map()
const railMaterials = new Map()
const arrowMat = new T.MeshBasicMaterial({ map: arrows, transparent: true, depthWrite: false })
const boostMat = neon(0x008054), boostEdge = neon(0x74ff66)

function mesh(parent, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

function bar(parent, mat, x, y, z, w, h, d) {
  const obj = mesh(parent, unit, mat, x, y, z)
  obj.scale.set(w, h, d)
  return obj
}

export function decal(parent, mat, x, y, z, w, d) {
  const obj = mesh(parent, plane, mat, x, y, z)
  obj.rotation.x = -Math.PI / 2
  obj.scale.set(w, d, 1)
  return obj
}

function curvedDeck(scene, p, material, rail, flare) {
  const { vertices, indices, uv, rows, frame } = p.curve
  const top = new T.BufferGeometry()
  top.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  top.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  top.setIndex(indices)
  top.computeVertexNormals()
  mesh(scene, top, material, 0, 0, 0).receiveShadow = true

  // Bend each continuous rail in one draw call instead of drawing a box per station.
  function sweep(mat, lane, dy, width, height, from = p.start, to = p.end) {
    const span = Math.max(1, to - from)
    const steps = Math.max(1, Math.ceil(span))
    const geo = height ? new T.BoxGeometry(width, height, span, 1, 1, steps)
      : new T.PlaneGeometry(width, span, 1, steps).rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const s = (from + to) / 2 - pos.getZ(i)
      const point = roadPoint(frame(s), p.x + lane + pos.getX(i))
      pos.setXYZ(i, point.x, p.height(s) + point.rise + dy + pos.getY(i), point.z)
    }
    geo.computeVertexNormals()
    mesh(scene, geo, mat, 0, 0, 0)
  }
  sweep(dark, 0, -thickness / 2 - 0.06, p.width, thickness)
  for (const side of [-1, 1]) {
    const lane = side * (p.width / 2 - 0.07)
    sweep(rail, lane, 0, 0.19, 0.14)
    sweep(white, lane, 0.074, 0.065, 0.01)
    sweep(cyan, lane + side * 0.09, -0.47, 0.06, 0.05)
    sweep(flare, lane, 0.08, 1.15)
  }
}

function buildDeck(scene, p, color) {
  const group = new T.Group()
  scene.add(group)
  const w = p.width, d = p.length
  const repeats = Math.max(1, Math.round(d / 7))
  if (!floorMaterials.has(repeats)) {
    const map = deck.clone()
    map.wrapT = T.RepeatWrapping
    map.repeat.y = repeats
    map.anisotropy = 8
    floorMaterials.set(repeats, new T.MeshStandardMaterial({ map, roughness: 0.38, metalness: 0.22 }))
  }
  if (!railMaterials.has(color)) railMaterials.set(color, [neon(color), new T.MeshBasicMaterial({
    map: glow, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })])
  const [rail, flare] = railMaterials.get(color)
  if (p.curve) {
    curvedDeck(group, p, floorMaterials.get(repeats), rail, flare)
    scene.addEventListener('removed', () => group.children.forEach(obj => obj.geometry.dispose()))
    return
  }
  group.position.set(...p.center)
  group.rotation.x = p.pitch
  bar(group, dark, 0, -thickness / 2, 0, w, thickness, d)
  decal(group, floorMaterials.get(repeats), 0, 0.005, 0, w, d).receiveShadow = true
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.07)
    bar(group, rail, x, 0, 0, 0.19, 0.14, d)
    bar(group, white, x, 0.074, 0, 0.065, 0.01, d)
    bar(group, cyan, x + side * 0.09, -0.47, 0, 0.06, 0.05, d)
    decal(group, flare, x, 0.08, 0, 1.15, d * 1.45)
  }
}

function sign(text) {
  const map = paint(1024, 160, ctx => {
    ctx.fillStyle = '#110d32'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.fillStyle = '#5dffeb'
    ctx.font = 'italic 900 124px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, 512, 125, 650)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if ((i + j) % 2) continue
      ctx.fillRect(i * 40, j * 40, 40, 40)
      ctx.fillRect(864 + i * 40, j * 40, 40, 40)
    }
  })
  return new T.MeshBasicMaterial({ map })
}
const goalSign = sign('G O A L'), loopSign = sign('START / FINISH'), boostSign = sign('B O O S T')
const startLineMat = new T.MeshBasicMaterial({
  map: paint(512, 128, ctx => {
    ctx.fillStyle = '#0b1028'
    ctx.fillRect(0, 0, 512, 128)
    for (let i = -2; i < 18; i++) {
      ctx.fillStyle = i % 2 ? '#f4fbff' : '#1a2348'
      ctx.beginPath()
      ctx.moveTo(i * 36, 0)
      ctx.lineTo(i * 36 + 48, 0)
      ctx.lineTo(i * 36 + 20, 128)
      ctx.lineTo(i * 36 - 28, 128)
      ctx.fill()
    }
    ctx.fillStyle = '#57faff'
    ctx.fillRect(0, 0, 512, 7)
    ctx.fillRect(0, 121, 512, 7)
  }),
  transparent: true,
  depthWrite: false,
})
function buildGoal(scene, part) {
  const s = part.loop ? 0 : part.finish
  const road = part.at(s) || part.road[0]
  const f = part.path?.frame(s) ?? { x: 0, z: -s, y: road?.height?.(s) ?? 0, yaw: 0, pitch: 0, roll: 0 }
  const width = road?.width ?? 11
  const group = new T.Group()
  // Sit on the deck; slight -Z puts the line just ahead of the spawn marble.
  group.position.set(f.x, f.y ?? road.height(s), f.z)
  group.rotation.set(f.pitch ?? 0, -(f.yaw ?? 0), f.roll ?? 0, 'YZX')
  scene.add(group)
  const gateZ = part.loop ? -1.2 : 0
  const height = part.loop ? 8.4 : 6.4
  const half = width / 2 - 0.55
  decal(group, startLineMat, 0, 0.03, gateZ, width - 1.1, 2.4)
  for (const side of [-1, 1]) {
    bar(group, dark, side * half, height / 2, gateZ, 0.42, height, 0.42)
    bar(group, cyan, side * half, height / 2, gateZ + 0.28, 0.12, height, 0.12)
    bar(group, cyan, side * half, 0.08, gateZ, 0.55, 0.12, 0.55)
  }
  bar(group, dark, 0, height, gateZ, width - 0.9, 1.35, 0.42)
  bar(group, cyan, 0, height, gateZ + 0.28, width - 1.05, 1.15, 0.12)
  const board = mesh(group, plane, part.loop ? loopSign : goalSign, 0, height, gateZ + 0.36)
  board.scale.set(width - 1.4, 1.2, 1)
}

function buildTrap(scene, h) {
  const group = new T.Group()
  scene.add(group)
  const [w, height, d] = h.size
  bar(group, dark, 0, 0, 0, w, height, d).castShadow = true
  for (const side of [-1, 1]) {
    bar(group, red, 0, side * height * 0.44, 0, w + 0.03, 0.12, d + 0.06)
    bar(group, red, side * (w / 2 - 0.12), 0, 0, 0.25, height, d + 0.09)
    const light = halo(0xff0033, 2.3)
    light.position.x = side * w / 2
    group.add(light)
    for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += 0.58) {
      bar(group, red, x, 0, side * d / 2, 0.22, height * 0.65, 0.04).rotation.z = -0.45
    }
  }
  return group
}

const gem = new T.OctahedronGeometry(0.49)
const edge = new T.EdgesGeometry(gem)
const gold = new T.MeshStandardMaterial({
  color: 0xffcb28, emissive: 0xff7600, emissiveIntensity: 0.94, flatShading: true,
})
const outline = new T.LineBasicMaterial({ color: 0xfff9a1 })
const pool = new T.MeshBasicMaterial({
  map: glow, color: 0xff8b10, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
})

function buildChunk(scene, part, rail) {
  const { road, hazards, cores, pads, finish, surface } = part
  road.forEach(p => buildDeck(scene, p, rail))
  if (finish != null) buildGoal(scene, part)
  for (const s of part.checkpoints?.slice(1) ?? []) {
    const p = part.at(s), f = p?.curve?.frame(s)
    if (!p || !f) continue
    for (const side of [-1, 1]) {
      const point = roadPoint(f, side * (p.width / 2 - 0.35))
      bar(scene, cyan, point.x, p.height(s) + point.rise + 0.35, point.z, 0.12, 0.7, 0.12)
    }
  }
  for (const s of pads) {
    const p = part.at(s), f = p.curve?.frame(s)
    const pad = new T.Group()
    pad.position.set(f?.x ?? 0, p.height(s), f?.z ?? -s)
    pad.rotation.set(f?.pitch ?? p.pitch, -(f?.yaw ?? 0), f?.roll ?? 0, 'YZX')
    scene.add(pad)
    decal(pad, boostMat, 0, 0.02, 0, 4.8, 4.4)
    decal(pad, arrowMat, 0, 0.04, 0, 4.2, 4.2)
    for (const side of [-1, 1]) {
      bar(pad, boostEdge, side * 2.35, 0.04, 0, 0.14, 0.07, 4.4)
      bar(pad, dark, side * (p.width / 2 + 0.2), 1.2, 0, 0.28, 2.4, 0.28)
      bar(pad, boostEdge, side * (p.width / 2 + 0.2), 2.15, 0.12, 0.08, 0.08, 0.08)
      const board = mesh(pad, plane, boostSign, side * (p.width / 2 + 0.22), 1.6, 0)
      board.scale.set(1.9, 0.72, 1)
      board.rotation.y = Math.PI
    }
  }
  for (const p of road) {
    if (p.width < 6) continue
    const count = p.curve ? Math.ceil(p.length / 14) : 1
    for (let i = 0; i < count; i++) {
      const s = p.start < 0 ? 3 : p.start + (p.end - p.start) * (i + 0.5) / count
      const f = p.curve?.frame(s)
      for (const side of [-1, 1]) {
        const lane = p.x + p.width * 0.305 * side
        const point = f ? roadPoint(f, lane) : { x: lane, z: -s, rise: 0 }
        const mark = decal(scene, arrowMat, point.x, p.height(s) + point.rise + 0.035, point.z, 1.55, 2.8)
        mark.rotation.set(p.pitch - Math.PI / 2, -(f?.yaw ?? 0), f?.roll ?? 0, 'YZX')
      }
    }
    if (part.loop) continue
    const s = p.end - 1.5
    const f = p.curve?.frame(s)
    for (const side of [-1, 1]) {
      const lane = p.x + (p.width / 2 + 0.22) * side
      const { x, z, rise } = f ? roadPoint(f, lane) : { x: lane, z: -s, rise: 0 }
      const y = p.height(s) + rise
      bar(scene, dark, x, y + 0.95, z, 0.44, 3.1, 0.52)
      bar(scene, cyan, x, y + 1.28, z + 0.27, 0.14, 2.2, 0.04)
      const light = halo(0x00ddff, 2.3)
      light.position.set(x, y + 2.3, z + 0.3)
      scene.add(light)
    }
  }

  const traps = hazards.map(h => buildTrap(scene, h))
  const items = cores.map(({ s, lane, x, y, z }) => {
    const group = new T.Group()
    group.position.set(x, y, z)
    scene.add(group)
    const crystal = mesh(group, gem, gold, 0, 0, 0)
    crystal.scale.y = 1.3
    crystal.add(new T.LineSegments(edge, outline))
    group.add(halo(0xff8800, 3.3, 0.95))
    const p = surface(s, lane)
    if (p) {
      const f = p.curve?.frame(s)
      const spot = decal(group, pool, 0, -1.02, 0, 1.8, 3.2)
      spot.rotation.set(p.pitch - Math.PI / 2, -(f?.yaw ?? 0), f?.roll ?? 0, 'YZX')
    }
    return { group, crystal }
  })
  return t => {
    traps.forEach((group, i) => {
      group.position.copy(part.traps[i].position)
      group.quaternion.copy(part.traps[i].quaternion)
    })
    items.forEach(({ group, crystal }, i) => {
      group.visible = !cores[i].taken
      crystal.rotation.y = t * 1.8 + i
      crystal.position.y = Math.sin(t * 3 + i) * 0.12
    })
  }
}

// Straight chunks reuse shared geometry. Curves release their swept geometry on removal.
export function buildTrack(scene) {
  const active = new Map()
  return (race, t) => {
    for (const [part, view] of active) {
      if (race.chunks.includes(part)) continue
      view.root.removeFromParent()
      active.delete(part)
    }
    for (const part of race.chunks) {
      if (!active.has(part)) {
        const root = new T.Group()
        scene.add(root)
        active.set(part, { root, update: buildChunk(root, part, race.track.rail) })
      }
      active.get(part).update(t)
    }
  }
}
