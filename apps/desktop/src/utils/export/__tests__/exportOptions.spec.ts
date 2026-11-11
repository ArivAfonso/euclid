import { describe, expect, it } from 'vitest'
import {
  MAX_SIDE_PX,
  bleedInsetPx,
  buildFileName,
  clampScale,
  dedupeNames,
  defaultSuffix,
  outputSize,
  pageLabel,
  parseScaleSpec,
  resolvePages,
  sanitizeFileName,
  scaleFor,
  trimArea,
} from '@/utils/export/exportOptions'
import { encodeTIFF, grayscalePixels } from '@/utils/export/encodeImage'

describe('parseScaleSpec', () => {
  it('reads Figma-style sizes', () => {
    expect(parseScaleSpec('2x')).toEqual({ kind: 'x', value: 2 })
    expect(parseScaleSpec(' 0.5X ')).toEqual({ kind: 'x', value: 0.5 })
    expect(parseScaleSpec('3')).toEqual({ kind: 'x', value: 3 })
    expect(parseScaleSpec('1920w')).toEqual({ kind: 'w', value: 1920 })
    expect(parseScaleSpec('1080H')).toEqual({ kind: 'h', value: 1080 })
  })

  it('rejects what is not a size, or too big', () => {
    for (const bad of ['', 'abc', '2xx', '-1x', '0x', '11x', `${MAX_SIDE_PX + 1}w`, '1.5.2x']) {
      expect(parseScaleSpec(bad)).toBeNull()
    }
  })
})

describe('sizes', () => {
  it('names the default suffix', () => {
    expect(defaultSuffix('1x')).toBe('')
    expect(defaultSuffix('2x')).toBe('@2x')
    expect(defaultSuffix('1920w')).toBe('-1920w')
    expect(defaultSuffix('nope')).toBe('')
  })

  it('works out the scale for a fixed width or height', () => {
    const area = { width: 1000, height: 500 }
    expect(scaleFor({ kind: 'x', value: 2 }, area)).toBe(2)
    expect(scaleFor({ kind: 'w', value: 2000 }, area)).toBe(2)
    expect(scaleFor({ kind: 'h', value: 250 }, area)).toBe(0.5)
    expect(outputSize(area, 0.5)).toEqual({ width: 500, height: 250 })
  })

  it('never returns an empty bitmap', () => {
    expect(outputSize({ width: 3, height: 3 }, 0.01)).toEqual({ width: 1, height: 1 })
  })

  it('caps a scale to the side and pixel budgets', () => {
    expect(clampScale({ width: 1000, height: 1000 }, 2)).toBe(2)
    expect(clampScale({ width: 10000, height: 10000 }, 10)).toBeLessThan(10)
    const capped = clampScale({ width: 10000, height: 4000 }, 10)
    expect(10000 * capped).toBeLessThanOrEqual(MAX_SIDE_PX)
    expect(clampScale({ width: 100, height: 100 }, 1, 1_000_000, 64)).toBeCloseTo(0.64)
  })
})

describe('bleed', () => {
  it('reads the bleed in design px like the editor draws it', () => {
    expect(bleedInsetPx(0)).toBe(0)
    expect(bleedInsetPx(undefined)).toBe(0)
    expect(bleedInsetPx(-3)).toBe(0)
    expect(bleedInsetPx(25.4)).toBeCloseTo(96)
  })

  it('cuts the trim box inside the artboard', () => {
    const bounds = { left: 100, top: 50, width: 800, height: 600 }
    expect(trimArea(bounds, 10)).toEqual({ left: 110, top: 60, width: 780, height: 580 })
    expect(trimArea(bounds, 0)).toBe(bounds)
  })

  it('keeps the whole artboard when the bleed would swallow it', () => {
    const bounds = { left: 0, top: 0, width: 20, height: 20 }
    expect(trimArea(bounds, 10)).toBe(bounds)
  })
})

describe('resolvePages', () => {
  it('picks pages by scope', () => {
    expect(resolvePages('all', '', 3, 1)).toEqual([0, 1, 2])
    expect(resolvePages('current', '', 3, 1)).toEqual([1])
    expect(resolvePages('selection', '', 3, 2)).toEqual([2])
    expect(resolvePages('custom', '1-2, 3', 3, 0)).toEqual([0, 1, 2])
  })

  it('keeps a stale current page inside the project', () => {
    expect(resolvePages('current', '', 3, 9)).toEqual([2])
    expect(resolvePages('current', '', 3, -1)).toEqual([0])
    expect(resolvePages('current', '', 0, 0)).toEqual([])
  })

  it('returns null for a range that does not parse', () => {
    expect(resolvePages('custom', '1-9', 3, 0)).toBeNull()
    expect(resolvePages('custom', 'x', 3, 0)).toBeNull()
  })
})

