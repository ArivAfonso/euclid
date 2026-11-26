import { describe, expect, it } from 'vitest'
import { util } from 'fabric'
import {
  MAX_SLIDE_INCHES, baselineShift, bulletCode, dashTypeFor, fontFaceFor, frameFor, isSystemFont,
  keepFirstParagraphProperties, parseColor, placeBox, placeLine, placeRotatedRect, slideSizeFor, transparencyOf,
} from '../pptxHelpers'
import { collectFontFaces } from '../renderPage'
import { toWinAnsi } from '@/utils/pdfExport'

const area = (width: number, height: number, left = 0, top = 0) => ({ left, top, width, height })

describe('slide size', () => {
  it('uses 96 design px per inch', () => {
    expect(slideSizeFor(area(1920, 1080))).toEqual({ width: 20, height: 11.25 })
  })

  it('scales huge pages down to PowerPoint’s 56 inch limit, keeping the shape', () => {
    const size = slideSizeFor(area(9600, 4800))
    expect(size.width).toBeCloseTo(MAX_SLIDE_INCHES)
    expect(size.width / size.height).toBeCloseTo(2)
  })

  it('scales tiny pages up to at least an inch', () => {
    const size = slideSizeFor(area(48, 96))
    expect(size.width).toBeCloseTo(1)
    expect(size.height).toBeCloseTo(2)
  })
})

describe('page frame', () => {
  it('fills a slide of the same shape', () => {
    const frame = frameFor(area(1920, 1080, 100, 50), { width: 20, height: 11.25 })
    expect(frame.fills).toBe(true)
    expect(frame.inPerPx).toBeCloseTo(1 / 96)
    expect(frame.offsetX).toBeCloseTo(0)
  })

  it('centers a page of another shape', () => {
    const frame = frameFor(area(1080, 1080), { width: 20, height: 11.25 })
    expect(frame.fills).toBe(false)
    expect(frame.inPerPx).toBeCloseTo(11.25 / 1080)
    expect(frame.offsetX).toBeCloseTo((20 - 11.25) / 2)
    expect(frame.offsetY).toBeCloseTo(0)
  })
})

describe('placing boxes', () => {
  const frame = frameFor(area(960, 960, 100, 100), { width: 10, height: 10 })

  it('places an unrotated object from its own box, relative to the page', () => {
    // A 192 × 96 object centred at (196, 148) on the canvas, page starting at (100, 100)
    const matrix = util.composeMatrix({ translateX: 196, translateY: 148 })
    const box = placeBox(matrix, { x: -96, y: -48, width: 192, height: 96 }, frame)!
    expect(box.x).toBeCloseTo(0)
    expect(box.y).toBeCloseTo(0)
    expect(box.w).toBeCloseTo(2)
    expect(box.h).toBeCloseTo(1)
    expect(box.rotate).toBe(0)
  })

  it('keeps the center and the size under rotation and scale', () => {
    const matrix = util.composeMatrix({ translateX: 580, translateY: 580, angle: 30, scaleX: 2, scaleY: 2 })
    const box = placeBox(matrix, { x: -48, y: -24, width: 96, height: 48 }, frame)!
    expect(box.rotate).toBeCloseTo(30)
    expect(box.w).toBeCloseTo(2)
    expect(box.h).toBeCloseTo(1)
    // Center at page px 480 → 5 inches
    expect(box.x + box.w / 2).toBeCloseTo(5)
    expect(box.y + box.h / 2).toBeCloseTo(5)
  })

  it('reports a mirrored object as flipped', () => {
    const matrix = util.composeMatrix({ translateX: 580, translateY: 580, flipX: true })
    const box = placeBox(matrix, { x: -48, y: -48, width: 96, height: 96 }, frame)!
    expect(box.flipV).toBe(true)
    expect(box.rotate).toBeCloseTo(180)
  })

  it('refuses skewed objects', () => {
    const matrix = util.composeMatrix({ translateX: 0, translateY: 0, skewX: 20 })
    expect(placeBox(matrix, { x: -10, y: -10, width: 20, height: 20 }, frame)).toBeNull()
  })

  it('puts a rotated picture’s center back where it was drawn', () => {
    const box = placeRotatedRect({ x: 580, y: 580 }, 90, { minX: 0, minY: -48, maxX: 96, maxY: 48 }, frame)
    // Offset (48, 0) in the turned frame is (0, 48) on the page
    expect(box.x + box.w / 2).toBeCloseTo(5)
    expect(box.y + box.h / 2).toBeCloseTo(5.5)
    expect(box.rotate).toBe(90)
  })

  it('flips lines so they begin at their start point', () => {
    const line = placeLine({ x: 292, y: 100 }, { x: 100, y: 196 }, frame)
    expect(line.flipH).toBe(true)
    expect(line.flipV).toBe(false)
    expect(line.w).toBeCloseTo(2)
    expect(line.h).toBeCloseTo(1)
  })
})

