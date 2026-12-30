// Reusable Turn the Day place-stage kit: uniform StageMode/PlaceStage contract, two-sided hanging signs, sliding shutters, and carry-rig shoppers.

import { etchModelUrl } from '../api'
import type { Block, ModelBlock, Room } from '../engine'

export type StageMode = 'idle' | 'on_time' | 'too_early' | 'too_late' | 'wrong_half' | 'clash'

export type PlaceStage = {
  readonly update: (minutes: number, mode: StageMode, progress: number, dt: number) => void
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export type TownLamp = {
  readonly pos: readonly [number, number, number]
  readonly bulbPos: readonly [number, number, number]
  readonly setGlow: (glow: number) => void
}

const drawSign = (
  pen: CanvasRenderingContext2D,
  isOpen: boolean,
  openBg: string,
  closedBg: string,
  openText: string,
  closedText: string,
) => {
  pen.clearRect(0, 0, 256, 102)
  pen.fillStyle = isOpen ? openBg : closedBg
  pen.beginPath()
  pen.roundRect(6, 6, 244, 90, 14)
  pen.fill()
  pen.strokeStyle = '#f8e9c9'
  pen.lineWidth = 6
  pen.stroke()
  pen.fillStyle = '#fff8e8'
  pen.font = openText.length > 6 || closedText.length > 6 ? 'bold 34px sans-serif' : 'bold 46px sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(isOpen ? openText : closedText, 128, 52, 220)
}

export type HangingSignOptions = {
  readonly at: readonly [number, number, number]
  readonly openBg: string
  readonly closedBg?: string
  readonly openText?: string
  readonly closedText?: string
  readonly on?: Block
}

export type HangingSign = {
  readonly root: Block
  readonly setOpen: (open: boolean) => void
}

/** Two-sided wooden OPEN / CLOSED signboard readable from both close-up (+Z) and Overview (-Z). */
export function createHangingSign(
  room: Room,
  { at, openBg, closedBg = '#7b2626', openText = 'OPEN', closedText = 'CLOSED', on }: HangingSignOptions,
): HangingSign {
  let signOpen = false
  const root = room.group(on)
  root.place(...at)
  room.add('box', { on: root, colour: '#4b311e', at: [0, 0, 0], size: [1.44, 0.6, 0.06] })
  const front = room.board([1.4, 0.56], [256, 102], pen => drawSign(pen, signOpen, openBg, closedBg, openText, closedText), root)
  front.block.place(0, 0, 0.036)
  front.block.turn(180)
  const back = room.board([1.4, 0.56], [256, 102], pen => drawSign(pen, signOpen, openBg, closedBg, openText, closedText), root)
  back.block.place(0, 0, -0.036)
  return {
    root,
    setOpen: open => {
      if (open === signOpen) return
      signOpen = open
      front.redraw()
      back.redraw()
    },
  }
}

export type ShutterOptions = {
  readonly at: readonly [number, number, number]
  readonly width: number
  readonly height: number
  readonly colour: string
  readonly slatColour?: string
}

export type Shutter = {
  readonly update: (closed: boolean, dt: number, amount?: number) => void
}

/** Rolling slatted wooden shutter that lowers smoothly over a shopfront when closed. */
export function createShutter(room: Room, { at, width, height, colour, slatColour = '#2b1e16' }: ShutterOptions): Shutter {
  const root = room.group()
  const [x, y, z] = at
  const openY = y + height * 0.96
  const closedY = y
  let shut = 0
  room.add('box', { on: root, colour, at: [0, 0, 0], size: [width, height, 0.08] })
  for (const frac of [-0.34, -0.17, 0, 0.17, 0.34]) {
    room.add('box', { on: root, colour: slatColour, at: [0, height * frac, 0.045], size: [width - 0.06, 0.035, 0.02] })
  }
  root.place(x, openY, z)
  root.visible(false)

  return {
    update: (closed, dt, amount) => {
      const target = amount ?? (closed ? 1 : 0)
      shut = dt > 0 ? lerp(shut, target, Math.min(1, dt * 6)) : target
      if (Math.abs(shut - target) < 0.01) shut = target
      root.visible(shut > 0.04)
      root.scale(1, Math.max(0.08, shut), 1)
      root.place(x, lerp(openY, closedY, shut), z)
    },
  }
}

export type ShopperSpec = {
  readonly species: string
  readonly item: string
  readonly itemVariant?: string
  readonly itemScale: number
  readonly itemColour?: string
  readonly itemMaterial?: string
  readonly fallbackBody: string
  readonly fallbackCoat: string
  readonly fallbackItemColour: string
  readonly queuePos: readonly [number, number]
  readonly buyStart: number
  readonly leaveStart: number
  readonly scale?: number
}

export type Shopper = {
  readonly spec: ShopperSpec
  readonly root: ModelBlock
  readonly item: ModelBlock
  readonly setCarrying: (shown: boolean) => void
}

export const fallbackAnimal = (room: Room, on: Block, body: string, coat: string) => {
  room.add('post', { on, colour: coat, at: [0, 0.56, 0], size: [0.46, 0.78, 0.36] })
  room.add('ball', { on, colour: body, at: [0, 1.16, 0], size: [0.44, 0.44, 0.42] })
}

export const shopperUrls = (specs: readonly ShopperSpec[]) =>
  specs.flatMap(spec => [
    etchModelUrl(spec.species, 'shopper'),
    etchModelUrl(spec.item, spec.itemVariant ?? '', '', spec.itemColour ?? '', spec.itemMaterial ?? ''),
  ])

/** Build a standing animal regular (`variant=shopper`) with a carried Etch item attached to `carry.two`. */
export function createShopper(room: Room, spec: ShopperSpec, at: readonly [number, number, number], turn = 180): Shopper {
  const root = room.model(etchModelUrl(spec.species, 'shopper'), {
    at: [...at],
    turn,
    ...(spec.scale !== undefined ? { scale: spec.scale } : {}),
    unique: true,
    instead: on => fallbackAnimal(room, on, spec.fallbackBody, spec.fallbackCoat),
  })
  const item = room.model(etchModelUrl(spec.item, spec.itemVariant ?? '', '', spec.itemColour ?? '', spec.itemMaterial ?? ''), {
    on: root,
    scale: spec.itemScale,
    instead: on => room.add('ball', { on, colour: spec.fallbackItemColour, at: [0, 0.08, 0], size: [0.28, 0.16, 0.2] }),
  })
  item.visible(false)
  return {
    spec,
    root,
    item,
    setCarrying: shown => {
      item.visible(shown)
      if (!shown) return
      const bound = root.attach('carry.two', item)
      if (bound) item.place(0, 0.04, 0.06)
      else item.place(0, 0.72, 0.34)
    },
  }
}
