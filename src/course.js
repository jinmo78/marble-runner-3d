export const radius = 0.68
export const thickness = 0.65

// Course distance increases along -Z. Meshes and colliders share the same top plane.
function section(start, end, width, y, top = y, x = 0) {
  const pitch = Math.atan2(top - y, end - start)
  const length = Math.hypot(end - start, top - y)
  return {
    start, end, width, x, pitch, length,
    center: [x, (y + top) / 2, -(start + end) / 2],
    height: s => y + (s - start) * Math.tan(pitch),
  }
}

export const tracks = [
  {
    name: 'NEON SKYWAY', label: '네온 도시', fog: 0x7920b2, density: 0.014, light: 0xffe6f6, rail: 0xff159b,
    layout: [
      [-8, 20, 9.6, 0], [20, 34, 9.6, 0, 3], [34, 52, 9.6, 3],
      [52, 72, 4.4, 3, 3, 2.5], [72, 92, 10, 3], [92, 104, 10, 3, 0],
      [104, 116, 10, 0], [116, 124, 10, 0, 2.4], [130, 158, 11, 0],
      [158, 179, 4, 0, 2, -2.5], [179, 204, 10, 2], [204, 212, 10, 2, 4.4], [219, 247, 11, 2],
    ],
    spin: [[42, 1.6], [144, -2.1], [198, 2]], slide: [[82, 2.1], [188, 2.6]],
  },
  {
    name: 'SKY EXPRESS', label: '공중 고속도로', fog: 0x5194ca, density: 0.011, light: 0xfff8c3, rail: 0x00ffd5,
    layout: [
      [-8, 42, 11, 0], [42, 50, 11, 0, 2.4], [57, 78, 11, 0],
      [78, 106, 5.2, 0, 3, -2.5], [106, 139, 10, 3], [139, 147, 10, 3, 5.4],
      [155, 185, 11, 3], [185, 212, 4.8, 3, 2, 2.5], [212, 259, 11, 2],
    ],
    spin: [[66, 1.9], [127, -1.9], [227, 2.2]], slide: [[31, 2.2], [114, 2.4], [169, 2.8]],
    pads: [12, 134],
  },
  {
    name: 'MAGMA RIFT', label: '용암 지대', fog: 0xe64416, density: 0.018, light: 0xff9860, rail: 0xff6800,
    layout: [
      [-8, 32, 10, 0], [32, 53, 4, 0, 2, 2.4], [53, 84, 10, 2],
      [84, 92, 10, 2, 4.4], [100, 131, 11, 2], [131, 139, 11, 2, 4.4],
      [147, 172, 10, 2], [172, 194, 4.2, 2, 2, -2.4], [194, 224, 10, 2],
      [224, 232, 10, 2, 4.4], [240, 278, 11, 2],
    ],
    spin: [[22, -1.8], [62, 2], [119, -2.3], [160, 2.5], [214, 2.1]],
    slide: [[77, 2.1], [201, 2.6], [256, 2.4]],
  },
  {
    name: 'FROST CAVERN', label: '얼음 동굴', friction: 0.12, fog: 0x68bcd7, density: 0.021, light: 0x95faff, rail: 0x85efff,
    layout: [
      [-8, 29, 11, 0], [29, 48, 11, 0, 3], [48, 70, 10, 3],
      [70, 100, 5, 3, 3, -2.5], [100, 132, 11, 3], [132, 157, 5, 3, 0, 2.5],
      [157, 187, 11, 0], [187, 195, 11, 0, 2.4], [202, 224, 11, 0],
      [224, 246, 5, 0, 2, -2.5], [246, 282, 11, 2],
    ],
    spin: [[21, 1.9], [112, -2.2], [178, 2.3], [259, -2.1]], slide: [[57, 2.5], [166, 2.1], [215, 2.3]],
  },
  {
    name: 'ORBITAL BASE', label: '우주 정거장', gravity: 14, fog: 0x352975, density: 0.009, light: 0xcba4ff, rail: 0xb260ff,
    layout: [
      [-8, 38, 10, 0], [38, 46, 10, 0, 2.4], [59, 92, 11, 0],
      [92, 119, 4, 0, 2, 2.5], [119, 150, 10, 2], [150, 158, 10, 2, 4.4],
      [171, 204, 11, 2], [204, 232, 4, 2, 2, -2.5], [232, 258, 10, 2],
      [258, 266, 10, 2, 4.4], [279, 319, 11, 2],
    ],
    spin: [[28, 2.3], [81, -2.2], [138, 2.5], [191, -2.4], [298, 2.8]],
    slide: [[126, 2.2], [247, 2.4]],
  },
]

const neonCores = [
  [5], [10, 0.95], [16, 2], [23, 2.5], [29, 2.5], [36, 2.5], [48, 2.5],
  [55, 2.5], [62, 2.5], [69, 2.5], [77, 1.5], [87, -2],
  [96, -2], [106], [114], [121], [127, 0, 4.2],
  [136], [151, -2.5], [161, -2.5], [168, -2.5], [175, -2.5],
  [183, -1], [194], [202], [209], [215, 0, 6.2], [225], [232],
]

function chunk({ layout, spin = [], slide = [], pads = [] }, finish, placements) {
  const road = layout.map(args => section(...args))
  const at = s => road.find(p => s >= p.start && s <= p.end)
  const surface = (s, x) => {
    const p = at(s)
    return p && Math.abs(x - p.x) <= p.width / 2 ? p : null
  }
  const hazards = [
    ...spin.map(([s, spin]) => ({ s, spin })),
    ...slide.map(([s, slide]) => ({ s, slide })),
  ].map(h => ({
    ...h, y: at(h.s).height(h.s) + (h.spin ? 0.54 : 0.8),
    size: h.spin ? [8.4, 0.64, 0.68] : [2.9, 1.6, 1.25],
  }))
  const start = road[0].start, end = road.at(-1).end
  if (!placements) {
    placements = []
    for (let s = Math.max(5, start + 4); s < (finish ?? end) - 2; s += 7) {
      const p = at(s)
      if (!p || hazards.some(h => Math.abs(h.s - s) < 3)) continue
      const next = at(s + 10)
      placements.push([s, p.x || next?.x || 0])
    }
  }
  const cores = placements.map(([s, x = 0, air]) => ({ s, x, y: air ?? at(s).height(s) + 1.05 }))
  return { road, hazards, cores, pads, start, end, finish, surface, at }
}

export function stage(index) {
  const track = tracks[index]
  return chunk(track, track.layout.at(-1)[1] - 9, index === 0 ? neonCores : null)
}

// Each batch contains every kind once, in a new order. All seams meet at y=0.
export function endlessGenerator(random = Math.random) {
  let start = 0
  const bag = ['straight']
  return () => {
    if (!bag.length) bag.push('jump', 'traps', 'boost', 'straight')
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
