import test from 'node:test'
import assert from 'node:assert/strict'
import { createRace, step } from '../src/physics.js'
import { radius, roadPoint, tracks, timeTracks } from '../src/course.js'
import { best, saveRecord } from '../src/records.js'

const idle = { forward: 0, x: 0 }

function drive(race, seconds, steer = () => ({ forward: 1 })) {
  for (let i = 0; i < seconds / step; i++) {
    race.update(steer(race))
    if (race.status !== 'running' && race.status !== 'ready') break
  }
}

function centerSteer(race, jumpAt = []) {
  const { velocity } = race.ball
  const { s, lane, yaw } = race.frame
  const lateral = velocity.x * Math.cos(yaw) + velocity.z * Math.sin(yaw)
  const delta = -lane - lateral * (race.track.friction ? 0.25 : 0.14)
  const progress = s + (race.chunks[0].finish ?? 0) * race.lapTimes.length
  let jump = progress >= jumpAt[0]
  if (jump) jumpAt.shift()
  for (const gap of race.chunks[0].path?.gaps ?? []) {
    if (s >= gap.start - 7 && s < gap.start) jump = true
  }
  return { forward: 1.15, x: Math.abs(delta) > 0.15 ? Math.sign(delta) : 0, jump }
}

test('첫 입력 전에는 대기하고 공중에서 연속 점프하지 않는다', () => {
  const race = createRace()
  race.update(idle)
  assert.equal(race.time, 0)
  race.update({ ...idle, jump: true })
  for (let i = 0; i < 30; i++) race.update(idle)
  assert.ok(race.ball.position.y > radius + 1)
  const before = race.ball.velocity.y
  race.update({ ...idle, jump: true })
  assert.ok(race.ball.velocity.y < before)
})

test('코어는 한 번만 득점하고 낙하 시 체크포인트로 복귀한다', () => {
  const race = createRace()
  for (let i = 0; i < 90; i++) race.update({ forward: 1, x: 0 })
  assert.equal(race.score, 100)
  const score = race.score, time = race.time, mark = race.checkpoint
  race.ball.position.y = -20
  for (let i = 0; i < 5; i++) race.update({ forward: 1 })
  assert.equal(race.status, 'running')
  assert.ok(race.respawns >= 1)
  assert.equal(race.score, score)
  assert.ok(race.time > time)
  assert.ok(Math.abs(race.frame.s - mark) < 4)
  race.dispose()
})

test('TRACK 01 스플라인은 메쉬와 콜라이더가 같고 뱅크가 커브 안쪽을 향한다', () => {
  const race = createRace()
  const part = race.chunks[0]
  const road = part.road[0]
  const collider = part.floors[0].shapes[0]
  assert.deepEqual(collider.vertices, Float32Array.from(road.curve.vertices))
  assert.deepEqual([...collider.indices], road.curve.indices)
  assert.ok(road.curve.rows > 50)
  for (const s of [40, 120, 280]) {
    const f = road.curve.frame(s)
    assert.ok(f.curvature * f.roll < 0)
    for (const lane of [-4, 0, 4]) {
      const projected = road.curve.locate(roadPoint(f, lane), s)
      assert.ok(Math.abs(projected.lane - lane) < 0.05 && Math.abs(projected.s - s) < 0.05)
    }
  }
  race.dispose()
})

test('키 입력만으로 스테이지를 순서대로 완주하고 마지막에는 다음 트랙이 없다', () => {
  let next = 0
  assert.equal(tracks.length, 8)
  assert.equal(timeTracks.length, 9)
  assert.deepEqual(timeTracks.slice(6).map(t => t.name), [
    'CYBER HAIRPIN', 'SKY FIGURE-8', 'HYPER MEGA TUBE',
  ])
  for (let index = 0; index < tracks.length; index++) {
    assert.equal(next, index)
    const race = createRace('stage', next)
    const part = race.chunks[0]
    assert.ok(part.path && part.road.some(p => p.curve))
    assert.ok(part.checkpoints.length >= 3)
    assert.ok(part.path.gaps.every(g => part.pads.every(s => s < g.start - 2 || s > g.end + 2)))
    const jumps = part.hazards.filter(h => !h.slide).map(h => h.s - 6).sort((a, b) => a - b)
    const budget = race.track.laps ? 100 : 50
    drive(race, budget, () => centerSteer(race, jumps))
    assert.equal(race.status, 'won', race.track.name)
    assert.ok(race.score >= 1200)
    assert.ok(race.respawns < 5, race.track.name)
    next = race.nextTrack
    race.dispose()
  }
  assert.equal(next, null)
})

test('네온 루프는 타임어택 전용이며 출발선에서 좌표가 이어진다', () => {
  assert.equal(timeTracks[5].name, 'NEON LOOP')
  assert.equal(tracks.some(t => t.name === 'NEON LOOP'), false)
  const race = createRace('time', 5)
  const { frame, locate, length } = race.chunks[0].path
  assert.equal(race.goal, length * 2)
  for (const lane of [-4, 0, 4]) {
    assert.ok(Math.hypot(
      ...['x', 'z'].map(k => roadPoint(frame(0), lane)[k] - roadPoint(frame(length), lane)[k]),
    ) < 0.05)
    for (let s = 0; s < length; s += 8) {
      const found = locate(roadPoint(frame(s), lane), s)
      assert.ok(Math.abs(found.s - s) < 0.2 && Math.abs(found.lane - lane) < 0.05)
    }
  }
  race.dispose()
})

