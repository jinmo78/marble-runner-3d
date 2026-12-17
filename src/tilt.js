const preference = 'marble-runner:v1:control'
const noSensor = '기울기 센서 값을 받을 수 없어 TOUCH로 전환했습니다.'
const denied = '센서 권한이 허용되지 않아 TOUCH로 전환했습니다.'

export function steering(degrees) {
  const delta = ((degrees + 540) % 360) - 180
  if (Math.abs(delta) <= 3) return 0
  return Math.sign(delta) * Math.min(1, (Math.abs(delta) - 3) / 22)
}

export function createTilt(host, report) {
  let preferred = host.matchMedia?.('(pointer: coarse)').matches ? 'tilt' : 'touch'
  let granted = false
  let mode = 'touch', generation = 0, timer
  let angle, sample, zero
  try { preferred = host.localStorage.getItem(preference) ?? preferred } catch { /* Session only. */ }

  function choose(next) {
    preferred = next
    try { host.localStorage.setItem(preference, next) } catch { /* Session only. */ }
  }

  function select(next, message = '') {
    mode = next
    if (next !== 'checking') choose(next)
    report(next, message)
  }

  function stop() {
    generation++
    clearTimeout(timer)
    host.removeEventListener('deviceorientation', orientation)
    mode = 'touch'
    angle = sample = zero = undefined
  }

  function fallback(message) {
    stop()
    select('touch', message)
  }

  function waitForReading() {
    angle = sample = zero = undefined
    timer = setTimeout(() => fallback(noSensor), 2500)
  }

  function rotation() {
    const value = host.screen.orientation?.angle ?? host.orientation ?? (host.innerWidth > host.innerHeight ? 90 : 0)
    return (value + 360) % 360
  }

  function orientation({ beta, gamma }) {
    const screenAngle = rotation()
    const axis = screenAngle === 90 || screenAngle === 270 ? beta : gamma
    if (!Number.isFinite(axis)) {
      // Some browsers send a null sample during screen rotation.
      if (sample !== undefined) waitForReading()
      return
    }
    if (sample === undefined) clearTimeout(timer)
    sample = screenAngle >= 180 ? -axis : axis
    // Never compare a landscape beta reading with a portrait gamma baseline.
    if (angle !== screenAngle) {
      zero = sample
      angle = screenAngle
    }
    if (mode === 'checking') select('tilt')
  }

  async function enable() {
    const request = ++generation
    const sensor = host.DeviceOrientationEvent
    if (!sensor) return fallback(noSensor)
    select('checking')
    try {
      // Safari requires this call to run directly inside the button gesture.
      if (!granted && typeof sensor.requestPermission === 'function') {
        const permission = await sensor.requestPermission()
        if (generation !== request) return
        if (permission !== 'granted') return fallback(denied)
        granted = true
      }
      host.addEventListener('deviceorientation', orientation)
      // Desktop browsers may expose the API but never provide a valid reading.
      waitForReading()
    } catch {
      if (generation === request) fallback(denied)
    }
  }

  return {
    stop,
    choose,
    get preferred() { return preferred },
    begin() {
      stop()
      if (preferred === 'tilt') return enable()
      report('touch')
    },
    toggle() {
      if (mode === 'touch') return enable()
      fallback('')
    },
    center() { zero = sample },
    get active() { return mode === 'tilt' },
    get x() { return mode === 'tilt' && rotation() === angle ? steering(sample - zero) : 0 },
  }
}