describe('file names', () => {
  it('removes what file systems refuse', () => {
    expect(sanitizeFileName('a/b:c*d?')).toBe('a-b-c-d-')
    expect(sanitizeFileName('  .hidden. ')).toBe('hidden')
    expect(sanitizeFileName('')).toBe('euclid')
    expect(sanitizeFileName('///', 'x')).toBe('x')
    expect(sanitizeFileName('x'.repeat(300))).toHaveLength(120)
  })

  it('pads page numbers so files sort in page order', () => {
    expect(pageLabel(2, 12)).toBe('page-03')
    expect(pageLabel(0, 5)).toBe('page-01')
    expect(pageLabel(99, 150)).toBe('page-100')
  })

  it('keeps a suffix\'s leading characters', () => {
    expect(buildFileName({ base: 'poster', page: 'page-02', suffix: '@2x', ext: 'png' })).toBe('poster-page-02@2x.png')
    expect(buildFileName({ base: 'poster', suffix: '-1920w', ext: 'jpg' })).toBe('poster-1920w.jpg')
    expect(buildFileName({ base: 'poster', suffix: 'a/b', ext: 'png' })).toBe('postera-b.png')
  })

  it('keeps names in one folder unique, ignoring case', () => {
    expect(dedupeNames(['a.png', 'a.png', 'A.png', 'b.png'])).toEqual(['a.png', 'a-2.png', 'A-3.png', 'b.png'])
    expect(dedupeNames(['noext', 'noext'])).toEqual(['noext', 'noext-2'])
  })
})

describe('pixels', () => {
  it('turns pixels gray with Rec. 709 weights and leaves alpha alone', () => {
    const px = new Uint8ClampedArray([255, 0, 0, 200, 0, 255, 0, 255, 0, 0, 255, 10])
    grayscalePixels(px)
    expect(Array.from(px)).toEqual([54, 54, 54, 200, 182, 182, 182, 255, 18, 18, 18, 10])
  })
})

describe('encodeTIFF', () => {
  const header = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tags = (bytes: Uint8Array) => {
    const view = header(bytes)
    const ifd = view.getUint32(4, true)
    const count = view.getUint16(ifd, true)
    const read: Record<number, number> = {}
    for (let i = 0; i < count; i++) {
      const at = ifd + 2 + i * 12
      read[view.getUint16(at, true)] = view.getUint16(at + 2, true) === 3 && view.getUint32(at + 4, true) === 1
        ? view.getUint16(at + 8, true)
        : view.getUint32(at + 8, true)
    }
    return { read, count }
  }

  it('writes an RGB file for opaque pixels', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255])
    const bytes = encodeTIFF(rgba, 2, 1, 300)
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('II')
    expect(header(bytes).getUint16(2, true)).toBe(42)
    const { read, count } = tags(bytes)
    expect(count).toBe(13)
    expect(read[256]).toBe(2) // width
    expect(read[257]).toBe(1) // height
    expect(read[277]).toBe(3) // samples per pixel
    expect(read[279]).toBe(6) // strip byte count
    expect(Array.from(bytes.slice(read[273]))).toEqual([10, 20, 30, 40, 50, 60])
    const view = header(bytes)
    expect(view.getUint32(read[282], true)).toBe(300) // x resolution
  })

  it('keeps alpha as an extra sample when pixels are see-through', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 128])
    const bytes = encodeTIFF(rgba, 2, 1)
    const { read, count } = tags(bytes)
    expect(count).toBe(14)
    expect(read[277]).toBe(4)
    expect(read[338]).toBe(2) // unassociated alpha
    expect(Array.from(bytes.slice(read[273]))).toEqual(Array.from(rgba))
  })

  it('lists its tags in ascending order, as the format requires', () => {
    const view = header(encodeTIFF(new Uint8ClampedArray(16).fill(255), 2, 2))
    const ifd = view.getUint32(4, true)
    const count = view.getUint16(ifd, true)
    const ids = Array.from({ length: count }, (_, i) => view.getUint16(ifd + 2 + i * 12, true))
    expect(ids).toEqual([...ids].sort((a, b) => a - b))
  })
})