describe('colors', () => {
  it('reads hex and rgba colors', () => {
    expect(parseColor('#ff8800')).toEqual({ hex: 'FF8800', alpha: 1 })
    expect(parseColor('rgba(0, 0, 255, 0.5)')).toEqual({ hex: '0000FF', alpha: 0.5 })
  })

  it('treats no paint and fully transparent colors as none', () => {
    expect(parseColor('transparent')).toBeNull()
    expect(parseColor('')).toBeNull()
    expect(parseColor('rgba(10,10,10,0)')).toBeNull()
    expect(parseColor({ type: 'linear' })).toBeNull()
  })

  it('combines color alpha and opacity into transparency', () => {
    expect(transparencyOf(1)).toBe(0)
    expect(transparencyOf(0.5, 0.5)).toBe(75)
  })
})

describe('dashes', () => {
  it('maps canvas dash arrays to the nearest preset', () => {
    expect(dashTypeFor(null, 2)).toBe('solid')
    expect(dashTypeFor([2, 2], 2)).toBe('sysDot')
    expect(dashTypeFor([6, 6], 2)).toBe('sysDash')
    expect(dashTypeFor([10, 5], 2)).toBe('dash')
    expect(dashTypeFor([20, 8], 2)).toBe('lgDash')
    expect(dashTypeFor([10, 4, 2, 4], 2)).toBe('dashDot')
  })
})

describe('fonts', () => {
  it('asks PowerPoint for the plain family name', () => {
    expect(fontFaceFor('"Inter Variable", sans-serif')).toBe('Inter')
    expect(fontFaceFor('')).toBe('Calibri')
  })

  it('knows which fonts ship with Windows and Office', () => {
    expect(isSystemFont('Arial')).toBe(true)
    expect(isSystemFont("'Times New Roman'")).toBe(true)
    expect(isSystemFont('Poppins')).toBe(false)
  })

  it('collects every face the page draws with, from object and character styles', () => {
    const faces = collectFontFaces([
      { type: 'Textbox', fontFamily: 'Poppins', fontWeight: 400, styles: [{ start: 0, end: 4, style: { fontWeight: 'bold' } }, { start: 5, end: 8, style: { fontStyle: 'italic' } }] },
      { type: 'Group', objects: [{ type: 'Textbox', fontFamily: '"Lora", serif', fontWeight: '700', fontStyle: 'italic' }] },
    ], { family: '', weight: 'normal', style: 'normal' }, new Set())
    expect([...faces].sort()).toEqual([
      '400 16px "Poppins"',
      'bold 16px "Poppins"',
      'italic 400 16px "Poppins"',
      'italic 700 16px "Lora"',
    ].sort())
  })
})

describe('lists', () => {
  it('gives bullet characters as four hex digits', () => {
    expect(bulletCode('•')).toBe('2022')
    expect(bulletCode('✓')).toBe('2713')
  })
})

describe('slide XML fix-up', () => {
  it('keeps only the first paragraph properties of each paragraph', () => {
    const xml = '<a:p><a:pPr algn="l" indent="0" marL="0"><a:buNone/></a:pPr><a:r><a:t>A</a:t></a:r><a:br/><a:pPr algn="l"><a:buNone/></a:pPr><a:r><a:t>B</a:t></a:r></a:p>'
      + '<a:p><a:pPr algn="ctr"/><a:r><a:t>C</a:t></a:r><a:pPr algn="ctr"/><a:r><a:t>D</a:t></a:r></a:p>'
    expect(keepFirstParagraphProperties(xml)).toBe(
      '<a:p><a:pPr algn="l" indent="0" marL="0"><a:buNone/></a:pPr><a:r><a:t>A</a:t></a:r><a:br/><a:r><a:t>B</a:t></a:r></a:p>'
      + '<a:p><a:pPr algn="ctr"/><a:r><a:t>C</a:t></a:r><a:r><a:t>D</a:t></a:r></a:p>',
    )
  })
})

describe('text placement', () => {
  it('moves a text box up when the line spacing is loose, since PowerPoint puts the extra space above', () => {
    expect(baselineShift(113, 113)).toBeCloseTo(113 * 0.778 - 113 * 0.8)
    expect(baselineShift(113, 170)).toBeLessThan(baselineShift(113, 113))
  })
})

describe('PDF text layer', () => {
  it('keeps what the standard PDF fonts can encode', () => {
    expect(toWinAnsi('Café – “quoted” €5')).toBe('Café – “quoted” €5')
    expect(toWinAnsi('漢字 and ✓')).toBe(' and ')
  })
})
