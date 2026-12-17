import test from 'node:test'
import assert from 'node:assert/strict'
import { createRace, step } from '../src/physics.js'
import { radius, tracks } from '../src/course.js'
import { best, saveRecord } from '../src/records.js'

const idle = { forward: 0, x: 0 }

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

test('코어는 한 번만 득점하고 낙하 시 기록을 고정한다', () => {
  const race = createRace()
  for (let i = 0; i < 90; i++) race.update({ forward: 1, x: 0 })
  assert.equal(race.score, 100)
  for (let i = 0; i < 400; i++) race.update({ forward: 0, x: 1 })
  assert.equal(race.status, 'lost')
  const record = race.time
  race.update(idle)
  assert.equal(race.time, record)
  const next = createRace()
  assert.equal(next.status, 'ready')
  assert.equal(next.score, 0)
  assert.equal(next.time, 0)
})

test('키 입력만으로 5개 트랙을 순서대로 완주하고 마지막에는 다음 트랙이 없다', () => {
  let next = 0
  assert.equal(tracks.length, 5)
  for (let index = 0; index < tracks.length; index++) {
    assert.equal(next, index)
    const race = createRace('stage', next)
    assert.equal(race.nextTrack, null)
    assert.equal(race.score + race.time + race.distance, 0)
    const part = race.chunks[0]
    const jumps = part.hazards.map(h => h.s - 6).sort((a, b) => a - b)
    for (let i = 0; i < 30 / step; i++) {
      const { position, velocity } = race.ball
      const s = -position.z
      const target = part.at(s + 14)?.x || part.at(s)?.x || 0
      const delta = target - position.x - velocity.x * (race.track.friction ? 0.25 : 0.14)
      const jump = s >= jumps[0]
      if (jump) jumps.shift()
      race.update({ forward: 1, x: Math.abs(delta) > 0.15 ? Math.sign(delta) : 0, jump })
      if (race.status !== 'running') break
    }
    assert.equal(race.status, 'won', race.track.name)
    assert.ok(-race.ball.position.z >= race.goal)
    assert.ok(race.score >= 2000)
    next = race.nextTrack
    race.dispose()
  }
  assert.equal(next, null)
})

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
    }
    assert.equal(world.bodies.length, bodies)
  }
  assert.equal(seen.size, 3)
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
})
