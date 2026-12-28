// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchInstanceUrl } from '../../src/api'
import { RICH_IDS } from '../../src/games/post-island/assets'
import { usePreload } from '../../src/static/preload'

describe('loading a game', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('leaves out on a weak device what it will never draw', async () => {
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
    expect(light.length).toBeLessThan(full.length)
  })
})
