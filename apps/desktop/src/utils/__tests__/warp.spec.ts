import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CORNERS, DEFAULT_POINTS, WARP_PRESETS, applyWarp3DPreset, applyWarpPreset, buildWarpMesh, computeWarpGeometry,
  createWarpMapper, envelopePoint, fitEnvelopePatch, isEnvelopeIdentity, isWarpActive, normalizeWarp, patchMap, quadMap,
  spaceFrame, spacePoint, unprojectSpacePoint, warpedBoxSize,
} from '../warp'

const box = { width: 400, height: 100 }
const close = (a: { x: number; y: number }, b: { x: number; y: number }, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
}

describe('warp settings', () => {
  it('fills defaults and clamps hand-edited values', () => {
    const warp = normalizeWarp({ kind: 'wave', bend: 500, rotateX: -200, frequency: 0, corners: [1, 2, 3] as any })
    expect(warp.kind).toBe('wave')
    expect(warp.bend).toBe(100)
    expect(warp.rotateX).toBe(-85)
    expect(warp.frequency).toBe(0.25)
    expect(warp.corners).toBeUndefined()
    expect(normalizeWarp({ kind: 'nonsense' as any }).kind).toBe('none')
  })

  it('is only active when something changes', () => {
    expect(isWarpActive(undefined)).toBe(false)
    expect(isWarpActive(normalizeWarp({ kind: 'arch', bend: 0 }))).toBe(false)
    expect(isWarpActive(normalizeWarp({ kind: 'arch', bend: 20 }))).toBe(true)
    expect(isWarpActive(normalizeWarp({ kind: 'distort', corners: [...DEFAULT_CORNERS] }))).toBe(false)
    expect(isWarpActive(normalizeWarp({ kind: 'custom', points: [...DEFAULT_POINTS] }))).toBe(false)
    expect(isWarpActive(normalizeWarp({ rotateY: 30 }))).toBe(true)
    expect(isWarpActive(normalizeWarp({ surface: 'cylinder', curvature: 40 }))).toBe(true)
    expect(isWarpActive(normalizeWarp({ depth: 10 }))).toBe(true)
  })

  it('swaps the 2D preset but keeps 3D and extrusion, and vice versa', () => {
    const turned = normalizeWarp({ kind: 'arch', bend: 30, rotateY: 40, depth: 12 })
    const wave = applyWarpPreset(turned, 'wave')
    expect(wave).toMatchObject({ kind: 'wave', bend: 40, rotateY: 40, depth: 12 })
    const distort = applyWarpPreset(turned, 'distort')
    expect(distort.corners).toHaveLength(8)
    const globe = applyWarp3DPreset(turned, 'globe')
    expect(globe).toMatchObject({ kind: 'arch', bend: 30, surface: 'sphere' })
  })
})

describe('warp envelopes', () => {
  it('leaves the box untouched for every preset at zero strength', () => {
    for (const { kind } of WARP_PRESETS) {
      const warp = normalizeWarp({ kind })
      if (!isEnvelopeIdentity(warp)) continue
      for (const [u, v] of [[0, 0], [1, 0], [0.3, 0.7], [1, 1]]) {
        const p = envelopePoint(warp, u, v, box)
        close(p, { x: (u - 0.5) * box.width, y: (v - 0.5) * box.height })
      }
    }
  })

  it('bends Arch around a circle, keeping the centre line length', () => {
    const warp = normalizeWarp({ kind: 'arch', bend: 50 })
    const middle = envelopePoint(warp, 0.5, 0.5, box)
    const left = envelopePoint(warp, 0, 0.5, box)
    const right = envelopePoint(warp, 1, 0.5, box)
    close(middle, { x: 0, y: 0 })
    // A rainbow: ends drop below the middle, symmetric
    expect(left.y).toBeGreaterThan(10)
    expect(left.y).toBeCloseTo(right.y, 6)
    expect(left.x).toBeCloseTo(-right.x, 6)
    // At bend 50 the 400 long centre line spans a quarter circle
    const radius = box.width / (Math.PI / 2)
    expect(Math.hypot(right.x, right.y - radius)).toBeCloseTo(radius, 6)
    // Negative bend smiles
    expect(envelopePoint(normalizeWarp({ kind: 'arch', bend: -50 }), 0, 0.5, box).y).toBeLessThan(-10)
  })

  it('closes a full Circle', () => {
    const warp = normalizeWarp({ kind: 'circle', bend: 100 })
    close(envelopePoint(warp, 0, 0.5, box), envelopePoint(warp, 1, 0.5, box), 4)
  })

  it('maps the square onto any quad, projectively', () => {
    const corners = [0.1, 0, 0.9, 0.2, 1, 1, 0, 0.8]
    close(quadMap(corners, 0, 0), { x: 0.1, y: 0 })
    close(quadMap(corners, 1, 0), { x: 0.9, y: 0.2 })
    close(quadMap(corners, 1, 1), { x: 1, y: 1 })
    close(quadMap(corners, 0, 1), { x: 0, y: 0.8 })
    // The centre lands where the quad's diagonals cross (perspective, not bilinear)
    const c = quadMap(corners, 0.5, 0.5)
    const cross = (px: number, py: number, qx: number, qy: number) => px * qy - py * qx
    const [ax, ay, , , cx, cy] = corners
    expect(cross(cx - ax, cy - ay, c.x - ax, c.y - ay)).toBeCloseTo(0, 6)
  })

  it('evaluates the identity Bézier net as the box', () => {
    for (const [u, v] of [[0, 0], [0.25, 0.8], [1, 1]]) close(patchMap(DEFAULT_POINTS, u, v), { x: u, y: v })
  })

  it('fits a preset into an editable Custom net', () => {
    expect(fitEnvelopePatch(normalizeWarp({ kind: 'none' }), box).map((v) => +v.toFixed(4)))
      .toEqual(DEFAULT_POINTS.map((v) => +v.toFixed(4)))
    const arch = normalizeWarp({ kind: 'arcUpper', bend: 60 })
    const custom = normalizeWarp({ kind: 'custom', points: fitEnvelopePatch(arch, box) })
    for (const [u, v] of [[0, 0], [1, 1], [0.5, 0], [0.25, 0.5]]) {
      const want = envelopePoint(arch, u, v, box)
      const got = envelopePoint(custom, u, v, box)
      expect(Math.hypot(want.x - got.x, want.y - got.y)).toBeLessThan(1)
    }
  })
})

