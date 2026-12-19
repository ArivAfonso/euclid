/**
 * Turns a rendered bitmap into a file: PNG, JPG and WebP through the canvas
 * encoder (with the DPI written into PNG / JPG metadata), WebP through a
 * WebAssembly libwebp where the engine can't write it (WebKit), TIFF and ICO
 * through small encoders of our own. Plus the pixel passes exports offer:
 * grayscale and flattening onto a matte color.
 */
import { changeDpiBlob } from 'changedpi'
import { RASTER_FORMATS, type RasterFormat } from './exportOptions'

/** Rec. 709 luma, in place, alpha untouched */
export function grayscalePixels(data: Uint8ClampedArray | Uint8Array): void {
  for (let i = 0; i < data.length; i += 4) {
    const y = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])
    data[i] = y
    data[i + 1] = y
    data[i + 2] = y
  }
}

export function grayscaleCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || !canvas.width || !canvas.height) return
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  grayscalePixels(image.data)
  ctx.putImageData(image, 0, 0)
}

/** Paints `color` under what is already drawn (JPG has no alpha, so see-through pixels would turn black) */
export function flattenCanvas(canvas: HTMLCanvasElement, color: string): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
}

const toBlob = (canvas: HTMLCanvasElement, mime: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be encoded (it may be too large)'))),
      mime,
      quality,
    )
  })

export interface EncodeOptions {
  /** 0–1, JPG and WebP */
  quality?: number
  /** Written into PNG, JPG and TIFF metadata */
  dpi?: number
}

let webpSupport: boolean | undefined

/**
 * Whether this engine's canvas can write WebP. Chromium (WebView2) can; WebKit
 * on macOS and Linux may not, and quietly writes PNG instead.
 */
export function canEncodeWebP(): boolean {
  if (webpSupport !== undefined) return webpSupport
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    webpSupport = canvas.toDataURL('image/webp').startsWith('data:image/webp')
  } catch {
    webpSupport = false
  }
  return webpSupport
}

export async function encodeCanvas(canvas: HTMLCanvasElement, format: RasterFormat, options: EncodeOptions = {}): Promise<Blob> {
  const info = RASTER_FORMATS[format]
  if (format === 'tiff') {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('The image could not be read for TIFF')
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return new Blob([encodeTIFF(data, canvas.width, canvas.height, options.dpi ?? 72)], { type: info.mime })
  }
  if (format === 'ico') return encodeICO(canvas)
  if (format === 'webp' && !canEncodeWebP()) return encodeWebPWasm(canvas, options.quality)

  const blob = await toBlob(canvas, info.mime, info.quality ? options.quality : undefined)
  // Engines fall back to PNG for types they can't write
  if (blob.type && blob.type !== info.mime) throw new Error(`This app can't write ${info.label} files`)
  if (info.dpi && options.dpi) return changeDpiBlob(blob, options.dpi) as Promise<Blob>
  return blob
}

// ─── WebP (WebAssembly) ───────────────────────────────────────

/** libwebp compiled to WebAssembly, loaded on first use: WebKit's canvas can't write WebP */
async function encodeWebPWasm(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('The image could not be read for WebP')
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { default: encode } = await import('@jsquash/webp/encode')
  const buffer = await encode(image, { quality: Math.round(Math.min(1, Math.max(0, quality)) * 100) })
  return new Blob([buffer], { type: RASTER_FORMATS.webp.mime })
}

// ─── ICO ──────────────────────────────────────────────────────

/** The sizes Windows and browsers look for, each stored as a PNG inside the icon */
export const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256] as const

/** The image fitted into a size × size square, centered on transparency, scaled down in halving steps so it stays smooth */
function iconBitmap(source: HTMLCanvasElement, size: number): HTMLCanvasElement {
  let current = source
  const fit = Math.min(size / source.width, size / source.height)
  const targetWidth = Math.max(1, Math.round(source.width * fit))
  const targetHeight = Math.max(1, Math.round(source.height * fit))
  // One big downscale skips pixels; halving until close averages them
  while (current.width / 2 >= targetWidth && current.height / 2 >= targetHeight) {
    const half = document.createElement('canvas')
    half.width = Math.max(1, Math.floor(current.width / 2))
    half.height = Math.max(1, Math.floor(current.height / 2))
    const hctx = half.getContext('2d')!
    hctx.imageSmoothingQuality = 'high'
    hctx.drawImage(current, 0, 0, half.width, half.height)
    current = half
  }
  const out = document.createElement('canvas')
  out.width = out.height = size
  const octx = out.getContext('2d')!
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(current, Math.floor((size - targetWidth) / 2), Math.floor((size - targetHeight) / 2), targetWidth, targetHeight)
  return out
}

