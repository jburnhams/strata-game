// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  getShapesAtlasDataUrl,
  isDarkTheme,
  resetShapesAtlasCache,
  SHAPES_ATLAS_ADDRESS,
  shapeScale,
  stageClearColor,
  wrapShapesFetch,
} from '../../src/games/shapes-atlas'

afterEach(() => {
  resetShapesAtlasCache()
  document.documentElement.classList.remove('dark')
  vi.restoreAllMocks()
})

describe('shapes-atlas', () => {
  it('falls back to a transparent PNG data URL when no 2D canvas context exists', async () => {
    const inner = vi.fn(() => Promise.resolve(new Response('other')))
    const fetcher = wrapShapesFetch(inner)
    const res = await fetcher(`http://localhost/${SHAPES_ATLAS_ADDRESS}`)
    const atlas = (await res.json()) as { image: string; frames: { name: string }[] }
    expect(atlas.image.startsWith('data:image/png;base64,')).toBe(true)
    expect(atlas.frames[0]?.name).toBe('star')
    expect(atlas.frames.map(f => f.name)).toEqual(['star', 'solid', 'rounded', 'ring', 'dot', 'dash'])
    expect(inner).not.toHaveBeenCalled()

    await fetcher(new URL('http://localhost/other.json'))
    await fetcher(new Request('http://localhost/third.json'))
    expect(inner).toHaveBeenCalledTimes(2)
  })

  it('draws and caches the procedural sheet when a 2D canvas context is available', () => {
    const ops = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
    }
    const orig = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = orig(tag)
      if (tag === 'canvas') {
        Object.defineProperty(el, 'getContext', { value: () => ops, configurable: true })
        Object.defineProperty(el, 'toDataURL', { value: () => 'data:image/png;base64,SHEET', configurable: true })
      }
      return el
    }) as typeof document.createElement)

    expect(getShapesAtlasDataUrl()).toBe('data:image/png;base64,SHEET')
    expect(getShapesAtlasDataUrl()).toBe('data:image/png;base64,SHEET')
    expect(ops.fillRect).toHaveBeenCalledTimes(1)
    expect(ops.stroke).toHaveBeenCalledTimes(1)
  })

  it('computes theme clear colours, dark mode detection, and shape scales', () => {
    expect(isDarkTheme()).toBe(false)
    expect(stageClearColor(false).r).toBeGreaterThan(0.9)
    document.documentElement.classList.add('dark')
    expect(isDarkTheme()).toBe(true)
    expect(stageClearColor(true).r).toBeLessThan(0.2)
    expect(shapeScale(2, 1)).toEqual({ x: 4, y: 2 })
  })
})
