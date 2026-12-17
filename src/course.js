import { routes, splinePath } from './spline.js'

export const radius = 0.68
export const thickness = 0.65
// s is the centerline's -Z station. Positive yaw turns right, positive bank lifts the right edge.
function bend(road, { offset, bank = 0 }) {
  const { start, end } = road
  const half = (end - start) / 2
  const rate = 2 * Math.PI / half
  function frame(s) {
    // Mirrored easing joins either straight with zero slope and zero curvature.
    const sign = s < start + half ? 1 : -1
    const u = (sign > 0 ? s - start : end - s) / half
    const phase = u * 2 * Math.PI
    const wave = Math.sin(phase)
    const x = offset * (u - wave / (2 * Math.PI))
    const slope = sign * offset / half * (1 - Math.cos(phase))
    const curvature = offset / half * rate * wave / (1 + slope * slope) ** 1.5
    const roll = -Math.sign(offset) * bank * Math.PI / 180 * wave * Math.abs(wave)
    return { s, x, yaw: Math.atan(slope), roll, curvature }
  }

  // Project the marble onto the curve normal, not the world X axis.
  function locate({ x, z }) {
    let s = -z
    for (let i = 0; i < 4; i++) {
      const f = frame(s)
      const c = Math.cos(f.yaw), d = Math.sin(f.yaw)
      const lane = (x - f.x) * c + (z + s) * d
      const along = (x - f.x) * d - (z + s) * c
      if (Math.abs(along) < 1e-5 || i === 3) {
        return { ...f, lane, floorY: road.height(s) + lane * Math.tan(f.roll) }
      }
      s = Math.max(start, Math.min(end, s + along * c / Math.max(0.5, 1 - lane * f.curvature)))
    }
  }

  return { frame, locate }
}