test('출발선 왕복, 역주행, 체크포인트 건너뛰기로 랩을 얻지 못한다', () => {
  const race = createRace('time', 5)
  const { frame, length } = race.chunks[0].path
  function move(s) {
    const p = frame(s)
    race.ball.position.set(p.x, radius + p.y, p.z)
    race.ball.velocity.setZero()
    race.update({ forward: 1 })
  }
  for (const s of [0, length - 0.1, 0.1, length - 0.1, 0.1]) move(s)
  assert.equal(race.distance, 0)
  for (let s = length - 1; s >= 0; s--) move(s)
  for (const s of [length / 4, length / 2, length * 3 / 4, length - 1, 0]) move(s)
  assert.equal(race.lap, 1)
  assert.deepEqual(race.lapTimes, [])
  assert.equal(race.status, 'running')
  race.dispose()
})

for (const tilt of [false, true]) {
  test(`네온 루프 ${tilt ? '기울기' : '키보드'} 주행: 1랩 코어 복구, 2랩 종료와 재시작`, () => {
    const race = createRace('time', 5)
    const part = race.chunks[0]
    const length = part.finish
    const jumps = part.hazards.map(h => h.s - 6)
    const targets = [...jumps, ...jumps.map(s => s + length)]
    let firstScore = 0, boosted = false
    for (let i = 0; i < 55 / step; i++) {
      const { s, yaw, lane } = race.frame
      const v = race.ball.velocity
      const lateral = v.x * Math.cos(yaw) + v.z * Math.sin(yaw)
      const delta = -lane - lateral * 0.15
      const x = tilt ? Math.max(-1, Math.min(1, delta * 0.7)) : Math.abs(delta) > 0.2 ? Math.sign(delta) : 0
      const jump = s + length * race.lapTimes.length >= targets[0]
      if (jump) targets.shift()
      race.update({ x, tilt, forward: tilt ? 0 : 1, touchStart: tilt && i === 0, jump })
      boosted ||= race.boosted
      if (race.lap === 2 && !firstScore) {
        assert.equal(race.status, 'running')
        assert.equal(race.distance, length)
        assert.ok(race.speed > 50 && race.score > 0)
        assert.ok(part.cores.every(c => !c.taken))
        firstScore = race.score
      }
      if (race.status !== 'running') break
    }
    assert.equal(race.status, 'won')
    assert.ok(boosted && firstScore && race.score > firstScore)
    assert.equal(race.distance, length * 2)
    assert.equal(race.lapTimes.length, 2)
    const total = race.time
    assert.ok(Math.abs(race.lapTimes[0] + race.lapTimes[1] - total) < 1e-8)
    race.update({ forward: 1 })
    assert.equal(race.time, total)
    assert.equal(race.nextTrack, null)
    race.dispose()
    const next = createRace('time', 5)
    assert.equal(next.lap, 1)
    assert.equal(next.time + next.score + next.distance, 0)
    assert.deepEqual(next.lapTimes, [])
    next.dispose()
  })
}

test('무한 모드는 계속 생성해도 과거 구간과 충돌체를 남기지 않는다', () => {
  const race = createRace('endless')
  const world = race.ball.world
  const seen = new Set()
  for (let i = 0; i < 500; i++) {
    race.ball.position.set(0, radius, -60 * i)
    race.ball.velocity.setZero()
    race.update({ forward: 1 })
    assert.equal(race.status, 'running')
    assert.ok(race.chunks.length <= 5)
    let bodies = 1
    for (const c of race.chunks) {
      assert.ok(c.end >= race.distance - 25)
      bodies += c.road.length + c.hazards.length
      if (c.pads.length) seen.add('boost')
      if (c.hazards.length) seen.add('trap')
      if (c.road.some(p => p.pitch > 0)) seen.add('jump')
      if (c.road.some(p => p.curve)) seen.add('curve')
    }
    assert.equal(world.bodies.length, bodies)
  }
  assert.equal(seen.size, 4)
  assert.equal(race.distance, 29940)
  race.dispose()
  assert.equal(world.bodies.length, 0)
  assert.equal(race.chunks.length, 0)
})

test('트랙별 최고 시간·점수와 무한 최고 거리를 각각 저장한다', t => {
  const storage = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  const run = { mode: 'time', index: 1, status: 'won', score: 500, time: 18 }
  saveRecord(run)
  saveRecord({ ...run, score: 300, time: 16 })
  saveRecord({ ...run, status: 'lost', score: 100, time: 2 })
  saveRecord({ ...run, mode: 'stage', score: 900, time: 12 })
  saveRecord({ ...run, index: 2 })
  saveRecord({ endless: true, distance: 415 })
  saveRecord({ endless: true, distance: 200 })
  assert.equal(storage.size, 3)
  assert.equal(best(1).time, 16)
  assert.equal(best(1).score, 500)
  assert.equal(best(2).time, 18)
  assert.equal(best('endless').distance, 415)
  saveRecord({ ...run, index: 5, status: 'running', time: 18 })
  assert.equal(best(5).time, 0)
  saveRecord({ ...run, index: 5, time: 37, score: 8500 })
  assert.deepEqual(best(5), { time: 37, score: 8500, distance: 0 })
  assert.equal(best(1).time, 16)
  assert.equal(best('endless').distance, 415)
})
