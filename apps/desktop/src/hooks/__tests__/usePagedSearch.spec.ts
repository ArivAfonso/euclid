import { describe, expect, it, vi } from 'vitest'
import usePagedSearch, { type SearchPage } from '../usePagedSearch'

/** A fetchPage whose replies the test resolves by hand */
const deferredPages = () => {
  const calls: { query: string; page: number; resolve: (page: SearchPage<string>) => void; reject: (e: Error) => void }[] = []
  const fetchPage = vi.fn(
    (query: string, page: number) =>
      new Promise<SearchPage<string>>((resolve, reject) => calls.push({ query, page, resolve, reject })),
  )
  return { calls, fetchPage }
}

describe('usePagedSearch', () => {
  it('loads the first page, then appends the next on loadMore', async () => {
    const { calls, fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    const first = search.search('  cats ')
    expect(search.loading.value).toBe(true)
    calls[0]!.resolve({ items: ['a', 'b'], hasMore: true })
    await first

    expect(calls[0]).toMatchObject({ query: 'cats', page: 1 })
    expect(search.items.value).toEqual(['a', 'b'])
    expect(search.hasMore.value).toBe(true)

    const second = search.loadMore()
    calls[1]!.resolve({ items: ['c'], hasMore: false })
    await second

    expect(calls[1]).toMatchObject({ query: 'cats', page: 2 })
    expect(search.items.value).toEqual(['a', 'b', 'c'])
    expect(search.loading.value).toBe(false)
    // No further page: loadMore does nothing
    search.loadMore()
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('ignores an empty query', () => {
    const { fetchPage } = deferredPages()
    usePagedSearch(fetchPage).search('   ')
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('drops the reply of an older search that finishes last', async () => {
    const { calls, fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    const older = search.search('dogs')
    const newer = search.search('cats')
    calls[1]!.resolve({ items: ['cat'], hasMore: false })
    await newer
    calls[0]!.resolve({ items: ['dog'], hasMore: true })
    await older

    expect(search.items.value).toEqual(['cat'])
    expect(search.hasMore.value).toBe(false)
    expect(search.loading.value).toBe(false)
  })

  it('keeps loading set while a newer search is still in flight', async () => {
    const { calls, fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    const older = search.search('dogs')
    search.search('cats')
    calls[0]!.resolve({ items: ['dog'], hasMore: true })
    await older

    expect(search.loading.value).toBe(true)
    expect(search.items.value).toEqual([])
  })

  it('does not start a second request while one is loading', () => {
    const { fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    search.search('cats')
    search.loadMore()
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('shows the error and stops paging when a request fails', async () => {
    const { calls, fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    const first = search.search('cats')
    calls[0]!.resolve({ items: ['a'], hasMore: true })
    await first
    const second = search.loadMore()
    calls[1]!.reject(new Error('Too many searches. Try again in a minute.'))
    await second

    expect(search.error.value).toBe('Too many searches. Try again in a minute.')
    expect(search.items.value).toEqual(['a'])
    expect(search.hasMore.value).toBe(false)

    // A new search clears the error
    const third = search.search('cats')
    expect(search.error.value).toBe('')
    calls[2]!.resolve({ items: ['b'], hasMore: false })
    await third
    expect(search.items.value).toEqual(['b'])
  })

  it('stops paging when a page comes back empty', async () => {
    const { calls, fetchPage } = deferredPages()
    const search = usePagedSearch(fetchPage)

    const first = search.search('cats')
    calls[0]!.resolve({ items: [], hasMore: true })
    await first

    expect(search.hasMore.value).toBe(false)
  })
})
