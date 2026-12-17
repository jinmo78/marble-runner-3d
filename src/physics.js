import * as C from 'cannon-es'
import { stage, tracks, timeTracks, routeIndex, endlessGenerator, radius, thickness, roadPoint } from './course.js'

export const step = 1 / 120

export function createRace(mode = 'stage', index = 0) {
  const track = (mode === 'time' ? timeTracks : tracks)[index]
  const loop = !!track.laps
  const endless = mode === 'endless'
  const route = endless ? 0 : routeIndex(mode, index)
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
      if (p.curve) {
        const shape = new C.Trimesh(p.curve.vertices, p.curve.indices)
        const body = new C.Body({ type: C.Body.STATIC, shape })
        world.addBody(body)
        return body
      }
      const body = box([p.width, thickness, p.length])
      body.quaternion.setFromEuler(p.pitch, 0, 0)
      body.position.set(...p.center)
      body.position.y -= Math.cos(p.pitch) * thickness / 2
      body.position.z -= Math.sin(p.pitch) * thickness / 2
      return body
    })
    part.traps = part.hazards.map(h => {
      const body = box(h.size, C.Body.KINEMATIC)
      body.position.set(h.x, h.y, h.z)
      body.quaternion.setFromEuler(0, -h.yaw, h.roll, 'YZX')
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
  else attach(stage(route))
  const length = chunks[0].finish
  const goal = loop ? length * track.laps : length
  const surface = (s, x) => chunks.find(c => s >= c.start && s <= c.end)?.surface(s, x)
  const spawn = !endless && chunks[0].path ? chunks[0].path.frame(0) : { x: 0, y: 0, z: 0 }
  const ball = new C.Body({
    mass: 1, shape: new C.Sphere(radius),
    position: new C.Vec3(spawn.x, spawn.y + radius + 0.03, spawn.z),
    linearDamping: 0.07, angularDamping: 0.18,
  })
  world.addBody(ball)

  function locate(position, previous) {
    if (!endless) return chunks[0].path.locate(position, previous)
    const s = -position.z
    const curve = chunks.find(c => s >= c.start && s <= c.end)?.at(s)?.curve
    return curve ? curve.locate(position) : { s, lane: position.x, yaw: 0, roll: 0, curvature: 0 }
  }
  let frame = locate(ball.position, 0)
  let collected = 0, distance = 0, boostUntil = 0
  let time = 0, grace = 0.09, jumpBuffer = 0, status = 'ready'
  let cruise = false
  const lapTimes = []
  let nextGate = 1, lapStart = 0
  let checkpoint = 0, savedGate = 1, respawns = 0, respawnTime = -Infinity

  function respawn() {
    const road = chunks.find(part => part.at(checkpoint)).at(checkpoint)
    const f = road.curve?.frame(checkpoint)
    const center = f ? roadPoint(f, 0) : { x: road.x, z: -checkpoint }
    ball.position.set(center.x, road.height(checkpoint) + radius + 0.03, center.z)
    ball.previousPosition.copy(ball.position)
    ball.quaternion.set(0, 0, 0, 1)
    ball.aabbNeedsUpdate = true
    for (const vector of [ball.velocity, ball.angularVelocity, ball.force, ball.torque]) vector.setZero()
    frame = locate(ball.position, checkpoint)
    nextGate = savedGate
    jumpBuffer = boostUntil = 0
    grace = 0.09
    respawns++
    respawnTime = time
  }

  function advanceLap(previous) {
    const { s, lane } = frame
    const delta = s - previous.s
    const crossed = delta < -length / 2
    // Require continuous travel through the three quarter gates, then the line.
    if (!surface(s, lane) || ball.position.y < frame.floorY || Math.abs(crossed ? delta + length : delta) > 2) {
      nextGate = 1
      return
    }
    if (crossed) {
      if (nextGate !== 4) return
      lapTimes.push(time - lapStart)
      lapStart = time
      nextGate = savedGate = 1
      checkpoint = 0
      if (lapTimes.length === track.laps) {
        distance = goal
        status = 'won'
        return
      }
      for (const core of chunks[0].cores) core.taken = false
    }
    const gate = nextGate * length / 4
    if (previous.s < gate && s >= gate && nextGate < 4) nextGate++
    if (s <= nextGate * length / 4) distance = Math.max(distance, lapTimes.length * length + s)
  }

  function update({ x = 0, forward = 0, jump = false, touchStart = false, brake = 0, tilt = false }) {
    if (touchStart) {
      cruise = true
      if (status === 'ready') jump = false
    }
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
    const clamp = (force, limit) => Math.max(-limit, Math.min(limit, force))
    const grip = track.friction ? 0.55 : 1
    const centering = cruise && !x
    const lateralLimit = grounded ? (centering ? 60 : 42) * grip : 13
    const lateralGain = grounded ? (centering ? 16 : 9) * grip : 2
    const c = Math.cos(frame.yaw), d = Math.sin(frame.yaw)
    const lateral = v.x * c + v.z * d
    const speed = v.x * d - v.z * c
    // Sustained half-turns need extra force for rolling inertia and the lane's radius.
    const rolling = endless ? 1 : 1.5 / Math.max(0.5, 1 - frame.lane * frame.curvature)
    const assist = grounded ? speed * speed * frame.curvature * rolling : 0
    const side = (x * 9 - lateral) * (tilt && x ? lateralLimit / 9 : lateralGain)
    const across = assist + clamp(side, lateralLimit)
    const pace = endless ? 17 + Math.min(distance / 125, 12) + forward * 2 : forward * 20
    const target = (time < boostUntil ? Math.max(0, pace) + 9 : pace) * (1 - brake)
    const gain = brake > 0 ? 4 + 10 * brake : target ? 4 : 1.2 * grip
    const along = clamp((target - speed) * gain, 30 + 30 * brake) * (grounded ? 1 : 0.22)
    ball.force.x = c * across + d * along
    ball.force.z = d * across - c * along
    for (const part of chunks) {
      part.traps.forEach((body, i) => {
        const h = part.hazards[i]
        if (!h.slide) return
        const offset = 3.5 * Math.sin(time * h.slide)
        body.velocity.set(
          (h.x + Math.cos(h.yaw) * offset - body.position.x) / step,
          (h.y + Math.tan(h.roll) * offset - body.position.y) / step,
          (h.z + Math.sin(h.yaw) * offset - body.position.z) / step,
        )
      })
    }
    const previous = frame
    world.step(step)
    frame = locate(p, previous.s)
    const current = chunks.find(part => frame.s >= part.start && frame.s <= part.end)
    const road = current?.at(frame.s)
    if (p.y < (frame.floorY ?? road?.height(frame.s) ?? 0) - 3) return respawn()

    grace -= step
    if (v.y < 7 && world.contacts.some(c =>
      (c.bi === ball && c.ni.y < -0.65) || (c.bj === ball && c.ni.y > 0.65)
    )) {
      grace = 0.09
      // Internal triangle edges can kick a rolling sphere up. Keep the bank's
      // vertical motion, but never constrain a jump, landing or ramp exit.
      if (road && grounded && previous.floorY !== undefined && frame.floorY !== undefined) {
        v.y = Math.min(v.y, (frame.floorY - previous.floorY) / step + 0.1)
      }
    }
    if (loop) advanceLap(previous)
    else distance = Math.max(distance, frame.s)
    if (road && Math.abs(frame.lane) < road.width / 2 && p.y >= (frame.floorY ?? road.height(frame.s))) {
      for (const s of current.checkpoints) {
        if (s > checkpoint && previous.s < s && frame.s >= s && (!loop || s <= nextGate * length / 4)) {
          checkpoint = s
          savedGate = nextGate
        }
      }
    }
    if (endless) stream(distance)
    for (const part of chunks) {
      if (frame.s < part.start - 2 || frame.s > part.end + 2) continue
      for (const core of part.cores) {
        if (!core.taken && Math.hypot(p.x - core.x, p.y - core.y, p.z - core.z) < 1.3) {
          core.taken = true
          collected++
        }
      }
      if (grounded && Math.abs(frame.lane) < 2.4 && part.pads.some(s => Math.abs(s - frame.s) < 2.4)) {
        boostUntil = time + 1.45
      }
    }
    if (!endless && !loop && previous.s < goal && frame.s >= goal &&
      surface(frame.s, frame.lane) && p.y >= frame.floorY) status = 'won'
  }
  return {
    update, mode, index, track, endless, goal, chunks, ball, surface, lapTimes,
    get checkpoint() { return checkpoint },
    get respawns() { return respawns },
    get recovering() { return time - respawnTime < 1.15 },
    get lap() { return Math.min(lapTimes.length + 1, track.laps ?? 1) },
    dispose() {
      while (chunks.length) removeFirst()
      world.removeBody(ball)
    },
    get frame() { return frame },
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
