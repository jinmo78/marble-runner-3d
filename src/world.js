import * as T from 'three'
import { radius } from './course.js'
import { buildTrack, decal, glow, halo } from './track.js'
import { skyline } from './skyline.js'

function makeMarble() {
  // The bands turn with the rigid body; sky and track reflections stay in view space.
  const material = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 objectN, viewN, eye;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        eye = -p.xyz;
        objectN = normal;
        viewN = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 objectN, viewN, eye;
      void main() {
        vec3 n = normalize(viewN);
        vec3 v = normalize(eye);
        vec3 r = reflect(-v, n);
        float rim = pow(1. - max(0., dot(n,v)), 1.35);
        float band = abs(dot(normalize(objectN), normalize(vec3(.55,.82,.13))));
        vec3 c = mix(vec3(.015,.035,.19), vec3(.055,.35,.95), smoothstep(-.5,1.,r.y));
        c += vec3(.31,.12,.38) * exp(-abs(r.y-.18)*5.);
        c += vec3(.62,.025,.44) * exp(-abs(r.y+.35)*24.) * abs(n.x);
        c += vec3(.02,.36,.7) * exp(-abs(r.y+.75)*8.);
        c += vec3(.08,.4,.95)*exp(-abs(band-.26)*12.);
        c = mix(c,vec3(.52,1.,1.),1.-smoothstep(.037,.05,abs(band-.26)));
        c += vec3(.12,.68,.95)*(1.-smoothstep(.006,.015,abs(band-.36)));
        c += vec3(.48,.9,1.) * rim * 1.7;
        float shine = max(0., dot(r, normalize(vec3(-.48,.72,.5))));
        c += vec3(.8,1.,1.)*(pow(shine,65.)+pow(shine,8.)*.42);
        gl_FragColor = vec4(c,1.);
      }`,
  })
  const sphere = new T.Mesh(new T.SphereGeometry(radius, 64, 48), material)
  sphere.castShadow = true
  sphere.add(halo(0x00bcff, 3.7, 0.82))
  return sphere
}

function lowerCity(scene) {
  const blocks = [], strips = [], lights = []
  for (let z = 12; z > -310; z -= 6) {
    for (const side of [-1, 1]) {
      const x = side * (9 + Math.random() * 16)
      const y = -5 - Math.random() * 15
      blocks.push([x, y - 15, z, 4, 30, 4])
      blocks.push([x, y + 0.34, z, 2.6, 0.68, 2.6])
      blocks.push([x, y + 1.48, z, 0.085, 1.6, 0.085])
      lights.push([x, y + 2.28, z, 0.13, 0.16, 0.13])
      lights.push([x - side * 2, y - 3, z + 1.6, 0.04, 5.7, 0.08])
      strips.push([x, y - 0.14, z, 4.05, 0.1, 4.05])
      for (let j = 0; j < 12; j++) strips.push([x, y - 1.5 - j * 0.68, z, 4.02, 0.05, 4.02])
    }
  }
  function batch(data, color) {
    const obj = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ color }), data.length)
    data.forEach(([x, y, z, w, h, d], i) => {
      obj.setMatrixAt(i, new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
    })
    scene.add(obj)
  }
  batch(blocks, 0x080821)
  batch(strips, 0x5033c8)
  batch(lights, 0xff27ae)
}

export function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0x7920b2, 0.014)
  const camera = new T.PerspectiveCamera(56, 1, 0.1, 180)
  const key = new T.DirectionalLight(0xffe6f6, 2.35)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 62 })
  key.shadow.normalBias = 0.025
  key.shadow.bias = -0.0004
  const ambient = new T.HemisphereLight(0xbfcfff, 0x7438ff, 1.75)
  const city = new T.Group()
  scene.add(key, key.target, ambient, city)
  lowerCity(city)
  const track = buildTrack(scene)
  const marble = makeMarble()
  const light = new T.PointLight(0x00cfff, 6, 4.5)
  scene.add(marble, light)
  const shade = decal(scene, new T.MeshBasicMaterial({
    color: 0x030420, map: glow, transparent: true, depthWrite: false,
  }), 0, 0, 0, 2.3, 2.3)
  const target = new T.Vector3(), lightOffset = new T.Vector3(-8, 16, -6)
  let theme, preview, clock, lastRespawns = 0
  camera.rotation.order = 'YXZ'
  function background() {
    scene.background?.dispose()
    scene.background = skyline(Math.min(camera.aspect, 4), theme, preview)
    const offset = camera.aspect < 0.92 ? 0.08 : 0.22
    if (preview) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * offset, 0, innerWidth, innerHeight)
    else camera.clearViewOffset()
  }
  function resize() {
    if (!innerHeight || !innerWidth) return
    const aspect = innerWidth / innerHeight
    camera.aspect = aspect
    camera.fov = aspect < 1 ? 68 : 56
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    renderer.setSize(innerWidth, innerHeight, false)
    if (theme !== undefined) {
      background()
      renderer.render(scene, camera)
    }
  }
  resize()
  window.addEventListener('resize', resize)
  return (race, dt, menu = false) => {
    if (theme !== race.index || preview !== menu) {
      theme = race.index
      preview = menu
      clock = 0
      city.visible = theme === 0
      scene.fog.color.setHex(race.track.fog)
      scene.fog.density = race.track.density
      key.color.setHex(race.track.light)
      ambient.groundColor.setHex(race.track.fog)
      background()
    }
    city.position.z = race.endless ? -Math.floor(race.distance / 120) * 120 : 0
    const p = race.ball.position
    clock += dt
    track(race, clock)
    marble.position.copy(p)
    marble.quaternion.copy(race.ball.quaternion)
    light.position.copy(p)
    const { s, lane, yaw, roll, pitch = 0 } = race.frame
    const c = Math.cos(yaw), d = Math.sin(yaw)
    const floor = race.surface(s, lane)
    shade.visible = !!floor
    if (floor) {
      const y = floor.height(s) + lane * Math.tan(roll)
      shade.position.set(p.x, y + 0.04, p.z)
      shade.rotation.set(floor.pitch - Math.PI / 2, -yaw, roll, 'YZX')
      shade.material.opacity = Math.min(1, 0.85 / Math.max(p.y - y, 0.1))
    }
    key.target.position.set(p.x + 7 * d, p.y, p.z - 7 * c)
    key.position.copy(key.target.position).add(lightOffset)
    if (menu) {
      const mobile = camera.aspect < 0.92
      const angle = (mobile ? -0.12 : -0.32) + Math.sin(clock * 0.22) * 0.15
      const radius = mobile ? 6.4 : 4.45
      camera.position.set(Math.sin(angle) * radius, 2.5 + 0.18 * Math.sin(clock * 0.32), Math.cos(angle) * radius)
      camera.rotation.set(mobile ? -0.33 : -0.215, angle, 0)
    } else {
      const snap = race.respawns !== lastRespawns
      lastRespawns = race.respawns
      const follow = snap || race.status === 'ready' ? 1 : 1 - Math.exp(-10 * dt)
      const delta = -yaw - camera.rotation.y
      const heading = camera.rotation.y + Math.atan2(Math.sin(delta), Math.cos(delta)) * follow
      const tilt = (camera.aspect < 1 ? -0.12 : -0.158) + pitch * 0.55
      camera.rotation.set(tilt, heading, 0)
      target.set(p.x - d * 9 - c * lane * 0.09, Math.max(-0.3, p.y) + 3.6, p.z + c * 9 - d * lane * 0.09)
      camera.position.lerp(target, follow)
    }
    renderer.render(scene, camera)
  }
}
