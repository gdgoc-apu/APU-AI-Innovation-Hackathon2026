import * as THREE from 'three'

// GDG-aligned palette for the Cloud Innovation hero sculpture.
export const posterPalette = {
  blue: '#4285f4',
  violet: '#3056db',
  pink: '#ea4335',
  green: '#34a853',
  yellow: '#fbbc04',
  ivory: '#fffef8',
  softBlue: '#cfdefa',
  ink: '#191919',
}

/** Procedural cloud + network sculpture — no external model or texture. */
export function createSculpture() {
  const root = new THREE.Group()
  const material = (color: string, extras: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.65,
      clearcoatRoughness: 0.35,
      ...extras,
    })
  const ivory = material(posterPalette.ivory)
  const softBlue = material(posterPalette.softBlue, { roughness: 0.4 })
  const blue = material(posterPalette.blue)
  const green = material(posterPalette.green)
  const yellow = material(posterPalette.yellow)
  const red = material(posterPalette.pink)
  const brand = material(posterPalette.violet)
  const edgeMaterial = new THREE.LineBasicMaterial({
    color: posterPalette.ink,
    transparent: true,
    opacity: 0.28,
  })

  const block = (
    geometry: THREE.BufferGeometry,
    surface: THREE.Material,
    x: number,
    y: number,
    z: number,
    edges = false,
  ) => {
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.position.set(x, y, z)
    if (edges)
      mesh.add(
        new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial),
      )
    root.add(mesh)
    return mesh
  }

  // Low platform: stacked systems / infrastructure.
  block(new THREE.BoxGeometry(2.4, 0.18, 1.6), ivory, 0, -1.15, 0, true)
  block(new THREE.BoxGeometry(1.8, 0.16, 1.2), softBlue, 0, -0.98, 0, true)
  block(new THREE.BoxGeometry(0.55, 0.55, 0.55), brand, -0.75, -0.55, 0.35, true)
  block(new THREE.BoxGeometry(0.45, 0.7, 0.45), ivory, 0.7, -0.45, -0.25, true)
  block(new THREE.BoxGeometry(0.45, 0.18, 0.45), yellow, 0.7, 0.05, -0.25, true)

  // Readable cloud made of soft overlapping spheres (no single “body + eye”).
  const cloud = new THREE.Group()
  const lobes: [number, number, number, number][] = [
    [-0.55, 0.05, 0.05, 0.48],
    [0, 0.28, 0, 0.62],
    [0.55, 0.08, -0.05, 0.5],
    [-0.15, -0.05, 0.2, 0.42],
    [0.25, -0.02, -0.18, 0.4],
  ]
  for (const [x, y, z, r] of lobes) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), ivory)
    lobe.position.set(x, y, z)
    lobe.scale.set(1, 0.78, 0.72)
    cloud.add(lobe)
  }
  // Small accent “nodes” tucked into the cloud — GDG colours.
  ;[
    [red, -0.35, 0.35, 0.35],
    [blue, 0.15, 0.55, 0.15],
    [green, 0.45, 0.2, -0.25],
    [yellow, -0.05, -0.15, 0.4],
  ].forEach(([surface, x, y, z]) => {
    const node = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 12),
      surface as THREE.Material,
    )
    node.position.set(x as number, y as number, z as number)
    cloud.add(node)
  })
  cloud.position.set(0, 0.55, 0)
  root.add(cloud)

  // Network orbit rings around the cloud.
  const orbit = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.035, 10, 96),
    blue,
  )
  ring.rotation.x = Math.PI / 2.2
  orbit.add(ring)
  const ringB = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.02, 8, 96),
    green,
  )
  ringB.rotation.set(Math.PI / 3.2, 0.4, 0.2)
  orbit.add(ringB)

  const satellites = [blue, red, yellow, green].map((surface, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), surface)
    const angle = (i * Math.PI) / 2 + 0.2
    mesh.position.set(Math.cos(angle) * 1.55, 0.05, Math.sin(angle) * 1.55)
    orbit.add(mesh)
    return mesh
  })
  orbit.position.y = 0.55
  root.add(orbit)

  root.rotation.set(0.18, -0.55, 0)
  return { root, orbit, cloud, satellites }
}
