import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEAVE_ANYWAY_MS, createLeaveGuard } from '../leaveUnsaved'

const toast = vi.hoisted(() => vi.fn())
vi.mock('@/components/ui/toast', () => ({ toast }))

describe('leaving with a failed save', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    toast.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('leaves without a word once saved', () => {
    expect(createLeaveGuard('Again.')(true)).toBe(true)
    expect(toast).not.toHaveBeenCalled()
  })

  it('stays and warns the first time, leaves the second', () => {
    const mayLeave = createLeaveGuard('Again.')
    expect(mayLeave(false)).toBe(false)
    expect(toast).toHaveBeenCalledOnce()
    expect(toast.mock.calls[0][0].description).toContain('Again.')
    expect(mayLeave(false)).toBe(true)
    expect(toast).toHaveBeenCalledOnce()
  })

  it('warns again when the earlier warning is long gone', () => {
    const mayLeave = createLeaveGuard('Again.')
    mayLeave(false)
    vi.advanceTimersByTime(LEAVE_ANYWAY_MS)
    expect(mayLeave(false)).toBe(false)
    expect(toast).toHaveBeenCalledTimes(2)
  })
})
