// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchInstanceUrl } from '../../src/api'
import { modelUrl, PLAIN_TREES, RICH_IDS } from '../../src/games/post-island/assets'
import { usePreload } from '../../src/static/preload'

describe('loading a game', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('leaves out on a weak device what it will never draw', () => {
    const fetched = () => {
      const asked: string[] = []
      vi.stubGlobal('fetch', (url: string) => {
        asked.push(url)
        return Promise.resolve(new Response())
      })
      const { unmount } = renderHook(() => usePreload('post-island'))
      unmount()
      return asked
    }
    const full = fetched()
    expect(full).toContain(etchInstanceUrl(RICH_IDS[0]!))
    vi.stubGlobal('location', new URL('http://localhost/?quality=low'))
    const light = fetched()
    expect(light).not.toContain(etchInstanceUrl(RICH_IDS[0]!))
    for (const name of PLAIN_TREES) expect(light).toContain(modelUrl(name))
    for (const id of RICH_IDS) expect(light).not.toContain(etchInstanceUrl(id))
    expect(full.length - light.length).toBeGreaterThanOrEqual(RICH_IDS.length)
  })
})
