import type { MathAlign } from './types'

interface TopLevel {
  /** `\\` line breaks outside braces, environments and \left…\right, with any `[1em]` after them. */
  breaks: { start: number; end: number }[]
  /** An alignment `&` at the top level (only valid inside an environment). */
  ampersand: boolean
}

/** Find the line breaks and `&`s that sit at the top level of a LaTeX string. */
export const scanTopLevel = (src: string): TopLevel => {
  const breaks: TopLevel['breaks'] = []
  let ampersand = false
  let braces = 0
  let groups = 0
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (ch === '%') {
      const eol = src.indexOf('\n', i)
      if (eol === -1) break
      i = eol
      continue
    }
    if (ch === '\\') {
      const next = src[i + 1]
      if (next === '\\') {
        let end = i + 2
        // An optional row gap: \\[1em]
        const gap = /^\s*\[[^\]]*\]/.exec(src.slice(end))
        if (gap) end += gap[0].length
        if (braces === 0 && groups === 0) breaks.push({ start: i, end })
        i = end - 1
        continue
      }
      const word = /^[a-zA-Z]+/.exec(src.slice(i + 1))
      if (!word) {
        i++ // control symbol (\{, \%, \&, \,), never structure
        continue
      }
      if (word[0] === 'begin' || word[0] === 'left') groups++
      else if ((word[0] === 'end' || word[0] === 'right') && groups > 0) groups--
      i += word[0].length
      continue
    }
    if (ch === '{') braces++
    else if (ch === '}') braces = Math.max(0, braces - 1)
    else if (ch === '&' && braces === 0 && groups === 0) ampersand = true
  }
  return { breaks, ampersand }
}

/**
 * Make multi-line input work the way people expect: KaTeX ignores a top-level `\\`,
 * so lines are wrapped in an environment that stacks them with the chosen alignment
 * (and honours line spacing). Lines that already use `&` keep their own alignment.
 */
export const prepareLatex = (expression: string, align: MathAlign): string => {
  const { breaks, ampersand } = scanTopLevel(expression)
  if (ampersand) return `\\begin{aligned}${expression}\\end{aligned}`
  if (!breaks.length) return expression
  if (align === 'center') return `\\begin{gathered}${expression}\\end{gathered}`
  // aligned's first column is right-aligned and its second left-aligned:
  // `&line` lines up on the left, `line&` on the right.
  const parts: string[] = []
  let from = 0
  for (const br of [...breaks, { start: expression.length, end: expression.length }]) {
    const line = expression.slice(from, br.start)
    parts.push(align === 'left' ? `&${line}` : `${line}&`, expression.slice(br.start, br.end))
    from = br.end
  }
  return `\\begin{aligned}${parts.join('')}\\end{aligned}`
}

export const lineCount = (expression: string) => scanTopLevel(expression).breaks.length + 1

export interface SnippetResult {
  text: string
  selectionStart: number
  selectionEnd: number
}

/**
 * Insert a snippet over the selection. `$1` takes the selected text (or the caret
 * when nothing is selected); with a selection the caret moves on to `$2`.
 */
export const insertSnippet = (text: string, start: number, end: number, snippet: string): SnippetResult => {
  const before = text.slice(0, start)
  const after = text.slice(end)
  const selected = text.slice(start, end)
  let body = snippet
  // Keep a control word from running into the text around it (\alpha + x → \alpha x).
  if (/^[a-zA-Z]/.test(body) && /\\[a-zA-Z]+$/.test(before)) body = ` ${body}`
  if (/\\[a-zA-Z]+$/.test(body.replace(/\$[12]/g, '')) && /^[a-zA-Z]/.test(after)) body = `${body} `

  const slot1 = body.indexOf('$1')
  const withoutFirst = slot1 === -1 ? body : body.replace('$1', selected)
  const slot2 = withoutFirst.indexOf('$2')
  const inserted = withoutFirst.replace('$2', '')
  const base = before.length
  let caretStart: number
  let caretEnd: number
  if (slot1 === -1) {
    caretStart = caretEnd = base + inserted.length
  } else if (!selected) {
    caretStart = caretEnd = base + slot1
  } else if (slot2 !== -1) {
    caretStart = caretEnd = base + slot2
  } else {
    caretStart = caretEnd = base + inserted.length
  }
  return { text: before + inserted + after, selectionStart: caretStart, selectionEnd: caretEnd }
}
