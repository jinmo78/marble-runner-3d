import * as C from 'cannon-es'
import { stage, tracks, endlessGenerator, radius, thickness } from './course.js'

export const step = 1 / 120

export function createRace(mode = 'stage', index = 0) {
  const track = tracks[index]
  const endless = mode === 'endless'
  const world = new C.World({ gravity: new C.Vec3(0, -(track.gravity ?? 24), 0) })
  world.defaultContactMaterial.friction = track.friction ?? 0.55
  world.defaultContactMaterial.restitution = 0.12

  function box([w, h, d], type = C.Body.STATIC) {
    const body = new C.Body({ type, shape: new C.Box(new C.Vec3(w / 2, h / 2, d / 2)) })
    world.addBody(body)
    return body
  }

  const chunks = []
  function attach(part) {
    part.floors = part.road.map(p => {
      const body = box([p.width, thickness, p.length])
      body.quaternion.setFromEuler(p.pitch, 0, 0)
      body.position.set(...p.center)
      body.position.y -= Math.cos(p.pitch) * thickness / 2
      body.position.z -= Math.sin(p.pitch) * thickness / 2
      return body
    })
    part.traps = part.hazards.map(h => {
      const body = box(h.size, C.Body.KINEMATIC)
      body.position.set(0, h.y, -h.s)
      body.angularVelocity.y = h.spin ?? 0
      return body
    })
    chunks.push(part)
  }
  function removeFirst() {
    const part = chunks.shift()
    for (const body of [...part.floors, ...part.traps]) world.removeBody(body)
  }
  const generate = endless ? endlessGenerator() : null
  function stream(s) {
    while (!chunks.length || chunks.at(-1).end < s + 175) attach(generate())
    while (chunks[0].end < s - 25) removeFirst()
  }
  if (endless) stream(0)
  else attach(stage(index))
  const goal = chunks[0].finish
  const surface = (s, x) => chunks.find(c => s >= c.start && s <= c.end)?.surface(s, x)
  const ball = new C.Body({
    mass: 1, shape: new C.Sphere(radius), position: new C.Vec3(0, radius, 0),
    linearDamping: 0.07, angularDamping: 0.18,
  })
  world.addBody(ball)

  let collected = 0, distance = 0, boostUntil = 0
  let time = 0, grace = 0.09, jumpBuffer = 0, status = 'ready'
  let cruise = false
  function update({ x = 0, forward = 0, jump = false, touchStart = false, brake = 0, tilt = false }) {
    if (touchStart) cruise = true
    if (cruise && !forward) forward = 1
    if (status === 'ready' && (x || forward || jump)) status = 'running'
    if (status !== 'running') return
    time += step
    const p = ball.position, v = ball.velocity
    if (jump) jumpBuffer = 0.2
    if (jumpBuffer > 0 && grace > 0) {
      v.y = 9.6
      grace = jumpBuffer = 0
    }
    jumpBuffer -= step
    const grounded = grace > 0
    // Limit steering force, not velocity: collisions still throw the marble sideways.
    const steer = (delta, gain, limit) => Math.max(-limit, Math.min(limit, delta * gain))
    const grip = track.friction ? 0.55 : 1
    const centering = cruise && !x
    const lateralLimit = grounded ? (centering ? 60 : 42) * grip : 13
    const lateralGain = grounded ? (centering ? 16 : 9) * grip : 2
    // Full tilt reaches the force limit at 25°, not halfway through the range.
    ball.force.x = steer(x * 9 - v.x, tilt && x ? lateralLimit / 9 : lateralGain, lateralLimit)
    const pace = endless ? 17 + Math.min(distance / 125, 12) + forward * 2 : forward * 20
    const target = (time < boostUntil ? Math.max(0, pace) + 9 : pace) * (1 - brake)
    const gain = brake > 0 ? 4 + 10 * brake : target ? 4 : 1.2 * grip
    ball.force.z = steer(-target - v.z, gain, 30 + 30 * brake) * (grounded ? 1 : 0.22)
    for (const part of chunks) {
      part.traps.forEach((body, i) => {
        const rate = part.hazards[i].slide
        if (rate) body.velocity.x = (3.5 * Math.sin(time * rate) - body.position.x) / step
      })
    }
    world.step(step)

    grace -= step
    if (v.y < 7 && world.contacts.some(c =>
      (c.bi === ball && c.ni.y < -0.65) || (c.bj === ball && c.ni.y > 0.65)
    )) grace = 0.09
    distance = Math.max(distance, -p.z)
    if (endless) stream(distance)
    for (const part of chunks) {
      if (-p.z < part.start - 2 || -p.z > part.end + 2) continue
      for (const core of part.cores) {
        if (!core.taken && Math.hypot(p.x - core.x, p.y - core.y, p.z + core.s) < 1.3) {
          core.taken = true
          collected++
        }
      }
      if (grounded && Math.abs(p.x) < 2.2 && part.pads.some(s => Math.abs(s + p.z) < 2)) {
        boostUntil = time + 1.1
      }
    }
    if (p.y < -7) status = 'lost'
    if (!endless && -p.z >= goal && surface(-p.z, p.x) && p.y >= 2) status = 'won'
  }
  return {
    update, mode, index, track, endless, goal, chunks, ball, surface,
    dispose() {
      while (chunks.length) removeFirst()
      world.removeBody(ball)
    },
    get collected() { return collected },
    get distance() { return Math.floor(distance) },
    get boosted() { return time < boostUntil },
    get time() { return time },
    get status() { return status },
    get nextTrack() {
      return status === 'won' && mode === 'stage' && index + 1 < tracks.length ? index + 1 : null
    },
    get score() { return collected * 100 + (endless ? Math.floor(distance) : 0) },
    get speed() { return Math.hypot(ball.velocity.x, ball.velocity.z) * 3.6 },
  }
}
