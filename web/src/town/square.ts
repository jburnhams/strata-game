// Clock Tower Square stage matching `wick.md`: Wick (`rabbit:shopper`) tends the four corner street lamps with a warm
// carrying lantern, joined by Vesper (`owl:shopper`) and Clover (`cow:shopper`) across all 6 StageModes + idle.

import { etchModelUrl } from '../api'
import { type Block, openPuffs, type Room } from '../engine'
import type { PlacedBuilding } from './layout'
import { createShopper, lerp, type PlaceStage, type ShopperSpec, shopperUrls, type StageMode, type TownLamp } from './stage'

const WICK_SPEC: ShopperSpec = {
  species: 'rabbit',
  item: 'lantern',
  itemScale: 0.48,
  fallbackBody: '#e8dcd0',
  fallbackCoat: '#4a6b53',
  fallbackItemColour: '#d9a441',
  queuePos: [0, 4.3],
  buyStart: 0,
  leaveStart: 1,
  scale: 1.0,
}

const fallbackVisitor = (room: Room, on: Block, body: string, coat: string) => {
  room.add('post', { on, colour: coat, at: [0, 0.56, 0], size: [0.46, 0.78, 0.36] })
  room.add('ball', { on, colour: body, at: [0, 1.16, 0], size: [0.44, 0.44, 0.42] })
}

/** Extra actor & lantern URLs requested alongside the main town models. */
export const squareUrls = () => [...shopperUrls([WICK_SPEC]), etchModelUrl('owl', 'shopper'), etchModelUrl('cow', 'shopper')]

