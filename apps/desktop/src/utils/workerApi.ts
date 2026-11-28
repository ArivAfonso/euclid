/**
 * Client for the Euclid Cloudflare Worker (apps/server), which searches stock
 * images and icons. Its address is baked in at build time from
 * VITE_CF_WORKERS_API. Development builds fall back to a local `wrangler dev`;
 * other builds have no fallback, so a build without the variable never sends
 * requests to a guessed host.
 */

const LOCAL_WORKER = 'http://localhost:8787'
const REQUEST_TIMEOUT_MS = 15_000

/** A stock image or icon, as the worker returns it */
export interface StockAsset {
  id: string
  url: string
  thumbnail: string
  title?: string
  source: string
}

/** The fields every worker search result has */
export interface WorkerSearchResult {
  page?: number
  per_page?: number
  total?: number
  /** Missing from workers deployed before it was added */
  has_more?: boolean
}

export const resolveWorkerBase = (configured: string | undefined, isDev: boolean): string | null => {
  const base = configured?.trim().replace(/\/+$/, '')
  if (base) return base
  return isDev ? LOCAL_WORKER : null
}

const WORKER_BASE = resolveWorkerBase(import.meta.env.VITE_CF_WORKERS_API, import.meta.env.DEV)

export class WorkerApiError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'WorkerApiError'
    this.status = status
  }
}

/** GETs `path` from the worker and returns the response's `result` */
export const getFromWorker = async <T>(
  path: string,
  params: URLSearchParams,
  base: string | null = WORKER_BASE,
): Promise<T> => {
  if (!base) throw new WorkerApiError('Search is not available in this build.')

  let response: Response
  try {
    response = await fetch(`${base}${path}?${params}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new WorkerApiError('Could not reach the search service. Check your connection.')
  }

  if (response.status === 429) {
    throw new WorkerApiError('Too many searches. Try again in a minute.', 429)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.success || !data.result) {
    throw new WorkerApiError('Search failed. Try again later.', response.status)
  }
  return data.result as T
}

/**
 * Whether a later page follows. Workers deployed before `has_more` existed
 * only report a total, so that's the fallback.
 */
export const resultHasMore = (result: WorkerSearchResult, page: number, perPage: number): boolean =>
  result.has_more ?? page * perPage < (result.total ?? 0)
