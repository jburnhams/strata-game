import { http, HttpResponse } from 'msw'
import { BUNDLE_MEDIA_TYPE, packBundle } from 'strata-react/game'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { resetEtchFetch } from '../../src/api'
import { etchFetch } from '../../src/engine/etch-fetch'
import { server } from '../utils/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetEtchFetch()
})
afterAll(() => server.close())

describe('etchFetch', () => {
  it('coalesces concurrent Etch binary requests, dedupes #inst hashes, and clears cache on resetEtchFetch', async () => {
    const calls: string[][] = []
    server.use(
      http.post('*/api/etch/v1/bundle', async ({ request }) => {
        const { paths } = (await request.json()) as { paths: string[] }
        calls.push(paths)
        const entries = paths.map(path => ({
          path,
          status: 200,
          contentType: 'model/gltf-binary',
          body: new Uint8Array([0x67, 0x6c, 0x54, 0x46]),
        }))
        return new HttpResponse(packBundle(entries), { headers: { 'Content-Type': BUNDLE_MEDIA_TYPE } })
      }),
    )

    const [a, b, c] = await Promise.all([
      etchFetch('/api/etch/v1/models/fox/model.glb#inst=1'),
      etchFetch('/api/etch/v1/models/fox/model.glb#inst=2'),
      etchFetch('/api/etch/v1/sounds/7.wav'),
    ])
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)
    expect(c.status).toBe(200)
    expect(calls).toEqual([['/api/v1/models/fox/model.glb', '/api/v1/sounds/7.wav']])

    // Cached hit avoids another bundle request until resetEtchFetch() clears the cache.
    const cached = await etchFetch('/api/etch/v1/models/fox/model.glb')
    expect(cached.status).toBe(200)
    expect(calls).toHaveLength(1)

    resetEtchFetch()
    const fresh = await etchFetch('/api/etch/v1/models/fox/model.glb')
    expect(fresh.status).toBe(200)
    expect(calls).toHaveLength(2)
  })

  it('passes through directly to globalThis.fetch in the static edition', async () => {
    vi.resetModules()
    vi.doMock('../../src/publish', () => ({ STATIC: true, bundled: (p: string) => p }))
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('ok', { status: 200 }))
    try {
      const { etchFetch: staticFetch } = await import('../../src/engine/etch-fetch')
      const res = await staticFetch('/api/etch/v1/models/fox/model.glb')
      expect(res.status).toBe(200)
      expect(spy).toHaveBeenCalledWith('/api/etch/v1/models/fox/model.glb', undefined)
    } finally {
      spy.mockRestore()
      vi.doUnmock('../../src/publish')
      vi.resetModules()
    }
  })
})
