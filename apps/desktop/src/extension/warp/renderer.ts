/**
 * Draws an image through a warp mesh.
 *
 * WebGL does the work when it can: one textured draw call, perspective-
 * correct, no seams, with per-vertex shading. Without WebGL (or after a lost
 * context) each triangle is drawn with an affine transform on a 2D canvas.
 *
 * Results land in shared scratch canvases that are only valid until the next
 * call — draw them right away.
 */
import type { Bounds, WarpMesh } from '@/utils/warp'

export interface MeshTarget {
  /** Raw coordinates of the output canvas' top-left corner. */
  originX: number
  originY: number
  /** Output pixels per local unit. */
  scaleX: number
  scaleY: number
  width: number
  height: number
}

/** Output side limit; bigger requests are scaled down by the caller. */
export const MAX_WARP_SIDE = 4096
/** Output area limit (pixels). */
export const MAX_WARP_AREA = 4096 * 2048

const scratch = new Map<string, HTMLCanvasElement>()

/** A shared, cleared 2D canvas of the given size. */
export const scratchCanvas = (key: string, width: number, height: number) => {
  let canvas = scratch.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    scratch.set(key, canvas)
  }
  const w = Math.max(1, Math.ceil(width)), h = Math.max(1, Math.ceil(height))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  } else {
    const ctx = canvas.getContext('2d')
    ctx?.setTransform(1, 0, 0, 1, 0, 0)
    ctx?.clearRect(0, 0, w, h)
  }
  return canvas
}

const VERTEX_SHADER = `
attribute vec4 a_position;
attribute vec2 a_uv;
attribute float a_light;
varying vec2 v_uv;
varying float v_light;
void main() {
  v_uv = a_uv;
  v_light = a_light;
  gl_Position = a_position;
}`

