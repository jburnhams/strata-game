// Bramble's Potion Shop stage inside Turn the Day matching `bramble.md`: the shared shop (`../potion-shop`),
// plum shutter, swaying lanterns, purple/gold sparkles, two-sided OPEN/CLOSED sign, Bramble (`toad:shopper`),
// and 3 regulars (penguin, owl, frog) carrying bottles & spellbooks on `carry.two`.

import { openPuffs, type Room } from '../engine'
import { bramble, furnish, type Placing, placed, POTION_COUNTER, POTION_SHOP, shell } from '../potion-shop'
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

/** Metres of the square for each metre of the shared potion shop plan. */
const SCALE = 0.75

const REGULARS: readonly ShopperSpec[] = [
  {
    species: 'penguin',
    item: 'potion shop',
    itemVariant: 'bottle-round',
    itemScale: 0.72,
    itemColour: '#6fcf90',
    fallbackBody: '#2c2e38',
    fallbackCoat: '#2f6e78',
    fallbackItemColour: '#6fcf90',
    queuePos: [-0.55, 1.55],
    buyStart: 0.05,
    leaveStart: 0.45,
    scale: SCALE,
  },
  {
    species: 'owl',
    item: 'potion shop',
    itemVariant: 'bottle-gourd',
    itemScale: 0.75,
    itemColour: '#f9ad50',
    fallbackBody: '#8a5a30',
    fallbackCoat: '#5e3a20',
    fallbackItemColour: '#f9ad50',
    queuePos: [0.35, 2.55],
    buyStart: 0.16,
    leaveStart: 0.58,
    scale: SCALE,
  },
  {
    species: 'frog',
    item: 'potion shop',
    itemVariant: 'book-fat',
    itemScale: 0.9,
    itemColour: '#7e59aa',
    itemMaterial: 'cardboard material',
    fallbackBody: '#6e8b3a',
    fallbackCoat: '#5b2b3a',
    fallbackItemColour: '#7e59aa',
    queuePos: [-0.25, 3.45],
    buyStart: 0.27,
    leaveStart: 0.7,
    scale: SCALE,
  },
]

/** Extra actor & carried item models requested alongside the shared shop URLs. */
export const potionQueueUrls = () => shopperUrls(REGULARS)

