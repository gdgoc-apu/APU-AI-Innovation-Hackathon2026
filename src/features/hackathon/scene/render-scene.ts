import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createSculpture } from './sculpture'

export function mountScene(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.3
  renderer.domElement.setAttribute('aria-hidden', 'true')
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40)
  const room = new RoomEnvironment()
  const generator = new THREE.PMREMGenerator(renderer)
  const environment = generator.fromScene(room)
  scene.environment = environment.texture
  room.dispose()
  generator.dispose()
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc2b0d9, 2))
  const key = new THREE.DirectionalLight(0xffffff, 3)
  key.position.set(-3, 5, 5)
  scene.add(key)
  const { root, orbit, cloud, satellites } = createSculpture()
  scene.add(root)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let progress = 0
  let visible = false
  let disposed = false
  let frame = 0
  let pointerX = 0
  let pointerY = 0
  const render = () => {
    frame = 0
    if (disposed || !visible || document.hidden) return
    const p = reduced.matches ? 0.25 : progress
    const aspect = Math.max(
      host.clientWidth / Math.max(host.clientHeight, 1),
      0.1,
    )
    camera.aspect = aspect
    const distance = aspect < 1 ? 10 : 8.5
    // Orbit, dolly and rise are tied to scroll, including reverse scrolling.
    const angle = -0.25 + p * 1.5
    camera.position.set(
      Math.sin(angle) * distance,
      1.8 + p * 1.2,
      Math.cos(angle) * distance,
    )
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    root.rotation.y = -0.5 + p * Math.PI * 1.25 + pointerX
    root.rotation.x = 0.12 + pointerY
    root.scale.setScalar(1 + Math.sin(p * Math.PI) * 0.12)
    orbit.rotation.y = p * Math.PI * 0.8
    orbit.rotation.z = -0.35 - p * 1.2
    cloud.position.y = 0.55 + Math.sin(p * Math.PI) * 0.35
    satellites.forEach((node, i) => {
      const spin = p * Math.PI * 2 + i * (Math.PI / 2)
      node.position.set(Math.cos(spin) * 1.55, 0.05, Math.sin(spin) * 1.55)
    })
    renderer.render(scene, camera)
  }
  const requestRender = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(render)
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight, false)
    requestRender()
  })
  resize.observe(host)
  const visibility = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting
    requestRender()
  })
  visibility.observe(host)
  const move = (event: PointerEvent) => {
    if (reduced.matches || event.pointerType !== 'mouse') return
    const bounds = host.getBoundingClientRect()
    pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.16
    pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.08
    requestRender()
  }
  const reset = () => {
    pointerX = 0
    pointerY = 0
    requestRender()
  }
  const lost = (event: Event) => {
    event.preventDefault()
    host.dataset.sceneReady = 'false'
  }
  const restored = () => {
    host.dataset.sceneReady = 'true'
    requestRender()
  }
  host.append(renderer.domElement)
  host.dataset.sceneReady = 'true'
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerleave', reset)
  renderer.domElement.addEventListener('webglcontextlost', lost)
  renderer.domElement.addEventListener('webglcontextrestored', restored)
  document.addEventListener('visibilitychange', requestRender)
  reduced.addEventListener('change', requestRender)
  return {
    update(value: number) {
      progress = value
      requestRender()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      resize.disconnect()
      visibility.disconnect()
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', reset)
      document.removeEventListener('visibilitychange', requestRender)
      reduced.removeEventListener('change', requestRender)
      renderer.domElement.removeEventListener('webglcontextlost', lost)
      renderer.domElement.removeEventListener('webglcontextrestored', restored)
      const materials = new Set<THREE.Material>()
      root.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.LineSegments
        ) {
          object.geometry.dispose()
          if (Array.isArray(object.material))
            object.material.forEach((m) => materials.add(m))
          else materials.add(object.material)
        }
      })
      materials.forEach((m) => m.dispose())
      environment.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      delete host.dataset.sceneReady
    },
  }
}