export function createSquareStage(room: Room, tower: PlacedBuilding, lamps: readonly TownLamp[]): PlaceStage {
  const tx = tower.x
  const tz = tower.z
  const puffs = openPuffs(room)

  const wick = createShopper(room, WICK_SPEC, [tx, 0, tz + 4.3], 0)
  const wickLamp = room.lamp({ at: [tx, 1.0, tz + 4.6], colour: '#ffd27a', strength: 0, reach: 10 })

  const vesper = room.model(etchModelUrl('owl', 'shopper'), {
    at: [tx + 2.4, 0, tz + 3.8],
    turn: -20,
    scale: 0.95,
    unique: true,
    instead: on => fallbackVisitor(room, on, '#8a5a30', '#5e3a20'),
  })
  const clover = room.model(etchModelUrl('cow', 'shopper'), {
    at: [tx - 2.5, 0, tz + 5.2],
    turn: 20,
    scale: 0.95,
    unique: true,
    instead: on => fallbackVisitor(room, on, '#ede0c4', '#5d7a78'),
  })

  let idleT = 0
  let clock = 0
  let puffTimer = 0
  let litCount = 0

  const sparkAt = (lamp: TownLamp, colour = '#ffe28f', count = 2) => {
    puffs.burst({
      at: [lamp.pos[0], 3.35, lamp.pos[2]],
      colour,
      count,
      speed: 0.42,
      size: 0.2,
      way: [0, 0.9, 0],
      weight: -0.18,
      seconds: 1.0,
      glow: 0.75,
    })
  }

  return {
    update: (minutes, mode: StageMode, progress, dt) => {
      clock += dt
      puffs.step(dt)
      puffTimer += dt

      if (mode === 'on_time') {
        let wx = tx
        let wz = tz + 4.5
        let turn = 0
        let wickPose: 'carry_walk' | 'cheer' = 'carry_walk'
        if (progress < 0.35) {
          const t = progress / 0.35
          wx = lerp(tx - 4.4, tx, t)
          wz = lerp(tz + 6.2, tz + 5.2, t)
          turn = 78
        } else if (progress < 0.7) {
          const t = (progress - 0.35) / 0.35
          wx = lerp(tx, tx + 4.4, t)
          wz = lerp(tz + 5.2, tz + 6.2, t)
          turn = 102
        } else {
          const t = (progress - 0.7) / 0.3
          wx = lerp(tx + 4.4, tx, Math.min(1, t * 1.4))
          wz = lerp(tz + 6.2, tz + 4.5, Math.min(1, t * 1.4))
          turn = 0
          wickPose = 'cheer'
        }
        wick.root.place(wx, 0, wz)
        wick.root.turn(turn)
        wick.setCarrying(true)
        wick.root.pose(wickPose, (progress * 2.6) % 1)
        wickLamp.place(wx, 1.0, wz + 0.3)
        wickLamp.shine(12)

        let nowLit = 0
        for (const [idx, lamp] of lamps.entries()) {
          const lit = progress >= 0.12 + idx * 0.18
          lamp.setGlow(lit ? 1 : 0)
          if (lit) nowLit += 1
        }
        if (nowLit > litCount) {
          for (let i = litCount; i < nowLit; i += 1) sparkAt(lamps[i]!)
          litCount = nowLit
        }
        vesper.visible(true)
        vesper.pose(progress < 0.5 ? 'wave' : 'pleased', (progress * 2.1) % 1)
        clover.visible(true)
        clover.pose(progress < 0.5 ? 'pleased' : 'cheer', (progress * 2.2) % 1)
        return
      }

      litCount = 0

      if (mode === 'too_early') {
        for (const lamp of lamps) lamp.setGlow(0)
        wick.root.place(tx, 0, tz + 4.3)
        wick.root.turn(0)
        wick.setCarrying(false)
        wick.root.pose(progress < 0.5 ? 'yawn' : 'wave', (progress * 2.0) % 1)
        wickLamp.shine(0)
        vesper.visible(false)
        clover.visible(false)
        return
      }

      if (mode === 'too_late') {
        const lit = progress >= 0.55
        for (const lamp of lamps) lamp.setGlow(lit ? 1 : 0)
        if (lit && puffTimer >= 0.45) {
          puffTimer = 0
          for (const lamp of lamps) sparkAt(lamp, '#ffd27a', 1)
        }
        const rushT = Math.min(1, progress / 0.55)
        const wx = lerp(tx - 3.6, tx + 2.2, rushT)
        const wz = tz + 5.4
        wick.root.place(wx, 0, wz)
        wick.root.turn(lit ? 0 : 90)
        wick.setCarrying(true)
        wick.root.pose(lit ? 'cheer' : progress < 0.25 ? 'startled' : 'carry_walk', (progress * 2.8) % 1)
        wickLamp.place(wx, 1.0, wz + 0.3)
        wickLamp.shine(12)
        vesper.visible(true)
        vesper.pose(lit ? 'pleased' : 'impatient', (progress * 2.2) % 1)
        clover.visible(true)
        clover.pose(lit ? 'pleased' : 'impatient', (progress * 2.1 + 0.3) % 1)
        return
      }

      if (mode === 'wrong_half') {
        for (const lamp of lamps) lamp.setGlow(1)
        if (puffTimer >= 0.4) {
          puffTimer = 0
          for (const lamp of lamps) sparkAt(lamp, '#fff3b8', 1)
        }
        wick.root.place(tx, 0, tz + 4.3)
        wick.root.turn(0)
        wick.setCarrying(true)
        wick.root.pose(progress < 0.5 ? 'shrug' : 'startled', (progress * 2.0) % 1)
        wickLamp.place(tx, 1.0, tz + 4.6)
        wickLamp.shine(10)
        clover.visible(true)
        clover.pose('startled', (progress * 2.0) % 1)
        vesper.visible(false)
        return
      }

      if (mode === 'clash') {
        for (const [idx, lamp] of lamps.entries()) {
          lamp.setGlow((Math.floor(progress * 14) + idx) % 2)
        }
        if (puffTimer >= 0.25) {
          puffTimer = 0
          for (const lamp of lamps) sparkAt(lamp, '#ffcf80', 1)
        }
        wick.root.place(tx, 0, tz + 4.3)
        wick.root.turn(Math.sin(progress * Math.PI * 6) * 20)
        wick.setCarrying(true)
        wick.root.pose(progress < 0.5 ? 'startled' : 'nudge', (progress * 3.0) % 1)
        wickLamp.place(tx, 1.0, tz + 4.6)
        wickLamp.shine(14)
        vesper.visible(true)
        vesper.pose('startled', (progress * 2.8) % 1)
        clover.visible(true)
        clover.pose('startled', (progress * 2.8 + 0.25) % 1)
        return
      }

      idleT = (idleT + dt / 4.0) % 1
      const daytime = minutes >= 390 && minutes < 1020
      if (daytime) {
        wick.root.place(tx, 0, tz + 4.3)
        wick.root.turn(0)
        wick.setCarrying(false)
        wick.root.pose('idle', idleT)
        wickLamp.shine(0)
        vesper.visible(false)
        clover.visible(false)
      } else {
        const px = tx + Math.sin(clock * 0.6) * 1.4
        wick.root.place(px, 0, tz + 4.4)
        wick.root.turn(Math.cos(clock * 0.6) >= 0 ? 90 : -90)
        wick.setCarrying(true)
        wick.root.pose('carry_idle', idleT)
        wickLamp.place(px, 1.0, tz + 4.7)
        wickLamp.shine(8)
        vesper.visible(true)
        vesper.pose('idle', idleT)
        clover.visible(false)
      }
    },
  }
}
