import './style.css'
import { createRace, step } from './physics.js'
import { createWorld } from './world.js'
import { controls, showMenu, showStats, showScreen } from './ui.js'
import { saveRecord } from './records.js'

const draw = createWorld(document.querySelector('#game'))
let race, screen, elapsed, last, savedAt

function enter(next, mode = 'title', index = 0) {
  if (race) {
    if (race.endless) saveRecord(race)
    race.dispose()
  }
  input.clear()
  showMenu(null)
  screen = next
  if (screen === 'play') input.begin()
  else input.stop()
  elapsed = savedAt = 0
  race = createRace(mode, index)
  showScreen(screen, race)
  draw(race, 0, screen !== 'play')
  last = performance.now()
}

function start(mode, index = 0) {
  enter('play', mode, index)
}

function restart() {
  if (race.mode !== 'title') start(race.mode, race.index)
}

function pause() {
  if (screen !== 'play') return
  screen = 'paused'
  saveRecord(race)
  input.clear()
  showMenu('paused', race)
}

function escape() {
  if (screen === 'select') return enter('title')
  if (screen === 'play') return pause()
  if (screen !== 'paused') return
  screen = 'play'
  input.resume()
  last = performance.now()
  showMenu(null)
}

function action() {
  if (screen === 'paused') return escape()
  if (race.nextTrack !== null) return start('stage', race.nextTrack)
  restart()
}

const input = controls({ enter, start, pause, escape, restart, action })
enter('title')
window.addEventListener('pagehide', () => saveRecord(race))
window.addEventListener('blur', () => {
  input.clear()
  if (screen === 'play' && race.status === 'running') pause()
})

function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  if (screen === 'title') return draw(race, dt, true)
  if (screen !== 'play') return
  elapsed += dt
  while (elapsed >= step) {
    race.update(input.read(race.status === 'ready'))
    elapsed -= step
  }
  if (race.endless && race.distance >= savedAt + 100) {
    saveRecord(race)
    savedAt = race.distance
  }
  showStats(race)
  draw(race, dt)
  if (race.status === 'won' || race.status === 'lost') {
    screen = race.status
    input.clear()
    input.stop()
    saveRecord(race)
    showMenu(screen, race)
  }
}

requestAnimationFrame(frame)
