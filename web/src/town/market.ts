// Market Stall stage matching `residents.md`: Gideon (`goat:shopper`), four produce crates, two-sided OPEN/CLOSED sign,
// warm stall lamp, and 3 returning regulars (cow, bear, duck) carrying baskets & produce on `carry.two`.

import { etchModelUrl } from '../api'
import { type ModelBlock, openPuffs, type Room } from '../engine'
import type { PlacedBuilding } from './layout'
import { clamp01, createHangingSign, createShopper, lerp, type PlaceStage, type ShopperSpec, shopperUrls, type StageMode } from './stage'

const CRATES = [
  { item: 'carrot', x: -1.2, colour: '#d97828' },
  { item: 'tomato', x: -0.4, colour: '#c93a32' },
  { item: 'cheese', x: 0.4, colour: '#e3b83b' },
  { item: 'potato', x: 1.2, colour: '#9c7852' },
] as const

const REGULARS: readonly ShopperSpec[] = [
  {
    species: 'cow',
    item: 'shopping basket',
    itemScale: 0.95,
    fallbackBody: '#ede0c4',
    fallbackCoat: '#5d7a78',
    fallbackItemColour: '#b8844c',
    queuePos: [-0.85, 2.0],
    buyStart: 0.05,
    leaveStart: 0.45,
    scale: 0.92,
  },
  {
    species: 'bear',
    item: 'cheese',
    itemScale: 0.42,
    fallbackBody: '#6e4526',
    fallbackCoat: '#b5832e',
    fallbackItemColour: '#e3b83b',
    queuePos: [0.05, 2.8],
    buyStart: 0.16,
    leaveStart: 0.58,
    scale: 0.92,
  },
  {
    species: 'duck',
    item: 'carrot',
    itemScale: 0.42,
    fallbackBody: '#ffd23f',
    fallbackCoat: '#3a6d8c',
    fallbackItemColour: '#d97828',
    queuePos: [0.85, 3.4],
    buyStart: 0.27,
    leaveStart: 0.7,
    scale: 0.92,
  },
]

/** Extra actor & produce URLs requested alongside the main town models. */
export const marketUrls = () => [
  etchModelUrl('goat', 'shopper'),
  ...CRATES.map(c => etchModelUrl(c.item, 'crate')),
  ...shopperUrls(REGULARS),
]