export function createPotionShopStage(room: Room, building: PlacedBuilding): PlaceStage {
  const bx = building.x
  const placing: Placing = { at: [bx, 0, building.z + 0.7], scale: SCALE }
  shell(room, placing)
  const { lanterns } = furnish(room, placing)
  const [bw] = POTION_SHOP.size.map(n => n * SCALE) as [number, number, number]
  const counterAt = placed(placing, POTION_COUNTER.at)
  const puffs = openPuffs(room)

  const lamps = POTION_SHOP.lanterns.map(lantern => {
    const [lx, ly, lz] = placed(placing, lantern.at)
    return room.lamp({ at: [lx, ly - 0.85 * SCALE, lz], colour: '#c988ff', strength: 0, reach: 9 })
  })

  const sign = createHangingSign(room, { at: [bx, 2.35, counterAt[2] + 0.55], openBg: '#5b2c6f' })
  const shutter = createShutter(room, {
    at: [bx, 1.0, counterAt[2] + 0.92],
    width: bw - 0.4,
    height: 1.9,
    colour: '#4f2854',
    slatColour: '#28132d',
  })

  const { group: brambleGroup, toad } = bramble(room, placed(placing, POTION_SHOP.bramble.at), 0, SCALE)
  const brambleHome = placed(placing, POTION_SHOP.bramble.at)
  const regulars = REGULARS.map(spec => createShopper(room, spec, [bx + spec.queuePos[0], 0, counterAt[2] + spec.queuePos[1]], 180))

  let idleT = 0
  let clock = 0
  let puffTimer = 0

  return {
    update: (minutes, mode: StageMode, progress, dt) => {
      clock += dt
      const isIdleOpen = minutes >= 540 && minutes < 1080
      const isDuskBrew = minutes >= 1080 && minutes < 1320
      const isOpen = mode === 'on_time' || mode === 'too_early' || mode === 'clash' || (mode === 'idle' && (isIdleOpen || isDuskBrew))
      const shutterClosed = mode === 'too_late' || mode === 'wrong_half' || (mode === 'idle' && !isIdleOpen && !isDuskBrew)

      sign.setOpen(mode === 'on_time' || (mode === 'idle' && isIdleOpen))
      shutter.update(shutterClosed, dt)

      const dusk = minutes < 420 || minutes >= 1020
      const glow = isOpen ? (dusk || isDuskBrew ? 14 : 6) : mode === 'wrong_half' ? 11 : dusk ? 4 : 0
      for (const lamp of lamps) lamp.shine(glow)
      for (const [idx, lantern] of lanterns.entries()) {
        lantern.turn(0, 0, Math.sin(clock * 1.4 + idx * 1.7) * (mode === 'clash' ? 10 : 3.5))
      }

      puffs.step(dt)
      puffTimer += dt
      if (mode === 'too_early' && puffTimer >= 0.35) {
        puffTimer = 0
        puffs.burst({
          at: [counterAt[0] + 0.3, 1.05, counterAt[2]],
          colour: '#66d97a',
          count: 2,
          speed: 0.45,
          size: 0.24,
          way: [0, 1.2, 0.1],
          weight: -0.25,
          seconds: 1.3,
          glow: 0.7,
        })
      } else if ((isOpen || mode === 'wrong_half') && puffTimer >= (mode === 'clash' ? 0.22 : 0.6)) {
        puffTimer = 0
        const gold = mode === 'wrong_half' || (puffTimer === 0 && Math.floor(clock * 2) % 2 === 0)
        puffs.burst({
          at: [counterAt[0] + (mode === 'clash' ? Math.sin(clock * 9) * 0.6 : 0.35), 0.95, counterAt[2]],
          colour: mode === 'clash' ? '#ff9ee8' : gold ? '#ffd978' : '#d99bff',
          count: mode === 'clash' ? 2 : 1,
          speed: mode === 'clash' ? 0.55 : 0.22,
          size: mode === 'clash' ? 0.22 : 0.16,
          way: [0.04, 1.0, 0],
          weight: -0.15,
          seconds: 1.2,
          glow: 0.55,
        })
      }

      brambleGroup.place(
        brambleHome[0],
        brambleHome[1] + (mode === 'wrong_half' ? Math.sin(progress * Math.PI * 2) * 0.18 + 0.22 : 0),
        brambleHome[2],
      )

      if (mode === 'too_early') {
        toad.pose('startled', (progress * 2.5) % 1)
        for (const r of regulars) {
          r.root.visible(false)
          r.setCarrying(false)
        }
        return
      }

      if (mode === 'too_late') {
        toad.pose('doze', (progress * 1.3) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          r.root.place(bx + r.spec.queuePos[0], 0, counterAt[2] + r.spec.queuePos[1])
          r.root.turn(180)
          r.setCarrying(false)
          r.root.pose('impatient', (progress * 2.2 + idx * 0.31) % 1)
        }
        return
      }

      if (mode === 'wrong_half') {
        toad.pose('float', (progress * 1.6) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(idx === 0)
          r.root.place(bx + r.spec.queuePos[0], 0, counterAt[2] + r.spec.queuePos[1])
          r.root.turn(180)
          r.setCarrying(false)
          r.root.pose(progress < 0.5 ? 'yawn' : 'shiver', (progress * 2.0) % 1)
        }
        return
      }

      if (mode === 'clash') {
        toad.pose(progress < 0.5 ? 'startled' : 'nudge', (progress * 3.0) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          const jostle = Math.sin(progress * Math.PI * 8 + idx * 2.1) * 0.22
          r.root.place(bx + (idx - 1) * 0.65 + jostle, 0, counterAt[2] + 1.65 + (idx % 2) * 0.45)
          r.root.turn(180 + jostle * 35)
          r.setCarrying(false)
          r.root.pose('startled', (progress * 2.8 + idx * 0.25) % 1)
        }
        return
      }

      if (mode === 'on_time') {
        toad.pose(progress < 0.35 ? 'wave' : progress < 0.72 ? 'serve' : 'pleased', (progress * 2.3) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          const offsetX = (idx - 1) * 0.72
          if (progress < r.spec.buyStart) {
            r.root.place(bx + offsetX, 0, counterAt[2] + 3.9)
            r.root.turn(180)
            r.setCarrying(false)
            r.root.pose('idle', (progress * 1.2 + idx * 0.25) % 1)
          } else if (progress < r.spec.leaveStart) {
            const walkT = clamp01((progress - r.spec.buyStart) / 0.14)
            const z = lerp(counterAt[2] + 3.9, counterAt[2] + 1.25, walkT)
            r.root.place(bx + offsetX, 0, z)
            r.root.turn(180)
            const bought = progress >= r.spec.buyStart + 0.18
            r.setCarrying(bought)
            r.root.pose(walkT < 1 ? 'walk' : bought ? 'pleased' : 'talk', walkT < 1 ? (walkT * 2) % 1 : (progress * 2.4) % 1)
          } else {
            const leaveT = clamp01((progress - r.spec.leaveStart) / 0.28)
            const z = lerp(counterAt[2] + 1.25, counterAt[2] + 4.3, leaveT)
            r.root.place(bx + offsetX + leaveT * (idx - 1) * 0.5, 0, z)
            r.root.turn(0)
            r.setCarrying(true)
            r.root.pose(leaveT < 1 ? 'carry_walk' : 'carry_idle', leaveT < 1 ? (leaveT * 2.4) % 1 : (progress * 1.6) % 1)
          }
        }
        return
      }

      idleT = (idleT + dt / 4.0) % 1
      toad.pose(isDuskBrew ? 'stir' : isIdleOpen ? 'idle' : 'sleep', idleT)
      for (const [idx, r] of regulars.entries()) {
        r.root.visible(isIdleOpen && idx === 0)
        r.root.place(bx + r.spec.queuePos[0], 0, counterAt[2] + r.spec.queuePos[1])
        r.root.turn(180)
        r.setCarrying(false)
        r.root.pose('idle', idleT)
      }
    },
  }
}
