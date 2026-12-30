// Populated Corner Bakery stage matching `baker.md`: the shared bakery (`../bakery`), pitched terracotta roof overhang,
// striped awning, warm pre-dawn window glow, pendant lamp, rolling shutter, two-sided OPEN/CLOSED sign, Batch the badger,
// and 3 regulars (goat, fox, hedgehog) who buy & carry loaves on `carry.two`.

import { BAKERY, batch, furnish, type Placing, placed, shell } from '../bakery'
import { openPuffs, type Room } from '../engine'
import type { PlacedBuilding } from './layout'
import {
  clamp01,
  createHangingSign,
  createShopper,
  createShutter,
  lerp,
  type PlaceStage,
  type ShopperSpec,
  shopperUrls,
  type StageMode,
} from './stage'

/** Metres of the square for each metre of the bakery. */
const SCALE = 0.75

const CUSTOMERS: readonly ShopperSpec[] = [
  {
    species: 'goat',
    item: 'bread',
    itemScale: 1.0,
    fallbackBody: '#ebd3aa',
    fallbackCoat: '#7a3f1c',
    fallbackItemColour: '#c9883c',
    queuePos: [0.15, 2.05],
    buyStart: 0.04,
    leaveStart: 0.44,
  },
  {
    species: 'fox',
    item: 'baguette bread',
    itemScale: 0.78,
    fallbackBody: '#c0602a',
    fallbackCoat: '#33485a',
    fallbackItemColour: '#b97b38',
    queuePos: [-0.45, 3.05],
    buyStart: 0.14,
    leaveStart: 0.56,
  },
  {
    species: 'hedgehog',
    item: 'croissant',
    itemScale: 1.25,
    fallbackBody: '#d9b585',
    fallbackCoat: '#3f5a45',
    fallbackItemColour: '#cf8f3c',
    queuePos: [0.25, 3.95],
    buyStart: 0.24,
    leaveStart: 0.68,
  },
]

/** The models of the queue: each customer and what they carry away. */
export const queueUrls = () => shopperUrls(CUSTOMERS)

