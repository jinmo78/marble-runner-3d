import { CatmullRomCurve3, Vector3 } from 'three'

// Control points are [x, elevation, z, optional gap length at takeoff].
// A straight run-up and landing flank each jump. Positive yaw turns right.
export const routes = [
  { width: 13, pads: [16, 201], spin: [[126, 1.3]], slide: [[309, 1.6]], points: [
    [0,0,0], [0,0,-33], [14,1,-66], [46,5,-94], [57,7,-129],
    [43,5,-163], [5,1,-196], [-16,0,-230], [-10,1,-264],
    [18,5,-296], [22,3,-331], [0,0,-368], [0,0,-405],
  ] },
  { width: 12, pads: [14, 222, 348], spin: [[97, 1.6], [318, -1.8]], slide: [[254, 2]], points: [
    [0,0,0], [0,0,-46], [-17,4,-80], [-53,9,-104], [-66,10,-135],
    [-66,10,-164,6], [-66,10,-195], [-47,6,-224], [-12,2,-233],
    [16,0,-216], [24,0,-179], [42,3,-148], [82,5,-144], [114,2,-165], [132,0,-210],
  ] },
  { width: 11, pads: [12, 233], spin: [[75, -1.8], [279, 2.2]], slide: [[185, 2.2], [383, 2.5]], points: [
    [0,0,0], [0,0,-31], [18,4,-57], [48,7,-80], [52,8,-104],
    [38,7,-125], [10,5,-133], [-18,3,-127], [-31,1,-101], [-34,0,-62],
    [-54,1,-42], [-82,3,-49], [-94,6,-75], [-94,6,-104,7], [-94,6,-137],
    [-77,4,-170], [-43,0,-195], [-35,0,-232],
  ] },
  { width: 11.5, pads: [35, 305], spin: [[134, 1.7], [374, -1.7]], slide: [[78, 1.8], [297, 2.2]], points: [
    [0,0,0], [0,0,-38], [-23,2,-74], [-62,6,-96], [-80,10,-126],
    [-69,12,-158], [-29,10,-177], [14,6,-159], [53,1,-147], [82,0,-168],
    [86,0,-201], [65,3,-230], [30,6,-241], [-9,6,-241,7], [-44,6,-241],
    [-84,2,-259], [-108,0,-300],
  ] },
  { width: 10, pads: [12, 257, 454], spin: [[65, 2.1], [270, -2.2]], slide: [[194, 2.2], [424, 2.6]], points: [
    [0,0,0], [0,0,-35], [23,5,-64], [54,10,-80], [65,12,-108],
    [65,12,-139,10], [65,12,-177], [49,8,-199], [23,6,-200], [5,4,-178],
    [-2,2,-139], [-22,0,-112], [-49,0,-120], [-60,4,-149], [-60,7,-184],
    [-60,7,-213,11], [-60,7,-252], [-30,4,-280], [6,1,-279], [34,0,-252],
  ] },
  { width: 11, laps: 2, pads: [163], hurdles: [23], points: [
    [0,0,0], [0,0,-33], [17,3,-61], [44,7,-65], [63,8,-47],
    [59,6,-19], [44,3,8], [51,1,33], [72,0,57], [65,0,82],
    [39,2,92], [12,3,79], [0,0,49], [0,0,24],
  ] },
  // Cyber Hairpin: -Z launch spur, rectangle, then west-side return north of start.
  { width: 12, laps: 2, slide: [[300, 1.6]], points: [
    [0, 6, 100], [0, 6, 75], [0, 6, 55],
    [40, 5, 55], [62, 4, 42], [72, 3, 18], [62, 2, -8],
    [48, 1, -32], [55, 1, -58], [32, 1, -72], [0, 1, -78],
    [-32, 1, -72], [-55, 1, -58], [-48, 2, -32], [-62, 3, -8],
    [-72, 4, 18], [-62, 5, 42], [-40, 6, 55],
    [-38, 6, 80], [-32, 6, 110], [-18, 6, 125], [0, 6, 125],
  ] },
  // Sky Figure-8: -Z launch, high/low legs, west return that only merges north of start.
  { width: 11.5, laps: 2, spin: [[180, -1.5]], points: [
    [0, 0, 70], [0, 0, 45], [0, 0, 15], [28, 1, -25], [55, 2, -60],
    [35, 3, -95], [0, 5, -110], [-20, 8, -95], [-25, 11, -55],
    [-5, 13, -25], [25, 14, -10], [55, 12, -35], [70, 9, -70],
    [55, 5, -105], [20, 2, -125], [-20, 1, -125], [-55, 0, -95],
    [-70, 0, -55], [-60, 0, -10], [-52, 0, 40], [-42, 0, 85],
    [-28, 0, 110], [-10, 0, 120], [0, 0, 120],
  ] },
  // Hyper Mega Tube: open downhill sprint, start ≠ finish.
  { width: 12.5, spin: [[200, 1.3]], slide: [[340, 2]], points: [
    [0, 32, 40], [0, 31, 15], [0, 30, -20], [0, 28, -55], [22, 24, -95],
    [48, 20, -145], [32, 16, -200], [-8, 13, -240], [-42, 11, -285],
    [-48, 8, -340], [-15, 6, -385], [28, 4, -430], [48, 3, -485],
    [20, 1, -535], [-12, 0, -580], [0, 0, -625],
  ] },
]

