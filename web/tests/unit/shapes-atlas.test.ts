// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  getShapesAtlasDataUrl,
  isDarkTheme,
  resetShapesAtlasCache,
  SHAPE_FRAMES,
  SHAPES_ATLAS_ADDRESS,
  shapeScale,
  stageClearColor,
  TRANSPARENT_PNG_DATA_URL,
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
    expect(atlas.image).toBe(TRANSPARENT_PNG_DATA_URL)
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
    const [star, solid, rounded, ring, dot, dash] = SHAPE_FRAMES
    const inCell = (x: number, y: number, f: (typeof SHAPE_FRAMES)[number]) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h
    expect(ops.fillRect).toHaveBeenCalledTimes(1)
    expect(ops.fillRect).toHaveBeenCalledWith(solid.x, solid.y, solid.w, solid.h)
    expect(ops.stroke).toHaveBeenCalledTimes(1)
    expect(ops.arc).toHaveBeenNthCalledWith(1, ring.x + 32, ring.y + 32, 24, 0, Math.PI * 2)
    expect(ops.arc).toHaveBeenNthCalledWith(2, dot.x + 32, dot.y + 32, 22, 0, Math.PI * 2)
    const moves = ops.moveTo.mock.calls as [number, number][]
    expect(inCell(moves[0]![0], moves[0]![1], star)).toBe(true)
    expect(inCell(moves[1]![0], moves[1]![1], rounded)).toBe(true)
    expect(inCell(moves[2]![0], moves[2]![1], dash)).toBe(true)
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