export function createBakeryStage(room: Room, building: PlacedBuilding): PlaceStage {
  const bx = building.x
  const placing: Placing = { at: [bx, 0, building.z + 1], scale: SCALE }
  shell(room, placing)
  furnish(room, placing)
  const [bw, bh, bd] = BAKERY.size.map(n => n * SCALE) as [number, number, number]
  const [, , counterZ] = placed(placing, BAKERY.fixtures[0]!.at)
  const frontZ = counterZ - 0.5
  const frontEdgeZ = placing.at[2] + bd / 2
  const puffs = openPuffs(room)

  // Pitched terracotta roof overhang above the open storefront.
  const roof = room.group()
  roof.place(bx, bh + 0.42, placing.at[2])
  room.add('box', { on: roof, colour: '#9f4e37', at: [0, 0.24, -bd * 0.16], size: [bw + 0.48, 0.18, bd * 0.72] })
  room.add('box', { on: roof, colour: '#b45a40', at: [0, -0.02, bd * 0.26], size: [bw + 0.56, 0.14, bd * 0.66] })
  roof.turn(0, 0)
  // Striped canvas awning projecting cleanly out from the front of the shop.
  for (let i = 0; i < 7; i += 1) {
    const sx = bx - bw * 0.42 + (i + 0.5) * ((bw * 0.84) / 7)
    room.add('box', {
      colour: i % 2 === 0 ? '#a83e32' : '#f7ebd4',
      at: [sx, bh - 0.08, frontEdgeZ + 0.3],
      size: [(bw * 0.84) / 7, 0.08, 0.72],
    })
  }
  // Overhead brass pendant lamp.
  room.add('post', { colour: '#2d2622', at: [bx, bh - 0.18, counterZ + 0.15], size: [0.04, 0.36, 0.04] })
  const pendantBulb = room.add('ball', {
    colour: '#ffe09b',
    at: [bx, bh - 0.4, counterZ + 0.15],
    size: [0.22, 0.18, 0.22],
    glow: 0.9,
    unlit: true,
    castShadows: false,
    receiveShadows: false,
  })
  const pendantLamp = room.lamp({ at: [bx, bh - 0.5, counterZ + 0.15], colour: '#ffd48a', strength: 0, reach: 9 })

  const oven = placed(placing, BAKERY.fixtures[2]!.at)
  const mouthZ = oven[2] + 0.5
  const ember = room.add('box', {
    colour: '#ff8a2a',
    at: [oven[0], 0.48, mouthZ],
    size: [0.5, 0.28, 0.06],
    glow: 2.0,
    unlit: true,
    castShadows: false,
    receiveShadows: false,
  })
  const ovenLamp = room.lamp({ at: [oven[0], 0.95, mouthZ + 0.3], colour: '#ff9b42', strength: 0, reach: 9 })
  const windowLamp = room.lamp({ at: [bx, 1.45, placing.at[2] - bd * 0.2], colour: '#ffae4e', strength: 0, reach: 7 })

  const sign = createHangingSign(room, { at: [bx, bh + 0.72, frontEdgeZ + 0.1], openBg: '#1e5b3a' })
  const shutter = createShutter(room, { at: [bx, 1.05, frontEdgeZ - 0.24], width: bw - 0.24, height: 1.95, colour: '#7a5234' })

  const baker = batch(room, [bx, 0, frontZ - 0.05])
  const shoppers = CUSTOMERS.map(spec => createShopper(room, spec, [bx + spec.queuePos[0], 0, frontZ + spec.queuePos[1]], 180))

  let idleT = 0
  let puffTimer = 0

  const updateActors = (minutes: number, mode: StageMode, progress: number, dt: number) => {
    const isPreDawn = minutes >= 240 && minutes < 420
    const isIdleOpen = minutes >= 420 && minutes < 1080
    const isOpen = mode === 'on_time' || mode === 'too_early' || mode === 'clash' || (mode === 'idle' && isIdleOpen)
    const shutterClosed = mode === 'too_late' || mode === 'wrong_half' || (mode === 'idle' && !isIdleOpen)

    sign.setOpen(isOpen)
    const preDawnGlow = mode === 'idle' && isPreDawn
    shutter.update(shutterClosed, dt, preDawnGlow ? 0.42 : undefined)

    const warming = mode === 'on_time' || mode === 'too_early' || mode === 'clash' || (mode === 'idle' && minutes >= 240 && minutes < 1080)
    const darkHour = minutes < 420 || minutes >= 1080
    ember.visible(warming)
    ovenLamp.shine(warming ? (darkHour ? 16 : 9) : 0)
    windowLamp.shine(preDawnGlow || (mode === 'too_early' && darkHour) ? 14 : isOpen && darkHour ? 10 : 0)
    pendantBulb.visible(isOpen || preDawnGlow)
    pendantLamp.shine(isOpen && darkHour ? 11 : preDawnGlow ? 7 : isOpen ? 3 : 0)

    puffs.step(dt)
    puffTimer += dt
    if (warming && puffTimer >= 0.45) {
      puffTimer = 0
      puffs.burst({
        at: [oven[0], oven[1] + 1.4, oven[2]],
        colour: '#f5efe6',
        count: 1,
        speed: 0.25,
        size: 0.2,
        way: [0.05, 1.25, 0],
        weight: -0.2,
        seconds: 1.4,
      })
    }

    if (mode === 'too_early') {
      // Friendly Batch (baker.md): wide awake and delighted, looks left/right, waves, and happily snacks on a bun.
      baker.visible(true)
      baker.place(bx, 0, frontZ + 1.05)
      baker.turn(progress < 0.45 ? Math.sin(progress * Math.PI * 4) * 28 : 0)
      const clip = progress < 0.38 ? 'peer' : progress < 0.68 ? 'wave' : 'pleased'
      baker.pose(clip, (progress * 2.2) % 1)
      for (const s of shoppers) {
        s.root.visible(false)
        s.setCarrying(false)
      }
      return
    }

    if (mode === 'too_late') {
      baker.visible(true)
      baker.place(bx, 0, frontZ - 0.15)
      baker.turn(0)
      baker.pose('doze', (progress * 1.4) % 1)
      for (const [idx, s] of shoppers.entries()) {
        s.root.visible(true)
        s.root.place(bx + s.spec.queuePos[0], 0, frontZ + s.spec.queuePos[1])
        s.root.turn(180)
        s.setCarrying(false)
        s.root.pose('impatient', (progress * 2.2 + idx * 0.31) % 1)
      }
      return
    }

    if (mode === 'wrong_half') {
      baker.visible(true)
      baker.place(bx, 0, frontZ - 0.15)
      baker.turn(0)
      baker.pose('sleep', (progress * 1.2) % 1)
      for (const [idx, s] of shoppers.entries()) {
        const show = idx === 0
        s.root.visible(show)
        s.root.place(bx + s.spec.queuePos[0], 0, frontZ + s.spec.queuePos[1])
        s.root.turn(180)
        s.setCarrying(false)
        s.root.pose(progress < 0.5 ? 'yawn' : 'shiver', (progress * 2.0) % 1)
      }
      return
    }

    if (mode === 'clash') {
      baker.visible(true)
      baker.place(bx + Math.sin(progress * Math.PI * 6) * 0.35, 0, frontZ - 0.05)
      baker.turn(Math.sin(progress * Math.PI * 5) * 18)
      baker.pose(progress < 0.5 ? 'nudge' : 'startled', (progress * 3.0) % 1)
      for (const [idx, s] of shoppers.entries()) {
        s.root.visible(true)
        const jostle = Math.sin(progress * Math.PI * 8 + idx * 1.9) * 0.25
        s.root.place(bx + (idx - 1) * 0.65 + jostle, 0, frontZ + 1.85 + (idx % 2) * 0.5)
        s.root.turn(180 + jostle * 40)
        s.setCarrying(false)
        s.root.pose('startled', (progress * 2.8 + idx * 0.2) % 1)
      }
      return
    }

    if (mode === 'on_time') {
      baker.visible(true)
      baker.place(bx, 0, frontZ - 0.05)
      baker.turn(0)
      baker.pose(progress < 0.72 ? 'serve' : 'pleased', (progress * 2.4) % 1)
      for (const [idx, s] of shoppers.entries()) {
        s.root.visible(true)
        const offsetX = (idx - 1) * 0.75
        if (progress < s.spec.buyStart) {
          s.root.place(bx + offsetX, 0, frontZ + 4.2)
          s.root.turn(180)
          s.setCarrying(false)
          s.root.pose('idle', (progress * 1.2 + idx * 0.25) % 1)
        } else if (progress < s.spec.leaveStart) {
          const walkT = clamp01((progress - s.spec.buyStart) / 0.14)
          const z = lerp(frontZ + 4.2, frontZ + 1.35, walkT)
          s.root.place(bx + offsetX, 0, z)
          s.root.turn(180)
          const bought = progress >= s.spec.buyStart + 0.17
          s.setCarrying(bought)
          s.root.pose(walkT < 1 ? 'walk' : bought ? 'pleased' : 'talk', walkT < 1 ? (walkT * 2) % 1 : (progress * 2.4) % 1)
        } else {
          const leaveT = clamp01((progress - s.spec.leaveStart) / 0.28)
          const z = lerp(frontZ + 1.35, frontZ + 4.6, leaveT)
          const x = bx + offsetX + leaveT * (idx - 1) * 0.6
          s.root.place(x, 0, z)
          s.root.turn(0)
          s.setCarrying(true)
          s.root.pose(leaveT < 1 ? 'carry_walk' : 'carry_idle', leaveT < 1 ? (leaveT * 2.4) % 1 : (progress * 1.6) % 1)
        }
      }
      return
    }

    // Idle mode while turning the clock: pre-dawn kneading by warm window, daytime open, evening sleep behind shutter.
    idleT = (idleT + dt / 4.0) % 1
    baker.visible(true)
    baker.place(bx, 0, frontZ - 0.05)
    baker.turn(0)
    baker.pose(isPreDawn ? 'knead' : isIdleOpen ? 'idle' : 'sleep', idleT)
    for (const [idx, s] of shoppers.entries()) {
      const showIdleCustomer = isIdleOpen && idx === 0
      s.root.visible(showIdleCustomer)
      s.root.place(bx + s.spec.queuePos[0], 0, frontZ + 1.6)
      s.root.turn(180)
      s.setCarrying(false)
      s.root.pose('idle', idleT)
    }
  }

  return {
    update: (minutes, mode, progress, dt) => updateActors(minutes, mode, progress, dt),
  }
}
