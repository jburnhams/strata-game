import { createBulkEtchFetch, type BulkEtchFetch } from 'strata-react/game'
import { etchBaseUrl, registerEtchFetchReset } from '../api'
import { STATIC } from '../publish'

const bulkEtchFetch: BulkEtchFetch | null = STATIC ? null : createBulkEtchFetch({ baseUrl: etchBaseUrl() })
if (bulkEtchFetch) registerEtchFetchReset(() => bulkEtchFetch.clear())

/** Shared coalescing fetcher for read-only Etch binary assets (no-op pass-through in the static edition). */
export const etchFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> =
  bulkEtchFetch ?? ((input, init) => globalThis.fetch(input, init))
