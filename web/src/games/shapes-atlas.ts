import type { SpriteRenderer } from '@ignifx/2d'
import type { FetchLike } from '@ignifx/core'

export const SHAPES_ATLAS_ADDRESS = 'game-shapes/sheet.atlas.json'
export const SHAPES_SHEET_WIDTH = 512
export const SHAPES_SHEET_HEIGHT = 256
export const SHAPES_FRAME_PX = 96
export const SHAPES_WORLD_SIZE_AT_128_PPU = SHAPES_FRAME_PX / 128

export const TRANSPARENT_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

export const SHAPE_FRAMES = [
  // Put `star` first so `ParticleSystem2D` emits 4-point sparkle stars by default.
  // 4x2 grid of 128x128 cells with 16px margin (32px gap between frames) avoids IGX-1102 bleed warnings.
  { name: 'star', x: 16, y: 16, w: 96, h: 96, pivot: [0.5, 0.5] },
  { name: 'solid', x: 144, y: 16, w: 96, h: 96, pivot: [0.5, 0.5] },
  { name: 'rounded', x: 272, y: 16, w: 96, h: 96, pivot: [0.5, 0.5] },
  { name: 'ring', x: 400, y: 16, w: 96, h: 96, pivot: [0.5, 0.5] },
  { name: 'dot', x: 16, y: 144, w: 96, h: 96, pivot: [0.5, 0.5] },
  { name: 'dash', x: 144, y: 144, w: 96, h: 96, pivot: [0.5, 0.5] },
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
  canvas.width = SHAPES_SHEET_WIDTH
  canvas.height = SHAPES_SHEET_HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return TRANSPARENT_PNG_DATA_URL

  ctx.clearRect(0, 0, SHAPES_SHEET_WIDTH, SHAPES_SHEET_HEIGHT)
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ffffff'

  // Derive drawing coordinates from SHAPE_FRAMES so frame rects and artwork stay locked together.
  const [star, solid, rounded, ring, dot, dash] = SHAPE_FRAMES

  ctx.beginPath()
  ctx.moveTo(star.x + 48, star.y + 6)
  ctx.quadraticCurveTo(star.x + 54, star.y + 42, star.x + 90, star.y + 48)
  ctx.quadraticCurveTo(star.x + 54, star.y + 54, star.x + 48, star.y + 90)
  ctx.quadraticCurveTo(star.x + 42, star.y + 54, star.x + 6, star.y + 48)
  ctx.quadraticCurveTo(star.x + 42, star.y + 42, star.x + 48, star.y + 6)
  ctx.closePath()
  ctx.fill()

  // Extrude `solid` by 4px on all sides so bilinear sampling stays 100% opaque white at edges.
  ctx.fillRect(solid.x - 4, solid.y - 4, solid.w + 8, solid.h + 8)

  drawRoundedRect(ctx, rounded.x + 4, rounded.y + 4, 88, 88, 16)

  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.arc(ring.x + 48, ring.y + 48, 39, 0, Math.PI * 2)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(dot.x + 48, dot.y + 48, 36, 0, Math.PI * 2)
  ctx.fill()

  drawRoundedRect(ctx, dash.x + 4, dash.y + 22, 88, 52, 26)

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

/** Converts a world size in metres into `SpriteRenderer` scale for a `96px` shape frame at `128` PPU. */
export function shapeScale(widthM: number, heightM: number): { x: number; y: number } {
  return { x: widthM / SHAPES_WORLD_SIZE_AT_128_PPU, y: heightM / SHAPES_WORLD_SIZE_AT_128_PPU }
}

/** Updates `sprite.color` and marks the component dirty so stationary sprites re-upload to GPU. */
export function setSpriteColor(sprite: SpriteRenderer, color: RgbaColor): void {
  sprite.color = color
  // `@ignifx/2d` stores `color` as a plain field; reassigning `frameName` flags the sprite dirty for `TwoDSyncSystem`.
  const currentFrame = sprite.frameName
  sprite.frameName = currentFrame
}
