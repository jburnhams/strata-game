// Populated 7am Bakery stage: oven with warm glow & steam puffs, loaded shop counter, OPEN/CLOSED sign,
// Baker Cow (shopkeeper), and 3 Potion Shop customers (goat, fox, hedgehog) who buy & carry bread on `carry.two`.

import { etchModelUrl } from '../api'
import { type Block, openPuffs, type Room } from '../engine'
import type { PlacedBuilding } from './layout'

export type BakeryMode = 'idle' | 'on_time' | 'too_early' | 'too_late'

export type BakeryStage = {
  readonly update: (minutes: number, mode: BakeryMode, progress: number, dt: number) => void
}

const drawSign = (pen: CanvasRenderingContext2D, isOpen: boolean) => {
  pen.clearRect(0, 0, 256, 102)
  pen.fillStyle = isOpen ? '#1e5b3a' : '#7b2626'
  pen.beginPath()
  pen.roundRect(6, 6, 244, 90, 14)
  pen.fill()
  pen.strokeStyle = '#f8e9c9'
  pen.lineWidth = 6
  pen.stroke()
  pen.fillStyle = '#fff8e8'
  pen.font = 'bold 46px sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(isOpen ? 'OPEN' : 'CLOSED', 128, 52)
}

const fallbackAnimal = (room: Room, on: Block, body: string, coat: string) => {
  room.add('post', { on, colour: coat, at: [0, 0.56, 0], size: [0.46, 0.78, 0.36] })
  room.add('ball', { on, colour: body, at: [0, 1.16, 0], size: [0.44, 0.44, 0.42] })
}

type CustomerSpec = {
  readonly species: 'goat' | 'fox' | 'hedgehog'
  readonly loaf: 'bread' | 'baguette bread' | 'croissant'
  readonly loafScale: number
  readonly bodyColour: string
  readonly coatColour: string
  readonly queuePos: readonly [number, number]
  readonly buyStart: number
  readonly leaveStart: number
}