export function routeOutline(index, step = 3) {
  const route = routes[index]
  const path = splinePath(route)
  const points = []
  for (let s = 0; s <= path.length; s += step) {
    const f = path.frame(s)
    points.push([f.x, f.z])
  }
  if (route.laps) points.push(points[0])
  return { points, loop: !!route.laps, length: path.length }
}

const angle = a => Math.atan2(Math.sin(a), Math.cos(a))

export function splinePath({ points, laps }) {
  const loop = !!laps
  const controls = points.map(([x, y, z]) => new Vector3(x, y, z))
  controls.splice(1, 0, controls[0].clone().lerp(controls[1], 0.55))
  const spline = new CatmullRomCurve3(controls, loop, 'centripetal')
  spline.arcLengthDivisions = points.length * 100
  const length = Math.round(spline.getLength())
  const samples = spline.getSpacedPoints(length)
  const index = i => loop ? (i + length) % length : Math.max(0, Math.min(length, i))
  const gaps = []
  points.forEach(([x, , z, gap]) => {
    if (!gap) return
    const start = samples.reduce((best, p, i) =>
      Math.hypot(p.x - x, p.z - z) < Math.hypot(samples[best].x - x, samples[best].z - z) ? i : best, 0)
    gaps.push({ start, end: start + gap })
    for (let j = 0; j <= 10; j++) samples[start - 10 + j].y += 2.7 * (j / 10) ** 1.4
  })
  const yaw = samples.map((_, i) => {
    const a = samples[index(i - 1)], b = samples[index(i + 1)]
    return Math.atan2(b.x - a.x, a.z - b.z)
  })
  // Closed joins can kink one sample; keep start facing the outbound tangent.
  if (loop && samples.length > 2) {
    yaw[0] = Math.atan2(samples[1].x - samples[0].x, samples[0].z - samples[1].z)
  }
  const curvature = yaw.map((_, i) => angle(yaw[index(i + 3)] - yaw[index(i - 3)]) / 6)
  if (loop) curvature[0] = curvature[1]

  function frame(s) {
    if (!loop && s < 0) return { s, x: 0, y: 0, z: -s, yaw: 0, curvature: 0, pitch: 0, roll: 0 }
    s = Math.max(0, Math.min(length, s))
    const i = Math.min(Math.floor(s), length - 1), t = s - i
    const a = samples[i], b = samples[i + 1]
    const k = curvature[i] + t * (curvature[i + 1] - curvature[i])
    return {
      s, x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), y: a.y + t * (b.y - a.y),
      yaw: yaw[i] + t * angle(yaw[i + 1] - yaw[i]), curvature: k,
      pitch: Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)),
      roll: -Math.max(-0.11, Math.min(0.11, 2.3 * k)),
    }
  }

  // Search locally during play so the other leg of a hairpin cannot steal progress.
  function locate({ x, z }, previous) {
    if (!loop && z > 0 && (previous == null || previous < 5)) return { ...frame(-z), lane: x, floorY: 0 }
    let s = 0, nearest = Infinity
    const first = previous == null ? 0 : Math.floor(previous) - 5
    const last = previous == null ? length : first + 11
    for (let j = first; j < last; j++) {
      const i = index(j)
      if (i === length) continue
      const a = samples[i], b = samples[i + 1]
      const dx = b.x - a.x, dz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
      const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2
      if (d < nearest) { nearest = d; s = i + t }
    }
    for (let n = 0; n < 3; n++) {
      if (loop && previous != null) {
        s = [s, s - length, s + length].reduce((a, b) => Math.abs(b - previous) < Math.abs(a - previous) ? b : a)
        s = (s + length) % length
      }
      const f = frame(s)
      const c = Math.cos(f.yaw), d = Math.sin(f.yaw)
      const lane = (x - f.x) * c + (z - f.z) * d
      const along = (x - f.x) * d - (z - f.z) * c
      if (Math.abs(along) < 1e-6 || n === 2) return { ...f, lane, floorY: f.y + lane * Math.tan(f.roll) }
      const next = s + along / Math.max(0.45, (1 - lane * f.curvature) * Math.cos(f.pitch))
      s = loop ? (next + length) % length : Math.max(0, Math.min(length, next))
    }
  }
  return { frame, locate, length, gaps }
}