const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D u_texture;
varying vec2 v_uv;
varying float v_light;
void main() {
  vec4 color = texture2D(u_texture, v_uv);
  // Premultiplied: keep rgb within alpha when brightening
  gl_FragColor = vec4(min(color.rgb * v_light, vec3(color.a)), color.a);
}`

class GLMeshRenderer {
  readonly canvas: HTMLCanvasElement
  private gl: WebGLRenderingContext
  private program: WebGLProgram
  private texture: WebGLTexture
  private buffers: { position: WebGLBuffer; uv: WebGLBuffer; light: WebGLBuffer; index: WebGLBuffer }
  private attributes: { position: number; uv: number; light: number }
  private lost = false
  readonly maxSize: number

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.canvas = canvas
    this.gl = gl
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('warp: cannot create shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('warp: shader compile failed')
      return shader
    }
    const program = gl.createProgram()
    if (!program) throw new Error('warp: cannot create program')
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('warp: program link failed')
    this.program = program
    const buffer = () => {
      const b = gl.createBuffer()
      if (!b) throw new Error('warp: cannot create buffer')
      return b
    }
    this.buffers = { position: buffer(), uv: buffer(), light: buffer(), index: buffer() }
    this.attributes = {
      position: gl.getAttribLocation(program, 'a_position'),
      uv: gl.getAttribLocation(program, 'a_uv'),
      light: gl.getAttribLocation(program, 'a_light'),
    }
    const texture = gl.createTexture()
    if (!texture) throw new Error('warp: cannot create texture')
    this.texture = texture
    this.maxSize = Math.min(MAX_WARP_SIDE, gl.getParameter(gl.MAX_TEXTURE_SIZE) || MAX_WARP_SIDE)
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.lost = true
    })
  }

  static create(): GLMeshRenderer | null {
    try {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        antialias: true,
      }) as WebGLRenderingContext | null
      if (!gl || typeof gl.createShader !== 'function') return null
      return new GLMeshRenderer(canvas, gl)
    } catch {
      return null
    }
  }

  get usable() {
    return !this.lost && !this.gl.isContextLost()
  }

  render(source: CanvasImageSource, mesh: WarpMesh, target: MeshTarget): HTMLCanvasElement | null {
    const { gl, canvas } = this
    if (!this.usable || target.width > this.maxSize || target.height > this.maxSize) return null
    canvas.width = target.width
    canvas.height = target.height
    gl.viewport(0, 0, target.width, target.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.program)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource)

    // Clip-space positions, pre-multiplied by w for perspective-correct uv
    const count = mesh.weight.length
    const clip = new Float32Array(count * 4)
    for (let k = 0; k < count; k++) {
      const w = mesh.weight[k]
      const px = (mesh.position[k * 2] - target.originX) * target.scaleX
      const py = (mesh.position[k * 2 + 1] - target.originY) * target.scaleY
      clip[k * 4] = ((px / target.width) * 2 - 1) * w
      clip[k * 4 + 1] = (1 - (py / target.height) * 2) * w
      clip[k * 4 + 2] = 0
      clip[k * 4 + 3] = w
    }
    const bind = (buffer: WebGLBuffer, data: Float32Array, location: number, size: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0)
    }
    bind(this.buffers.position, clip, this.attributes.position, 4)
    bind(this.buffers.uv, mesh.uv, this.attributes.uv, 2)
    bind(this.buffers.light, mesh.light, this.attributes.light, 1)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.index)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STREAM_DRAW)

    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
    if (gl.getError() === gl.CONTEXT_LOST_WEBGL) return null
    return canvas
  }
}

let glRenderer: GLMeshRenderer | null | undefined

const getGLRenderer = () => {
  if (glRenderer === undefined || (glRenderer && !glRenderer.usable)) {
    glRenderer = GLMeshRenderer.create()
  }
  return glRenderer
}

/** Affine map taking triangle (s0, s1, s2) onto (d0, d1, d2). */
const triangleTransform = (
  s0x: number, s0y: number, s1x: number, s1y: number, s2x: number, s2y: number,
  d0x: number, d0y: number, d1x: number, d1y: number, d2x: number, d2y: number,
) => {
  const den = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y)
  if (Math.abs(den) < 1e-12) return null
  const a = ((d1x - d0x) * (s2y - s0y) - (d2x - d0x) * (s1y - s0y)) / den
  const b = ((d1y - d0y) * (s2y - s0y) - (d2y - d0y) * (s1y - s0y)) / den
  const c = ((d2x - d0x) * (s1x - s0x) - (d1x - d0x) * (s2x - s0x)) / den
  const d = ((d2y - d0y) * (s1x - s0x) - (d1y - d0y) * (s2x - s0x)) / den
  return [a, b, c, d, d0x - a * s0x - c * s0y, d0y - b * s0x - d * s0y] as const
}

/** Pixels the clip triangles grow by, hiding anti-aliasing seams. */
const SEAM = 0.6

const render2D = (source: HTMLCanvasElement, mesh: WarpMesh, target: MeshTarget): HTMLCanvasElement => {
  const out = scratchCanvas('warp-2d', target.width, target.height)
  const ctx = out.getContext('2d')
  if (!ctx) return out
  const sw = source.width, sh = source.height
  const dx = (k: number) => (mesh.position[k * 2] - target.originX) * target.scaleX
  const dy = (k: number) => (mesh.position[k * 2 + 1] - target.originY) * target.scaleY
  const sx = (k: number) => mesh.uv[k * 2] * sw
  const sy = (k: number) => mesh.uv[k * 2 + 1] * sh
  const { indices } = mesh
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2]
    const m = triangleTransform(sx(a), sy(a), sx(b), sy(b), sx(c), sy(c), dx(a), dy(a), dx(b), dy(b), dx(c), dy(c))
    if (!m) continue
    const cx = (dx(a) + dx(b) + dx(c)) / 3, cy = (dy(a) + dy(b) + dy(c)) / 3
    const grown = (x: number, y: number) => {
      const len = Math.hypot(x - cx, y - cy) || 1
      return [x + ((x - cx) / len) * SEAM, y + ((y - cy) / len) * SEAM]
    }
    const [ax, ay] = grown(dx(a), dy(a)), [bx, by] = grown(dx(b), dy(b)), [qx, qy] = grown(dx(c), dy(c))
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.lineTo(qx, qy)
    ctx.closePath()
    ctx.clip()
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
    // Only the source patch under this triangle (plus a pixel of slack)
    const x0 = Math.max(0, Math.floor(Math.min(sx(a), sx(b), sx(c))) - 2)
    const y0 = Math.max(0, Math.floor(Math.min(sy(a), sy(b), sy(c))) - 2)
    const x1 = Math.min(sw, Math.ceil(Math.max(sx(a), sx(b), sx(c))) + 2)
    const y1 = Math.min(sh, Math.ceil(Math.max(sy(a), sy(b), sy(c))) + 2)
    if (x1 > x0 && y1 > y0) ctx.drawImage(source, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
    ctx.restore()
  }
  if (mesh.shaded) {
    // Shade on top of what was drawn only
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t], b = indices[t + 1], c = indices[t + 2]
      const light = (mesh.light[a] + mesh.light[b] + mesh.light[c]) / 3
      if (Math.abs(light - 1) < 0.01) continue
      ctx.fillStyle = light < 1 ? `rgba(0,0,0,${Math.min(1, 1 - light)})` : `rgba(255,255,255,${Math.min(1, light - 1)})`
      ctx.beginPath()
      ctx.moveTo(dx(a), dy(a))
      ctx.lineTo(dx(b), dy(b))
      ctx.lineTo(dx(c), dy(c))
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }
  return out
}

/**
 * Draw `source` (covering the mesh's uv range) through `mesh` into an output
 * canvas described by `target`.
 */
export const renderWarpMesh = (source: HTMLCanvasElement, mesh: WarpMesh, target: MeshTarget): HTMLCanvasElement => {
  const gl = getGLRenderer()
  if (gl) {
    try {
      const result = gl.render(source, mesh, target)
      if (result) return result
    } catch (error) {
      console.warn('Warp: WebGL rendering failed, using the 2D fallback', error)
      glRenderer = null
    }
  }
  return render2D(source, mesh, target)
}

/** Fit an output of `bounds` at the wanted scale under the size limits. */
export const fitWarpScale = (bounds: Bounds, scaleX: number, scaleY: number, limitSide = MAX_WARP_SIDE) => {
  const w = (bounds.x1 - bounds.x0) * scaleX
  const h = (bounds.y1 - bounds.y0) * scaleY
  let k = 1
  if (w > limitSide) k = Math.min(k, limitSide / w)
  if (h > limitSide) k = Math.min(k, limitSide / h)
  if (w * h * k * k > MAX_WARP_AREA) k = Math.min(k, Math.sqrt(MAX_WARP_AREA / (w * h)))
  return k
}

/** A copy of `image` painted in a single colour (alpha kept). */
export const tintCanvas = (image: HTMLCanvasElement, color: string) => {
  const out = scratchCanvas('warp-tint', image.width, image.height)
  const ctx = out.getContext('2d')
  if (!ctx) return out
  ctx.drawImage(image, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.globalCompositeOperation = 'source-over'
  return out
}
