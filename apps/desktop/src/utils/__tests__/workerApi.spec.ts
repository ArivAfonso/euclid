import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFromWorker, resolveWorkerBase, resultHasMore, WorkerApiError } from '../workerApi'

const BASE = 'https://api.example.com'

const respond = (status: number, body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
  )

describe('workerApi', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('resolveWorkerBase', () => {
    it('uses the configured address without a trailing slash', () => {
      expect(resolveWorkerBase(' https://api.example.com/ ', false)).toBe(BASE)
    })

    it('falls back to a local wrangler dev only in development', () => {
      expect(resolveWorkerBase(undefined, true)).toBe('http://localhost:8787')
      expect(resolveWorkerBase('', true)).toBe('http://localhost:8787')
    })

    it('has no address in other builds when none is configured', () => {
      expect(resolveWorkerBase(undefined, false)).toBeNull()
      expect(resolveWorkerBase('   ', false)).toBeNull()
    })
  })

  describe('getFromWorker', () => {
    it('returns the result of a successful response', async () => {
      const fetchSpy = respond(200, { success: true, result: { icons: [] } })
      const params = new URLSearchParams({ query: 'home' })

      await expect(getFromWorker('/api/icons/search', params, BASE)).resolves.toEqual({ icons: [] })
      expect(fetchSpy.mock.calls[0]![0]).toBe(`${BASE}/api/icons/search?query=home`)
    })

    it('sends nothing when the build has no worker address', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch')

      await expect(getFromWorker('/api/icons/search', new URLSearchParams(), null)).rejects.toThrow(
        'Search is not available in this build.',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('reports the rate limit', async () => {
      respond(429, { success: false, error: 'Too many requests' })

      const error = await getFromWorker<never>('/x', new URLSearchParams(), BASE).catch((e: WorkerApiError) => e)
      expect(error).toBeInstanceOf(WorkerApiError)
      expect(error.status).toBe(429)
      expect(error.message).toMatch(/too many searches/i)
    })

    it('fails on an error status, success: false, or a body that is not JSON', async () => {
      respond(502, { success: false, error: 'Image search is unavailable' })
      await expect(getFromWorker('/x', new URLSearchParams(), BASE)).rejects.toThrow('Search failed')

      respond(200, { success: false })
      await expect(getFromWorker('/x', new URLSearchParams(), BASE)).rejects.toThrow('Search failed')

      respond(200, '<html>')
      await expect(getFromWorker('/x', new URLSearchParams(), BASE)).rejects.toThrow('Search failed')
    })

    it('reports a network failure', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))

      await expect(getFromWorker('/x', new URLSearchParams(), BASE)).rejects.toThrow(
        'Could not reach the search service',
      )
    })
  })

  describe('resultHasMore', () => {
    it('uses has_more when the worker sends it', () => {
      expect(resultHasMore({ has_more: false, total: 500 }, 1, 20)).toBe(false)
      expect(resultHasMore({ has_more: true, total: 0 }, 1, 20)).toBe(true)
    })

    it('falls back to the total for older workers', () => {
      expect(resultHasMore({ total: 60 }, 2, 20)).toBe(true)
      expect(resultHasMore({ total: 60 }, 3, 20)).toBe(false)
      expect(resultHasMore({}, 1, 20)).toBe(false)
    })
  })
})
