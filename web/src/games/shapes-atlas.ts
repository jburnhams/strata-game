import type { FetchLike } from '@ignifx/core'

export const SHAPES_ATLAS_ADDRESS = 'game-shapes/sheet.atlas.json'
export const SHAPES_FRAME_PX = 64
export const SHAPES_WORLD_SIZE_AT_128_PPU = SHAPES_FRAME_PX / 128

export const TRANSPARENT_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

export const SHAPE_FRAMES = [
  // Put `star` first so `ParticleSystem2D` emits 4-point sparkle stars by default.
  { name: 'star', x: 0, y: 0, w: 64, h: 64, pivot: [0.5, 0.5] },
  { name: 'solid', x: 64, y: 0, w: 64, h: 64, pivot: [0.5, 0.5] },
  { name: 'rounded', x: 128, y: 0, w: 64, h: 64, pivot: [0.5, 0.5] },
  { name: 'ring', x: 192, y: 0, w: 64, h: 64, pivot: [0.5, 0.5] },
  { name: 'dot', x: 0, y: 64, w: 64, h: 64, pivot: [0.5, 0.5] },
  { name: 'dash', x: 64, y: 64, w: 64, h: 64, pivot: [0.5, 0.5] },
] as const

export type ShapeFrameName = (typeof SHAPE_FRAMES)[number]['name']
export type RgbaColor = { readonly r: number; readonly g: number; readonly b: number; readonly a: number }

let cachedSheetUrl: string | null = null

export function resetShapesAtlasCache(): void {
  cachedSheetUrl = null
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  ctx.fill()
}

export function getShapesAtlasDataUrl(): string {
  if (cachedSheetUrl) return cachedSheetUrl
  if (typeof globalThis.document !== 'object') return TRANSPARENT_PNG_DATA_URL
  const canvas = globalThis.document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return TRANSPARENT_PNG_DATA_URL

  ctx.clearRect(0, 0, 256, 128)
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ffffff'

  // Derive drawing coordinates from SHAPE_FRAMES so frame rects and artwork stay locked together.
  const [star, solid, rounded, ring, dot, dash] = SHAPE_FRAMES

  ctx.beginPath()
  ctx.moveTo(star.x + 32, star.y + 4)
  ctx.quadraticCurveTo(star.x + 36, star.y + 28, star.x + 60, star.y + 32)
  ctx.quadraticCurveTo(star.x + 36, star.y + 36, star.x + 32, star.y + 60)
  ctx.quadraticCurveTo(star.x + 28, star.y + 36, star.x + 4, star.y + 32)
  ctx.quadraticCurveTo(star.x + 28, star.y + 28, star.x + 32, star.y + 4)
  ctx.closePath()
  ctx.fill()

  ctx.fillRect(solid.x, solid.y, solid.w, solid.h)

  drawRoundedRect(ctx, rounded.x + 2, rounded.y + 2, 60, 60, 12)

  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.arc(ring.x + 32, ring.y + 32, 24, 0, Math.PI * 2)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(dot.x + 32, dot.y + 32, 22, 0, Math.PI * 2)
  ctx.fill()

  drawRoundedRect(ctx, dash.x + 4, dash.y + 22, 56, 20, 10)

  cachedSheetUrl = canvas.toDataURL('image/png')
  return cachedSheetUrl
}

function isShapesAtlasRequest(input: RequestInfo | URL): boolean {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const withoutQuery = raw.split(/[?#]/, 1)[0]!
  return withoutQuery === SHAPES_ATLAS_ADDRESS || withoutQuery.endsWith(`/${SHAPES_ATLAS_ADDRESS}`)
}

/** Wraps a `FetchLike` to serve the shared procedural shapes & FX atlas alongside Etch assets. */
export function wrapShapesFetch(inner: FetchLike): FetchLike {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    if (isShapesAtlasRequest(input)) {
      const atlas = {
        format: 'ignifx.spriteatlas',
        formatVersion: 1,
        image: getShapesAtlasDataUrl(),
        sampling: 'linear',
        premultipliedAlpha: false,
        frames: SHAPE_FRAMES,
      }
      return Promise.resolve(new Response(JSON.stringify(atlas), { headers: { 'Content-Type': 'application/json' } }))
    }
    return inner(input, init)
  }
}

export function isDarkTheme(): boolean {
  return typeof globalThis.document === 'object' && globalThis.document.documentElement.classList.contains('dark')
}

export function stageClearColor(dark: boolean): RgbaColor {
  return dark ? { r: 0.14, g: 0.17, b: 0.23, a: 1 } : { r: 0.96, g: 0.94, b: 0.89, a: 1 }
}

/** Converts a world size in metres into `SpriteRenderer` scale for a `64px` shape frame at `128` PPU. */
export function shapeScale(widthM: number, heightM: number): { x: number; y: number } {
  return { x: widthM / SHAPES_WORLD_SIZE_AT_128_PPU, y: heightM / SHAPES_WORLD_SIZE_AT_128_PPU }
}
