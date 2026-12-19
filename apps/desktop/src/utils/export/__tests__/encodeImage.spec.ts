import { describe, expect, it } from 'vitest'
import { encodeTIFF, packICO } from '../encodeImage'

describe('packICO', () => {
  const images = [
    { size: 16, bytes: new Uint8Array([1, 2, 3]) },
    { size: 256, bytes: new Uint8Array([4, 5]) },
  ]
  const ico = packICO(images)
  const view = new DataView(ico.buffer)

  it('writes the icon header', () => {
    expect(view.getUint16(0, true)).toBe(0)
    expect(view.getUint16(2, true)).toBe(1)
    expect(view.getUint16(4, true)).toBe(2)
  })

  it('writes one directory entry per image, 256 stored as 0', () => {
    expect([view.getUint8(6), view.getUint8(7)]).toEqual([16, 16])
    expect([view.getUint8(22), view.getUint8(23)]).toEqual([0, 0])
    expect(view.getUint16(6 + 6, true)).toBe(32)
  })

  it('points each entry at its image bytes', () => {
    const header = 6 + 2 * 16
    expect(view.getUint32(6 + 8, true)).toBe(3)
    expect(view.getUint32(6 + 12, true)).toBe(header)
    expect(view.getUint32(22 + 12, true)).toBe(header + 3)
    expect(Array.from(ico.subarray(header))).toEqual([1, 2, 3, 4, 5])
    expect(ico.length).toBe(header + 5)
  })
})

describe('encodeTIFF', () => {
  it('stores opaque pixels as RGB', () => {
    const tiff = encodeTIFF(new Uint8Array([255, 0, 0, 255]), 1, 1)
    expect(Array.from(tiff.subarray(-3))).toEqual([255, 0, 0])
  })
})