/** A Windows icon holding every ICO_SIZES square as a PNG (supported since Windows Vista and by every browser) */
export async function encodeICO(source: HTMLCanvasElement): Promise<Blob> {
  const images = await Promise.all(ICO_SIZES.map(async (size) => {
    const png = await toBlob(iconBitmap(source, size), 'image/png')
    return { size, bytes: new Uint8Array(await png.arrayBuffer()) }
  }))
  return new Blob([packICO(images)], { type: RASTER_FORMATS.ico.mime })
}

/** The ICO container: a 6-byte header, a 16-byte entry per image, then the images */
export function packICO(images: { size: number; bytes: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const headerSize = 6 + images.length * 16
  const total = headerSize + images.reduce((sum, image) => sum + image.bytes.length, 0)
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint16(0, 0, true) // reserved
  view.setUint16(2, 1, true) // type: icon
  view.setUint16(4, images.length, true)
  let offset = headerSize
  images.forEach(({ size, bytes }, i) => {
    const at = 6 + i * 16
    view.setUint8(at, size >= 256 ? 0 : size) // 0 means 256
    view.setUint8(at + 1, size >= 256 ? 0 : size)
    view.setUint8(at + 2, 0) // no palette
    view.setUint8(at + 3, 0) // reserved
    view.setUint16(at + 4, 1, true) // color planes
    view.setUint16(at + 6, 32, true) // bits per pixel
    view.setUint32(at + 8, bytes.length, true)
    view.setUint32(at + 12, offset, true)
    out.set(bytes, offset)
    offset += bytes.length
  })
  return out
}

// ─── TIFF ─────────────────────────────────────────────────────

const SHORT = 3
const LONG = 4
const RATIONAL = 5

/**
 * A baseline TIFF (little-endian, uncompressed, one strip): RGB when every
 * pixel is opaque, else RGBA with unassociated alpha, the way canvas pixels
 * come. The DPI goes in the resolution tags.
 */
export function encodeTIFF(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, dpi = 72): Uint8Array {
  let opaque = true
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 255) {
      opaque = false
      break
    }
  }
  const spp = opaque ? 3 : 4
  const pixelBytes = width * height * spp
  const tagCount = opaque ? 13 : 14

  const ifdOffset = 8
  const bitsOffset = ifdOffset + 2 + tagCount * 12 + 4
  const xResOffset = bitsOffset + spp * 2
  const yResOffset = xResOffset + 8
  const dataOffset = yResOffset + 8

  const bytes = new Uint8Array(dataOffset + pixelBytes)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, 0x4949, true) // "II": little-endian
  view.setUint16(2, 42, true)
  view.setUint32(4, ifdOffset, true)

  // Tags must be in ascending order
  const entries: [tag: number, type: number, count: number, value: number][] = [
    [256, LONG, 1, width], // ImageWidth
    [257, LONG, 1, height], // ImageLength
    [258, SHORT, spp, bitsOffset], // BitsPerSample: 8 per sample, stored out of line
    [259, SHORT, 1, 1], // Compression: none
    [262, SHORT, 1, 2], // PhotometricInterpretation: RGB
    [273, LONG, 1, dataOffset], // StripOffsets
    [277, SHORT, 1, spp], // SamplesPerPixel
    [278, LONG, 1, height], // RowsPerStrip
    [279, LONG, 1, pixelBytes], // StripByteCounts
    [282, RATIONAL, 1, xResOffset], // XResolution
    [283, RATIONAL, 1, yResOffset], // YResolution
    [284, SHORT, 1, 1], // PlanarConfiguration: chunky
    [296, SHORT, 1, 2], // ResolutionUnit: inch
  ]
  if (!opaque) entries.push([338, SHORT, 1, 2]) // ExtraSamples: unassociated alpha

  view.setUint16(ifdOffset, entries.length, true)
  entries.forEach(([tag, type, count, value], i) => {
    const at = ifdOffset + 2 + i * 12
    view.setUint16(at, tag, true)
    view.setUint16(at + 2, type, true)
    view.setUint32(at + 4, count, true)
    // A single SHORT sits left-aligned in the 4-byte value field
    if (type === SHORT && count === 1) view.setUint16(at + 8, value, true)
    else view.setUint32(at + 8, value, true)
  })
  view.setUint32(ifdOffset + 2 + entries.length * 12, 0, true) // no next IFD

  for (let i = 0; i < spp; i++) view.setUint16(bitsOffset + i * 2, 8, true)
  const resolution = Math.max(1, Math.round(dpi))
  view.setUint32(xResOffset, resolution, true)
  view.setUint32(xResOffset + 4, 1, true)
  view.setUint32(yResOffset, resolution, true)
  view.setUint32(yResOffset + 4, 1, true)

  if (spp === 4) {
    bytes.set(rgba, dataOffset)
  } else {
    let out = dataOffset
    for (let i = 0; i < rgba.length; i += 4) {
      bytes[out++] = rgba[i]
      bytes[out++] = rgba[i + 1]
      bytes[out++] = rgba[i + 2]
    }
  }
  return bytes
}
