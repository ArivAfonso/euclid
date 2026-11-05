import { describe, expect, it } from 'vitest'
import type { DocumentState } from '@/utils/history/documentState'
import { HistoryStack } from '@/utils/history/historyStack'

const state = (name: string, pageId = 'p1', size = 1): DocumentState => ({
  pageId,
  pages: [{ id: pageId, meta: '{}', objects: [name.padEnd(size, '.')] }],
})

const names = (stack: HistoryStack) => stack.entries.map((entry) => entry.pages[0].objects[0][0])

describe('utils/history/historyStack', () => {
  it('starts with nothing to undo or redo', () => {
    const stack = new HistoryStack()
    expect(stack.canUndo).toBe(false)
    expect(stack.canRedo).toBe(false)

    stack.reset(state('a'))
    expect(stack.canUndo).toBe(false)
    expect(stack.canRedo).toBe(false)
    expect(stack.savedCursor).toBe(0)
  })

  it('walks back and forth through recorded states', () => {
    const stack = new HistoryStack()
    stack.reset(state('a'))
    stack.push(state('b'))
    stack.push(state('c'))

    expect(stack.undo()?.state).toBe(stack.entries[1])
    expect(stack.undo()?.state).toBe(stack.entries[0])
    expect(stack.undo()).toBeNull()
    expect(stack.canRedo).toBe(true)

    expect(stack.redo()?.state).toBe(stack.entries[1])
    expect(stack.redo()?.state).toBe(stack.entries[2])
    expect(stack.redo()).toBeNull()
  })

  it('reports the page of the change being undone or redone', () => {
    const stack = new HistoryStack()
    stack.reset(state('a', 'p1'))
    stack.push(state('b', 'p2'))

    // Undo restores state "a" but shows p2, where the reverted change was made
    expect(stack.undo()?.pageId).toBe('p2')
    expect(stack.redo()?.pageId).toBe('p2')
  })

  it('drops redoable states when a new change is recorded', () => {
    const stack = new HistoryStack()
    stack.reset(state('a'))
    stack.push(state('b'))
    stack.push(state('c'))
    stack.undo()
    stack.undo()
    stack.push(state('d'))

    expect(names(stack)).toEqual(['a', 'd'])
    expect(stack.cursor).toBe(1)
    expect(stack.canRedo).toBe(false)
  })

  it('folds follow-up changes into the current state', () => {
    const stack = new HistoryStack()
    stack.reset(state('a'))
    stack.push(state('b'))
    stack.push(state('c'))
    stack.undo()
    stack.replaceCurrent(state('x'))

    expect(names(stack)).toEqual(['a', 'x', 'c'])
    expect(stack.canRedo).toBe(true)
  })

  it('tracks the saved state and forgets it once it can no longer be reached', () => {
    const stack = new HistoryStack()
    stack.reset(state('a'))
    stack.push(state('b'))
    stack.markSaved()
    expect(stack.savedCursor).toBe(1)

    stack.undo()
    stack.push(state('c'))
    expect(stack.savedCursor).toBe(-1)
  })

  it('drops the oldest states beyond the entry limit', () => {
    const stack = new HistoryStack({ maxEntries: 3, maxSize: Infinity })
    stack.reset(state('a'))
    ;['b', 'c', 'd', 'e'].forEach((name) => stack.push(state(name)))

    expect(names(stack)).toEqual(['c', 'd', 'e'])
    expect(stack.cursor).toBe(2)
    expect(stack.savedCursor).toBe(-1)
  })

  it('drops the oldest states beyond the size budget but keeps one undo', () => {
    const stack = new HistoryStack({ maxEntries: 100, maxSize: 25 })
    stack.reset(state('a', 'p1', 10))
    stack.push(state('b', 'p1', 10))
    stack.push(state('c', 'p1', 10))

    expect(names(stack)).toEqual(['b', 'c'])
    expect(stack.canUndo).toBe(true)
  })

  it('takes over a persisted history', () => {
    const stack = new HistoryStack()
    stack.load([state('a'), state('b'), state('c')], 1, 1)

    expect(stack.current).toBe(stack.entries[1])
    expect(stack.canUndo).toBe(true)
    expect(stack.canRedo).toBe(true)
    expect(stack.savedCursor).toBe(1)
  })
})
