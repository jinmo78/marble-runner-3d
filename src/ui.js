import { tracks } from './course.js'
import { best } from './records.js'
import { backdrop } from './skyline.js'
import { createTilt } from './tilt.js'

const $ = selector => document.querySelector(selector)
const score = $('#score'), time = $('#time'), speed = $('#speed')
const progress = $('#progress'), fill = $('#progress b')
const dialog = $('dialog')
const sound = $('#sound')
const hint = $('#touch-hint')
let audio, muted = false, count = 0, record

if (import.meta.env.MODE === 'pages') {
  const install = $('#install')
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    install.hidden = false
    install.onclick = () => {
      install.hidden = true
      install.onclick = null
      event.prompt()
    }
  })
  window.addEventListener('appinstalled', () => {
    install.hidden = true
    install.onclick = null
  })
}

function play(notes) {
  if (muted || !audio) return
  notes.forEach((hz, index) => {
    const start = audio.currentTime + index * 0.085
    const osc = audio.createOscillator(), gain = audio.createGain()
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0.07, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25)
    osc.connect(gain).connect(audio.destination)
    osc.start(start)
    osc.stop(start + 0.25)
  })
}

function formatTime(seconds) {
  const pad = n => String(Math.floor(n)).padStart(2, '0')
  const ticks = Math.round(seconds * 100)
  return `${pad(ticks / 6000)}:${pad(ticks / 100 % 60)}.${pad(ticks % 100)}`
}

const bestTime = value => value ? formatTime(value) : '--:--.--'
const number = i => `TRACK 0${i + 1}`

function trackCards() {
  const cards = $('#cards')
  tracks.forEach((track, index) => {
    let button = cards.children[index]
    if (!button) {
      button = document.createElement('button')
      button.dataset.track = index
      button.innerHTML = `<canvas width="480" height="320"></canvas>
        <span><small>${number(index)}</small>${track.label}</span>
        <span>BEST TIME <b></b></span><span>TOP SCORE <b></b></span>`
      button.querySelector('canvas').getContext('2d').drawImage(backdrop(1.5, index), 0, 0, 480, 320)
      cards.append(button)
    }
    const [time, score] = button.querySelectorAll('b')
    const current = best(index)
    time.textContent = bestTime(current.time)
    score.textContent = current.score || '—'
  })
}

export function showScreen(screen, race) {
  document.body.dataset.screen = screen
  $('#home').hidden = screen !== 'title'
  $('#select').hidden = screen !== 'select'
  progress.hidden = true
  count = 0
  $('#pickup').getAnimations().forEach(a => a.cancel())
  if (screen === 'select') trackCards()
  if (screen !== 'play') {
    const distance = best('endless').distance
    $('#longest').textContent = distance ? `무한 주행 · 최고 거리 ${distance} m` : '무한 주행 · 최고 거리 도전'
    return
  }
  record = best(race.endless ? 'endless' : race.index)
  $('.track-name b').textContent = race.endless ? 'ENDLESS' : number(race.index)
  $('.track-name span').textContent = race.endless ? 'INFINITE RUN' : race.track.name
  $('#metric').textContent = race.endless ? 'DISTANCE' : 'TIME'
  showStats(race)
}

export function showStats(race) {
  if (race.collected > count) {
    count = race.collected
    play([880, 1320])
    $('#pickup').animate([
      { opacity: 1, transform: 'translate(-50%, 0)' },
      { opacity: 0, transform: 'translate(-50%, -70px)' },
    ], { duration: 650 })
  }
  score.textContent = String(race.score).padStart(6, '0')
  time.textContent = race.endless ? `${race.distance} m` : formatTime(race.time)
  speed.textContent = Math.round(race.speed)
  speed.classList.toggle('boost', race.boosted)
  hint.hidden = race.status !== 'ready'
  progress.hidden = race.endless || race.status === 'ready'
  if (!progress.hidden) fill.style.width = `${Math.min(1, race.distance / race.goal) * 100}%`
  let info = ''
  if (race.mode === 'time') info = `BEST TIME  ${bestTime(record.time)}    /    TOP SCORE  ${record.score || '—'}`
  if (race.endless) info = `BEST  ${Math.max(record.distance, race.distance)} m`
  if (race.status === 'ready') {
    if (race.endless && !matchMedia('(pointer: coarse)').matches) info += '    ·    이동하면 자동 전진'
    if (race.track.friction) info += '    ·    빙판 주의'
    if (race.track.gravity) info += '    ·    저중력'
  }
  if ($('#best').textContent !== info) $('#best').textContent = info
}

export function showMenu(state, race) {
  if (!state) {
    dialog.close()
    document.activeElement.blur()
    return
  }
  const paused = state === 'paused', won = state === 'won'
  const clear = won && race.mode === 'stage' && race.nextTrack === null
  if (!paused) play(won ? [523, 659, 784, 1047, 1319] : [330, 247, 165, 110])
  $('#stage').textContent = race.endless ? 'ENDLESS MODE' : `${number(race.index)}  ·  ${race.track.label}`
  $('#title').textContent = paused ? 'PAUSED' : clear ? 'ALL CLEAR!' : won ? 'GOAL!' : 'GAME OVER'
  let result = `점수 ${race.score}  ·  코어 ${race.collected}${race.endless ? '' : '/' + race.chunks[0].cores.length}\n기록 ${formatTime(race.time)}`
  if (race.endless) result += `\n거리 ${race.distance} m  ·  최고 ${best('endless').distance} m`
  if (race.mode === 'time') {
    const current = best(race.index)
    result += `\n최고 기록 ${bestTime(current.time)}  ·  최고 점수 ${current.score}`
  }
  if (clear) result += '\n축하합니다! 모든 트랙을 완주했습니다.'
  $('#result').textContent = result
  $('#action').textContent = paused ? '계속하기  (Esc)' : race.nextTrack !== null ? 'NEXT TRACK  ›' : '다시 시작  (R)'
  $('#controls').hidden = !paused
  $('#reselect').hidden = race.mode !== 'time'
  dialog.showModal()
  $('#action').focus()
}

