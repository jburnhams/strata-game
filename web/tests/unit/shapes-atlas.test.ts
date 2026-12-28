// @vitest-environment jsdom
import type { SpriteRenderer } from '@ignifx/2d'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  getShapesAtlasDataUrl,
  isDarkTheme,
  resetShapesAtlasCache,
  setSpriteColor,
  SHAPE_FRAMES,
  SHAPES_ATLAS_ADDRESS,
  SHAPES_SHEET_HEIGHT,
  SHAPES_SHEET_WIDTH,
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
  it('falls back to a transparent PNG data URL when no document or 2D canvas context exists', async () => {
    vi.stubGlobal('document', undefined)
    try {
      expect(getShapesAtlasDataUrl()).toBe(TRANSPARENT_PNG_DATA_URL)
    } finally {
      vi.unstubAllGlobals()
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) // as jsdom has it, without its saying so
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
    const getContext = vi.fn(() => ops)
    let createdCanvas: HTMLCanvasElement | null = null
    const orig = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = orig(tag)
      if (tag === 'canvas') {
        createdCanvas = el as HTMLCanvasElement
        Object.defineProperty(el, 'getContext', { value: getContext, configurable: true })
        Object.defineProperty(el, 'toDataURL', { value: () => 'data:image/png;base64,SHEET', configurable: true })
      }
      return el
    }) as typeof document.createElement)

    expect(getShapesAtlasDataUrl()).toBe('data:image/png;base64,SHEET')
    expect(getShapesAtlasDataUrl()).toBe('data:image/png;base64,SHEET')
    expect(createdCanvas!.width).toBe(SHAPES_SHEET_WIDTH)
    expect(createdCanvas!.height).toBe(SHAPES_SHEET_HEIGHT)
    expect(getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true })
    const [star, solid, rounded, ring, dot, dash] = SHAPE_FRAMES
    const inCell = (x: number, y: number, f: (typeof SHAPE_FRAMES)[number]) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h
    expect(ops.fillRect).toHaveBeenCalledTimes(1)
    expect(ops.fillRect).toHaveBeenCalledWith(solid.x - 4, solid.y - 4, solid.w + 8, solid.h + 8)
    expect(ops.stroke).toHaveBeenCalledTimes(1)
    expect(ops.arc).toHaveBeenNthCalledWith(1, ring.x + 48, ring.y + 48, 39, 0, Math.PI * 2)
    expect(ops.arc).toHaveBeenNthCalledWith(2, dot.x + 48, dot.y + 48, 36, 0, Math.PI * 2)
    const moves = ops.moveTo.mock.calls as [number, number][]
    expect(inCell(moves[0]![0], moves[0]![1], star)).toBe(true)
    expect(inCell(moves[1]![0], moves[1]![1], rounded)).toBe(true)
    expect(inCell(moves[2]![0], moves[2]![1], dash)).toBe(true)
  })

  it('keeps padding between every frame pair so ignifx emits zero IGX-1102 warnings', () => {
    for (let i = 0; i < SHAPE_FRAMES.length; i += 1) {
      const frame = SHAPE_FRAMES[i]!
      expect(frame.x).toBeGreaterThan(0)
      expect(frame.y).toBeGreaterThan(0)
      expect(frame.x + frame.w).toBeLessThan(SHAPES_SHEET_WIDTH)
      expect(frame.y + frame.h).toBeLessThan(SHAPES_SHEET_HEIGHT)
      for (let j = 0; j < SHAPE_FRAMES.length; j += 1) {
        if (i === j) continue
        const other = SHAPE_FRAMES[j]!
        const gapX = Math.max(frame.x - (other.x + other.w), other.x - (frame.x + frame.w))
        const gapY = Math.max(frame.y - (other.y + other.h), other.y - (frame.y + frame.h))
        expect(gapX).not.toBe(0)
        expect(gapY).not.toBe(0)
        expect(gapX > 0 || gapY > 0).toBe(true)
      }
    }
  })

  it('computes theme clear colours, dark mode detection, shape scales, and dirty sprite tint updates', () => {
    expect(isDarkTheme()).toBe(false)
    expect(stageClearColor(false).r).toBeGreaterThan(0.9)
    document.documentElement.classList.add('dark')
    expect(isDarkTheme()).toBe(true)
    expect(stageClearColor(true).r).toBeLessThan(0.2)
    expect(shapeScale(2, 1)).toEqual({ x: 2 / 0.75, y: 1 / 0.75 })

    let frameWrites = 0
    let storedFrame = 'solid'
    const fakeSprite = {
      color: { r: 1, g: 1, b: 1, a: 1 },
      get frameName() {
        return storedFrame
      },
      set frameName(value: string) {
        storedFrame = value
        frameWrites += 1
      },
    } as unknown as SpriteRenderer
    const nextColor = { r: 0.2, g: 0.3, b: 0.4, a: 1 }
    setSpriteColor(fakeSprite, nextColor)
    expect(fakeSprite.color).toEqual(nextColor)
    expect(frameWrites).toBe(1)
  })
})
