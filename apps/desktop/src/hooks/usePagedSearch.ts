import { ref, type Ref } from 'vue'

export interface SearchPage<T> {
  items: T[]
  hasMore: boolean
}

/**
 * Paged search state for the stock image and icon galleries. Starting a
 * search drops the replies of any request still in flight, so the results
 * never mix in an older query's.
 */
export default function usePagedSearch<T>(
  fetchPage: (query: string, page: number) => Promise<SearchPage<T>>,
) {
  const items = ref([]) as Ref<T[]>
  const loading = ref(false)
  const error = ref('')
  const hasMore = ref(false)

  let query = ''
  let page = 0
  // Bumped by every request; a reply for an older one is ignored
  let generation = 0

  const load = async (nextPage: number, reset: boolean) => {
    const current = ++generation
    loading.value = true
    error.value = ''
    if (reset) {
      items.value = []
      hasMore.value = false
    }

    try {
      const result = await fetchPage(query, nextPage)
      if (current !== generation) return
      items.value = reset ? result.items : [...items.value, ...result.items]
      page = nextPage
      hasMore.value = result.hasMore && result.items.length > 0
    } catch (e) {
      if (current !== generation) return
      error.value = e instanceof Error ? e.message : 'Search failed.'
      // Stop loading on scroll; searching again retries
      hasMore.value = false
    } finally {
      if (current === generation) loading.value = false
    }
  }

  const search = (text: string) => {
    query = text.trim()
    if (!query) return
    return load(1, true)
  }

  const loadMore = () => {
    if (loading.value || !hasMore.value || !query) return
    return load(page + 1, false)
  }

  return { items, loading, error, hasMore, search, loadMore }
}
