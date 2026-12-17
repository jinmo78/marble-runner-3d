// Top-down neon outline of the active spline (or nearby endless chunks).
export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d')
  let route = null, map = null

  function bounds(points) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const [x, z] of points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
    }
    const pad = Math.max(8, 0.08 * Math.max(maxX - minX, maxZ - minZ, 1))
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad }
  }

  function project(x, z, box, size, margin) {
    const span = Math.max(box.maxX - box.minX, box.maxZ - box.minZ, 1)
    const scale = (size - margin * 2) / span
    return [
      margin + (x - box.minX - (box.maxX - box.minX - span) / 2) * scale,
      margin + (z - box.minZ - (box.maxZ - box.minZ - span) / 2) * scale,
    ]
  }

  function sample(race) {
    const points = []
    if (race.chunks[0]?.path) {
      const path = race.chunks[0].path
      const step = Math.max(2, Math.round(path.length / 140))
      for (let s = 0; s <= path.length; s += step) {
        const f = path.frame(s)
        points.push([f.x, f.z])
      }
      const start = path.frame(0)
      return { points, start: [start.x, start.z], loop: !!race.track.laps, key: `${race.mode}:${race.index}` }
    }
    for (const part of race.chunks) {
      for (const road of part.road) {
        const step = Math.max(2, Math.round((road.end - road.start) / 24))
        for (let s = road.start; s <= road.end; s += step) {
          const f = road.curve?.frame(s)
          points.push(f ? [f.x, f.z] : [road.x, -s])
        }
      }
    }
    return { points, start: points[0], loop: false, key: `endless:${race.chunks[0]?.start}` }
  }

  function show(race) {
    if (race.mode === 'title') {
      canvas.hidden = true
      route = map = null
      return
    }
    const next = sample(race)
    if (!next.points.length) {
      canvas.hidden = true
      route = map = null
      return
    }
    if (route?.key !== next.key) {
      route = next
      map = bounds(next.points)
    }
    canvas.hidden = false
    draw(race)
  }

  function draw(race) {
    if (!route || canvas.hidden) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const size = canvas.clientWidth || 132
    if (canvas.width !== size * dpr) {
      canvas.width = canvas.height = size * dpr
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    const margin = 10
    const to = (x, z) => project(x, z, map, size, margin)

    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#1a3a55'
    ctx.lineWidth = 5
    ctx.beginPath()
    route.points.forEach(([x, z], i) => {
      const [px, pz] = to(x, z)
      i ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz)
    })
    if (route.loop) ctx.closePath()
    ctx.stroke()

    ctx.strokeStyle = '#58faff'
    ctx.shadowColor = '#19e7ff'
    ctx.shadowBlur = 8
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.shadowBlur = 0

    if (route.start) {
      const [sx, sz] = to(...route.start)
      ctx.fillStyle = '#9efcff88'
      ctx.beginPath()
      ctx.arc(sx, sz, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }

    const { x, z } = race.ball.position
    const yaw = race.frame.yaw ?? 0
    const [px, pz] = to(x, z)
    const tip = to(x + Math.sin(yaw) * 7, z - Math.cos(yaw) * 7)
    const left = to(x + Math.sin(yaw - 2.5) * 3.4, z - Math.cos(yaw - 2.5) * 3.4)
    const right = to(x + Math.sin(yaw + 2.5) * 3.4, z - Math.cos(yaw + 2.5) * 3.4)

    ctx.fillStyle = '#58faff'
    ctx.shadowColor = '#ffffff'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.moveTo(tip[0], tip[1])
    ctx.lineTo(left[0], left[1])
    ctx.lineTo(px, pz)
    ctx.lineTo(right[0], right[1])
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.arc(px, pz, 3.6, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.shadowBlur = 0
  }

  function hide() {
    canvas.hidden = true
    route = map = null
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  return { show, draw, hide }
}