describe('warp 3D stage', () => {
  it('foreshortens a card turned edge-on (orthographic)', () => {
    const frame = spaceFrame(normalizeWarp({ rotateY: 90, perspective: 0 }), box)
    expect(spacePoint(frame, 200, 30).x).toBeCloseTo(0, 6)
    expect(spacePoint(frame, 200, 30).y).toBeCloseTo(30, 6)
  })

  it('makes the near side bigger with perspective', () => {
    const frame = spaceFrame(normalizeWarp({ rotateY: 40, perspective: 80 }), box)
    // Positive turn sends the right side away: the left edge is taller
    const leftEdge = spacePoint(frame, -200, 50).y - spacePoint(frame, -200, -50).y
    const rightEdge = spacePoint(frame, 200, 50).y - spacePoint(frame, 200, -50).y
    expect(leftEdge).toBeGreaterThan(rightEdge)
  })

  it('wraps a cylinder around its axis and shades away from the light', () => {
    const frame = spaceFrame(normalizeWarp({ surface: 'cylinder', curvature: 25, perspective: 0, shading: 100 }), box)
    // A quarter turn: the 400 wide label spans a 90° arc
    const radius = box.width / (Math.PI / 2)
    expect(spacePoint(frame, 200, 0).x).toBeCloseTo(radius * Math.SQRT1_2, 6)
    expect(spacePoint(frame, 0, 0).light).toBeCloseTo(1, 6)
    expect(spacePoint(frame, 200, 0).light).toBeLessThan(spacePoint(frame, -200, 0).light)
  })

  it('inverts the 3D stage to drag handles on turned elements', () => {
    const frame = spaceFrame(normalizeWarp({ surface: 'sphere', curvature: 60, rotateX: 20, rotateY: -30, perspective: 50 }), box)
    const flat = { x: 60, y: -20 }
    const projected = spacePoint(frame, flat.x, flat.y)
    close(unprojectSpacePoint(frame, projected, { x: 0, y: 0 }, 400), flat, 2)
  })
})

describe('warp geometry and mesh', () => {
  it('measures the warped box and recentres on it', () => {
    const plain = computeWarpGeometry(normalizeWarp({}), box)
    expect(plain.width).toBeCloseTo(400, 6)
    expect(plain.height).toBeCloseTo(100, 6)
    close(plain.offset, { x: 0, y: 0 })

    // Arch: the outer (top) line is the longest, its ends set the width;
    // the ends drop, so the box grows downwards from the unmoved top middle
    const radius = box.width / (Math.PI / 2)
    const arch = computeWarpGeometry(normalizeWarp({ kind: 'arch', bend: 50 }), box)
    expect(arch.width).toBeCloseTo(2 * (radius + 50) * Math.SQRT1_2, 4)
    expect(arch.bounds.y0).toBeCloseTo(-50, 6)
    expect(arch.height).toBeGreaterThan(100)
    expect(arch.offset.y).toBeGreaterThan(0)
  })

  it('grows the box by the extrusion', () => {
    const geometry = computeWarpGeometry(normalizeWarp({ depth: 20, depthAngle: 0 }), box)
    // 20% of the shorter side, to the right
    expect(geometry.extrude.x).toBeCloseTo(20, 6)
    expect(geometry.width).toBeCloseTo(420, 6)
    expect(geometry.offset.x).toBeCloseTo(10, 6)
    expect(warpedBoxSize(400, 100, { depth: 20, depthAngle: 0 })).toEqual({ width: geometry.width, height: geometry.height })
    expect(warpedBoxSize(400, 100, { kind: 'arch', bend: 0 })).toBeNull()
  })

  it('samples the box plus margins with texture coordinates over the whole source', () => {
    const warp = normalizeWarp({ kind: 'wave', bend: 40 })
    const mesh = buildWarpMesh(warp, box, 0.05, 0.1)
    expect(mesh.uv.length).toBe(mesh.columns * mesh.rows * 2)
    expect(Math.min(...mesh.uv)).toBeCloseTo(0, 6)
    expect(Math.max(...mesh.uv)).toBeCloseTo(1, 6)
    expect(mesh.indices.length).toBe((mesh.columns - 1) * (mesh.rows - 1) * 6)
    // The mapper agrees with the mesh at the box corner
    const map = createWarpMapper(warp, box)
    const k = 1 * mesh.columns + 1
    const p = map(0, 0)
    expect(mesh.position[k * 2]).toBeCloseTo(p.x, 4)
    expect(mesh.position[k * 2 + 1]).toBeCloseTo(p.y, 4)
  })

  it('drops the hidden back of a fully wrapped cylinder', () => {
    const wrapped = normalizeWarp({ surface: 'cylinder', curvature: 100, perspective: 0 })
    const mesh = buildWarpMesh(wrapped, box, 0, 0)
    const full = (mesh.columns - 1) * (mesh.rows - 1) * 6
    expect(mesh.indices.length).toBeGreaterThan(full * 0.4)
    expect(mesh.indices.length).toBeLessThan(full * 0.6)
  })
})