export function createMarketStage(room: Room, building: PlacedBuilding): PlaceStage {
  const mx = building.x
  const mz = building.z
  const puffs = openPuffs(room)

  const sign = createHangingSign(room, { at: [mx, 2.95, mz + 1.35], openBg: '#2c6b3f' })
  const stallLamp = room.lamp({ at: [mx, 2.25, mz + 0.8], colour: '#ffd488', strength: 0, reach: 8 })

  const crates: ModelBlock[] = CRATES.map(({ item, x, colour }) =>
    room.model(etchModelUrl(item, 'crate'), {
      at: [mx + x, 0, mz + 1.32],
      scale: 0.5,
      instead: on => room.add('box', { on, colour, at: [0, 0.45, 0], size: [1.4, 0.9, 1.4] }),
    }),
  )

  const gideon = room.model(etchModelUrl('goat', 'shopper'), {
    at: [mx, 0.14, mz + 0.18],
    turn: 0,
    scale: 0.95,
    unique: true,
    instead: on => {
      room.add('post', { on, colour: '#7a3f1c', at: [0, 0.56, 0], size: [0.46, 0.78, 0.36] })
      room.add('ball', { on, colour: '#ebd3aa', at: [0, 1.16, 0], size: [0.44, 0.44, 0.42] })
    },
  })

  const regulars = REGULARS.map(spec => createShopper(room, spec, [mx + spec.queuePos[0], 0, mz + spec.queuePos[1]], 180))

  let idleT = 0
  let puffTimer = 0

  const setCrates = (shown: boolean, hopProgress?: number) => {
    for (const [idx, crate] of crates.entries()) {
      crate.visible(shown)
      const y = hopProgress === undefined ? 0 : Math.abs(Math.sin(hopProgress * Math.PI * 10 + idx)) * 0.24
      crate.place(mx + CRATES[idx]!.x, y, mz + 1.32)
    }
  }

  return {
    update: (minutes, mode: StageMode, progress, dt) => {
      puffs.step(dt)
      puffTimer += dt
      const isIdleOpen = minutes >= 480 && minutes < 960
      const dusk = minutes < 420 || minutes >= 1020

      if (mode === 'on_time') {
        sign.setOpen(true)
        setCrates(true)
        stallLamp.shine(dusk ? 12 : 5)
        gideon.pose(progress < 0.35 ? 'wave' : progress < 0.72 ? 'serve' : 'cheer', (progress * 2.3) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          const offsetX = (idx - 1) * 0.78
          if (progress < r.spec.buyStart) {
            r.root.place(mx + offsetX, 0, mz + 4.4)
            r.root.turn(180)
            r.setCarrying(false)
            r.root.pose('idle', (progress * 1.2 + idx * 0.25) % 1)
          } else if (progress < r.spec.leaveStart) {
            const walkT = clamp01((progress - r.spec.buyStart) / 0.14)
            r.root.place(mx + offsetX, 0, lerp(mz + 4.4, mz + 1.85, walkT))
            r.root.turn(180)
            const bought = progress >= r.spec.buyStart + 0.18
            r.setCarrying(bought)
            r.root.pose(walkT < 1 ? 'walk' : bought ? 'pleased' : 'talk', walkT < 1 ? (walkT * 2) % 1 : (progress * 2.4) % 1)
          } else {
            const leaveT = clamp01((progress - r.spec.leaveStart) / 0.28)
            r.root.place(mx + offsetX + leaveT * (idx - 1) * 0.5, 0, lerp(mz + 1.85, mz + 4.8, leaveT))
            r.root.turn(0)
            r.setCarrying(true)
            r.root.pose(leaveT < 1 ? 'carry_walk' : 'carry_idle', leaveT < 1 ? (leaveT * 2.4) % 1 : (progress * 1.6) % 1)
          }
        }
        return
      }

      if (mode === 'too_early') {
        sign.setOpen(false)
        setCrates(false)
        stallLamp.shine(0)
        gideon.pose('yawn', (progress * 2.0) % 1)
        for (const r of regulars) {
          r.root.visible(false)
          r.setCarrying(false)
        }
        return
      }

      if (mode === 'too_late') {
        sign.setOpen(false)
        setCrates(false)
        stallLamp.shine(0)
        gideon.pose('doze', (progress * 1.3) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          r.root.place(mx + r.spec.queuePos[0], 0, mz + r.spec.queuePos[1])
          r.root.turn(180)
          r.setCarrying(false)
          r.root.pose('impatient', (progress * 2.2 + idx * 0.31) % 1)
        }
        return
      }

      if (mode === 'wrong_half') {
        sign.setOpen(false)
        setCrates(true)
        stallLamp.shine(7)
        gideon.pose(progress < 0.5 ? 'startled' : 'shrug', (progress * 2.0) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(idx === 0)
          r.root.place(mx + r.spec.queuePos[0], 0, mz + r.spec.queuePos[1])
          r.root.turn(180)
          r.setCarrying(false)
          r.root.pose(progress < 0.5 ? 'yawn' : 'shiver', (progress * 2.0) % 1)
        }
        return
      }

      if (mode === 'clash') {
        sign.setOpen(true)
        setCrates(true, progress)
        stallLamp.shine(8)
        if (puffTimer >= 0.28) {
          puffTimer = 0
          puffs.burst({
            at: [mx + Math.sin(progress * Math.PI * 6) * 0.9, 0.7, mz + 1.15],
            colour: '#ffb84d',
            count: 2,
            speed: 0.6,
            size: 0.2,
            way: [0, 1.1, 0],
            weight: 0.4,
            seconds: 1.0,
            glow: 0.45,
          })
        }
        gideon.pose(progress < 0.5 ? 'startled' : 'nudge', (progress * 3.0) % 1)
        for (const [idx, r] of regulars.entries()) {
          r.root.visible(true)
          const jostle = Math.sin(progress * Math.PI * 8 + idx * 2.1) * 0.22
          r.root.place(mx + (idx - 1) * 0.72 + jostle, 0, mz + 2.0 + (idx % 2) * 0.45)
          r.root.turn(180 + jostle * 35)
          r.setCarrying(false)
          r.root.pose('startled', (progress * 2.8 + idx * 0.25) % 1)
        }
        return
      }

      idleT = (idleT + dt / 4.0) % 1
      sign.setOpen(isIdleOpen)
      setCrates(isIdleOpen)
      stallLamp.shine(isIdleOpen ? 3 : 0)
      gideon.pose(isIdleOpen ? 'idle' : 'sleep', idleT)
      for (const [idx, r] of regulars.entries()) {
        r.root.visible(isIdleOpen && idx === 0)
        r.root.place(mx + r.spec.queuePos[0], 0, mz + r.spec.queuePos[1])
        r.root.turn(180)
        r.setCarrying(false)
        r.root.pose('idle', idleT)
      }
    },
  }
}
