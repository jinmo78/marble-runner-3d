import test from 'node:test'
import assert from 'node:assert/strict'
import { createTilt, steering } from '../src/tilt.js'
import { createRace } from '../src/physics.js'

function phone() {
  const host = new EventTarget()
  const storage = new Map()
  host.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  host.DeviceOrientationEvent = {}
  host.screen = { orientation: { angle: 0 } }
  host.move = (beta, gamma) => host.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }))
  return host
}

test('±3° 데드존, ±14° 절반, ±25° 최대 조향 및 ±180° 경계', () => {
  for (const sign of [-1, 1]) {
    assert.equal(steering(sign * 3), 0)
    assert.equal(steering(sign * 14), sign * 0.5)
    assert.equal(steering(sign * 25), sign)
    assert.equal(steering(sign * 70), sign)
  }
  assert.equal(steering(-358), 0)
})

test('기울기 14°에서는 25°의 절반만큼 가속하고 탭으로 점프하며 자동 전진한다', () => {
  function run(degrees) {
    const race = createRace()
    race.update({ tilt: true, x: steering(degrees), jump: true, touchStart: true })
    const { x, y, z } = race.ball.velocity
    assert.ok(y > 0 && z < 0)
    return x
  }
  assert.equal(run(3), 0)
  assert.ok(run(25) > 0)
  assert.ok(Math.abs(run(14) * 2 - run(25)) < 1e-6)
})

test('회전 시 일시적인 센서 누락은 중립으로 처리하고 장시간 누락은 TOUCH로 복귀한다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const host = phone()
  const tilt = createTilt(host, () => {})
  await tilt.toggle()
  host.move(0, 0)
  host.move(0, 23)
  host.move(null, null)
  assert.equal(tilt.x, 0)
  host.move(20, 15)
  t.mock.timers.tick(3000)
  assert.ok(tilt.active)
  assert.equal(tilt.x, 0)
  host.move(null, null)
  t.mock.timers.tick(3000)
  assert.equal(tilt.active, false)
})

test('화면 방향에 따라 축과 부호를 바꾸며 회전·재개·다음 스테이지에서 영점을 다시 잡는다', async () => {
  const host = phone()
  const tilt = createTilt(host, () => {})
  await tilt.toggle()
  for (const [angle, response] of [[0, 1], [90, 0.5], [180, -1], [-90, -0.5]]) {
    host.screen.orientation.angle = angle
    assert.equal(tilt.x, 0)
    host.move(28, -12)
    assert.equal(tilt.x, 0)
    host.move(42, 13)
    assert.equal(tilt.x, response)
  }
  tilt.center()
  assert.equal(tilt.x, 0)
  await tilt.begin()
  host.move(-30, 35)
  assert.equal(tilt.x, 0)
  assert.ok(tilt.active)
  tilt.stop()
  host.move(40, 5)
  assert.equal(tilt.x, 0)
})

test('iOS 권한은 사용자 동작에서 요청하고 저장된 모드를 다음 실행에서 복원한다', async () => {
  const host = phone()
  let requests = 0
  host.DeviceOrientationEvent.requestPermission = async () => { requests++; return 'granted' }
  const tilt = createTilt(host, () => {})
  await tilt.begin()
  assert.equal(requests, 0)
  const permission = tilt.toggle()
  assert.equal(requests, 1)
  await permission
  host.move(0, 0)
  tilt.stop()
  const next = createTilt(host, () => {})
  await next.begin()
  host.move(0, 10)
  assert.ok(next.active)
  next.toggle()
  await next.begin()
  assert.equal(next.active, false)
  assert.equal(requests, 2)
})

test('API 미지원·권한 거부·응답 없음·유효하지 않은 값은 TOUCH로 복귀한다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const sensor of [undefined, { requestPermission: async () => 'denied' }, {}]) {
    const host = phone()
    host.DeviceOrientationEvent = sensor
    let result
    const tilt = createTilt(host, (mode, message) => { result = { mode, message } })
    await tilt.toggle()
    host.move(null, null)
    t.mock.timers.tick(3000)
    host.move(0, 30)
    assert.equal(result.mode, 'touch')
    assert.match(result.message, /TOUCH/)
    assert.equal(tilt.x, 0)
  }
})

test('모드 전환 후 늦게 승인된 센서 요청은 무시한다', async () => {
  const host = phone()
  let allow
  host.DeviceOrientationEvent.requestPermission = () => new Promise(resolve => { allow = resolve })
  const tilt = createTilt(host, () => {})
  const pending = tilt.toggle()
  tilt.stop()
  allow('granted')
  await pending
  host.move(0, 15)
  assert.equal(tilt.active, false)
})
