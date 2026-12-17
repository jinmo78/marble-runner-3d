const session = new Map()

export function best(index) {
  const key = `marble-runner:v1:${index}`
  let data = session.get(key)
  if (!data) {
    try { data = JSON.parse(localStorage.getItem(key)) } catch { /* Storage can be disabled. */ }
  }
  const valid = value => Number.isFinite(value) && value > 0 ? value : 0
  return { time: valid(data?.time), score: valid(data?.score), distance: valid(data?.distance) }
}

export function saveRecord(race) {
  if (race.mode !== 'time' && !race.endless) return
  const id = race.endless ? 'endless' : race.index
  const record = best(id)
  if (race.endless) {
    if (race.distance <= record.distance) return
    record.distance = race.distance
  } else {
    if (race.status !== 'won' && race.status !== 'lost') return
    if (race.status === 'won' && (!record.time || race.time < record.time)) record.time = race.time
    record.score = Math.max(record.score, race.score)
  }
  const key = `marble-runner:v1:${id}`
  try {
    localStorage.setItem(key, JSON.stringify(record))
    session.delete(key)
  } catch {
    session.set(key, record)
  }
}