export function controls({ enter, start, pause, restart, escape, action }) {
  const held = new Set()
  let jump = false
  function unlock() {
    if (muted || !window.AudioContext) return
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
  }
  function toggleSound() {
    muted = !muted
    sound.classList.toggle('off', muted)
    sound.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기')
    unlock()
    play([660])
    sound.blur()
  }
  function press(code) {
    unlock()
    if (code === 'KeyR') return restart()
    if (code === 'Escape' || code === 'KeyP') return escape()
    if (dialog.open) return
    if (code === 'KeyM') return toggleSound()
    if (document.body.dataset.screen !== 'play') return
    if (code === 'Space') jump = true
    held.add(code)
  }
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const screen = document.body.dataset.screen
    if (screen !== 'play' && event.code.startsWith('Arrow')) {
      event.preventDefault()
      const buttons = [...document.querySelectorAll(screen === 'title' ? '[data-mode]' : '[data-track]')]
      const current = Math.max(0, buttons.indexOf(document.activeElement))
      const dir = ['ArrowUp', 'ArrowLeft'].includes(event.code) ? -1 : 1
      buttons[(current + dir + buttons.length) % buttons.length].focus()
      return
    }
    if (screen !== 'play' && event.code === 'Enter' && document.activeElement === document.body) {
      event.preventDefault()
      if (!event.repeat) $(screen === 'title' ? '[data-mode]' : '[data-track]').click()
      return
    }
    if (event.code === 'Escape' || (event.code === 'Space' && screen === 'play' && !dialog.open)) event.preventDefault()
    if (!event.repeat) press(event.code)
  })
  window.addEventListener('keyup', event => held.delete(event.code))
  const canvas = $('#game')
  let drag = null, touchStart = false
  const control = $('#control'), notice = $('#sensor-notice')
  let noticeTimer
  const tilt = createTilt(window, (mode, message) => {
    const active = mode === 'tilt'
    drag = null
    control.setAttribute('aria-pressed', String(active))
    $('#control-info').textContent = message || (mode === 'checking' ? '센서 확인 중…' :
      active ? '좌우로 기울여 조향 · 화면 탭으로 점프' : '기울기 조작을 켜려면 위 버튼을 누르세요.')
    $('#jump').hidden = active
    hint.firstChild.nodeValue = active ? '화면을 탭해 출발 · 점프' : '화면을 터치해 출발'
    hint.querySelector('span').textContent = active ? '좌우 기울기로 조향' : '좌우로 조향 · 아래로 제동'
    clearTimeout(noticeTimer)
    notice.textContent = dialog.open ? '' : message
    if (notice.textContent) noticeTimer = setTimeout(() => { notice.textContent = '' }, 4000)
  })
  control.onclick = () => tilt.toggle()
  canvas.onpointerdown = event => {
    if (drag || dialog.open || document.body.dataset.screen !== 'play') return
    if (event.pointerType === 'mouse' && !tilt.active) return
    unlock()
    touchStart = true
    if (tilt.active) {
      jump = true
      return
    }
    canvas.setPointerCapture(event.pointerId)
    drag = {
      id: event.pointerId, left: event.clientX, top: event.clientY,
      range: Math.min(92, Math.min(innerWidth, innerHeight) * 0.21),
      x: 0, brake: 0,
    }
  }
  canvas.onpointermove = event => {
    if (drag?.id !== event.pointerId) return
    const { range } = drag
    const dx = Math.max(-range, Math.min(range, event.clientX - drag.left))
    const dy = Math.max(0, Math.min(range, event.clientY - drag.top))
    // Slide the origin at the limits so reversing never requires dragging back across the screen.
    drag.left = event.clientX - dx
    drag.top = event.clientY - dy
    drag.x = Math.sign(dx) * (Math.max(0, Math.abs(dx) / range - 0.06) / 0.94) ** 1.4
    drag.brake = Math.max(0, dy / range - 0.18) / 0.82
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = event => {
    if (drag?.id === event.pointerId) drag = null
  }
  $('#jump').onpointerdown = event => {
    event.preventDefault()
    unlock()
    touchStart = true
    jump = true
  }
  $('#pause').onclick = pause
  dialog.oncancel = event => { event.preventDefault(); escape() }
  $('#action').onclick = action
  $('#to-title').onclick = $('#back').onclick = () => enter('title')
  $('#reselect').onclick = () => enter('select')
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.onclick = () => {
      unlock()
      play([523, 784])
      const mode = button.dataset.mode
      if (mode === 'time') enter('select')
      else start(mode)
    }
  }
  $('#cards').onclick = event => {
    const button = event.target.closest('[data-track]')
    if (button) start('time', Number(button.dataset.track))
  }
  sound.onclick = toggleSound
  const down = (a, b) => Number(held.has(a) || held.has(b))
  return {
    begin() { tilt.begin() },
    resume() { tilt.center() },
    stop() {
      tilt.stop()
      clearTimeout(noticeTimer)
      notice.textContent = ''
    },
    clear() { jump = touchStart = false; drag = null; held.clear() },
    read(ready) {
      if (ready && touchStart) tilt.center()
      const keyboard = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
      const input = {
        tilt: tilt.active,
        x: tilt.active ? (ready ? 0 : tilt.x) : (drag?.x ?? keyboard),
        forward: down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'),
        jump, touchStart, brake: drag?.brake ?? 0,
      }
      jump = touchStart = false
      return input
    },
  }
}
