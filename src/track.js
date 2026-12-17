import * as T from 'three'
import { thickness } from './course.js'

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

function buildDeck(scene, p, color) {
  const group = new T.Group()
  group.position.set(...p.center)
  group.rotation.x = p.pitch
  scene.add(group)
  const w = p.width, d = p.length
  bar(group, dark, 0, -thickness / 2, 0, w, thickness, d)
  const repeats = Math.max(1, Math.round(d / 7))
  if (!floorMaterials.has(repeats)) {
    const map = deck.clone()
    map.wrapT = T.RepeatWrapping
    map.repeat.y = repeats
    map.anisotropy = 8
    floorMaterials.set(repeats, new T.MeshStandardMaterial({ map, roughness: 0.38, metalness: 0.22 }))
  }
  decal(group, floorMaterials.get(repeats), 0, 0.005, 0, w, d).receiveShadow = true
  if (!railMaterials.has(color)) railMaterials.set(color, [neon(color), new T.MeshBasicMaterial({
    map: glow, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })])
  const [rail, flare] = railMaterials.get(color)
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.07)
    bar(group, rail, x, 0, 0, 0.19, 0.14, d)
    bar(group, white, x, 0.074, 0, 0.065, 0.01, d)
    bar(group, cyan, x + side * 0.09, -0.47, 0, 0.06, 0.05, d)
    decal(group, flare, x, 0.08, 0, 1.15, d * 1.45)
  }
}

const goalSign = new T.MeshBasicMaterial({
  map: paint(1024, 160, ctx => {
    ctx.fillStyle = '#110d32'
    ctx.fillRect(0, 0, 1024, 160)
    ctx.fillStyle = '#5dffeb'
    ctx.font = 'italic 900 124px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('G O A L', 512, 125)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if ((i + j) % 2) continue
      ctx.fillRect(i * 40, j * 40, 40, 40)
      ctx.fillRect(864 + i * 40, j * 40, 40, 40)
    }
  }),
})
function buildGoal(scene, goal) {
  for (const side of [-1, 1]) {
    bar(scene, dark, side * 5.4, 5.3, -goal, 0.52, 6.6, 0.6)
    bar(scene, cyan, side * 5.2, 5.3, -goal + 0.32, 0.14, 6.6, 0.1)
  }
  bar(scene, cyan, 0, 8.6, -goal, 11.4, 1.92, 0.5)
  mesh(scene, plane, goalSign, 0, 8.6, -goal + 0.26).scale.set(11, 1.72, 1)
  bar(scene, cyan, 0, 2.02, -goal, 11, 0.02, 0.4)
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
  if (finish) buildGoal(scene, finish)
  for (const s of pads) {
    const y = part.at(s).height(s)
    decal(scene, boostMat, 0, y + 0.02, -s, 4.4, 4)
    decal(scene, arrowMat, 0, y + 0.04, -s, 4, 4)
    for (const side of [-1, 1]) bar(scene, boostEdge, side * 2.2, y + 0.04, -s, 0.13, 0.06, 4)
  }
  for (const p of road) {
    if (p.width < 6) continue
    const s = p.start < 0 ? 3 : (p.start + p.end) / 2
    for (const side of [-1, 1]) {
      const x = p.width * 0.305 * side
      const mark = decal(scene, arrowMat, x, p.height(s) + 0.025, -s, 1.55, 2.8)
      mark.rotation.x += p.pitch
    }
  }
  for (const p of road) {
    if (p.width < 6) continue
    const s = p.end - 1.5
    for (const side of [-1, 1]) {
      const x = (p.width / 2 + 0.22) * side, y = p.height(s)
      bar(scene, dark, x, y + 0.95, -s, 0.44, 3.1, 0.52)
      bar(scene, cyan, x, y + 1.28, -s + 0.27, 0.14, 2.2, 0.04)
      const light = halo(0x00ddff, 2.3)
      light.position.set(x, y + 2.3, -s + 0.3)
      scene.add(light)
    }
  }

  const traps = hazards.map(h => buildTrap(scene, h))
  const items = cores.map(({ s, x, y }) => {
    const group = new T.Group()
    group.position.set(x, y, -s)
    scene.add(group)
    const crystal = mesh(group, gem, gold, 0, 0, 0)
    crystal.scale.y = 1.3
    crystal.add(new T.LineSegments(edge, outline))
    group.add(halo(0xff8800, 3.3, 0.95))
    const p = surface(s, x)
    if (p) decal(group, pool, 0, -1.02, 0, 1.8, 3.2).rotation.x += p.pitch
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

// Geometry, textures and materials are shared across every chunk, including restarts.
// Only Object3Ds and their animation bindings belong to the active window.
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
