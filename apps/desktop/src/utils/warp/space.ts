/**
 * 3D stage of the warp pipeline.
 *
 * The (already enveloped) flat element is wrapped onto a surface — plane,
 * cylinder or sphere — turned around its centre and projected back onto the
 * element's plane. Coordinates are the element's local units, y down; z
 * points towards the viewer.
 */
import { Box } from './envelope'
import { WarpSettings, has3D } from './settings'

export interface SpacePoint {
  x: number
  y: number
  /** Depth after rotation (towards the viewer is positive). */
  z: number
  /** Projective weight of the perspective divide (1 when orthographic). */
  w: number
  /** Brightness factor from shading, 1 = unchanged. */
  light: number
}

type Vec3 = [number, number, number]

const DEG = Math.PI / 180
const AMBIENT = 0.35
const LIGHT: Vec3 = (() => {
  const v: Vec3 = [-0.35, -0.55, 1]
  const len = Math.hypot(...v)
  return [v[0] / len, v[1] / len, v[2] / len]
})()
const FACING_BRIGHTNESS = AMBIENT + (1 - AMBIENT) * LIGHT[2]

export interface SpaceFrame {
  surface: 'plane' | 'cylinder' | 'sphere'
  /** Surface radius (cylinder / sphere). */
  radius: number
  /** Depth the surface is rotated around. */
  pivotZ: number
  cosX: number
  sinX: number
  cosY: number
  sinY: number
  /** Camera distance, 0 for orthographic. */
  distance: number
  shading: number
}

/** Everything about the 3D stage that does not depend on the point. */
export const spaceFrame = (warp: WarpSettings, box: Box): SpaceFrame => {
  const span = warp.curvature / 100
  let surface = warp.surface
  let radius = 0
  let pivotZ = 0
  if (surface !== 'plane' && span > 0.001) {
    // Cylinder wraps up to all the way round, a sphere up to a hemisphere
    const angle = surface === 'cylinder' ? span * Math.PI * 2 : span * Math.PI
    radius = box.width / angle
    const zMin = angle >= Math.PI ? -2 * radius : radius * Math.cos(angle / 2) - radius
    pivotZ = zMin / 2
  } else {
    surface = 'plane'
  }
  const size = Math.max(box.width, box.height, 1)
  const distance = warp.perspective > 0 ? size * (10 - 8.6 * (warp.perspective / 100)) : 0
  return {
    surface,
    radius,
    pivotZ,
    cosX: Math.cos(warp.rotateX * DEG),
    sinX: Math.sin(warp.rotateX * DEG),
    cosY: Math.cos(warp.rotateY * DEG),
    sinY: Math.sin(warp.rotateY * DEG),
    distance,
    shading: warp.shading / 100,
  }
}

const rotate = (frame: SpaceFrame, [x, y, z]: Vec3): Vec3 => {
  // Turn around Y first, then tilt around X
  const x1 = x * frame.cosY + z * frame.sinY
  const z1 = -x * frame.sinY + z * frame.cosY
  const y2 = y * frame.cosX - z1 * frame.sinX
  const z2 = y * frame.sinX + z1 * frame.cosX
  return [x1, y2, z2]
}

/** Map a flat point (x, y) through the 3D stage. */
export const spacePoint = (frame: SpaceFrame, x: number, y: number): SpacePoint => {
  let p: Vec3
  let n: Vec3
  if (frame.surface === 'cylinder') {
    const phi = x / frame.radius
    p = [frame.radius * Math.sin(phi), y, frame.radius * Math.cos(phi) - frame.radius]
    n = [Math.sin(phi), 0, Math.cos(phi)]
  } else if (frame.surface === 'sphere') {
    const lambda = x / frame.radius
    const beta = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, y / frame.radius))
    const cb = Math.cos(beta)
    p = [frame.radius * cb * Math.sin(lambda), frame.radius * Math.sin(beta), frame.radius * cb * Math.cos(lambda) - frame.radius]
    n = [cb * Math.sin(lambda), Math.sin(beta), cb * Math.cos(lambda)]
  } else {
    p = [x, y, 0]
    n = [0, 0, 1]
  }
  p[2] -= frame.pivotZ
  const [rx, ry, rz] = rotate(frame, p)
  const normal = rotate(frame, n)

  let light = 1
  if (frame.shading > 0) {
    // A flat card turned around shows its (equally lit) back
    const facing = frame.surface === 'plane' && normal[2] < 0 ? -1 : 1
    const dot = facing * (normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2])
    const brightness = AMBIENT + (1 - AMBIENT) * Math.max(0, dot)
    light = 1 + (brightness / FACING_BRIGHTNESS - 1) * frame.shading
  }

  if (!frame.distance) return { x: rx, y: ry, z: rz, w: 1, light }
  // Never let a point reach the camera plane
  const w = Math.max(frame.distance - rz, frame.distance * 0.15) / frame.distance
  return { x: rx / w, y: ry / w, z: rz, w, light }
}

/** Back faces of a closed surface are hidden; a flat card shows both sides. */
export const cullsBackFaces = (warp: WarpSettings, frame: SpaceFrame) => has3D(warp) && frame.surface !== 'plane'

/**
 * Inverse of the 3D stage for one point: the flat point that lands on
 * `target`. Newton iterations from `guess` with a numerical Jacobian —
 * used to drag warp handles while the element is turned in 3D.
 */
export const unprojectSpacePoint = (
  frame: SpaceFrame,
  target: { x: number; y: number },
  guess: { x: number; y: number },
  scale: number,
): { x: number; y: number } => {
  let { x, y } = guess
  const h = Math.max(scale, 1) * 1e-4
  const tolerance = Math.max(scale, 1) * 1e-7
  for (let i = 0; i < 16; i++) {
    const p = spacePoint(frame, x, y)
    const ex = target.x - p.x, ey = target.y - p.y
    if (Math.hypot(ex, ey) < tolerance) break
    const px = spacePoint(frame, x + h, y), py = spacePoint(frame, x, y + h)
    const a = (px.x - p.x) / h, b = (py.x - p.x) / h
    const c = (px.y - p.y) / h, d = (py.y - p.y) / h
    const det = a * d - b * c
    if (Math.abs(det) < 1e-9) break
    let dx = (d * ex - b * ey) / det
    let dy = (-c * ex + a * ey) / det
    // Damp big jumps (near the silhouette the map is nearly singular)
    const limit = scale * 0.5
    const step = Math.hypot(dx, dy)
    if (step > limit) {
      dx *= limit / step
      dy *= limit / step
    }
    x += dx
    y += dy
  }
  return { x, y }
}
