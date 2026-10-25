import { describe, expect, it } from 'vitest'
import katex from 'katex'
import {
  DEFAULT_MATH_STYLE,
  EMPTY_LAYOUT,
  insertSnippet,
  layoutMath,
  lineCount,
  mathBoxSize,
  mathStyleFromProps,
  mathStyleToProps,
  normalizeMathStyle,
  prepareLatex,
  scanTopLevel,
} from '@/utils/math'
import { MATH_LIBRARY, MATH_SYMBOLS } from '@/utils/math/library'

const r = String.raw

describe('scanTopLevel', () => {
  it('finds line breaks outside groups', () => {
    const src = r`a \\ b \\ c`
    expect(scanTopLevel(src).breaks.map((b) => src.slice(b.start, b.end))).toEqual([r`\\`, r`\\`])
  })

  it('ignores breaks inside braces, environments and left/right pairs', () => {
    expect(scanTopLevel(r`\text{a \\ b}`).breaks).toEqual([])
    expect(scanTopLevel(r`\begin{pmatrix} a \\ b \end{pmatrix}`).breaks).toEqual([])
    expect(scanTopLevel(r`\left( a \\ b \right)`).breaks).toEqual([])
    expect(scanTopLevel(r`\leftarrow a \\ b`).breaks).toHaveLength(1)
  })

  it('keeps a row gap with its break', () => {
    const src = r`a \\[1em] b`
    const [br] = scanTopLevel(src).breaks
    expect(src.slice(br.start, br.end)).toBe(r`\\[1em]`)
  })

  it('spots top-level alignment points but not escaped ones or comments', () => {
    expect(scanTopLevel(r`x &= 1 \\ y &= 2`).ampersand).toBe(true)
    expect(scanTopLevel(r`\begin{matrix} a & b \end{matrix}`).ampersand).toBe(false)
    expect(scanTopLevel(r`A \& B`).ampersand).toBe(false)
    expect(scanTopLevel('a % & \\\\ b\nc').breaks).toEqual([])
  })
})

describe('prepareLatex', () => {
  it('leaves single-line formulas alone', () => {
    expect(prepareLatex('E = mc^2', 'left')).toBe('E = mc^2')
    expect(lineCount('E = mc^2')).toBe(1)
  })

  it('stacks lines with the chosen alignment', () => {
    const src = r`a \\ b`
    expect(lineCount(src)).toBe(2)
    expect(prepareLatex(src, 'center')).toBe(r`\begin{gathered}a \\ b\end{gathered}`)
    expect(prepareLatex(src, 'left')).toBe(r`\begin{aligned}&a \\& b\end{aligned}`)
    expect(prepareLatex(src, 'right')).toBe(r`\begin{aligned}a &\\ b&\end{aligned}`)
  })

  it('puts the alignment point after a row gap', () => {
    expect(prepareLatex(r`a \\[2pt] b`, 'left')).toBe(r`\begin{aligned}&a \\[2pt]& b\end{aligned}`)
  })

  it('keeps the user’s own alignment points', () => {
    expect(prepareLatex(r`x &= 1 \\ y &= 2`, 'right')).toBe(r`\begin{aligned}x &= 1 \\ y &= 2\end{aligned}`)
  })

  it('produces LaTeX KaTeX accepts', () => {
    for (const align of ['left', 'center', 'right'] as const) {
      expect(() => katex.renderToString(prepareLatex(r`a + b \\ c \\[4pt] \frac{d}{e}`, align), { throwOnError: true })).not.toThrow()
    }
  })
})

describe('insertSnippet', () => {
  it('puts the caret in the first slot', () => {
    const res = insertSnippet('x = ', 4, 4, r`\frac{$1}{$2}`)
    expect(res.text).toBe(r`x = \frac{}{}`)
    expect(res.selectionStart).toBe(4 + r`\frac{`.length)
  })

  it('wraps the selection and moves on to the next slot', () => {
    const res = insertSnippet('a+b', 0, 3, r`\frac{$1}{$2}`)
    expect(res.text).toBe(r`\frac{a+b}{}`)
    expect(res.selectionStart).toBe(r`\frac{a+b}{`.length)
  })

  it('places the caret after a snippet without slots', () => {
    const res = insertSnippet('ab', 1, 1, r`\pi`)
    expect(res.text).toBe(r`a\pi b`)
    expect(res.selectionStart).toBe(r`a\pi `.length)
  })

  it('separates a control word from a letter before it', () => {
    expect(insertSnippet(r`\alpha`, 6, 6, 'x').text).toBe(r`\alpha x`)
  })
})

describe('math style', () => {
  it('fills in and clamps', () => {
    const s = normalizeMathStyle({ fontSize: -5, weight: 9 as any, lineSpacing: 10, background: 'transparent', align: 'diagonal' as any })
    expect(s.fontSize).toBeGreaterThan(0)
    expect(s.weight).toBe(3)
    expect(s.lineSpacing).toBe(3)
    expect(s.background).toBe('')
    expect(s.align).toBe('center')
  })

  it('round-trips through the object properties', () => {
    const style = normalizeMathStyle({ fontSize: 60, color: '#123456', weight: 2, display: false, align: 'right', lineSpacing: 1.5, background: '#fff', radius: 12, padding: 20 })
    expect(mathStyleFromProps(mathStyleToProps(style))).toEqual(style)
  })

  it('sizes the box from the layout and padding', () => {
    expect(mathBoxSize({ width: 2, height: 1, items: [] }, { fontSize: 50, padding: 10 })).toEqual({ width: 120, height: 70 })
  })

  it('has nothing to measure before the engine has loaded', () => {
    expect(layoutMath('x', DEFAULT_MATH_STYLE)).toEqual({ layout: EMPTY_LAYOUT, error: null })
  })
})

describe('formula library', () => {
  const parse = (latex: string) => katex.renderToString(latex, { throwOnError: true, strict: 'ignore' })

  it.each(MATH_LIBRARY.flatMap((g) => g.templates.map((t) => [t.name, t.latex] as const)))('%s parses', (_, latex) => {
    expect(() => parse(prepareLatex(latex, 'center'))).not.toThrow()
  })

  it.each(MATH_SYMBOLS.flatMap((g) => g.symbols.map((s) => [s.title, s] as const)))('%s renders and inserts valid LaTeX', (_, symbol) => {
    expect(() => parse(symbol.show)).not.toThrow()
    if (!symbol.insert) return
    // Fill the slots the way a user would, then the result must parse.
    const filled = insertSnippet('', 0, 0, symbol.insert).text.replace(/\{\}/g, '{x}').replace(/\[\]/g, '[3]')
    expect(() => parse(`a${filled}b`)).not.toThrow()
  })
})
