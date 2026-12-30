// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { BUNDLE_MEDIA_TYPE, packBundle } from 'strata-react/game'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchInstanceUrl, resetEtchFetch } from '../../src/api'
import { modelUrl, PLAIN_TREES, RICH_IDS } from '../../src/games/post-island/assets'
import { usePreload } from '../../src/static/preload'

const toBundlePath = (url: string) => url.replace(/^\/api\/etch\//, '/api/')

describe('loading a game', () => {
  afterEach(() => {
    resetEtchFetch()
    vi.unstubAllGlobals()
  })

  it('leaves out on a weak device what it will never draw', async () => {
    const fetched = async () => {
      resetEtchFetch()
      const asked: string[] = []
      vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
        if (url.endsWith('/v1/bundle') && typeof init?.body === 'string') {
          const { paths = [] } = JSON.parse(init.body) as { paths?: string[] }
          asked.push(...paths)
          const entries = paths.map(path => ({ path, status: 200, contentType: 'application/octet-stream', body: new Uint8Array() }))
          return Promise.resolve(new Response(packBundle(entries), { headers: { 'Content-Type': BUNDLE_MEDIA_TYPE } }))
        }
        asked.push(url)
        return Promise.resolve(new Response())
      })
      const { unmount } = renderHook(() => usePreload('post-island'))
      await new Promise(resolve => setTimeout(resolve, 30))
      unmount()
      return asked
    }
    const full = await fetched()
    expect(full).toContain(toBundlePath(etchInstanceUrl(RICH_IDS[0]!)))
    vi.stubGlobal('location', new URL('http://localhost/?quality=low'))
    const light = await fetched()
    expect(light).not.toContain(toBundlePath(etchInstanceUrl(RICH_IDS[0]!)))
    for (const name of PLAIN_TREES) expect(light).toContain(toBundlePath(modelUrl(name)))
    for (const id of RICH_IDS) expect(light).not.toContain(toBundlePath(etchInstanceUrl(id)))
    expect(full.length - light.length).toBeGreaterThanOrEqual(RICH_IDS.length)
  })
})
