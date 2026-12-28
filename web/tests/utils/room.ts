// A room with real physics and no picture, stepped by hand.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { type App, createApp, createManualClock } from '@ignifx/core'
import { physics } from '@ignifx/physics'
import { vi } from 'vite-plus/test'

export function havokBytes(): ArrayBuffer {
  const bytes = readFileSync(createRequire(import.meta.url).resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

export async function openPhysicsApp() {
  const clock = createManualClock()
  const app = await createApp({ headless: true, clock, logLevel: 'error', extensions: [physics({ wasmBinary: havokBytes() })] })
  return {
    app,
    step: (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i += 1) {
        clock.advance(1000 / 60)
        app.step(1 / 60)
      }
    },
  }
}

/** Has the picture be this many pixels, where there is none. */
export function picture(app: App, width: number, height: number) {
  vi.spyOn(app.renderer, 'surface', 'get').mockReturnValue({ width, height } as unknown as HTMLCanvasElement)
}

/** A pen for jsdom, which has none, that keeps what was written with it and the colours of the lines it drew. */
export function fakePen() {
  const wrote: string[] = []
  const lines: string[] = []
  const grad = { addColorStop: () => undefined }
  const pen = {
    strokeStyle: '',
    fillText: (text: string) => void wrote.push(text),
    stroke: () => void lines.push(pen.strokeStyle),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: (text: string) => ({ width: text.length * 50 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }
  const rest = new Proxy(pen, { get: (of, name) => (name in of ? of[name as keyof typeof of] : () => undefined) })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(rest as unknown as ReturnType<HTMLCanvasElement['getContext']>)
  return {
    wrote,
    lines,
    clear: () => {
      wrote.length = 0
      lines.length = 0
    },
  }
}