const CUSTOMERS: readonly CustomerSpec[] = [
  {
    species: 'goat',
    loaf: 'bread',
    loafScale: 1.0,
    bodyColour: '#ebd3aa',
    coatColour: '#7a3f1c',
    queuePos: [0.15, 2.05],
    buyStart: 0.04,
    leaveStart: 0.44,
  },
  {
    species: 'fox',
    loaf: 'baguette bread',
    loafScale: 0.78,
    bodyColour: '#c0602a',
    coatColour: '#33485a',
    queuePos: [-0.45, 3.05],
    buyStart: 0.14,
    leaveStart: 0.56,
  },
  {
    species: 'hedgehog',
    loaf: 'croissant',
    loafScale: 1.25,
    bodyColour: '#d9b585',
    coatColour: '#3f5a45',
    queuePos: [0.25, 3.95],
    buyStart: 0.24,
    leaveStart: 0.68,
  },
]

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function createBakeryStage(room: Room, building: PlacedBuilding): BakeryStage {
  const bx = building.x
  const frontZ = building.z + 3.4 // front bay clear of the scaled 0.72× Etch bakery wall
  const puffs = openPuffs(room)

  // Baking oven beside the counter with glowing ember window and warm interior lamp.
  room.model(etchModelUrl('oven'), {
    at: [bx - 2.0, 0, frontZ + 0.15],
    scale: 1.15,
    instead: on => {
      room.add('box', { on, colour: '#b8422b', at: [0, 0.52, 0], size: [1.0, 1.04, 0.95] })
      room.add('box', { on, colour: '#343a40', at: [0, 0.42, 0.48], size: [0.72, 0.46, 0.08] })
    },
  })
  const ember = room.add('box', {
    colour: '#ff8a2a',
    at: [bx - 2.0, 0.48, frontZ + 0.68],
    size: [0.5, 0.28, 0.06],
    glow: 2.0,
    unlit: true,
    castShadows: false,
    receiveShadows: false,
  })
  const ovenLamp = room.lamp({ at: [bx - 2.0, 0.95, frontZ + 1.0], colour: '#ff9b42', strength: 0, reach: 9 })

  // Shop counter loaded with real approved Etch baked goods.
  const counterX = bx - 0.1
  const counterZ = frontZ + 0.5
  room.model(etchModelUrl('shop counter'), {
    at: [counterX, 0, counterZ],
    scale: 0.58,
    turn: 180,
    instead: on => room.add('box', { on, colour: '#8f5d38', at: [0, 0.34, 0], size: [2.4, 0.68, 0.6] }),
  })
  const counterTop = 0.68
  const wares: readonly [string, number, number, number, string][] = [
    ['bread', counterX - 0.8, counterZ, 1.0, '#c9883c'],
    ['baguette bread', counterX - 0.25, counterZ + 0.04, 0.72, '#d1984a'],
    ['croissant', counterX + 0.32, counterZ - 0.04, 1.25, '#cf8f3c'],
    ['bagel', counterX + 0.7, counterZ + 0.06, 1.15, '#c27e35'],
    ['cupcake', counterX + 0.95, counterZ - 0.05, 1.6, '#e87ca0'],
  ]
  for (const [name, wx, wz, scale, fallbackColour] of wares) {
    room.model(etchModelUrl(name), {
      at: [wx, counterTop, wz],
      scale,
      instead: on => room.add('ball', { on, colour: fallbackColour, at: [0, 0.1, 0], size: [0.22, 0.14, 0.18] }),
    })
  }
  room.model(etchModelUrl('bread roll', 'crate'), {
    at: [bx + 1.65, 0, counterZ],
    scale: 0.9,
    instead: on => room.add('box', { on, colour: '#8f6234', at: [0, 0.14, 0], size: [0.68, 0.28, 0.68] }),
  })

  // Hanging OPEN / CLOSED sign facing the +Z bakery camera.
  let signOpen = false
  const sign = room.board([1.4, 0.56], [256, 102], pen => drawSign(pen, signOpen))
  sign.block.place(bx, 2.38, frontZ + 0.22)
  sign.block.turn(180)

  // Baker Cow (shopkeeper) behind the counter, stepping forward to peer out when opened too early.
  const baker = room.model(etchModelUrl('cow', 'standing'), {
    at: [counterX, 0, frontZ - 0.05],
    unique: true,
    instead: on => fallbackAnimal(room, on, '#ede0c4', '#5d7a78'),
  })

  // Three Potion Shop customers, each carrying an Etch loaf/baguette/croissant on `carry.two` after purchasing.
  const shoppers = CUSTOMERS.map(spec => {
    const root = room.model(etchModelUrl(spec.species, 'shopper'), {
      at: [bx + spec.queuePos[0], 0, frontZ + spec.queuePos[1]],
      turn: 180,
      unique: true,
      instead: on => fallbackAnimal(room, on, spec.bodyColour, spec.coatColour),
    })
    const loaf = room.model(etchModelUrl(spec.loaf), {
      on: root,
      scale: spec.loafScale,
      instead: on => room.add('ball', { on, colour: '#c9883c', at: [0, 0.08, 0], size: [0.28, 0.16, 0.2] }),
    })
    loaf.visible(false)
    return { spec, root, loaf, animT: 0 }
  })

  let bakerT = 0
  let puffTimer = 0

  const updateActors = (minutes: number, mode: BakeryMode, progress: number, dt: number) => {
    const isIdleOpen = minutes >= 420 && minutes < 1080
    const isOpen = mode === 'on_time' || mode === 'too_early' || (mode === 'idle' && isIdleOpen)
    if (isOpen !== signOpen) {
      signOpen = isOpen
      sign.redraw()
    }

    const warming = mode === 'on_time' || mode === 'too_early' || (mode === 'idle' && minutes >= 360 && minutes < 1080)
    ember.visible(warming)
    ovenLamp.shine(warming ? (minutes < 420 || minutes >= 1080 ? 14 : 8) : 0)

    puffs.step(dt)
    puffTimer += dt
    if (warming && puffTimer >= 0.45) {
      puffTimer = 0
      puffs.burst({
        at: [bx - 2.0, 1.15, frontZ + 0.15],
        colour: '#f5efe6',
        count: 1,
        speed: 0.25,
        size: 0.2,
        way: [0.05, 1.25, 0],
        weight: -0.2,
        seconds: 1.4,
      })
    }

    const advance = (current: number, period: number) => (current + dt / period) % 1
    const attachLoaf = (s: (typeof shoppers)[number], shown: boolean) => {
      s.loaf.visible(shown)
      if (!shown) return
      const bound = s.root.attach('carry.two', s.loaf)
      if (bound) s.loaf.place(0, 0.04, 0.06)
      else s.loaf.place(0, 0.72, 0.34)
    }

    if (mode === 'too_early') {
      baker.visible(true)
      baker.place(bx, 0, frontZ + 1.05)
      baker.turn(0)
      const clip = progress < 0.55 ? 'peer' : 'grumpy'
      bakerT = advance(bakerT, clip === 'peer' ? 2.8 : 2.5)
      baker.pose(clip, bakerT)
      for (const s of shoppers) {
        s.root.visible(false)
        s.loaf.visible(false)
      }
      return
    }

    if (mode === 'too_late') {
      baker.visible(false)
      for (const [idx, s] of shoppers.entries()) {
        s.root.visible(true)
        s.root.place(bx + s.spec.queuePos[0], 0, frontZ + s.spec.queuePos[1])
        s.root.turn(180)
        attachLoaf(s, false)
        s.animT = advance(s.animT, 2.2)
        s.root.pose('impatient', (s.animT + idx * 0.31) % 1)
      }
      return
    }

    if (mode === 'on_time') {
      baker.visible(true)
      baker.place(counterX, 0, frontZ - 0.05)
      baker.turn(0)
      const bakerClip = progress < 0.72 ? 'serve' : 'pleased'
      bakerT = advance(bakerT, 2.0)
      baker.pose(bakerClip, bakerT)
      for (const [idx, s] of shoppers.entries()) {
        s.root.visible(true)
        const offsetX = (idx - 1) * 0.75
        if (progress < s.spec.buyStart) {
          s.root.place(bx + offsetX, 0, frontZ + 4.2)
          s.root.turn(180)
          attachLoaf(s, false)
          s.animT = advance(s.animT, 4.0)
          s.root.pose('idle', s.animT)
        } else if (progress < s.spec.leaveStart) {
          const walkT = clamp01((progress - s.spec.buyStart) / 0.14)
          const z = lerp(frontZ + 4.2, frontZ + 1.35, walkT)
          s.root.place(bx + offsetX, 0, z)
          s.root.turn(180)
          const bought = progress >= s.spec.buyStart + 0.17
          attachLoaf(s, bought)
          const clip = walkT < 1 ? 'walk' : bought ? 'pleased' : 'talk'
          s.animT = advance(s.animT, walkT < 1 ? 1.0 : 2.0)
          s.root.pose(clip, s.animT)
        } else {
          const leaveT = clamp01((progress - s.spec.leaveStart) / 0.28)
          const z = lerp(frontZ + 1.35, frontZ + 4.6, leaveT)
          const x = bx + offsetX + leaveT * (idx - 1) * 0.6
          s.root.place(x, 0, z)
          s.root.turn(0)
          attachLoaf(s, true)
          const clip = leaveT < 1 ? 'carry_walk' : 'carry_idle'
          s.animT = advance(s.animT, leaveT < 1 ? 1.0 : 3.0)
          s.root.pose(clip, s.animT)
        }
      }
      return
    }

    // Idle mode while the player turns the clock before pulling the lever.
    baker.visible(isIdleOpen)
    baker.place(counterX, 0, frontZ - 0.05)
    baker.turn(0)
    bakerT = advance(bakerT, 4.0)
    baker.pose(isIdleOpen ? 'idle' : 'sleep', bakerT)
    for (const [idx, s] of shoppers.entries()) {
      const showIdleCustomer = isIdleOpen && idx === 0
      s.root.visible(showIdleCustomer)
      s.root.place(bx + s.spec.queuePos[0], 0, frontZ + 1.6)
      s.root.turn(180)
      attachLoaf(s, false)
      s.animT = advance(s.animT, 4.0)
      s.root.pose('idle', s.animT)
    }
  }

  return {
    update: (minutes, mode, progress, dt) => updateActors(minutes, mode, progress, dt),
  }
}
