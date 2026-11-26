import { describe, expect, it } from 'vitest'
import type { Template } from '@/types/canvas'
import {
  buildDocumentState,
  documentEquals,
  documentToJSON,
  documentToTemplates,
  documentsSize,
} from '@/utils/history/documentState'

const page = (id: string, objects: Record<string, unknown>[], extra: Partial<Template> = {}): Template => ({
  id,
  version: '6.7.1',
  workSpace: { fillType: 0, left: 0, top: 0, angle: 0, scaleX: 1, scaleY: 1 },
  background: 'rgba(255,255,255,0)',
  zoom: 1,
  width: 800,
  height: 600,
  clip: 2,
  objects: objects as unknown as Template['objects'],
  ...extra,
})

const rect = (id: string, left = 0) => ({ id, type: 'Rect', left, top: 0, width: 10, height: 10, fill: '#f00' })

describe('utils/history/documentState', () => {
  it('records each page with its settings and one JSON string per object', () => {
    const state = buildDocumentState([page('p1', [rect('a'), rect('b')])], 0)

    expect(state.pageId).toBe('p1')
    expect(state.pages).toHaveLength(1)
    expect(state.pages[0].objects).toHaveLength(2)
    expect(JSON.parse(state.pages[0].objects[1])).toEqual(rect('b'))
    expect(JSON.parse(state.pages[0].meta)).not.toHaveProperty('objects')
  })

  it('remembers which page was in view', () => {
    const state = buildDocumentState([page('p1', []), page('p2', [])], 1)
    expect(state.pageId).toBe('p2')
  })

  it('treats equal content as equal, whichever page is in view', () => {
    const templates = [page('p1', [rect('a')]), page('p2', [rect('b')])]
    const a = buildDocumentState(templates, 0)
    const b = buildDocumentState(JSON.parse(JSON.stringify(templates)), 1)

    expect(documentEquals(a, b)).toBe(true)
  })

  it('detects object, page setting and page order changes', () => {
    const base = buildDocumentState([page('p1', [rect('a')]), page('p2', [])], 0)

    expect(documentEquals(base, buildDocumentState([page('p1', [rect('a', 5)]), page('p2', [])], 0))).toBe(false)
    expect(documentEquals(base, buildDocumentState([page('p1', [rect('a')], { width: 900 }), page('p2', [])], 0))).toBe(false)
    expect(documentEquals(base, buildDocumentState([page('p2', []), page('p1', [rect('a')])], 0))).toBe(false)
    expect(documentEquals(base, buildDocumentState([page('p1', [rect('a')])], 0))).toBe(false)
  })

  it('reuses unchanged strings from the previous state', () => {
    const previous = buildDocumentState([page('p1', [rect('a'), rect('b')])], 0)
    const next = buildDocumentState([page('p1', [rect('b'), rect('a', 9)])], 0, previous)

    // "b" moved in the stacking order but did not change: same string instance
    expect(next.pages[0].objects[0]).toBe(previous.pages[0].objects[1])
    expect(next.pages[0].meta).toBe(previous.pages[0].meta)
    expect(next.pages[0].objects[1]).not.toBe(previous.pages[0].objects[0])
  })

  it('ignores guide visibility and locking, which are view settings', () => {
    const guide = (visible: boolean, evented: boolean) => ({ id: 'g', type: 'ReferenceLine', axis: 'vertical', x1: 40, visible, evented })
    const shown = buildDocumentState([page('p1', [guide(true, true)])], 0)
    const hidden = buildDocumentState([page('p1', [guide(false, false)])], 0)
    const moved = buildDocumentState([page('p1', [{ ...guide(false, false), x1: 80 }])], 0)

    expect(documentEquals(shown, hidden)).toBe(true)
    expect(documentEquals(shown, moved)).toBe(false)
  })

  it('turns a state back into templates', () => {
    const templates = [page('p1', [rect('a')]), page('p2', [rect('b')], { width: 300 })]
    expect(documentToTemplates(buildDocumentState(templates, 0))).toEqual(templates)
  })

  it('counts shared strings once when sizing states', () => {
    const first = buildDocumentState([page('p1', [rect('a')])], 0)
    const second = buildDocumentState([page('p1', [rect('a')])], 0, first)
    expect(documentsSize([first, second])).toBe(documentsSize([first]))
  })

  it('writes a state as the JSON of its templates without serializing again', () => {
    const templates = [
      { id: 'p1', width: 800, height: 600, zoom: 1, objects: [{ id: 'a', type: 'Rect', left: 1 }, { id: 'b', type: 'Textbox', text: 'x' }] },
      { id: 'p2', objects: [] },
    ] as any
    const state = buildDocumentState(templates, 0)
    const json = documentToJSON(state)
    expect(JSON.parse(json)).toEqual(documentToTemplates(state))
    // Already canonical: reading and writing it again gives the same text
    expect(JSON.stringify(JSON.parse(json))).toBe(json)
  })
})