function sweepRoad(road, { frame, locate }) {
  const { start, end, width } = road
  // Adjacent triangles share vertices, including across the width as the bank changes.
  const rows = Math.ceil(end - start), columns = 4
  const vertices = [], indices = [], uv = []
  for (let j = 0; j <= rows; j++) {
    const s = start + (end - start) * j / rows
    const f = frame(s)
    for (let i = 0; i <= columns; i++) {
      const lane = road.x + (i / columns - 0.5) * width
      const p = roadPoint(f, lane)
      vertices.push(p.x, road.height(s) + p.rise, p.z)
      uv.push(i / columns, j / rows)
      if (j === rows || i === columns) continue
      const a = j * (columns + 1) + i, b = a + columns + 1
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  return { frame, locate, rows, vertices, indices, uv }
}

export function roadPoint(f, lane) {
  return {
    x: f.x + lane * Math.cos(f.yaw), z: (f.z ?? -f.s) + lane * Math.sin(f.yaw),
    rise: lane * Math.tan(f.roll),
  }
}

function section(start, end, width, y, top = y, x = 0, turn) {
  const pitch = Math.atan2(top - y, end - start)
  const length = Math.hypot(end - start, top - y)
  const road = {
    start, end, width, x, pitch, length,
    center: [x, (y + top) / 2, -(start + end) / 2],
    height: turn?.frame ? s => turn.frame(s).y : s => y + (s - start) * Math.tan(pitch),
  }
  if (turn) road.curve = sweepRoad(road, turn.frame ? turn : bend(road, turn))
  return road
}

const baseTracks = [
  {
    name: 'NEON SKYWAY', label: '네온 도시', stars: 1, fog: 0x7920b2, density: 0.014, light: 0xffe6f6, rail: 0xff159b,
  },
  {
    name: 'SKY EXPRESS', label: '공중 고속도로', stars: 1, fog: 0x5194ca, density: 0.011, light: 0xfff8c3, rail: 0x00ffd5,
  },
  {
    name: 'MAGMA RIFT', label: '용암 지대', stars: 2, fog: 0xe64416, density: 0.018, light: 0xff9860, rail: 0xff6800,
  },
  {
    name: 'FROST CAVERN', label: '얼음 동굴', stars: 2, friction: 0.12, fog: 0x68bcd7, density: 0.021, light: 0x95faff, rail: 0x85efff,
  },
  {
    name: 'ORBITAL BASE', label: '우주 정거장', stars: 2, gravity: 14, fog: 0x352975, density: 0.009, light: 0xcba4ff, rail: 0xb260ff,
  },
]

const neonLoop = {
  name: 'NEON LOOP', label: '네온 루프', laps: 2, stars: 2, fog: 0x5630bb, density: 0.012,
  light: 0xd7fcff, rail: 0x19ffd9,
}

const circuitTracks = [
  {
    name: 'CYBER HAIRPIN', label: '사이버 헤어핀', laps: 2, stars: 3, fog: 0x1a3d6e, density: 0.013,
    light: 0x9de7ff, rail: 0x3dffff,
  },
  {
    name: 'SKY FIGURE-8', label: '스카이 8자 서킷', laps: 2, stars: 3, fog: 0x6a2f9e, density: 0.011,
    light: 0xffd0ff, rail: 0xff6ad5,
  },
  {
    name: 'HYPER MEGA TUBE', label: '하이퍼 메가 튜브', stars: 2, fog: 0x0d2f2a, density: 0.01,
    light: 0xc8ffe4, rail: 0x5dffb0,
  },
]

// Stage skips the neon loop so TRACK 07–09 stay aligned with Time Attack cards.
export const tracks = [...baseTracks, ...circuitTracks]
export const timeTracks = [...baseTracks, neonLoop, ...circuitTracks]

export function routeIndex(mode, index) {
  return mode === 'time' || index < 5 ? index : index + 1
}

function chunk({ layout, spin = [], slide = [], hurdles = [], pads = [] }, finish) {
  const road = layout.map(args => section(...args))
  const at = s => road.find(p => s >= p.start && s <= p.end)
  const surface = (s, x) => {
    const p = at(s)
    return p && Math.abs(x - p.x) <= p.width / 2 ? p : null
  }
  const hazards = [
    ...spin.map(([s, spin]) => ({ s, spin })),
    ...slide.map(([s, slide]) => ({ s, slide })),
    ...hurdles.map(s => ({ s })),
  ].map(h => {
    const p = at(h.s), f = p.curve?.frame(h.s)
    const size = h.spin ? [8.4, 0.64, 0.68] : h.slide ? [2.9, 1.6, 1.25] : [p.width, 0.76, 0.65]
    return { ...h, size, x: f?.x ?? 0, z: f?.z ?? -h.s, yaw: f?.yaw ?? 0,
      roll: f?.roll ?? 0, y: p.height(h.s) + (h.spin ? 0.54 : size[1] / 2) }
  })
  const start = road[0].start, end = road.at(-1).end
  const cores = []
  for (let s = Math.max(5, start + 4); s < (finish ?? end) - 2; s += 7) {
    const p = at(s)
    if (!p || hazards.some(h => Math.abs(h.s - s) < 3)) continue
    const f = p.curve?.frame(s)
    const lane = p.x || at(s + 10)?.x || 0
    const { x, z, rise } = f ? roadPoint(f, lane) : { x: lane, z: -s, rise: 0 }
    cores.push({ s, lane, x, z, y: p.height(s) + rise + 1.05 })
  }
  return { road, hazards, cores, pads, start, end, finish, surface, at, checkpoints: [start > 0 ? start + 3 : 0] }
}

export function stage(index) {
  const route = routes[index], path = splinePath(route)
  const layout = []
  let cursor = route.laps ? 0 : -8
  for (const gap of [...path.gaps, { start: path.length }]) {
    layout.push([cursor, gap.start, route.width, 0, 0, 0, path])
    cursor = gap.end
  }
  const part = chunk({ ...route, layout }, path.length - (route.laps ? 0 : 8))
  part.loop = !!route.laps
  part.path = path
  // Dense boost pads on gentle stretches keep circuit tracks feeling fast.
  const pads = new Set(part.pads.filter(s => part.at(s)))
  pads.add(16)
  const step = Math.max(26, Math.round(part.finish / 20))
  for (let s = 16; s < part.finish - 12; s += step) {
    if (!part.at(s) || Math.abs(path.frame(s).curvature) > 0.038) continue
    if (path.gaps.some(g => s > g.start - 12 && s < g.end + 10)) continue
    if (part.hazards.some(h => Math.abs(h.s - s) < 8)) continue
    pads.add(s)
  }
  part.pads = [...pads].sort((a, b) => a - b)
  for (let s = 65; s < part.finish - 20; s++) {
    if (s - part.checkpoints.at(-1) < 65 || !part.at(s)) continue
    if (path.gaps.some(g => s > g.start - 30 && s < g.end + 12)) continue
    if (part.hazards.some(h => s > h.s - 20 && s < h.s + 8)) continue
    part.checkpoints.push(s)
  }
  return part
}

// Each batch contains every kind once, in a new order. All seams meet at y=0.
export function endlessGenerator(random = Math.random) {
  let start = 0
  const bag = ['straight']
  return () => {
    if (!bag.length) bag.push('jump', 'traps', 'boost', 'straight', 'curve')
    const [kind] = bag.splice(Math.floor(random() * bag.length), 1)
    const level = Math.min(1, start / 1500)
    const width = 10 - 2 * level
    const end = start + 60
    const data = { layout: [[start || -8, end, width, 0]] }
    if (kind === 'jump') {
      data.layout = [[start, start + 16, width, 0], [start + 16, start + 24, width, 0, 2.4],
        [start + 30 + 4 * level, end, width, 0]]
    } else if (kind === 'traps') {
      data.spin = [[start + 19, (random() < 0.5 ? -1 : 1) * (1.6 + level)]]
      data.slide = [[start + 46, 1.9 + level]]
    } else if (kind === 'boost') {
      data.pads = [start + 12, start + 34]
    } else if (kind === 'curve') {
      const offset = (random() < 0.5 ? -1 : 1) * (6 - 2 * level)
      data.layout = [[start, end, width, 0, 0, 0, { offset, bank: 3 }]]
    } else if (start) {
      const side = random() < 0.5 ? -1.9 : 1.9
      data.layout = [[start, start + 19, width, 0], [start + 19, end - 12, 5.4 - 2 * level, 0, 0, side],
        [end - 12, end, width, 0]]
    }
    const part = chunk(data)
    start = end
    return part
  }
}
